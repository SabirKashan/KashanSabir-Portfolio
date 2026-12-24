-- The rules that must hold no matter which page, script or person changes the data.

-- Who is asking ---------------------------------------------------------------------------------

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin');
$$;

-- True for an admin, and for a leader of the club that owns this weekly run.
create function private.can_manage_run(p_weekly_run_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or exists (
    select 1
    from public.weekly_runs w
    join public.club_leaders l on l.club_id = w.club_id
    where w.id = p_weekly_run_id and l.user_id = auth.uid()
  );
$$;

create function private.can_manage_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_manage_run(s.weekly_run_id) from public.run_sessions s where s.id = p_session_id;
$$;

-- A run is for women only when the run says so, or when the whole club is for women only.
create function private.is_women_only_session(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select w.women_only or c.women_only
  from public.run_sessions s
  join public.weekly_runs w on w.id = s.weekly_run_id
  join public.clubs c on c.id = w.club_id
  where s.id = p_session_id;
$$;

-- Accounts --------------------------------------------------------------------------------------

-- Every new account gets a private profile. The handle is random, so it says nothing about the person.
create function private.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, handle)
  values (new.id, 'runner-' || left(replace(gen_random_uuid()::text, '-', ''), 10));
  return new;
end;
$$;

create trigger create_profile
after insert on auth.users
for each row execute function private.create_profile();

-- Deletes the account and everything tied to it. Race results belong to the organiser, so they stay,
-- but they are no longer linked to anyone.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- Clubs and their leaders -----------------------------------------------------------------------

-- An approved club claim makes the person a leader of that club. Taking the approval back removes them.
create function private.apply_club_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'approved' then
    insert into public.club_leaders (club_id, user_id)
    values (new.club_id, new.user_id)
    on conflict do nothing;
  elsif old.status = 'approved' then
    delete from public.club_leaders where club_id = new.club_id and user_id = new.user_id;
  end if;
  return null;
end;
$$;

create trigger apply_club_claim
after update of status on public.club_claims
for each row when (new.status is distinct from old.status)
execute function private.apply_club_claim();

-- Keeps profiles.role in step with club_leaders. An admin stays an admin.
create function private.sync_leader_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles p
  set role = case
    when exists (select 1 from public.club_leaders l where l.user_id = p.user_id) then 'club_leader'
    else 'runner'
  end
  where p.user_id = coalesce(new.user_id, old.user_id) and p.role <> 'admin';
  return null;
end;
$$;

create trigger sync_leader_role
after insert or delete on public.club_leaders
for each row execute function private.sync_leader_role();

-- Weekly runs and their dates -------------------------------------------------------------------

create function private.session_start(p_week_start date, p_weekday smallint, p_start_time time)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_week_start + (p_weekday - 1) + p_start_time) at time zone 'Asia/Karachi';
$$;

