-- What the public can read when a table holds something private.
--
-- These functions run with the owner's rights, so each one has to apply the privacy rules itself.
-- Runs and results each have one view that does this, and every function reads through that view.

-- Runs ------------------------------------------------------------------------------------------

create type public.run_card as (
  id uuid,
  weekly_run_id uuid,
  title text,
  club_slug text,
  club_name text,
  city_slug text,
  weekday smallint,
  starts_at timestamptz,
  time_is_approximate boolean,
  status text,
  edited boolean,
  note text,
  area text,
  meeting_point text,
  map_url text,
  place_hidden boolean,
  distance_km numeric,
  pace_min smallint,
  pace_max smallint,
  level text,
  run_type text,
  women_only boolean,
  coming_count integer,
  my_status text,
  can_manage boolean
);

-- Rule: for a women-only run, show the area but hide the exact meeting point until the club leader
-- approves the request. The leader's note can name the place, so it is hidden with it.
create view private.run_cards as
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
left join public.rsvps mine on mine.session_id = s.id and mine.user_id = auth.uid()
cross join lateral (select private.can_manage_run(w.id) as allowed) as manage
cross join lateral (
  select (w.women_only or c.women_only) and not manage.allowed and mine.status is distinct from 'approved' as hidden
) as place;

-- Adds the missing dates first, so the list always reaches 4 weeks ahead without a scheduled job.
create function public.list_runs(p_from timestamptz, p_to timestamptz, p_club_slug text default null)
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
    where v.active
      and v.starts_at >= p_from
      and v.starts_at < p_to
      and (p_club_slug is null or v.club_slug = p_club_slug)
    order by v.starts_at, v.id
    limit 200;
end;
$$;

-- One date by its id. It still answers for a run that has stopped, so an old link can say so.
create function public.get_run(p_id uuid)
returns setof public.run_card
language sql
stable
security definer
set search_path = ''
as $$
  select (v.card).* from private.run_cards v where v.id = p_id;
$$;

