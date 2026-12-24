-- Tables, constraints and indexes.
--
-- Column names follow the data model in the brief. The few columns that are not in it are
-- marked "added", with the rule they are needed for.

create extension if not exists pg_trgm with schema extensions;

-- Internal helpers live here. The REST API only exposes "public", so nobody can call these directly.
create schema if not exists private;

-- True when a text holds an email address or a phone number, also with Urdu digits.
-- Rule: never show a phone number or email to other users. src/lib/contact-details.ts has the same test.
create function private.has_contact_details(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    bool_or(
      plain ~* '[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+'
      or plain ~ '(\+|\m00)[0-9]{1,3}[ .-]?[0-9]{2,4}[ .-]?[0-9]{3}[ .-]?[0-9]{3,5}'
      or plain ~ '\m0[0-9]{2,3}[ .-]?[0-9]{3}[ .-]?[0-9]{3,5}\M'
      or plain ~ '\m92[ .-]?3[0-9]{2}[ .-]?[0-9]{3}[ .-]?[0-9]{4}\M'
    ),
    false
  )
  from translate(p_text, '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩', '01234567890123456789') as plain;
$$;

-- Today's date in Pakistan. Times are stored in UTC.
create function private.today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Karachi')::date;
$$;

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  name_ur text not null,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180)
);

create table public.clubs (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 80),
  city_id uuid not null references public.cities (id),
  about text check (char_length(about) <= 1000),
  website text check (website ~* '^https?://'),
  instagram text check (instagram ~* '^https?://'),
  strava_club text check (strava_club ~* '^https?://'),
  verified boolean not null default false,
  women_only boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null constraint profiles_handle_taken unique,
  display_name text,
  city_id uuid references public.cities (id),
  club_id uuid references public.clubs (id) on delete set null,
  role text not null default 'runner' check (role in ('runner', 'club_leader', 'admin')),
  -- The answer to "Are you 18 or older?". Empty until the person answers. Nothing else is stored.
  is_adult boolean,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_handle_format
    check (handle ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(handle) between 3 and 30),
  constraint profiles_name_length check (char_length(display_name) between 1 and 60),
  constraint profiles_name_no_contact check (not private.has_contact_details(display_name)),
  -- Rule: people under 18 cannot have a public profile. No answer counts as "no".
  constraint profiles_public_needs_adult check (not is_public or is_adult is true)
);
create index profiles_club_id_idx on public.profiles (club_id);

create table public.club_leaders (
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  primary key (club_id, user_id)
);
create index club_leaders_user_id_idx on public.club_leaders (user_id);

