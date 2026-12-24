-- Who can read and change what.
--
-- Supabase gives the anon and authenticated roles every right on new tables in "public". This file
-- takes all of that away, turns on row level security for every table, and gives back only what the
-- app uses. The app itself always acts as the visitor, never with a secret key.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

-- The same for anything a later migration adds.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

alter table public.cities enable row level security;
alter table public.clubs enable row level security;
alter table public.profiles enable row level security;
alter table public.club_leaders enable row level security;
alter table public.club_claims enable row level security;
alter table public.weekly_runs enable row level security;
alter table public.run_sessions enable row level security;
alter table public.rsvps enable row level security;
alter table public.races enable row level security;
alter table public.race_distances enable row level security;
alter table public.results enable row level security;
alter table public.result_claims enable row level security;
alter table public.hide_requests enable row level security;
alter table public.race_reviews enable row level security;

-- Functions -------------------------------------------------------------------------------------

grant execute on function
  public.list_runs(timestamptz, timestamptz, text),
  public.get_run(uuid),
  public.search_results(text, integer, integer),
  public.list_race_results(uuid, uuid, integer, integer),
  public.get_result(uuid),
  public.list_loaded_results(),
  public.get_profile(text),
  public.list_profile_results(text),
  public.list_race_reviews(uuid),
  public.get_race_review_summary(uuid)
to anon, authenticated;

grant execute on function
  public.list_people_coming(uuid),
  public.list_run_requests(uuid),
  public.can_review_race(uuid),
  public.decide_review(uuid, boolean),
  public.get_my_data(),
  public.save_race(uuid, jsonb, jsonb),
  public.delete_my_account()
to authenticated;

-- Used inside policies and checks. The "private" schema itself stays closed, so nobody can call them.
grant execute on function
  private.has_contact_details(text),
  private.is_admin(),
  private.can_manage_run(uuid),
  private.can_manage_session(uuid),
  private.is_women_only_session(uuid),
  private.can_claim_result(uuid),
  private.can_ask_to_hide(uuid)
to anon, authenticated;

-- Open to everyone: cities, clubs, races and distances. Only an admin changes them --------------

grant select on public.cities, public.clubs, public.races, public.race_distances to anon, authenticated;
grant insert, update on public.clubs, public.races, public.race_distances to authenticated;
grant delete on public.races, public.race_distances to authenticated;

create policy "Everyone reads cities" on public.cities for select to anon, authenticated using (true);
create policy "Everyone reads clubs" on public.clubs for select to anon, authenticated using (true);
create policy "Everyone reads races" on public.races for select to anon, authenticated using (true);
create policy "Everyone reads distances" on public.race_distances for select to anon, authenticated using (true);

create policy "Admin adds clubs" on public.clubs for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin edits clubs" on public.clubs for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Admin adds races" on public.races for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin edits races" on public.races for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admin deletes races" on public.races for delete to authenticated
  using ((select private.is_admin()));

create policy "Admin adds distances" on public.race_distances for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin edits distances" on public.race_distances for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admin deletes distances" on public.race_distances for delete to authenticated
  using ((select private.is_admin()));

-- Profiles: your own row only. "role" is not in the list of columns, so nobody can promote themselves

grant select on public.profiles to authenticated;
grant update (handle, display_name, city_id, club_id, is_adult, is_public) on public.profiles to authenticated;

create policy "Read your own profile" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Change your own profile" on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Club leaders and club claims ------------------------------------------------------------------

grant select on public.club_leaders to authenticated;

create policy "See which clubs you lead" on public.club_leaders for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

grant select, delete on public.club_claims to authenticated;
grant insert (club_id, user_id, message) on public.club_claims to authenticated;
grant update (status) on public.club_claims to authenticated;

create policy "Read your own club claims" on public.club_claims for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Claim a club for yourself" on public.club_claims for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending');
create policy "Take back your open club claim" on public.club_claims for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'pending');
create policy "Admin decides on club claims" on public.club_claims for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Weekly runs and dates. The tables hold the exact meeting point, so only the leaders of the club and
-- the admin read them. Everyone else uses list_runs() and get_run() -----------------------------