-- Rule: show names only to signed-in people who are also coming. The handle is there only when the
-- profile is public. A runner under 18 is counted, but not named.
create function public.list_people_coming(p_run_id uuid)
returns table (display_name text, handle text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when p.is_adult is distinct from false or p.user_id = auth.uid() then p.display_name end,
    case when p.is_public then p.handle end,
    p.user_id = auth.uid()
  from public.rsvps r
  join public.profiles p on p.user_id = r.user_id
  where r.session_id = p_run_id
    and r.status in ('coming', 'approved')
    and exists (
      select 1 from public.rsvps mine
      where mine.session_id = p_run_id and mine.user_id = auth.uid() and mine.status in ('coming', 'approved')
    )
  order by r.created_at, r.user_id;
$$;

-- For the club leader: who asked to join a women-only run.
create function public.list_run_requests(p_run_id uuid)
returns table (user_id uuid, display_name text, handle text, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id, p.display_name, case when p.is_public then p.handle end, r.status
  from public.rsvps r
  join public.profiles p on p.user_id = r.user_id
  where r.session_id = p_run_id
    and private.can_manage_session(p_run_id)
    and private.is_women_only_session(p_run_id)
  order by r.status = 'waiting_for_approval' desc, r.created_at, r.user_id;
$$;

-- Results ---------------------------------------------------------------------------------------

create type public.result_card as (
  id uuid,
  bib text,
  name text,
  gender text,
  chip_seconds integer,
  gun_seconds integer,
  overall_rank integer,
  gender_rank integer,
  distance_label text,
  distance_km numeric,
  race_slug text,
  race_name text,
  race_date date,
  claim_status text,
  runner_handle text
);

-- Rule: a hidden result disappears at once from search, race pages, profiles and old links.
-- This is the only place that reads results for the public, so the rule is written once.
create view private.result_cards as
select
  r.id,
  r.race_id,
  r.race_distance_id,
  r.name,
  r.bib,
  r.overall_rank,
  coalesce(r.chip_seconds, r.gun_seconds) as seconds,
  ra.race_date,
  c.user_id,
  c.status as claim_status,
  row(
    r.id,
    r.bib,
    r.name,
    r.gender,
    r.chip_seconds,
    r.gun_seconds,
    r.overall_rank,
    r.gender_rank,
    d.label,
    d.km,
    ra.slug,
    ra.name,
    ra.race_date,
    c.status,
    p.handle
  )::public.result_card as card
from public.results r
join public.race_distances d on d.id = r.race_distance_id
join public.races ra on ra.id = r.race_id
left join public.result_claims c on c.result_id = r.id and c.status in ('pending', 'approved')
left join public.profiles p on p.user_id = c.user_id and c.status = 'approved' and p.is_public
where not r.hidden;

-- Search by name or bib across every loaded race. Every word has to be in the name.
create function public.search_results(p_query text, p_limit integer default 20, p_offset integer default 0)
returns setof public.result_card
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := btrim(regexp_replace(coalesce(p_query, ''), '\s+', ' ', 'g'));
  v_patterns text[];
begin
  if v_query = '' then
    return;
  end if;

  -- The longest word goes first, because it narrows the search most. % and _ are plain letters here.
  select array_agg('%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                   order by char_length(word) desc)
  into v_patterns
  from unnest(string_to_array(left(v_query, 80), ' ')) as word;

  return query
    select (v.card).*
    from private.result_cards v
    where lower(v.bib) = lower(v_query)
      or (char_length(v_query) >= 2 and v.name ilike v_patterns[1] and v.name ilike all (v_patterns))
    order by lower(v.bib) = lower(v_query) desc, lower(v.name) = lower(v_query) desc, v.race_date desc, v.name, v.id
    limit least(greatest(p_limit, 1), 101)
    offset greatest(p_offset, 0);
end;
$$;

create function public.list_race_results(
  p_race_id uuid,
  p_distance_id uuid,
  p_limit integer default 50,
  p_offset integer default 0
)
returns setof public.result_card
language sql
stable
security definer
set search_path = ''
as $$
  select (v.card).*
  from private.result_cards v
  where v.race_id = p_race_id and v.race_distance_id = p_distance_id
  order by v.overall_rank nulls last, v.seconds, v.id
  limit least(greatest(p_limit, 1), 101)
  offset greatest(p_offset, 0);
$$;

create function public.get_result(p_id uuid)
returns setof public.result_card
language sql
stable
security definer
set search_path = ''
as $$
  select (v.card).* from private.result_cards v where v.id = p_id;
$$;

-- Which races and distances have results, and how many.
create function public.list_loaded_results()
returns table (race_id uuid, race_distance_id uuid, finishers integer)
language sql
stable
security definer
set search_path = ''
as $$
  select r.race_id, r.race_distance_id, count(*)::integer
  from public.results r
  where not r.hidden
  group by r.race_id, r.race_distance_id;
$$;

-- Profiles --------------------------------------------------------------------------------------

-- Rule: a profile is private until the runner makes it public. A private handle and a handle that
-- does not exist give the same empty answer.
create function public.get_profile(p_handle text)
returns table (
  handle text,
  display_name text,
  city_slug text,
  club_slug text,
  club_name text,
  is_public boolean,
  is_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.handle, p.display_name, ci.slug, c.slug, c.name, p.is_public, coalesce(p.user_id = auth.uid(), false)
  from public.profiles p
  left join public.cities ci on ci.id = p.city_id
  left join public.clubs c on c.id = p.club_id
  where p.handle = lower(p_handle) and (p.is_public or p.user_id = auth.uid());
$$;

-- Rule: only approved results count for a profile.
create function public.list_profile_results(p_handle text)
returns setof public.result_card
language sql
stable
security definer
set search_path = ''
as $$
  select (v.card).*
  from public.profiles p
  join private.result_cards v on v.user_id = p.user_id and v.claim_status = 'approved'
  where p.handle = lower(p_handle) and (p.is_public or p.user_id = auth.uid())
  order by v.race_date desc, v.id;
$$;

-- "Download my data": everything that is tied to the person who asks, and nothing about anyone else.
create function public.get_my_data()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'account', jsonb_build_object('email', u.email, 'created_at', u.created_at, 'from_sign_in', u.raw_user_meta_data),
    'profile', jsonb_build_object(
      'handle', p.handle, 'name', p.display_name, 'city', ci.name, 'club', c.name, 'role', p.role,
      'is_18_or_older', p.is_adult, 'is_public', p.is_public, 'created_at', p.created_at
    ),
    'runs', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'run', w.title, 'club', cl.name, 'starts_at', s.starts_at, 'status', r.status, 'joined_at', r.created_at
      ) order by s.starts_at), '[]')
      from public.rsvps r
      join public.run_sessions s on s.id = r.session_id
      join public.weekly_runs w on w.id = s.weekly_run_id
      join public.clubs cl on cl.id = w.club_id
      where r.user_id = p.user_id
    ),
    'results', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'race', (v.card).race_name, 'race_date', (v.card).race_date, 'distance', (v.card).distance_label,
        'bib', (v.card).bib, 'name', (v.card).name, 'chip_seconds', (v.card).chip_seconds,
        'gun_seconds', (v.card).gun_seconds, 'claim', rc.status, 'claimed_at', rc.created_at
      ) order by rc.created_at), '[]')
      from public.result_claims rc
      left join private.result_cards v on v.id = rc.result_id
      where rc.user_id = p.user_id
    ),
    'reviews', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'race', ra.name, 'course', rv.course, 'water', rv.water, 'timing', rv.timing, 'medal', rv.medal,
        'value', rv.value, 'text', rv.body, 'status', rv.status, 'created_at', rv.created_at
      ) order by rv.created_at), '[]')
      from public.race_reviews rv
      join public.races ra on ra.id = rv.race_id
      where rv.user_id = p.user_id
    ),
    'clubs_you_lead', (
      select coalesce(jsonb_agg(cl.name order by cl.name), '[]')
      from public.club_leaders l
      join public.clubs cl on cl.id = l.club_id
      where l.user_id = p.user_id
    ),
    'club_claims', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'club', cl.name, 'message', cc.message, 'status', cc.status, 'created_at', cc.created_at
      ) order by cc.created_at), '[]')
      from public.club_claims cc
      join public.clubs cl on cl.id = cc.club_id
      where cc.user_id = p.user_id
    )
  )
  from public.profiles p
  join auth.users u on u.id = p.user_id
  left join public.cities ci on ci.id = p.city_id
  left join public.clubs c on c.id = p.club_id
  where p.user_id = auth.uid();
