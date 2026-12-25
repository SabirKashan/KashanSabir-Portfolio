-- Brand challenges: people log runs with a screenshot, a person checks them, and the draw can be checked.

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 80),
  brand text not null check (char_length(brand) between 1 and 60),
  colour text not null default '#0b1f4b' check (colour ~ '^#[0-9a-f]{6}$'),
  city_id uuid references public.cities (id), -- empty: all of Pakistan
  starts_on date not null,
  ends_on date not null,
  goal_type text not null check (goal_type in ('total_km', 'active_days', 'longest_run')),
  goal_value numeric(7, 2) not null check (goal_value > 0),
  rules text check (char_length(rules) <= 2000),
  prizes text check (char_length(prizes) <= 1000),
  prize_count integer not null default 0 check (prize_count between 0 and 100),
  published boolean not null default false,
  -- The fingerprint of the secret seed of the lucky draw. It is public from the first day, so the seed
  -- cannot be swapped later. The seed itself appears after the draw.
  seed_hash text,
  seed text,
  drawn_at timestamptz,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create table private.challenge_seeds (
  challenge_id uuid primary key references public.challenges (id) on delete cascade,
  seed text not null
);

create table public.challenge_logos (
  challenge_id uuid primary key references public.challenges (id) on delete cascade,
  image bytea not null check (octet_length(image) <= 300000)
);

-- The page for the brand has an address that nobody can guess.
create table public.challenge_reports (
  challenge_id uuid primary key references public.challenges (id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);

create table public.challenge_members (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  -- The lucky draw uses this number and no name.
  ticket text not null default upper(left(replace(gen_random_uuid()::text, '-', ''), 10)),
  created_at timestamptz not null default now(),
  primary key (challenge_id, user_id),
  unique (challenge_id, ticket)
);
create index challenge_members_user_id_idx on public.challenge_members (user_id);

create table public.challenge_runs (
  id uuid primary key default gen_random_uuid(),
  challenge_id uuid not null,
  user_id uuid not null,
  run_day date not null,
  km numeric(6, 2) not null check (km > 0 and km <= 300),
  seconds integer not null check (seconds > 0 and seconds <= 259200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reasons text[] not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (challenge_id, user_id) references public.challenge_members (challenge_id, user_id) on delete cascade
);
create index challenge_runs_member_idx on public.challenge_runs (challenge_id, user_id);

create table public.challenge_screenshots (
  run_id uuid primary key references public.challenge_runs (id) on delete cascade,
  image bytea not null check (octet_length(image) <= 1500000)
);

-- The fingerprint of every screenshot ever sent. It stays when a run or an account is deleted, and it
-- says nothing about the person or the picture.
create table private.used_images (
  image_hash text primary key
);

create table public.challenge_winners (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  place integer not null,
  ticket text not null,
  user_id uuid references public.profiles (user_id) on delete set null,
  primary key (challenge_id, place)
);
create index challenge_winners_user_id_idx on public.challenge_winners (user_id);

-- Every ticket that was in the draw, so anyone can work it out again, also after an account is deleted.
create table public.challenge_tickets (
  challenge_id uuid not null references public.challenges (id) on delete cascade,
  ticket text not null,
  primary key (challenge_id, ticket)
);

create function private.add_challenge_secrets()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_seed text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  insert into private.challenge_seeds (challenge_id, seed) values (new.id, v_seed);
  insert into public.challenge_reports (challenge_id) values (new.id);
  update public.challenges set seed_hash = encode(sha256(convert_to(v_seed, 'UTF8')), 'hex') where id = new.id;
  return null;
end;
$$;

create trigger add_challenge_secrets
after insert on public.challenges
for each row execute function private.add_challenge_secrets();

create function private.is_published(p_challenge_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.challenges where id = p_challenge_id and published);
$$;

create function private.can_join_challenge(p_challenge_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.challenges where id = p_challenge_id and published and ends_on >= private.today());
$$;

-- Logging a run ---------------------------------------------------------------------------------

-- Rule: a run goes to manual review when its date is outside the challenge, the same image was used
-- before, the pace is faster than 3:00 for each km over 5 km or more, or the reader is not sure.
create function private.review_reasons(
  p_challenge_id uuid, p_day date, p_km numeric, p_seconds integer, p_image_hash text, p_sure boolean
)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when p_day not between c.starts_on and c.ends_on then 'outside_dates' end,
    case when exists (select 1 from private.used_images u where u.image_hash = p_image_hash) then 'same_image' end,
    case when p_km >= 5 and p_seconds / p_km < 180 then 'too_fast' end,
    case when p_sure is not true then 'not_sure' end
  ], null)
  from public.challenges c where c.id = p_challenge_id;
