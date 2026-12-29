-- What a runner tells the leaders of a club when they ask to join.

alter table public.club_members
  add column level text check (level in ('beginner', 'intermediate', 'advanced')),
  add column message text check (char_length(message) between 1 and 300),
  -- True when the form said that the leaders see the city. Older requests never said so.
  add column show_city boolean not null default false,
  add constraint club_members_no_contact check (not private.has_contact_details(message));

grant insert (level, message, show_city) on public.club_members to authenticated;

-- The city stays hidden for people under 18.
drop function public.list_club_members(uuid);
create function public.list_club_members(p_club_id uuid)
returns table (
  user_id uuid, display_name text, handle text, status text, is_leader boolean, is_me boolean,
  came_count integer, created_at timestamptz, level text, message text, city_slug text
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
    m.created_at, m.level, m.message,
    (select c.slug from public.cities c where c.id = p.city_id and p.is_adult and (m.show_city or p.is_public))
  from public.club_members m
  join public.profiles p on p.user_id = m.user_id
  where m.club_id = p_club_id and private.leads_club(p_club_id)
  order by m.status = 'pending' desc, private.is_leader(m.club_id, m.user_id) desc, p.display_name, m.user_id
  limit 1000;
$$;
revoke all on function public.list_club_members(uuid) from public, anon;
grant execute on function public.list_club_members(uuid) to authenticated;

-- "Download my data" has the answers too.
create or replace function public.get_my_data()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.my_first_data() || jsonb_build_object(
    'club_memberships', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'club', c.name, 'status', m.status, 'since', m.created_at,
        'level', m.level, 'message', m.message, 'leaders_see_your_city', m.show_city
      )), '[]')
      from public.club_members m join public.clubs c on c.id = m.club_id where m.user_id = auth.uid()
    ),
    'runs_you_came_to', (
      select coalesce(jsonb_agg(jsonb_build_object('run', w.title, 'starts_at', s.starts_at) order by s.starts_at), '[]')
      from public.attendances a
      join public.run_sessions s on s.id = a.session_id
      join public.weekly_runs w on w.id = s.weekly_run_id
      where a.user_id = auth.uid()
    ),
    'challenges', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'challenge', c.name, 'ticket', m.ticket, 'joined_at', m.created_at,
        'runs', (
          select coalesce(jsonb_agg(jsonb_build_object(
            'day', r.run_day, 'km', r.km, 'seconds', r.seconds, 'status', r.status,
            'screenshot_stored', exists (select 1 from public.challenge_screenshots x where x.run_id = r.id)
          ) order by r.run_day), '[]')
          from public.challenge_runs r where r.challenge_id = m.challenge_id and r.user_id = m.user_id
        )
      )), '[]')
      from public.challenge_members m join public.challenges c on c.id = m.challenge_id where m.user_id = auth.uid()
    ),
    'league_teams', (
      select coalesce(jsonb_agg(jsonb_build_object('company', t.company, 'team', t.name)), '[]')
      from public.team_members m join public.teams t on t.id = m.team_id where m.user_id = auth.uid()
    ),
    'races_you_told_us_about', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'race', s.name, 'date', s.race_date, 'link', s.link, 'about', s.about, 'status', s.status, 'sent_at', s.created_at
      ) order by s.created_at), '[]')
      from public.race_suggestions s where s.user_id = auth.uid()
    )
  );
$$;
