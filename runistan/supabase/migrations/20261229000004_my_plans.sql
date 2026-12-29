-- What the "Me" page and the club page need to be honest and useful.

-- Whether someone here can answer a request to join. It never says who the leader is.
create function public.club_has_leader(p_club_slug text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.club_leaders l
    join public.clubs c on c.id = l.club_id
    where c.slug = p_club_slug and c.status = 'approved'
  );
$$;
revoke all on function public.club_has_leader(text) from public;
grant execute on function public.club_has_leader(text) to anon, authenticated;

-- The coming runs that this person said yes to or asked to join. A cancelled one stays in the list,
-- also when the club stopped the weekly run, so nobody goes there for nothing.
create function public.list_my_runs()
returns setof public.run_card
language sql
stable
security definer
set search_path = ''
as $$
  select (v.card).*
  from public.rsvps r
  join private.run_cards v on v.id = r.session_id
  join public.clubs c on c.slug = v.club_slug
  where r.user_id = (select auth.uid())
    -- A run that has just begun is still here for someone who is on the way.
    and v.starts_at > now() - interval '2 hours'
    and (c.status = 'approved' or private.leads_club(c.id))
  order by v.starts_at, v.id
  limit 50;
$$;
revoke all on function public.list_my_runs() from public, anon;
grant execute on function public.list_my_runs() to authenticated;
