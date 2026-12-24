import { claim, createClub, createRace, createResult, createWeeklyRun, join, makeLeader, sessionsOf, sql } from "./db";
import { createPerson, type Person } from "./people";

/** Every admin page that needs no id. */
export const adminPages = [
  "/admin",
  "/admin/races",
  "/admin/races/new",
  "/admin/races/lahore-marathon-2027",
  "/admin/runs",
  "/admin/runs/new",
  "/admin/clubs",
  "/admin/clubs/new",
  "/admin/clubs/margalla-trail-runners",
  "/admin/import",
  "/admin/results",
  "/admin/claims",
  "/admin/reviews",
  "/admin/club-claims",
  "/admin/hide-requests",
];

/** Data for the pages about one thing: a past race with results and reviews, a run, and a runner. */
export async function createWorld() {
  const race = await createRace();
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const [session, cancelled] = await sessionsOf(run.id);
  await sql("update public.run_sessions set status = 'cancelled', note = 'The track is closed this week.' where id = $1", [cancelled.id]);
  const women = await createWeeklyRun(club.id, { womenOnly: true });
  const [womenSession] = await sessionsOf(women.id);

  const runner = await createPerson({ isPublic: true });
  const results = [];
  for (const [i, distance] of ["5K", "10K", "5K"].entries()) {
    results.push(await createResult(race, { distance, chip: 1498 * (i + 1), rank: i + 1 }));
  }
  await claim(results[0].id, runner.id);
  await join(session.id, runner.id);
  await sql(
    `insert into public.race_reviews (race_id, user_id, course, water, timing, medal, value, body, status)
     values ($1, $2, 5, 4, 3, 4, 5, 'Well marked, but one water point was empty.', 'approved')`,
    [race.id, runner.id],
  );
  return { race, club, session, cancelled, womenSession, runner, results };
}

export type World = Awaited<ReturnType<typeof createWorld>>;

/** What anyone can open. */
export const visitorPages: Record<string, (world: World) => string> = {
  home: () => "/",
  races: () => "/races",
  "past races": () => "/races?when=past",
  "races without a match": () => "/races?city=karachi&price=3000",
  "a coming race": () => "/races/byd-karachi-marathon-2027",
  "a race without a confirmed date": () => "/races/galiyat-mountain-trail-2027",
  "a race with results": ({ race }) => `/races/${race.slug}`,
  runs: () => "/runs",
  "a run": ({ session }) => `/runs/${session.id}`,
  "a cancelled run": ({ cancelled }) => `/runs/${cancelled.id}`,
  "a women-only run": ({ womenSession }) => `/runs/${womenSession.id}`,
  clubs: () => "/clubs",
  "a club": () => "/clubs/margalla-trail-runners",
  "a club without runs": () => "/clubs/run-karachi-run",
  results: () => "/results",
  "a search": ({ results }) => `/results?q=${encodeURIComponent(results[0].name)}`,
  "a search without an answer": () => "/results?q=000000",
  "a result": ({ results }) => `/results/${results[1].id}`,
  "a claimed result": ({ results }) => `/results/${results[0].id}`,
  "a runner": ({ runner }) => `/r/${runner.handle}`,
  "best time": () => "/best-time/islamabad",
  "best time with bad air": () => "/best-time/lahore",
  "best time without data": () => "/best-time/karachi",
  "sign in": () => "/sign-in",
};

/** What a signed-in runner sees who leads the club. */
export const runnerPages: Record<string, (world: World & { me: Person }) => string> = {
  settings: () => "/settings",
  "the first settings": () => "/settings?next=/runs",
  "my own page": ({ me }) => `/r/${me.handle}`,
  "my result": ({ results }) => `/results/${results[2].id}`,
  "a result to claim": ({ results }) => `/results/${results[1].id}`,
  "a race to review": ({ race }) => `/races/${race.slug}`,
  "a run of my club": ({ womenSession }) => `/runs/${womenSession.id}`,
  "a run to join": ({ session }) => `/runs/${session.id}`,
  "a club to claim": () => "/clubs/margalla-trail-runners",
};

/** Makes someone the runner of one result and the leader of the club, with a request to answer. */
export async function giveRole(world: World, me: Person) {
  await claim(world.results[2].id, me.id);
  await makeLeader(world.club.id, me.id);
  await join(world.womenSession.id, world.runner.id);
}