-- Rule: each weekly run has dated sessions for the next 4 weeks. It only adds what is missing,
-- so it is safe to call at any time.
create function private.create_sessions(p_weekly_run_id uuid default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  insert into public.run_sessions (weekly_run_id, week_start, starts_at)
  select w.id, week.monday, private.session_start(week.monday, w.weekday, w.start_time)
  from public.weekly_runs w
  cross join (
    select private.today() - (extract(isodow from private.today())::integer - 1) + 7 * n as monday
    from generate_series(0, 4) as n
  ) as week
  where w.active
    and (p_weekly_run_id is null or w.id = p_weekly_run_id)
    and private.session_start(week.monday, w.weekday, w.start_time) > now()
    and private.session_start(week.monday, w.weekday, w.start_time) <= now() + interval '28 days'
    and not exists (
      select 1 from public.run_sessions s where s.weekly_run_id = w.id and s.week_start = week.monday
    )
  on conflict do nothing;
$$;

create function private.sync_sessions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- A new day or time moves the coming dates. Dates that a leader changed by hand stay as they are.
    if new.weekday <> old.weekday or new.start_time <> old.start_time then
      update public.run_sessions s
      set starts_at = private.session_start(s.week_start, new.weekday, new.start_time)
      where s.weekly_run_id = new.id and s.starts_at > now() and not s.edited;
    end if;

    -- Stopping a weekly run cancels its coming dates, so a link in an old WhatsApp chat says so.
    if old.active and not new.active then
      update public.run_sessions s
      set status = 'cancelled'
      where s.weekly_run_id = new.id and s.starts_at > now();
    elsif new.active and not old.active then
      update public.run_sessions s
      set status = 'scheduled'
      where s.weekly_run_id = new.id and s.starts_at > now() and not s.edited;
    end if;

    -- A run that becomes women only needs approval from then on, also for people who already joined.
    if new.women_only and not old.women_only then
      update public.rsvps r
      set status = 'waiting_for_approval'
      from public.run_sessions s
      where s.id = r.session_id and s.weekly_run_id = new.id and s.starts_at > now() and r.status = 'coming';
    end if;
  end if;

  perform private.create_sessions(new.id);
  return null;
end;
$$;

create trigger sync_sessions
after insert or update on public.weekly_runs
for each row execute function private.sync_sessions();

-- The same when a whole club becomes women only.
create function private.sync_women_only_club()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.rsvps r
  set status = 'waiting_for_approval'
  from public.run_sessions s
  join public.weekly_runs w on w.id = s.weekly_run_id
  where s.id = r.session_id and w.club_id = new.id and s.starts_at > now() and r.status = 'coming';
  return null;
end;
$$;

create trigger sync_women_only_club
after update of women_only on public.clubs
for each row when (new.women_only and not old.women_only)
execute function private.sync_women_only_club();

-- Rule: a leader can edit or cancel one date without touching the others. A direct change marks only
-- this date as edited. A change that comes from the weekly run arrives one trigger deeper.
create function private.mark_session_edited()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1 then
    new.edited := true;
  end if;
  return new;
end;
$$;

create trigger mark_session_edited
before update on public.run_sessions
for each row execute function private.mark_session_edited();

-- Rule: on a women-only run a runner first has to wait for the leader. Nobody picks their own status.
create function private.set_rsvp_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.run_sessions s
    where s.id = new.session_id and s.status = 'scheduled' and s.starts_at > now()
  ) then
    raise exception 'run_is_closed';
  end if;

  new.status := case
    when not private.is_women_only_session(new.session_id) then 'coming'
    when private.can_manage_session(new.session_id) then 'approved'
    else 'waiting_for_approval'
  end;
  return new;
end;
$$;

create trigger set_rsvp_status
before insert on public.rsvps
for each row execute function private.set_rsvp_status();

-- Races -----------------------------------------------------------------------------------------

-- Saves a race and its distances in one step, so a mistake in one distance never leaves half a race.
-- It runs with the rights of the caller, so row level security only lets an admin through.
create function public.save_race(p_race_id uuid, p_race jsonb, p_distances jsonb)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_race_id uuid := p_race_id;
  v_slug text;
