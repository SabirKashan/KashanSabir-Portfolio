import "server-only";

/**
 * Settings that change between computers. All of them stay on the server: the browser never talks to
 * the database, so no key is ever part of the browser code.
 */
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name} in the environment. See .env.example.`);
  return value;
}

export const env = {
  get supabaseUrl() {
    return required("SUPABASE_URL");
  },
  /** The publishable key. It has no rights of its own: row level security decides what a visitor can do. */
  get supabaseKey() {
    return required("SUPABASE_PUBLISHABLE_KEY");
  },
  forecastUrl: (process.env.OPEN_METEO_FORECAST_URL || "https://api.open-meteo.com").replace(/\/+$/, ""),
  airQualityUrl: (process.env.OPEN_METEO_AIR_QUALITY_URL || "https://air-quality-api.open-meteo.com").replace(/\/+$/, ""),
  openMeteoKey: process.env.OPEN_METEO_API_KEY || undefined,
  /** With PAGE_CACHE=off every page is made again for every visit. */
  keepPages: process.env.PAGE_CACHE !== "off",
  /** Both are needed to read screenshots. The database holds the same secret, in private.reader_key. */
  anthropicKey: process.env.ANTHROPIC_API_KEY || undefined,
  readerSecret: process.env.READER_SECRET || undefined,
};