$$;

-- Rule: screenshots are deleted 30 days after the challenge ends.
create function private.delete_old_screenshots()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.challenge_screenshots s
  using public.challenge_runs r, public.challenges c
  where r.id = s.run_id and c.id = r.challenge_id and c.ends_on + 30 < private.today();
$$;

create function private.save_challenge_run(
  p_challenge_id uuid, p_day date, p_km numeric, p_seconds integer, p_image bytea, p_sure boolean
)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_hash text := encode(sha256(p_image), 'hex');
  v_reasons text[];
  v_status text;
  v_id uuid;
begin
  perform private.delete_old_screenshots();
  perform 1 from public.challenge_members
  where challenge_id = p_challenge_id and user_id = auth.uid() for update;
  if not found then
    raise exception 'not_in_challenge';
  end if;
  -- Three extra days for a run on the last evening.
  if not exists (
    select 1 from public.challenges c
    where c.id = p_challenge_id and c.published and c.drawn_at is null
      and private.today() between c.starts_on and c.ends_on + 3
  ) then
    raise exception 'challenge_is_closed';
  end if;
  if p_day > private.today() then
    raise exception 'run_in_future';
  end if;
  if (
    select count(*) from public.challenge_runs
    where user_id = auth.uid() and created_at > now() - interval '1 day'
  ) >= 6 then
    raise exception 'too_many_runs';
  end if;

  v_reasons := private.review_reasons(p_challenge_id, p_day, p_km, p_seconds, v_hash, p_sure);
  v_status := case when cardinality(v_reasons) = 0 then 'approved' else 'pending' end;
  insert into public.challenge_runs (challenge_id, user_id, run_day, km, seconds, status, reasons)
  values (p_challenge_id, auth.uid(), p_day, p_km, p_seconds, v_status, v_reasons)
  returning id into v_id;
  insert into public.challenge_screenshots (run_id, image) values (v_id, p_image);
  insert into private.used_images (image_hash) values (v_hash) on conflict do nothing;
  return v_status;
end;
$$;

-- No vision model reads the screenshot yet, so nobody is sure and a person checks every run. Never take
-- "sure" from the caller here: anyone who is signed in can call this function by hand.
create function public.log_challenge_run(
  p_challenge_id uuid, p_day date, p_km numeric, p_seconds integer, p_image bytea
)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select private.save_challenge_run(p_challenge_id, p_day, p_km, p_seconds, p_image, false);
$$;

