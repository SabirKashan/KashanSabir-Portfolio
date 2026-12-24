# Runistan

One home for runners in Pakistan: upcoming races, this week's free club runs, the best time to run today, and all
of your race results on one page. Nobody has to install anything or sign in to look around.

This is phase 1. Phase 2 (challenges and teams) and phase 3 (mobile app) are not built.

Built with Next.js, TypeScript, Tailwind CSS and Supabase. It runs on any Node host.

## Run it on your computer

You need Node 22 or newer, and Docker for the local Supabase.

```bash
npm ci
npm run db:start
cp .env.example .env.local
```

`npm run db:start` prints the address and the keys of the local Supabase. Put the **publishable** key in
`.env.local`, as `SUPABASE_PUBLISHABLE_KEY`. Then start the app and open http://localhost:3000.

```bash
npm run dev
```

The database starts with the five cities, nine races, nine weekly runs and five clubs from the brief, and nothing
else. `npm run db:reset` brings it back to that point.

Emails do not leave your computer. Read the sign-in link at http://127.0.0.1:54324.

### Become the admin

Sign in once, so that your account exists. Then run this SQL (locally with any Postgres client on
`postgresql://postgres:postgres@127.0.0.1:54322/postgres`, online in the SQL editor of Supabase):

```sql
update public.profiles set role = 'admin'
where user_id = (select id from auth.users where email = 'you@example.com');
```

The admin area is at `/admin`. Everyone else gets "page not found" there.

## Put it online

1. **Database.** Create a Supabase project. Send it the tables, the rules and the seed data:

   ```bash
   npx supabase login
   npx supabase link --project-ref your-project-ref
   npx supabase db push --remote --include-seed
   ```

2. **Sign-in by email.** In the Supabase dashboard, under Authentication:
   - Set the Site URL to your address, and add `https://your-address/**` to the redirect URLs.
   - Paste `supabase/templates/sign-in.html` into both the "Confirm signup" and the "Magic link" template, with
     the subject "Your sign-in link". Other templates do not work with this app.
   - Add your own SMTP server. The built-in one sends only a few emails an hour.
   - Raise the rate limits for sign-ins, token checks and emails. Supabase counts them for each IP address, and
     all sign-ins come from the address of your server.
3. **Sign-in with Google.** Create an OAuth client in the Google Cloud console, with the redirect address that
   Supabase shows. Put its ID and secret in Supabase, under the Google provider. The button appears by itself
   within five minutes. Google asks for a privacy policy page before it opens the sign-in to everyone.
4. **Environment.** Set the values from `.env.example` on your host. Never put the secret key of Supabase there: the
   app does not need it.
5. **Weather.** The free plan of Open-Meteo is for testing and for non-commercial use. It counts the calls of each
   internet address, so on a host that shares its address with others (Vercel or Render, for example) strangers can
   use it up. The page then says that there is no data. For the real site, take a paid plan. The Standard plan
   includes both services that the app needs. Set the two addresses and the key that `.env.example` names.
6. **Build and start:**

   ```bash
   npm ci
   npm run build
   npm start
   ```

   `PORT` changes the port. With more than one server, give every build the same
   `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`, or forms fail when two servers share the visitors.
7. Become the admin, as above.

## Change things

| What | Where |
| --- | --- |
| Name, address, first city | `src/config/site.ts` |
| Every value behind "Best time to run", the price filter, the import checks | `src/config/running.ts` |
| Every visible word | `src/i18n/messages/en.json` and `ur.json` |
| Colours, fonts and the bib card | `src/app/globals.css`, and `src/lib/pictures/picture.ts` for the images |
| Races, runs, clubs and results | the admin area |

A new city needs one line of SQL. It then shows up in every filter and gets its own "best time" page:

```sql
insert into public.cities (slug, name, name_ur, lat, lng)
values ('peshawar', 'Peshawar', 'پشاور', 34.0151, 71.5249);
```

## Race results

Load only files that the organiser agreed to share. The first row holds the column names: `bib, name, gender,
distance, chip_time, gun_time, overall_rank, gender_rank`. Other columns, such as a phone number, are never stored.

The import first shows what it found and lists each bad row with its number. Nothing is saved until you press "Save".
Load a corrected file again at any time: a bib that is already there gets the new values, and a hidden result stays
hidden. Results of kids' races are refused.

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | The calculations, the import, and every database rule on an in-memory Postgres. Needs nothing else. |
| `npm run test:e2e` | The built app in a real browser: every page in both languages on a 360 px phone, accessibility, and each task from start to end. Needs the local Supabase and `.env.local`. |
| `npm run typecheck` and `npm run lint` | Types, and words that are not in the translation files. |

The browser tests write test data to the local database and remove it again. They refuse to run against a database on
another computer. The first time, install the browser with `npx playwright install chromium`.

To run the database tests on the local Supabase too:

```bash
TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx vitest run tests/db
```

### Where the main rules live

The database keeps the rules about people and results, so no page or script can go around them.

| Rule | Kept by | Tested in |
| --- | --- | --- |
| A result belongs to one runner only | index `result_claims_one_runner_idx` | `tests/db/results.test.ts` |
| Best times use approved results, chip time before gun time | `list_profile_results()`, `src/lib/results/best-times.ts` | `tests/db/results.test.ts`, `tests/unit/best-times.test.ts` |
| A hidden result is gone everywhere, also from old links | view `private.result_cards` | `tests/db/results.test.ts`, `tests/e2e/results.spec.ts` |
| Changing one date of a run leaves the others alone | table `run_sessions`, trigger `mark_session_edited` | `tests/db/runs.test.ts`, `tests/e2e/runs.spec.ts` |
| A women-only run hides its meeting point until the leader says yes | view `private.run_cards` | `tests/db/runs.test.ts`, `tests/e2e/runs.spec.ts` |
| Only finishers review a race, from the day after it | `can_review_race()` | `tests/db/reviews.test.ts` |
| People under 18 cannot have a public page | constraint `profiles_public_needs_adult` | `tests/db/profiles.test.ts` |
| A user changes only their own rows | `supabase/migrations/20261224000004_access.sql` | `tests/db/access.test.ts` |
| AQI from PM2.5 | `src/lib/best-time/aqi.ts` | `tests/unit/aqi.test.ts` |
| Hard limits come before the score | `src/lib/best-time/score.ts` | `tests/unit/score.test.ts` |

## Good to know

- The browser never talks to Supabase. The server does, always as the visitor, so row level security applies to
  everything.
- Phase 1 stores no files. A result file is read, its rows are saved, and the file itself is not kept.
- The dates of the weekly runs need no scheduled job. Opening a list of runs adds the dates that are missing.
- A runner under 18 is counted in "people are coming", but their name is not shown to other runners.
- Pages about one person ask search engines to stay away.
- `cacheComponents` is off on purpose: with it, a page that does not exist would answer with status 200.
- After a change to the database, run `npm run db:types`.
- Let someone who reads Urdu every day check `ur.json` before you share the site.