begin
  if v_race_id is null then
    insert into public.races
      (slug, name, organiser, city_id, race_date, date_confirmed, venue, signup_url, source_url)
    select n.slug, n.name, n.organiser, n.city_id, n.race_date, n.date_confirmed, n.venue, n.signup_url, n.source_url
    from jsonb_populate_record(null::public.races, p_race) n
    returning id, slug into v_race_id, v_slug;
  else
    update public.races r
    set slug = n.slug, name = n.name, organiser = n.organiser, city_id = n.city_id, race_date = n.race_date,
        date_confirmed = n.date_confirmed, venue = n.venue, signup_url = n.signup_url, source_url = n.source_url,
        -- Only when the admin says "I checked the details today".
        last_checked_at = coalesce(n.last_checked_at, r.last_checked_at)
    from jsonb_populate_record(null::public.races, p_race) n
    where r.id = v_race_id
    returning r.slug into v_slug;
    if v_slug is null then
      raise exception 'admin_only' using errcode = 'insufficient_privilege';
    end if;
  end if;

  delete from public.race_distances d
  where d.race_id = v_race_id
    and d.id not in (
      select n.id from jsonb_populate_recordset(null::public.race_distances, p_distances) n where n.id is not null
    );

  insert into public.race_distances as d (id, race_id, label, km, fee_min_pkr, fee_max_pkr, note, is_kids)
  select coalesce(n.id, gen_random_uuid()), v_race_id, n.label, n.km, n.fee_min_pkr, n.fee_max_pkr, n.note, n.is_kids
  from jsonb_populate_recordset(null::public.race_distances, p_distances) n
  on conflict (id) do update
  set label = excluded.label, km = excluded.km, fee_min_pkr = excluded.fee_min_pkr,
      fee_max_pkr = excluded.fee_max_pkr, note = excluded.note, is_kids = excluded.is_kids
  where d.race_id = excluded.race_id;

  return v_slug;
end;
$$;

-- Results ---------------------------------------------------------------------------------------

-- Rule: do not import results from kids' races.
create function private.refuse_kids_result()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.race_distances d where d.id = new.race_distance_id and d.is_kids) then
    raise exception 'kids_results_not_allowed';
  end if;
  return new;
end;
$$;

create trigger refuse_kids_result
before insert or update of race_distance_id on public.results
for each row execute function private.refuse_kids_result();

create function private.refuse_kids_distance_with_results()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_kids and exists (select 1 from public.results r where r.race_distance_id = new.id) then
    raise exception 'distance_has_results';
  end if;
  return new;
end;
$$;

create trigger refuse_kids_distance_with_results
before update of is_kids on public.race_distances
for each row execute function private.refuse_kids_distance_with_results();

-- Hiding a result also closes every open request to hide it, so the admin needs one tap.
create function private.close_hide_requests()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.hide_requests set status = 'done' where result_id = new.id and status = 'pending';
  return null;
end;
$$;

create trigger close_hide_requests
after update of hidden on public.results
for each row when (new.hidden and not old.hidden)
execute function private.close_hide_requests();

-- A person without an account can send this form, so stop one result from collecting endless requests.
create function private.can_ask_to_hide(p_result_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.results r where r.id = p_result_id and not r.hidden)
    and (
      select count(*) from public.hide_requests h where h.result_id = p_result_id and h.status = 'pending'
    ) < 5;
$$;

create function private.can_claim_result(p_result_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.results r where r.id = p_result_id and not r.hidden);
$$;

-- Race reviews ----------------------------------------------------------------------------------

-- Rule: reviews open the day after the race, for runners with an approved result in that race.
create function public.can_review_race(p_race_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.races ra
    join public.results r on r.race_id = ra.id and not r.hidden
    join public.result_claims c on c.result_id = r.id and c.status = 'approved'
    where ra.id = p_race_id
      and ra.date_confirmed
      and ra.race_date < private.today()
      and c.user_id = auth.uid()
  );
$$;

-- Rule: the admin approves each review. A review that its writer changes has to be approved again.
create function private.recheck_changed_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.course, new.water, new.timing, new.medal, new.value, new.body)
    is distinct from (old.course, old.water, old.timing, old.medal, old.value, old.body) then
    new.status := 'pending';
  end if;
  return new;
end;
$$;

create trigger recheck_changed_review
before update on public.race_reviews
for each row execute function private.recheck_changed_review();

-- The admin says yes or no to a review, but cannot rewrite it.
create function public.decide_review(p_review_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'admin_only' using errcode = 'insufficient_privilege';
  end if;
  update public.race_reviews
  set status = case when p_approve then 'approved' else 'rejected' end
  where id = p_review_id;
end;
$$;