create function public.decide_challenge_run(p_run_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'admin_only' using errcode = 'insufficient_privilege';
  end if;
  if exists (
    select 1 from public.challenge_runs r join public.challenges c on c.id = r.challenge_id
    where r.id = p_run_id and c.drawn_at is not null
  ) then
    raise exception 'challenge_is_closed';
  end if;
  update public.challenge_runs set status = case when p_approve then 'approved' else 'rejected' end where id = p_run_id;
end;
$$;

-- Scores, leaderboard and report ----------------------------------------------------------------

create view private.challenge_scores as
select t.*, t.score >= t.goal_value as reached
from (
  select m.challenge_id, m.user_id, m.ticket, c.goal_value,
    coalesce(sum(r.km), 0) as km,
    count(r.id) as runs,
    case c.goal_type
      when 'total_km' then coalesce(sum(r.km), 0)
      when 'active_days' then count(distinct r.run_day)
      else coalesce(max(r.km), 0)
    end as score
  from public.challenge_members m
  join public.challenges c on c.id = m.challenge_id
  left join public.challenge_runs r
    on r.challenge_id = m.challenge_id and r.user_id = m.user_id and r.status = 'approved'
  group by m.challenge_id, m.user_id, m.ticket, c.goal_value, c.goal_type
) t;

-- The first 100, and you. Only a runner with a public page is named.
create function public.list_leaderboard(p_challenge_id uuid)
returns table (place integer, display_name text, handle text, score numeric, reached boolean, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select rank() over (order by s.score desc)::integer as place,
      case when p.is_public or p.user_id = auth.uid() then p.display_name end,
      case when p.is_public then p.handle end,
      s.score, s.reached, coalesce(p.user_id = auth.uid(), false) as is_me
    from private.challenge_scores s
    join public.profiles p on p.user_id = s.user_id
    where s.challenge_id = p_challenge_id and s.runs > 0 and private.is_published(p_challenge_id)
  ) ranked
  where ranked.place <= 100 or ranked.is_me
  order by ranked.place, ranked.is_me desc
  limit 200;
$$;

create function public.get_my_challenge_score(p_challenge_id uuid)
returns table (score numeric, reached boolean, ticket text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.score, s.reached, s.ticket from private.challenge_scores s
  where s.challenge_id = p_challenge_id and s.user_id = auth.uid();
$$;

create function public.count_challenge_members(p_challenge_id uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.challenge_members
  where challenge_id = p_challenge_id and private.is_published(p_challenge_id);
$$;

-- Rule: the brand sees numbers only. No names, phones or emails.
create function public.get_challenge_report(p_token uuid)
returns table (
  name text, brand text, starts_on date, ends_on date,
  people_joined integer, people_active integer, total_km numeric, finishers integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, c.brand, c.starts_on, c.ends_on,
    count(s.user_id)::integer,
    (count(s.user_id) filter (where s.runs > 0))::integer,
    coalesce(sum(s.km), 0),
    (count(s.user_id) filter (where s.reached))::integer
  from public.challenge_reports t
  join public.challenges c on c.id = t.challenge_id
  left join private.challenge_scores s on s.challenge_id = c.id
  where t.token = p_token
  group by c.id;
$$;

-- The lucky draw --------------------------------------------------------------------------------

-- Rule: the draw uses a saved random seed, so anyone can check it. Every finisher has a ticket. The
-- winners are the tickets with the lowest sha256(seed || ':' || ticket). src/lib/draw.ts does the same.
create function public.run_lucky_draw(p_challenge_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.challenges;
  v_seed text;
  v_count integer;
begin
  if not private.is_admin() then
    raise exception 'admin_only' using errcode = 'insufficient_privilege';
  end if;
  select * into c from public.challenges where id = p_challenge_id for update;
  if c.drawn_at is not null then
    raise exception 'already_drawn';
  end if;
  if c.id is null or c.prize_count = 0 or private.today() <= c.ends_on + 3 then
    raise exception 'draw_too_early';
  end if;
  if exists (select 1 from public.challenge_runs where challenge_id = p_challenge_id and status = 'pending') then
    raise exception 'runs_are_waiting';
  end if;

  insert into public.challenge_tickets (challenge_id, ticket)
  select challenge_id, ticket from private.challenge_scores where challenge_id = p_challenge_id and reached;
  if not found then
    raise exception 'nobody_finished';
  end if;

  select seed into v_seed from private.challenge_seeds where challenge_id = p_challenge_id;
  insert into public.challenge_winners (challenge_id, place, ticket, user_id)
  select p_challenge_id, o.place, o.ticket, o.user_id
  from (
    select row_number() over (
      order by encode(sha256(convert_to(v_seed || ':' || s.ticket, 'UTF8')), 'hex') collate "C"
    ) as place, s.ticket, s.user_id
    from private.challenge_scores s where s.challenge_id = p_challenge_id and s.reached
  ) o
  where o.place <= c.prize_count;
  get diagnostics v_count = row_count;
  update public.challenges set seed = v_seed, drawn_at = now() where id = p_challenge_id;
  return v_count;
end;
$$;

-- Company league --------------------------------------------------------------------------------

create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 80),
  open boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.season_races (
  season_id uuid not null references public.seasons (id) on delete cascade,
  race_id uuid not null references public.races (id) on delete cascade,
  primary key (season_id, race_id)
);
create index season_races_race_id_idx on public.season_races (race_id);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  company text not null check (char_length(company) between 1 and 60),
  name text not null check (char_length(name) between 1 and 60),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint teams_no_contact check (not private.has_contact_details(company) and not private.has_contact_details(name)),
  constraint teams_name_taken unique (season_id, company, name),
  unique (id, season_id)
);
create table public.team_members (
  team_id uuid not null,
  season_id uuid not null,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id),
  foreign key (team_id, season_id) references public.teams (id, season_id) on delete cascade,
  -- One person runs for one team in a season.
  constraint team_members_one_team unique (season_id, user_id)
);
create index team_members_user_id_idx on public.team_members (user_id);
create table private.team_codes (
  team_id uuid primary key references public.teams (id) on delete cascade,
  code text not null unique default left(replace(gen_random_uuid()::text, '-', ''), 16)
);

create function public.create_team(p_season_id uuid, p_company text, p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  if not exists (select 1 from public.seasons where id = p_season_id and open) then
    raise exception 'season_is_closed';
  end if;
  insert into public.teams (season_id, company, name) values (p_season_id, p_company, p_name) returning id into v_id;
  insert into private.team_codes (team_id) values (v_id);
  insert into public.team_members (team_id, season_id, user_id) values (v_id, p_season_id, auth.uid());
  return v_id;
end;
$$;

-- Rule: a team has 4 people.
create function public.join_team(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.teams;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  select x.* into t from public.teams x join private.team_codes k on k.team_id = x.id
  where k.code = p_code and x.status <> 'rejected' for update of x;
  if t.id is null or not exists (select 1 from public.seasons where id = t.season_id and open) then
    raise exception 'season_is_closed';
  end if;
  if (select count(*) from public.team_members where team_id = t.id) >= 4 then
    raise exception 'team_is_full';
  end if;
  insert into public.team_members (team_id, season_id, user_id) values (t.id, t.season_id, auth.uid());
end;
$$;

create function public.get_team_invite(p_code text)
returns table (company text, name text, season_name text, season_slug text, people integer)
language sql
stable
security definer
set search_path = ''
as $$
  select t.company, t.name, s.name, s.slug, (select count(*)::integer from public.team_members m where m.team_id = t.id)
  from private.team_codes k
  join public.teams t on t.id = k.team_id
  join public.seasons s on s.id = t.season_id
  where k.code = p_code and t.status <> 'rejected';
$$;

-- Your own team, with the names of your team mates and the code to invite them.
create function public.list_my_team(p_season_id uuid)
returns table (company text, name text, status text, code text, member_name text, is_me boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select t.company, t.name, t.status, k.code, p.display_name, p.user_id = auth.uid()
  from public.team_members mine
  join public.teams t on t.id = mine.team_id
  join private.team_codes k on k.team_id = t.id
  join public.team_members m on m.team_id = t.id
  join public.profiles p on p.user_id = m.user_id
  where mine.season_id = p_season_id and mine.user_id = auth.uid()
  order by m.created_at, m.user_id;
$$;

-- Rule: points come from official results in the season's races. Every finished race gives 10 points,
-- and 1 point for each full km. One result for each runner in each race: the longest distance counts.
create function public.list_league(p_season_id uuid)
returns table (place integer, company text, name text, people integer, finishes integer, points integer)
language sql
stable
security definer
set search_path = ''
as $$
  with best as (
    select distinct on (m.team_id, m.user_id, r.race_id) m.team_id, 10 + coalesce(floor(d.km), 0)::integer as points
    from public.team_members m
    join public.season_races sr on sr.season_id = m.season_id
    join public.results r on r.race_id = sr.race_id and not r.hidden
    join public.result_claims rc on rc.result_id = r.id and rc.user_id = m.user_id and rc.status = 'approved'
    join public.race_distances d on d.id = r.race_distance_id
    where m.season_id = p_season_id
    order by m.team_id, m.user_id, r.race_id, d.km desc nulls last
  )
  select rank() over (order by coalesce(sum(b.points), 0) desc)::integer, t.company, t.name,
    (select count(*)::integer from public.team_members m where m.team_id = t.id),
    count(b.points)::integer, coalesce(sum(b.points), 0)::integer
  from public.teams t left join best b on b.team_id = t.id
  where t.season_id = p_season_id and t.status = 'approved'
  group by t.id
  order by 1, t.company, t.name;
$$;

-- "Download my data" also holds everything that is new --------------------------------------------

alter function public.get_my_data() rename to my_first_data;
alter function public.my_first_data() set schema private;

create function public.get_my_data()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.my_first_data() || jsonb_build_object(
    'club_memberships', (
      select coalesce(jsonb_agg(jsonb_build_object('club', c.name, 'status', m.status, 'since', m.created_at)), '[]')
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
    )
  );
$$;

-- Who can do what -------------------------------------------------------------------------------

alter table public.challenges enable row level security;
alter table public.challenge_logos enable row level security;
alter table public.challenge_reports enable row level security;
alter table public.challenge_members enable row level security;
alter table public.challenge_runs enable row level security;
alter table public.challenge_screenshots enable row level security;
alter table public.challenge_winners enable row level security;
alter table public.challenge_tickets enable row level security;
alter table public.seasons enable row level security;
alter table public.season_races enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;

revoke all on function private.my_first_data() from public, anon, authenticated;
grant execute on function private.is_published(uuid), private.can_join_challenge(uuid) to anon, authenticated;
grant execute on function
  public.list_leaderboard(uuid), public.count_challenge_members(uuid), public.get_challenge_report(uuid),
  public.list_league(uuid), public.get_team_invite(text)
to anon, authenticated;
grant execute on function
  public.log_challenge_run(uuid, date, numeric, integer, bytea), public.decide_challenge_run(uuid, boolean),
  public.get_my_challenge_score(uuid), public.run_lucky_draw(uuid), public.create_team(uuid, text, text),
  public.join_team(text), public.list_my_team(uuid), public.get_my_data()
to authenticated;

grant select on public.challenges, public.challenge_logos, public.challenge_tickets, public.seasons, public.season_races
  to anon, authenticated;
grant select (challenge_id, place, ticket) on public.challenge_winners to anon, authenticated;
create policy "Everyone reads published challenges" on public.challenges for select to anon, authenticated
  using (published or (select private.is_admin()));
create policy "Everyone reads logos" on public.challenge_logos for select to anon, authenticated
  using (private.is_published(challenge_id) or (select private.is_admin()));
create policy "Everyone checks the draw" on public.challenge_tickets for select to anon, authenticated
  using (private.is_published(challenge_id));
create policy "Everyone reads the winners" on public.challenge_winners for select to anon, authenticated
  using (private.is_published(challenge_id));
create policy "Everyone reads seasons" on public.seasons for select to anon, authenticated using (true);
create policy "Everyone reads the races of a season" on public.season_races for select to anon, authenticated using (true);

grant insert (slug, name, brand, colour, city_id, starts_on, ends_on, goal_type, goal_value, rules, prizes, prize_count, published),
  update (slug, name, brand, colour, city_id, starts_on, ends_on, goal_type, goal_value, rules, prizes, prize_count, published)
  on public.challenges to authenticated;
create policy "Admin adds challenges" on public.challenges for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin edits challenges" on public.challenges for update to authenticated
  using ((select private.is_admin()) and drawn_at is null) with check ((select private.is_admin()));
grant insert, update on public.challenge_logos to authenticated;
create policy "Admin adds logos" on public.challenge_logos for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin changes logos" on public.challenge_logos for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
grant select on public.challenge_reports to authenticated;
create policy "Admin reads the report address" on public.challenge_reports for select to authenticated
  using ((select private.is_admin()));

grant select, delete on public.challenge_members to authenticated;
grant insert (challenge_id, user_id) on public.challenge_members to authenticated;
create policy "See your own challenges" on public.challenge_members for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Join a challenge" on public.challenge_members for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_join_challenge(challenge_id));
create policy "Leave a challenge" on public.challenge_members for delete to authenticated
  using (user_id = (select auth.uid()));

grant select, delete on public.challenge_runs to authenticated;
create policy "See your own challenge runs" on public.challenge_runs for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Take back a run that waits" on public.challenge_runs for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'pending');
grant select on public.challenge_screenshots to authenticated;
create policy "See your own screenshots" on public.challenge_screenshots for select to authenticated
  using (exists (select 1 from public.challenge_runs r where r.id = run_id));

grant insert (slug, name, open), update (slug, name, open) on public.seasons to authenticated;
grant insert, delete on public.season_races to authenticated;
create policy "Admin adds seasons" on public.seasons for insert to authenticated with check ((select private.is_admin()));
create policy "Admin edits seasons" on public.seasons for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admin adds races to a season" on public.season_races for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin takes races out" on public.season_races for delete to authenticated
  using ((select private.is_admin()));

grant select on public.teams to authenticated;
grant update (status) on public.teams to authenticated;
create policy "Admin reads teams" on public.teams for select to authenticated using ((select private.is_admin()));
create policy "Admin decides on teams" on public.teams for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
grant select, delete on public.team_members to authenticated;
create policy "See your own place" on public.team_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Leave a team" on public.team_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- Clears old screenshots every night, also when nobody visits. The test database has no pg_cron.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('delete-old-screenshots', '15 21 * * *', 'select private.delete_old_screenshots()');
  end if;
end;
$$;
