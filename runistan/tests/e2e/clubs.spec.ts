import { expect, test } from "@playwright/test";
import { createClub, createWeeklyRun, makeLeader, one, sessionsOf, sql, unique } from "./support/db";
import { linkFor, newEmail, signIn, signInElsewhere } from "./support/people";

test("a club signs up, adds a run, and is on the site after the admin approves it", async ({ page, browser }) => {
  test.slow();
  const email = newEmail();
  await page.goto("/sign-in");
  await page.getByRole("link", { name: /I run a club/ }).click();
  await expect(page).toHaveURL(/next=%2Fclubs%2Fnew/);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText(`We sent a sign-in link to ${email}.`)).toBeVisible();
  await page.goto(await linkFor(email));
  // The first sign-in asks for a name. After that the form for the club comes by itself.
  await page.getByLabel("Name", { exact: true }).fill("Club Founder");
  await page.getByLabel("Yes", { exact: true }).check();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page).toHaveURL("/clubs/new");

  const name = `E2E Club ${unique()}`;
  const slug = name.toLowerCase().replaceAll(" ", "-");
  await page.getByLabel("Name of the club").fill(name);
  await page.getByLabel("Town or city").fill("Lahore");
  await page.getByLabel("About").first().fill("Call us on 0300 1234567");
  await page.getByRole("button", { name: "Register the club" }).click();
  await expect(page.getByText("Take the phone number or email out of the text.")).toBeVisible();
  await page.getByLabel("About").first().fill("Easy runs for everyone.");
  await page.getByRole("button", { name: "Register the club" }).click();
  await expect(page).toHaveURL(`/clubs/${slug}/manage?saved=1`);
  await expect(page.getByText("Waiting for the admin")).toBeVisible();

  await page.getByRole("link", { name: "Add a weekly run" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Morning loop");
  await page.getByLabel("Start time").fill("06:30");
  await page.getByLabel("Area", { exact: false }).first().fill("F-9 Park");
  await page.getByLabel("Meeting point").fill("Gate 2");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Morning loop Monday" })).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.goto(`/clubs/${slug}`))!.status()).toBe(404);
  await visitor.goto("/clubs");
  await expect(visitor.getByText(name)).toHaveCount(0);

  const admin = await signInElsewhere(browser, { role: "admin" });
  await admin.page.goto("/admin/club-requests");
  await admin.page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: "Approve" }).click();
  // An approved club leaves the list.
  await expect(admin.page.getByRole("listitem").filter({ hasText: name })).toHaveCount(0);
  expect((await visitor.goto(`/clubs/${slug}`))!.status()).toBe(200);
  await expect(visitor.getByRole("main")).toContainText("Morning loop");
  await sql("delete from public.clubs where slug = $1", [slug]);
});

test("a runner becomes a member, and the leader manages the members", async ({ page, browser }) => {
  const club = await createClub();
  const leader = await signIn(page);
  await makeLeader(club.id, leader.id);
  const runner = await signInElsewhere(browser);

  await runner.page.goto(`/clubs/${club.slug}`);
  expect((await runner.page.goto(`/clubs/${club.slug}/manage`))!.status()).toBe(404);
  await runner.page.goto(`/clubs/${club.slug}`);
  // The form opens with a tap, so the next run stays near the top.
  await expect(runner.page.getByText("The club leaders see your name")).toBeHidden();
  await runner.page.getByText("Become a member", { exact: true }).click();
  await expect(runner.page.getByText("The club leaders see your name")).toBeVisible();
  await runner.page.getByLabel("How much do you run?").selectOption("Beginner");
  await runner.page.getByLabel("Tell the leader about yourself").fill("Call me on 0300 1234567");
  await runner.page.getByRole("button", { name: "Send my request" }).click();
  await expect(runner.page.getByText("Take the phone number or email out")).toBeVisible();
  await runner.page.getByLabel("Tell the leader about yourself").fill("I run 5 km on Sundays");
  await runner.page.getByRole("button", { name: "Send my request" }).click();
  await expect(runner.page.getByText("Your request is waiting for the club leader")).toBeVisible();

  await page.goto(`/r/${leader.handle}`);
  await page.getByRole("link", { name: `Manage the club: ${club.name}` }).click();
  await expect(page.getByText("1 request waits for you")).toBeVisible();
  await page.getByRole("link", { name: /Members/ }).click();
  const row = page.getByRole("listitem").filter({ hasText: runner.person.name });
  await expect(row.getByText("Beginner")).toBeVisible();
  await expect(row.getByText("I run 5 km on Sundays")).toBeVisible();
  await expect(row.getByText("Has not come to a run yet")).toBeVisible();
  await row.getByRole("button", { name: "Say yes" }).click();
  await row.getByRole("button", { name: "Make a leader" }).click();
  await expect(row.getByText("Leader", { exact: true })).toBeVisible();

  await runner.page.goto(`/clubs/${club.slug}/manage/edit`);
  await runner.page.getByLabel("About").fill("We run on Fridays.");
  await runner.page.getByRole("button", { name: "Save" }).click();
  await expect(runner.page.getByText("Saved.")).toBeVisible();
  await page.goto(`/clubs/${club.slug}`);
  await expect(page.getByText("We run on Fridays.")).toBeVisible();
  await expect(page.getByText("2 members")).toBeVisible();
});

