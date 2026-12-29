/** Every value behind "Best time to run", the distance groups and the import checks. */

/** US EPA breakpoints for PM2.5, as changed in 2024. Values in µg/m³. */
export const aqiBreakpoints = [
  { band: "good", pmLow: 0, pmHigh: 9.0, aqiLow: 0, aqiHigh: 50 },
  { band: "moderate", pmLow: 9.1, pmHigh: 35.4, aqiLow: 51, aqiHigh: 100 },
  { band: "sensitive", pmLow: 35.5, pmHigh: 55.4, aqiLow: 101, aqiHigh: 150 },
  { band: "unhealthy", pmLow: 55.5, pmHigh: 125.4, aqiLow: 151, aqiHigh: 200 },
  { band: "very_unhealthy", pmLow: 125.5, pmHigh: 225.4, aqiLow: 201, aqiHigh: 300 },
  { band: "hazardous", pmLow: 225.5, pmHigh: 325.4, aqiLow: 301, aqiHigh: 500 },
] as const;

/** The scale ends here. Dirtier air stays at this number. */
export const aqiMax = 500;

export const bestTime = {
  hours: 24,
  startScore: 100,

  /** Points off for air. Below the first band nothing is taken off. */
  airPoints: [
    { aqiFrom: 51, aqiTo: 100, points: 10 },
    { aqiFrom: 101, aqiTo: 150, points: 35 },
    { aqiFrom: 151, aqiTo: 200, points: 60 },
  ],

  /** Points off for the apparent temperature, in whole degrees Celsius. */
  feelsLikePoints: [
    { from: -Infinity, to: 4, points: 10 },
    { from: 23, to: 28, points: 10 },
    { from: 29, to: 33, points: 30 },
    { from: 34, to: 37, points: 50 },
  ],

  /** From here a day counts as warm, and "it is coolest then" is a good reason to pick an hour. */
  warmFrom: 23,

  /** Points off when the chance of rain is above this percentage. */
  rainAbove: 50,
  rainPoints: 15,
  darkPoints: 10,

  /** Hard limits. An hour that breaks one is never suggested, whatever its score is. */
  airLimitAqi: 200,
  heatLimit: 38,

  /** From this AQI up to the hard limit, a suggestion comes with a health warning. */
  careFromAqi: 151,

  /** One fetch for each city every hour. After a failed fetch, wait a little before the next try. */
  cacheMinutes: 60,
  retryAfterSeconds: 60,
  timeoutMs: 5000,
} as const;

/** How a distance in km maps to the four best times on a profile, and to the filter on the race calendar. */
export const distanceGroups = [
  { key: "5k", from: 4.9, to: 5.1 },
  { key: "10k", from: 9.9, to: 10.1 },
  { key: "half", from: 21, to: 21.2 },
  { key: "full", from: 42, to: 42.3 },
  { key: "longer", from: 42.301, to: Infinity },
] as const;

export const bestTimeGroups = ["5k", "10k", "half", "full"] as const;

/** The steps of the price filter on the race calendar, in PKR. */
export const priceSteps = [3000, 4000, 5000, 7500] as const;

export const resultImport = {
  maxRows: 10_000,
  maxBytes: 3_000_000,
  /** Nobody runs a race faster than this. A quicker time is a typing mistake. Seconds for each km. */
  fastestSecondsPerKm: 140,
  /** A chip time can be this many seconds longer than the gun time, because of rounding. */
  chipAfterGunSeconds: 1,
} as const;

export const pages = {
  results: 50,
  search: 20,
} as const;

/**
 * The Ramadan plan. The moon decides when the month really begins, so change firstDay when it is
 * announced. The page says that the date is expected and not certain.
 */
export const ramadan = {
  firstDay: "2027-02-09",
  days: 30,
  /** What to do on each day of the week, counted from the first fast. An empty day is for rest. */
  week: ["beforeIftar", null, "afterIftar", null, null, "beforeSehri", null],
  runs: {
    /** Ends 10 minutes before iftar, so water is close. */
    beforeIftar: { startsFrom: "iftar", minutesAfter: -30, lasts: 20 },
    /** Leaves time for a small meal to settle. */
    afterIftar: { startsFrom: "iftar", minutesAfter: 120, lasts: 30 },
    /** Leaves 50 minutes to drink and eat before the fast begins. */
    beforeSehri: { startsFrom: "sehri", minutesAfter: -75, lasts: 25 },
  },
} as const;

/** Reads the screenshots of challenge runs. The limits for each day are in the database, in start_reading(). */
export const screenshotReader = {
  model: "claude-haiku-5-5",
  timeoutMs: 20_000,
} as const;

/** What a runner can say about themselves when they ask to join a club. */
export const joinLevels = ["beginner", "intermediate", "advanced"] as const;