create table public.club_claims (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  message text not null check (char_length(message) between 1 and 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);
create unique index club_claims_one_pending_idx on public.club_claims (club_id, user_id) where status = 'pending';
create index club_claims_user_id_idx on public.club_claims (user_id);

create table public.weekly_runs (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  weekday smallint not null check (weekday between 1 and 7), -- 1 is Monday, 7 is Sunday
  start_time time not null,                                  -- local time in Pakistan
  time_is_approximate boolean not null default false,
  area text not null check (char_length(area) between 1 and 80),
  meeting_point text not null check (char_length(meeting_point) between 1 and 160),
  map_url text check (map_url ~* '^https?://'),
  distance_km numeric(5, 2) check (distance_km > 0),
  pace_min smallint check (pace_min between 120 and 1800),   -- seconds per km, the faster end
  pace_max smallint check (pace_max between 120 and 1800),   -- seconds per km, the slower end
  level text check (level in ('all', 'beginner', 'intermediate', 'advanced')), -- empty: the club has not said
  run_type text not null check (run_type in ('road', 'trail', 'track', 'hike', 'mixed')),
  women_only boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (club_id, title, weekday),
  check (pace_min is null or pace_max is null or pace_min <= pace_max)
);

create table public.run_sessions (
  id uuid primary key default gen_random_uuid(),
  weekly_run_id uuid not null references public.weekly_runs (id) on delete cascade,
  -- Added: the Monday of the week this session belongs to. A weekly run has one session a week,
  -- so a second one is never made, even after a leader moves the day or the start time.
  week_start date not null check (extract(isodow from week_start) = 1),
  starts_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled', 'cancelled')),
  note text check (char_length(note) <= 300),
  -- Added: only filled in when this one date meets somewhere else.
  area text check (char_length(area) between 1 and 80),
  meeting_point text check (char_length(meeting_point) between 1 and 160),
  map_url text check (map_url ~* '^https?://'),
  -- Added: true once someone changes this one date. A change to the weekly run then leaves it alone.
  edited boolean not null default false,
  constraint run_sessions_note_no_contact check (not private.has_contact_details(note)),
  unique (weekly_run_id, week_start)
);
create index run_sessions_starts_at_idx on public.run_sessions (starts_at);

create table public.rsvps (
  session_id uuid not null references public.run_sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  -- A trigger always decides this for a new row. The default is only the careful choice.
  status text not null default 'waiting_for_approval'
    check (status in ('coming', 'waiting_for_approval', 'approved', 'declined')),
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);
create index rsvps_user_id_idx on public.rsvps (user_id);

create table public.races (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  organiser text not null check (char_length(organiser) between 1 and 120),
  city_id uuid not null references public.cities (id),
  -- When date_confirmed is false only the month is known, and this is the first day of that month.
  race_date date not null,
  date_confirmed boolean not null default true,
  venue text check (char_length(venue) between 1 and 160), -- empty: to be announced
  signup_url text check (signup_url ~* '^https?://'),
  source_url text check (source_url ~* '^https?://'),
  last_checked_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (date_confirmed or extract(day from race_date) = 1)
);
create index races_race_date_idx on public.races (race_date);

create table public.race_distances (
  id uuid primary key default gen_random_uuid(),
  race_id uuid not null references public.races (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  km numeric(7, 4) check (km > 0),                     -- empty for a relay, a triathlon and so on
  fee_min_pkr integer check (fee_min_pkr >= 0),        -- empty: fee not announced
  fee_max_pkr integer check (fee_max_pkr >= 0),        -- empty while fee_min_pkr is set: "from"
  note text check (char_length(note) <= 160),
  -- Added: needed for the rule "do not import results from kids' races".
  is_kids boolean not null default false,
  unique (race_id, label),
  unique (id, race_id),
  check (fee_max_pkr is null or (fee_min_pkr is not null and fee_min_pkr <= fee_max_pkr))
);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  -- No cascade here on purpose: a race or a distance that has results cannot be deleted by mistake.
  race_id uuid not null references public.races (id),
  race_distance_id uuid not null,
  bib text not null check (char_length(bib) between 1 and 20),
  name text not null check (char_length(name) between 1 and 120),
  gender text check (gender in ('M', 'F')),
  chip_seconds integer check (chip_seconds > 0),
  gun_seconds integer check (gun_seconds > 0),
  overall_rank integer check (overall_rank > 0),
  gender_rank integer check (gender_rank > 0),
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  -- The distance must belong to the same race.
  foreign key (race_distance_id, race_id) references public.race_distances (id, race_id),
  unique (race_distance_id, bib),
  constraint results_name_no_contact check (not private.has_contact_details(name)),
  check (chip_seconds is not null or gun_seconds is not null)
);
create index results_race_id_idx on public.results (race_id, race_distance_id, overall_rank);
create index results_name_idx on public.results using gin (name extensions.gin_trgm_ops);
create index results_bib_idx on public.results (lower(bib));

create table public.result_claims (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.results (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (result_id, user_id)
);
-- Rule: one result can belong to one runner only, and two runners cannot claim the same result.
create unique index result_claims_one_runner_idx on public.result_claims (result_id)
  where status in ('pending', 'approved');
create index result_claims_user_id_idx on public.result_claims (user_id);

create table public.hide_requests (
  id uuid primary key default gen_random_uuid(),
  result_id uuid not null references public.results (id) on delete cascade,
  reason text check (char_length(reason) <= 500),
  contact_email text check (char_length(contact_email) <= 254 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  status text not null default 'pending' check (status in ('pending', 'done', 'rejected')),
  created_at timestamptz not null default now()
);
create index hide_requests_result_id_idx on public.hide_requests (result_id);

create table public.race_reviews (
  id uuid primary key default gen_random_uuid(),
  race_id uuid not null references public.races (id) on delete cascade,
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  course smallint not null check (course between 1 and 5),
  water smallint not null check (water between 1 and 5),
  timing smallint not null check (timing between 1 and 5),
  medal smallint not null check (medal between 1 and 5),
  value smallint not null check (value between 1 and 5),
  body text check (char_length(body) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  constraint race_reviews_body_no_contact check (not private.has_contact_details(body)),
  unique (race_id, user_id)
);
create index race_reviews_user_id_idx on public.race_reviews (user_id);
