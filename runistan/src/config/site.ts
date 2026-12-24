/** The working name, the address and everything else that changes when the app gets a new name. */
export const site = {
  name: "Runistan",
  nameUr: "رنستان",
  /** The public address of the app, without a slash at the end. Used in links, previews and emails. */
  url: (process.env.SITE_URL || "http://localhost:3000").replace(/\/+$/, ""),
  /** Shown to visitors as the way to reach you. Leave it empty to show nothing. */
  contactEmail: process.env.CONTACT_EMAIL || null,
  /** The city for "Best time to run today" on Home. */
  defaultCity: "islamabad",
  /** Pakistan has one time zone and no summer time. */
  timeZone: "Asia/Karachi",
  utcOffset: "+05:00",
  utcOffsetHours: 5,
  currency: "PKR",
} as const;
