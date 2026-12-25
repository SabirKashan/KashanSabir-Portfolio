-- A vision model reads the screenshot of a challenge run on the server of the app.
--
-- Anyone who is signed in can call log_challenge_run() by hand, so the database does not believe a caller
-- who says "the model was sure". The server signs what the model read, with a secret that only the server
-- and this database know. Without a row in reader_key, nobody is sure and a person checks every run.

create extension if not exists pgcrypto with schema extensions;

create table private.reader_key (
  id boolean primary key default true check (id),
  secret text not null check (length(secret) >= 32)
);

-- How many screenshots someone had read today. One row for each person, without a history.
create table private.picture_reads (
  user_id uuid primary key references public.profiles (user_id) on delete cascade,
  day date not null,
  count integer not null
);
create index picture_reads_day_idx on private.picture_reads (day);

alter table private.reader_key enable row level security;
alter table private.picture_reads enable row level security;
revoke all on private.reader_key, private.picture_reads from public, anon, authenticated;

-- Rule: each reading costs money, so one person gets 10 a day and all people together get 300 a day.
create function public.start_reading(p_challenge_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_today date := private.today();
begin
  if not exists (
    select 1 from public.challenge_members m join public.challenges c on c.id = m.challenge_id
    where m.challenge_id = p_challenge_id and m.user_id = auth.uid()
      and c.published and c.drawn_at is null and v_today between c.starts_on and c.ends_on + 3
  ) then
    return false;
  end if;
  -- One at a time, so that many requests at once cannot pass the limit.
  perform pg_advisory_xact_lock(hashtext('picture_reads'));
  if (select coalesce(sum(r.count), 0) from private.picture_reads r where r.day = v_today) >= 300 then
    return false;
  end if;
  insert into private.picture_reads as r (user_id, day, count) values (auth.uid(), v_today, 1)
  on conflict (user_id) do update
    set day = v_today, count = case when r.day = v_today then r.count + 1 else 1 end
    where r.day <> v_today or r.count < 10;
  return found;
end;
$$;

-- True when the server signed exactly this: this person, this challenge, these numbers, this picture.
create function private.is_signed_reading(
  p_challenge_id uuid, p_day date, p_km numeric, p_seconds integer, p_image bytea, p_proof text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p_proof = encode(extensions.hmac(
      concat_ws('|', auth.uid(), p_challenge_id, to_char(p_day, 'YYYY-MM-DD'), p_km::numeric(8, 2), p_seconds,
        encode(sha256(p_image), 'hex')),
      k.secret, 'sha256'), 'hex')
    from private.reader_key k
  ), false);
$$;

drop function public.log_challenge_run(uuid, date, numeric, integer, bytea);

create function public.log_challenge_run(
  p_challenge_id uuid, p_day date, p_km numeric, p_seconds integer, p_image bytea, p_proof text default null
)
returns text
language sql
volatile
security definer
set search_path = ''
as $$
  select private.save_challenge_run(p_challenge_id, p_day, p_km, p_seconds, p_image,
    private.is_signed_reading(p_challenge_id, p_day, p_km, p_seconds, p_image, p_proof));
$$;

revoke all on function
  private.is_signed_reading(uuid, date, numeric, integer, bytea, text),
  public.start_reading(uuid), public.log_challenge_run(uuid, date, numeric, integer, bytea, text)
from public, anon, authenticated;
grant execute on function
  public.start_reading(uuid), public.log_challenge_run(uuid, date, numeric, integer, bytea, text)
to authenticated;