grant select, insert, update on public.weekly_runs to authenticated;

create policy "Leaders and admin read weekly runs" on public.weekly_runs for select to authenticated
  using (private.can_manage_run(id) or (select private.is_admin()));
create policy "Admin adds weekly runs" on public.weekly_runs for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin edits weekly runs" on public.weekly_runs for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select on public.run_sessions to authenticated;
grant update (starts_at, status, note, area, meeting_point, map_url) on public.run_sessions to authenticated;

create policy "Leaders and admin read dates" on public.run_sessions for select to authenticated
  using (private.can_manage_run(weekly_run_id));
create policy "Leaders and admin edit one date" on public.run_sessions for update to authenticated
  using (private.can_manage_run(weekly_run_id)) with check (private.can_manage_run(weekly_run_id));

-- "I'm coming" ----------------------------------------------------------------------------------

grant select, delete on public.rsvps to authenticated;
grant insert (session_id, user_id) on public.rsvps to authenticated;
grant update (status) on public.rsvps to authenticated;

create policy "Read your own answers" on public.rsvps for select to authenticated
  using (user_id = (select auth.uid()) or private.can_manage_session(session_id));
create policy "Join a run yourself" on public.rsvps for insert to authenticated
  with check (user_id = (select auth.uid()));
-- A declined request stays, so a runner cannot remove it and ask again and again.
create policy "Leave a run yourself" on public.rsvps for delete to authenticated
  using (user_id = (select auth.uid()) and status <> 'declined');
create policy "Leaders answer requests" on public.rsvps for update to authenticated
  using (private.can_manage_session(session_id) and private.is_women_only_session(session_id))
  with check (private.can_manage_session(session_id) and status in ('approved', 'declined'));

-- Results. Everyone else uses search_results(), list_race_results() and get_result() ------------

grant select, insert, update on public.results to authenticated;

create policy "Hidden results are gone" on public.results for select to authenticated
  using (not hidden or (select private.is_admin()));
create policy "Admin adds results" on public.results for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admin edits results" on public.results for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

grant select, delete on public.result_claims to authenticated;
grant insert (result_id, user_id) on public.result_claims to authenticated;
grant update (status) on public.result_claims to authenticated;

create policy "Read your own claims" on public.result_claims for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Claim a result for yourself" on public.result_claims for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and private.can_claim_result(result_id));
-- A rejected claim stays, so a runner cannot remove it and ask again and again.
create policy "Take back your own claim" on public.result_claims for delete to authenticated
  using (user_id = (select auth.uid()) and status <> 'rejected');
create policy "Admin decides on claims" on public.result_claims for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Anyone can ask to hide a result, also without an account. Only the admin reads the requests.
grant insert (result_id, reason, contact_email) on public.hide_requests to anon, authenticated;
grant select on public.hide_requests to authenticated;
grant update (status) on public.hide_requests to authenticated;

create policy "Anyone asks to hide a result" on public.hide_requests for insert to anon, authenticated
  with check (status = 'pending' and private.can_ask_to_hide(result_id));
create policy "Admin reads hide requests" on public.hide_requests for select to authenticated
  using ((select private.is_admin()));
create policy "Admin closes hide requests" on public.hide_requests for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Race reviews ----------------------------------------------------------------------------------

grant select, delete on public.race_reviews to authenticated;
grant insert (race_id, user_id, course, water, timing, medal, value, body) on public.race_reviews to authenticated;
grant update (course, water, timing, medal, value, body) on public.race_reviews to authenticated;

create policy "Read your own reviews" on public.race_reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "Review a race you finished" on public.race_reviews for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'pending' and public.can_review_race(race_id));
create policy "Change your own review" on public.race_reviews for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Delete your own review" on public.race_reviews for delete to authenticated
  using (user_id = (select auth.uid()));
