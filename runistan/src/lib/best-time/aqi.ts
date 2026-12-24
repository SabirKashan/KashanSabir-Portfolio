import { aqiBreakpoints, aqiMax } from "@/config/running";

/**
 * Turns the PM2.5 of one hour into a US AQI.
 *
 * Open-Meteo also has a ready-made us_aqi field, but that one follows a 24-hour average, so it hides
 * which hour is cleaner.
 */
export function aqiFromPm25(pm25: number): number {
  // The table goes from 9.0 to 9.1, so the EPA first cuts the value to one decimal. The tiny extra
  // amount stops 35.5 from turning into 35.4 through floating point.
  const value = Math.floor(Math.max(0, pm25) * 10 + 1e-6) / 10;
  const band = aqiBreakpoints.find(({ pmHigh }) => value <= pmHigh);
  if (!band) return aqiMax;
  const slope = (band.aqiHigh - band.aqiLow) / (band.pmHigh - band.pmLow);
  return Math.round(band.aqiLow + slope * (value - band.pmLow));
}

export type AirBand = (typeof aqiBreakpoints)[number]["band"];

/** The word for an AQI, such as "moderate". */
export function airBand(aqi: number): AirBand {
  return aqiBreakpoints.find(({ aqiHigh }) => aqi <= aqiHigh)?.band ?? "hazardous";
}