test("runners scan the QR code of the leader to say that they are here", async ({ page, browser }) => {
  const club = await createClub();
  const run = await createWeeklyRun(club.id);
  const [session] = await sessionsOf(run.id);
  await sql("update public.run_sessions set starts_at = now() where id = $1", [session.id]);
  const leader = await signIn(page);
  await makeLeader(club.id, leader.id);
  const runner = await signInElsewhere(browser);

  expect((await runner.page.goto(`/runs/${session.id}/qr`))!.status()).toBe(404);
  expect((await runner.page.request.get(`/qr/${session.id}`)).status()).toBe(404);

  await page.goto(`/runs/${session.id}`);
  await page.getByRole("link", { name: "Show the QR code" }).click();
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  const picture = await page.request.get(`/qr/${session.id}`);
  expect(picture.headers()["content-type"]).toBe("image/svg+xml");
  expect(await picture.text()).toContain("<svg");

  await runner.page.goto(`/runs/${session.id}/here?c=000000000000`);
  await runner.page.getByRole("button", { name: "I am here" }).click();
  await expect(runner.page.getByText("This code is too old.", { exact: false })).toBeVisible();
  const { code } = await one<{ code: string }>("select private.attendance_code($1, clock_timestamp()) as code", [session.id]);
  await runner.page.goto(`/runs/${session.id}/here?c=${code}`);
  await runner.page.getByRole("button", { name: "I am here" }).click();
  await expect(runner.page.getByText("Done. The club knows that you came.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("1 person came")).toBeVisible();
  await expect(page.getByRole("main")).toContainText(runner.person.name);
});

test("everyone has the same menu, and only a leader gets the box with their club", async ({ page, browser }) => {
  const club = await createClub();
  await createWeeklyRun(club.id);
  const leader = await signIn(page);
  await makeLeader(club.id, leader.id);
  const runner = await signInElsewhere(browser);
  await sql("insert into public.club_members (club_id, user_id) values ($1, $2)", [club.id, runner.person.id]);
  const visitor = await (await browser.newContext()).newPage();

  for (const viewer of [page, runner.page, visitor]) {
    await viewer.goto("/clubs");
    const menu = viewer.getByRole("navigation", { name: "Main menu" });
    await expect(menu.getByRole("link")).toHaveText(["Home", "Races", "Runs", "Clubs", "Me"]);
    await expect(menu.getByRole("link", { name: "Clubs" })).toHaveAttribute("aria-current", "page");
    await expect(viewer.getByText("My club", { exact: true })).toHaveCount(viewer === page ? 1 : 0);
    await expect(viewer.getByText("1 request waits for you")).toHaveCount(viewer === page ? 1 : 0);
    // The club is there once for everyone: in the box for its leader, in the list for the others.
    await expect(viewer.getByRole("heading", { name: club.name })).toHaveCount(1);
    await expect(viewer.getByRole("heading", { name: "Other clubs" })).toHaveCount(viewer === page ? 1 : 0);
  }
  await page.goto(`/r/${leader.handle}`);
  await expect(page.getByText("My club", { exact: true })).toBeVisible();
  await expect(page.getByText("1 request waits for you")).toBeVisible();
  await expect(page.getByRole("link", { name: "Find a club" })).toHaveCount(0);

  await runner.page.goto(`/r/${runner.person.handle}`);
  await expect(runner.page.getByText("My club", { exact: true })).toHaveCount(0);
  await expect(runner.page.getByRole("link", { name: "Find a club" })).toHaveCount(0);
  await expect(runner.page.getByRole("link", { name: club.name })).toContainText("Your request is waiting for the club leader");

  // Results left the menu, but they are one tap away from the races and at the foot of every page.
  await visitor.goto("/races");
  await visitor.getByRole("link", { name: "Find my results" }).click();
  await expect(visitor).toHaveURL("/results");
  await expect(visitor.getByRole("contentinfo").getByRole("link", { name: "Results" })).toBeVisible();
});

test("a club without a leader here takes no requests, and says why", async ({ page, browser }) => {
  const club = await createClub();
  await sql("update public.clubs set website = 'https://example.com' where id = $1", [club.id]);
  const path = `/clubs/${club.slug}`;
  const note = "No leader of this club has signed up here yet";
  const runner = await signInElsewhere(browser);
  for (const viewer of [page, runner.page]) {
    await viewer.goto(path);
    await expect(viewer.getByText(note, { exact: false })).toContainText("Contact the club on its own page.");
    await expect(viewer.getByText("Become a member")).toHaveCount(0);
  }
  // Someone who asked before still sees the request and can take it back.
  await sql("insert into public.club_members (club_id, user_id) values ($1, $2)", [club.id, runner.person.id]);
  await runner.page.goto(path);
  await runner.page.getByRole("button", { name: "Take my request back" }).click();
  await expect(runner.page.getByText(note, { exact: false })).toBeVisible();

  const leader = await signInElsewhere(browser);
  await makeLeader(club.id, leader.person.id);
  await page.goto(path);
  await expect(page.getByRole("link", { name: "Become a member" })).toBeVisible();
});

test("someone without a name comes back to the club in Urdu", async ({ page, browser }) => {
  const club = await createClub();
  await makeLeader(club.id, (await signInElsewhere(browser)).person.id);
  const me = await signIn(page);
  await sql("update public.profiles set display_name = null where user_id = $1", [me.id]);
  await page.goto(`/ur/clubs/${club.slug}`);
  await page.getByRole("link", { name: "اپنا نام لکھیں" }).click();
  await page.getByLabel("نام", { exact: true }).fill("Sana");
  await page.getByRole("button", { name: "محفوظ کریں" }).click();
  await expect(page).toHaveURL(`/ur/clubs/${club.slug}`);
});
