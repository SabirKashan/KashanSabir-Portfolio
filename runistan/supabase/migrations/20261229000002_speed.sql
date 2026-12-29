-- The same answers as before, with much less work. tests/db/speed.test.ts checks what could go wrong.

-- Runs ------------------------------------------------------------------------------------------

-- Every list of runs calls this first. It works out each date once, and calls no function for it:
-- a function with a search path of its own cannot become part of the query.
create or replace function private.create_sessions(p_weekly_run_id uuid default null)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  with week as materialized (
    select today.day - (extract(isodow from today.day)::integer - 1) + 7 * n as monday
    from (select private.today() as day offset 0) as today, generate_series(0, 4) as n
  )
  insert into public.run_sessions (weekly_run_id, week_start, starts_at)
  select w.id, week.monday, date.starts_at
  from week
  cross join public.weekly_runs w
  cross join lateral (
    select (week.monday + (w.weekday - 1) + w.start_time) at time zone 'Asia/Karachi' as starts_at offset 0
  ) as date
  where w.active
    and (p_weekly_run_id is null or w.id = p_weekly_run_id)
    and date.starts_at > now()
    and date.starts_at <= now() + interval '28 days'
    and not exists (
      select 1 from public.run_sessions s where s.weekly_run_id = w.id and s.week_start = week.monday
    )
  on conflict do nothing;
$$;

-- As before, but "is this the admin?" is asked once for the whole list and not once for each run.
create or replace view private.run_cards as
select
  s.id,
  s.starts_at,
  c.slug as club_slug,
  w.active,
  row(
    s.id,
    w.id,
    w.title,
    c.slug,
    c.name,
    ci.slug,
    w.weekday,
    s.starts_at,
    w.time_is_approximate,
    s.status,
    s.edited,
    case when not place.hidden then s.note end,
    coalesce(s.area, w.area),
    case when not place.hidden then coalesce(s.meeting_point, w.meeting_point) end,
    -- A map link belongs to its meeting point, so a date with its own place never shows the usual map.
    case when not place.hidden then
      case when s.meeting_point is null then coalesce(s.map_url, w.map_url) else s.map_url end
    end,
    place.hidden,
    w.distance_km,
    w.pace_min,
    w.pace_max,
    w.level,
    w.run_type,
    w.women_only or c.women_only,
    (select count(*) from public.rsvps r where r.session_id = s.id and r.status in ('coming', 'approved')),
    mine.status,
    manage.allowed
  )::public.run_card as card
from public.run_sessions s
join public.weekly_runs w on w.id = s.weekly_run_id
join public.clubs c on c.id = w.club_id
join public.cities ci on ci.id = c.city_id
left join public.rsvps mine on mine.session_id = s.id and mine.user_id = (select auth.uid())
cross join lateral (
  select (select private.is_admin())
    or exists (select 1 from public.club_leaders l where l.club_id = w.club_id and l.user_id = (select auth.uid())) as allowed
) as manage
cross join lateral (
  select (w.women_only or c.women_only) and not manage.allowed and mine.status is distinct from 'approved' as hidden
) as place;

-- Results ---------------------------------------------------------------------------------------