$$;

-- Race reviews ----------------------------------------------------------------------------------

-- Approved reviews only. The writer is named only when their profile is public.
create function public.list_race_reviews(p_race_id uuid)
returns table (
  id uuid,
  course smallint,
  water smallint,
  timing smallint,
  medal smallint,
  value smallint,
  body text,
  created_at timestamptz,
  reviewer_name text,
  reviewer_handle text
)
language sql
stable
security definer
set search_path = ''
as $$
  select rv.id, rv.course, rv.water, rv.timing, rv.medal, rv.value, rv.body, rv.created_at, p.display_name, p.handle
  from public.race_reviews rv
  left join public.profiles p on p.user_id = rv.user_id and p.is_public
  where rv.race_id = p_race_id and rv.status = 'approved'
  order by rv.created_at desc, rv.id
  limit 200;
$$;

-- Rule: show an average only when there are 5 or more reviews. Below that the averages stay empty.
create function public.get_race_review_summary(p_race_id uuid)
returns table (
  review_count integer,
  course numeric,
  water numeric,
  timing numeric,
  medal numeric,
  value numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*)::integer,
    case when count(*) >= 5 then round(avg(rv.course), 1) end,
    case when count(*) >= 5 then round(avg(rv.water), 1) end,
    case when count(*) >= 5 then round(avg(rv.timing), 1) end,
    case when count(*) >= 5 then round(avg(rv.medal), 1) end,
    case when count(*) >= 5 then round(avg(rv.value), 1) end
  from public.race_reviews rv
  where rv.race_id = p_race_id and rv.status = 'approved';
$$;
