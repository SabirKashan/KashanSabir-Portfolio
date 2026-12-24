/**
 * Stands in for Open-Meteo in the browser tests, so they give the same answer every day.
 *
 * Islamabad has clean air in the afternoon and air above the limit at night. In Lahore every hour is
 * above the limit. For Karachi the service is down.
 */
import { createServer } from "node:http";

const HOUR = 3600;
const pakistanHour = (time: number) => Math.floor((time / HOUR + 5) % 24);

const air: Record<string, (hour: number) => number> = {
  islamabad: (hour) => (hour >= 20 || hour < 6 ? 140 : hour === 15 ? 8 : 20 + Math.abs(hour - 15) * 9),
  lahore: () => 180,
};
const cities: Record<string, string> = { "33.6844": "islamabad", "31.5204": "lahore", "24.8607": "karachi" };

createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const city = cities[url.searchParams.get("latitude") ?? ""] ?? "islamabad";
  if (city === "karachi") {
    response.writeHead(503).end();
    return;
  }

  const midnight = Math.floor(Date.now() / 1000 / (24 * HOUR)) * 24 * HOUR;
  const time = Array.from({ length: 72 }, (_, i) => midnight + i * HOUR);
  const hours = time.map(pakistanHour);
  const all: Record<string, number[]> = {
    apparent_temperature: hours.map((hour) => 17 - Math.abs(hour - 14)),
    // Like the real service: the value of 9 AM is the chance of rain from 8 to 9 AM.
    precipitation_probability: hours.map((hour) => (hour === 9 ? 70 : 5)),
    is_day: hours.map((hour) => (hour >= 7 && hour < 17 ? 1 : 0)),
    pm2_5: hours.map(air[city]),
  };
  const fields = (url.searchParams.get("hourly") ?? "").split(",");
  const hourly = Object.fromEntries([["time", time], ...fields.map((field) => [field, all[field]])]);
  response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ hourly }));
}).listen(Number(process.env.PORT ?? 3999), () => console.log("The stand-in for Open-Meteo is ready"));