-- Finds and sorts the matches first, and builds the 20 cards of the page after that. The rule about
-- hidden results stands here and in the view.
create or replace function public.search_results(p_query text, p_limit integer default 20, p_offset integer default 0)
returns setof public.result_card
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := btrim(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g'));
  v_patterns text[];
  v_name text;
begin
  if v_query = '' then
    return;
  end if;

  -- The longest word goes first, because it narrows the search most. % and _ are plain letters here.
  select array_agg('%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                   order by char_length(word) desc)
  into v_patterns
  from unnest(string_to_array(left(v_query, 80), ' ')) as word;

  if char_length(v_query) >= 2 then
    -- One condition for each word, so the index narrows the search with all of them. A pattern of two
    -- letters is too short for the index. The plain "C" rules read every name much faster then.
    select string_agg(
      case when char_length(v_patterns[n]) >= 5 then format('r.name ilike $2[%s]', n)
      else format('r.name collate "C" ilike $2[%s]', n) end, ' and ')
    into v_name
    from generate_subscripts(v_patterns, 1) as n;
  end if;

  -- Only the number of words changes this text. What someone typed stays outside it, in $1 and $2.
  return query execute format($query$
    with found as materialized (
      select r.id, lower(r.bib) = lower($1) as same_bib, lower(r.name) = lower($1) as same_name, ra.race_date, r.name
      from public.results r
      join public.races ra on ra.id = r.race_id
      where not r.hidden and (lower(r.bib) = lower($1) or (%s))
      order by 2 desc, 3 desc, ra.race_date desc, r.name, r.id
      limit $3 offset $4
    )
    select (v.card).*
    from found f
    join private.result_cards v on v.id = f.id
    order by f.same_bib desc, f.same_name desc, f.race_date desc, f.name, f.id
  $query$, coalesce(v_name, 'false'))
  using v_query, v_patterns, least(greatest(p_limit, 1), 101), greatest(p_offset, 0);
end;
$$;

-- Deleting or changing a distance looks for its results, and joining a team looks for its members.
create index results_race_distance_id_idx on public.results (race_distance_id);
create index team_members_team_id_idx on public.team_members (team_id, season_id);

-- Challenges ------------------------------------------------------------------------------------

-- The approved runs of one person in one challenge, added up. A trigger keeps it right, so a
-- leaderboard reads one short row for each person and not every run of the challenge.
create table private.challenge_totals (
  challenge_id uuid not null,
  user_id uuid not null,
  km numeric not null,
  runs integer not null,
  days integer not null,
  longest numeric not null,
  primary key (challenge_id, user_id),
  foreign key (challenge_id, user_id) references public.challenge_members (challenge_id, user_id) on delete cascade
);
create index challenge_totals_user_id_idx on private.challenge_totals (user_id);
alter table private.challenge_totals enable row level security;
revoke all on private.challenge_totals from public, anon, authenticated;

create function private.add_up_challenge(p_challenge_id uuid, p_user_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  -- Two decisions about the same person wait for each other, so no run is left out of the sum.
  perform 1 from public.challenge_members
  where challenge_id = p_challenge_id and user_id = p_user_id for update;
  -- The person left, or deleted the account. Their total goes with them.
  if not found then
    return;
  end if;
  insert into private.challenge_totals as t (challenge_id, user_id, km, runs, days, longest)
  select p_challenge_id, p_user_id, coalesce(sum(r.km), 0), count(*), count(distinct r.run_day), coalesce(max(r.km), 0)
  from public.challenge_runs r
  where r.challenge_id = p_challenge_id and r.user_id = p_user_id and r.status = 'approved'
  on conflict (challenge_id, user_id) do update
    set km = excluded.km, runs = excluded.runs, days = excluded.days, longest = excluded.longest;
end;
$$;

create function private.keep_challenge_totals()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op <> 'INSERT' then
    perform private.add_up_challenge(old.challenge_id, old.user_id);
  end if;
  if tg_op = 'INSERT' or (tg_op = 'UPDATE' and (new.challenge_id, new.user_id) <> (old.challenge_id, old.user_id)) then
    perform private.add_up_challenge(new.challenge_id, new.user_id);
  end if;
  return null;
end;
$$;
create trigger keep_challenge_totals
after insert or update or delete on public.challenge_runs
for each row execute function private.keep_challenge_totals();

insert into private.challenge_totals (challenge_id, user_id, km, runs, days, longest)
select r.challenge_id, r.user_id, sum(r.km), count(*), count(distinct r.run_day), max(r.km)
from public.challenge_runs r
where r.status = 'approved'
group by r.challenge_id, r.user_id;

create or replace view private.challenge_scores as
select t.*, t.score >= t.goal_value as reached
from (
  select m.challenge_id, m.user_id, m.ticket, c.goal_value,
    coalesce(s.km, 0) as km,
    coalesce(s.runs, 0)::bigint as runs,
    case c.goal_type
      when 'total_km' then coalesce(s.km, 0)
      when 'active_days' then coalesce(s.days, 0)
      else coalesce(s.longest, 0)
    end as score
  from public.challenge_members m
  join public.challenges c on c.id = m.challenge_id
  left join private.challenge_totals s on s.challenge_id = m.challenge_id and s.user_id = m.user_id
) t;

-- Ranks first, and looks up the names of the people on the list after that.
create or replace function public.list_leaderboard(p_challenge_id uuid)
returns table (place integer, display_name text, handle text, score numeric, reached boolean, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  with ranked as (
    select s.user_id, s.score, s.reached,
      rank() over (order by s.score desc)::integer as place,
      coalesce(s.user_id = (select auth.uid()), false) as is_me
    from private.challenge_scores s
    where s.challenge_id = p_challenge_id and s.runs > 0 and (select private.is_published(p_challenge_id))
  ), shown as materialized (
    select * from ranked r
    where r.place <= 100 or r.is_me
    order by r.place, r.is_me desc
    limit 200
  )
  select s.place,
    case when p.is_public or s.is_me then p.display_name end,
    case when p.is_public then p.handle end,
    s.score, s.reached, s.is_me
  from shown s
  join public.profiles p on p.user_id = s.user_id
  order by s.place, s.is_me desc;
$$;

revoke all on function private.add_up_challenge(uuid, uuid), private.keep_challenge_totals() from public, anon, authenticated;
