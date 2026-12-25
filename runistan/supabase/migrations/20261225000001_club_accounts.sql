-- Club accounts: a person registers a club, the admin approves it, and its leaders keep the page, the
-- weekly runs and the members up to date.

alter table public.clubs
  -- A club that someone registers is pending. Nobody else sees it until the admin approves it.
  add column status text not null default 'approved' check (status in ('pending', 'approved', 'rejected')),
  -- Club leaders write these now, so the rule about phone numbers and emails has to hold here too.
  add constraint clubs_no_contact check (
    not private.has_contact_details(name) and not private.has_contact_details(about)
    and not private.has_contact_details(website) and not private.has_contact_details(instagram)
  );
alter table public.weekly_runs
  add constraint weekly_runs_no_contact check (
    not private.has_contact_details(title) and not private.has_contact_details(area)
    and not private.has_contact_details(meeting_point)
  );
alter table public.run_sessions
  add constraint run_sessions_place_no_contact check (
    not private.has_contact_details(area) and not private.has_contact_details(meeting_point)
  );

create table public.club_members (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'member')),
  created_at timestamptz not null default now(),
  primary key (club_id, user_id)
);
create index club_members_user_id_idx on public.club_members (user_id);
alter table public.club_members enable row level security;

-- Who came to a run, from the QR code of the club leader.
create table public.attendances (
  session_id uuid not null references public.run_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index attendances_user_id_idx on public.attendances (user_id);
alter table public.attendances enable row level security;

insert into public.club_members (club_id, user_id, status)
select club_id, user_id, 'member' from public.club_leaders;

create function private.is_leader(p_club_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.club_leaders where club_id = p_club_id and user_id = p_user_id);
$$;

-- True for a leader of this club, and for an admin.
create function private.leads_club(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin() or private.is_leader(p_club_id, auth.uid());
$$;

create function private.is_open_club(p_club_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.clubs where id = p_club_id and status = 'approved');
$$;

-- A leader is always a member too.
create function private.leader_is_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.club_members (club_id, user_id, status)
  values (new.club_id, new.user_id, 'member')
  on conflict (club_id, user_id) do update set status = 'member';
  return null;
end;
$$;

create trigger leader_is_member
after insert on public.club_leaders
for each row execute function private.leader_is_member();

-- Registering and editing a club ----------------------------------------------------------------

create function public.register_club(p_club jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_slug text;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  -- Two taps at the same time still count as two.
  perform 1 from public.profiles where user_id = auth.uid() for update;
  if (
    select count(*) from public.clubs c join public.club_leaders l on l.club_id = c.id
    where l.user_id = auth.uid() and c.status <> 'approved'
  ) >= 3 then
    raise exception 'too_many_clubs';
  end if;

  insert into public.clubs (slug, name, city_id, about, website, instagram, strava_club, women_only, status)
  select n.slug, n.name, n.city_id, n.about, n.website, n.instagram, n.strava_club, coalesce(n.women_only, false), 'pending'
  from jsonb_populate_record(null::public.clubs, p_club) n
  returning id, slug into v_id, v_slug;
  insert into public.club_leaders (club_id, user_id) values (v_id, auth.uid());
  return v_slug;
end;
$$;

-- A leader changes the page of the club, but never "verified", the status or the address. The name is
-- fixed once the admin has approved it, so nobody can turn an approved club into another one.
create function public.save_my_club(p_club_id uuid, p_club jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.leads_club(p_club_id) then
    raise exception 'leaders_only' using errcode = 'insufficient_privilege';
  end if;
  update public.clubs c
  set about = n.about, website = n.website, instagram = n.instagram, strava_club = n.strava_club,
      city_id = n.city_id, women_only = coalesce(n.women_only, false),
      name = case when c.status = 'approved' then c.name else coalesce(n.name, c.name) end,
      -- Someone who corrects a rejected club asks again.
      status = case when c.status = 'rejected' then 'pending' else c.status end
  from jsonb_populate_record(null::public.clubs, p_club) n
  where c.id = p_club_id;
end;
$$;

-- Members and leaders ---------------------------------------------------------------------------

create function public.list_club_members(p_club_id uuid)
returns table (
  user_id uuid, display_name text, handle text, status text, is_leader boolean, is_me boolean,
  came_count integer, created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.display_name, case when p.is_public then p.handle end, m.status,
    private.is_leader(m.club_id, m.user_id), p.user_id = auth.uid(),
    (
      select count(*)::integer
      from public.attendances a
      join public.run_sessions s on s.id = a.session_id
      join public.weekly_runs w on w.id = s.weekly_run_id
      where a.user_id = m.user_id and w.club_id = m.club_id
    ),
    m.created_at
  from public.club_members m
  join public.profiles p on p.user_id = m.user_id
  where m.club_id = p_club_id and private.leads_club(p_club_id)
  order by m.status = 'pending' desc, private.is_leader(m.club_id, m.user_id) desc, p.display_name, m.user_id
  limit 1000;
$$;

create function public.count_club_members(p_club_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.club_members
  where club_id = p_club_id and status = 'member' and private.is_open_club(p_club_id);
$$;

-- A leader makes a member a leader, or takes that back. A club never loses its last leader this way.
create function public.set_club_leader(p_club_id uuid, p_user_id uuid, p_is_leader boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.leads_club(p_club_id) then
    raise exception 'leaders_only' using errcode = 'insufficient_privilege';
  end if;
  perform 1 from public.clubs where id = p_club_id for update;
  if p_is_leader then
    if not exists (
      select 1 from public.club_members where club_id = p_club_id and user_id = p_user_id and status = 'member'
    ) then
      raise exception 'not_a_member';
    end if;
    insert into public.club_leaders (club_id, user_id) values (p_club_id, p_user_id) on conflict do nothing;
  else
    if (select count(*) from public.club_leaders where club_id = p_club_id) <= 1 then
      raise exception 'last_leader';
    end if;
    delete from public.club_leaders where club_id = p_club_id and user_id = p_user_id;
  end if;
end;
$$;

-- QR attendance ---------------------------------------------------------------------------------

create table private.session_secrets (
  session_id uuid primary key references public.run_sessions (id) on delete cascade,
  secret uuid not null default gen_random_uuid()
);

-- Rule: the code changes every 30 seconds.
create function private.attendance_code(p_session_id uuid, p_at timestamptz)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select left(encode(sha256(convert_to(
    s.secret || ':' || floor(extract(epoch from p_at) / 30)::bigint, 'UTF8'
  )), 'hex'), 12)
  from private.session_secrets s where s.session_id = p_session_id;
$$;

-- From one hour before the start until four hours after it.
create function private.is_attendance_open(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.run_sessions s
    where s.id = p_session_id and s.status = 'scheduled'
      and now() between s.starts_at - interval '1 hour' and s.starts_at + interval '4 hours'
  );
$$;

create function public.get_attendance_code(p_session_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not coalesce(private.can_manage_session(p_session_id), false) then
    raise exception 'leaders_only' using errcode = 'insufficient_privilege';
  end if;
  if not private.is_attendance_open(p_session_id) then
    return null;
  end if;
  insert into private.session_secrets (session_id) values (p_session_id) on conflict do nothing;
  return private.attendance_code(p_session_id, clock_timestamp());
end;
$$;

-- The code before this one still counts, because scanning and tapping take a moment.
create function public.check_in(p_session_id uuid, p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  if not private.is_attendance_open(p_session_id) then
    raise exception 'attendance_is_closed';
  end if;
  if not exists (
    select 1 from generate_series(0, 1) as n
    where private.attendance_code(p_session_id, clock_timestamp() - n * interval '30 seconds') = p_code
  ) then
    raise exception 'code_is_old';
  end if;
  insert into public.attendances (session_id, user_id) values (p_session_id, auth.uid()) on conflict do nothing;
end;
$$;

create function public.list_attendance(p_session_id uuid)
returns table (display_name text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.display_name, a.created_at
  from public.attendances a join public.profiles p on p.user_id = a.user_id
  where a.session_id = p_session_id and private.can_manage_session(p_session_id)
  order by a.created_at, a.user_id;
$$;

-- Runs of a club that is not approved stay with its leaders --------------------------------------

create or replace function public.list_runs(p_from timestamptz, p_to timestamptz, p_club_slug text default null)
returns setof public.run_card
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform private.create_sessions();
  return query
    select (v.card).*
    from private.run_cards v
    join public.clubs c on c.slug = v.club_slug
    where v.active
      and (c.status = 'approved' or (p_club_slug is not null and private.leads_club(c.id)))
      and v.starts_at >= p_from
      and v.starts_at < p_to
      and (p_club_slug is null or v.club_slug = p_club_slug)
    order by v.starts_at, v.id
    limit 200;
end;
$$;

create or replace function public.get_run(p_id uuid)
returns setof public.run_card
language sql
stable
security definer
set search_path = ''
as $$
  select (v.card).*
  from private.run_cards v
  join public.clubs c on c.slug = v.club_slug
  where v.id = p_id and (c.status = 'approved' or private.leads_club(c.id));
$$;

-- Who can do what -------------------------------------------------------------------------------

revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.has_contact_details(text), private.is_admin(), private.can_manage_run(uuid),
  private.can_manage_session(uuid), private.is_women_only_session(uuid), private.can_claim_result(uuid),
  private.can_ask_to_hide(uuid), private.leads_club(uuid), private.is_leader(uuid, uuid), private.is_open_club(uuid)
to anon, authenticated;

grant execute on function public.count_club_members(uuid) to anon, authenticated;
grant execute on function
  public.register_club(jsonb), public.save_my_club(uuid, jsonb), public.list_club_members(uuid),
  public.set_club_leader(uuid, uuid, boolean), public.get_attendance_code(uuid), public.check_in(uuid, text),
  public.list_attendance(uuid)
to authenticated;

drop policy "Everyone reads clubs" on public.clubs;
create policy "Everyone reads approved clubs" on public.clubs for select to anon, authenticated
  using (status = 'approved' or private.leads_club(id));

create policy "Leaders add weekly runs" on public.weekly_runs for insert to authenticated
  with check (private.is_leader(club_id, (select auth.uid())));
create policy "Leaders edit weekly runs" on public.weekly_runs for update to authenticated
  using (private.is_leader(club_id, (select auth.uid())))
  with check (private.is_leader(club_id, (select auth.uid())));
-- "insert … returning" needs to read the new row, before a lookup by its id can find it.
drop policy "Leaders and admin read weekly runs" on public.weekly_runs;
create policy "Leaders and admin read weekly runs" on public.weekly_runs for select to authenticated
  using (private.leads_club(club_id));

grant select, delete on public.club_members to authenticated;
grant insert (club_id, user_id) on public.club_members to authenticated;
grant update (status) on public.club_members to authenticated;
create policy "See your own clubs and members" on public.club_members for select to authenticated
  using (user_id = (select auth.uid()) or private.leads_club(club_id));
create policy "Ask to join a club" on public.club_members for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and private.is_open_club(club_id));
create policy "Leaders accept members" on public.club_members for update to authenticated
  using (private.leads_club(club_id)) with check (private.leads_club(club_id) and status = 'member');
create policy "Leave a club, or remove a member" on public.club_members for delete to authenticated
  using ((user_id = (select auth.uid()) or private.leads_club(club_id)) and not private.is_leader(club_id, user_id));

grant select on public.attendances to authenticated;
create policy "Read your own attendance" on public.attendances for select to authenticated
  using (user_id = (select auth.uid()) or private.can_manage_session(session_id));
