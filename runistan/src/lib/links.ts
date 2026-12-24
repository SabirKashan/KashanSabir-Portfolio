import { site } from "@/config/site";
import { addDays, type Day } from "./time";

/** Opens WhatsApp with a message that is ready to send. */
export function whatsAppShare(text: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`;
}

/** The club's own map link, or a map search for the meeting point. */
export function mapLink(run: { map_url: string | null; meeting_point: string }, cityName: string): string {
  if (run.map_url) return run.map_url;
  const query = `${run.meeting_point}, ${cityName}, Pakistan`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export interface CalendarEvent {
  id: string;
  title: string;
  day: Day;
  place: string;
  url: string;
}

const compact = (day: Day) => day.replaceAll("-", "");

/** An event for the whole day, because organisers have not given us a start time. */
export function googleCalendarLink(event: CalendarEvent): string {
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${compact(event.day)}/${compact(addDays(event.day, 1))}`,
    location: event.place,
    details: event.url,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}

/** A calendar file that every phone and computer can open. */
export function calendarFile(event: CalendarEvent, now: Date): string {
  const text = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${site.name}//Races//EN`,
    "BEGIN:VEVENT",
    `UID:${event.id}@${new URL(site.url).hostname}`,
    `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${compact(event.day)}`,
    `DTEND;VALUE=DATE:${compact(addDays(event.day, 1))}`,
    `SUMMARY:${text(event.title)}`,
    `LOCATION:${text(event.place)}`,
    `URL:${event.url}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** The calendar format allows 75 bytes on a line. A longer line goes on after a line break and a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let part = "";
  for (const char of line) {
    if (Buffer.byteLength(part + char) > (parts.length === 0 ? 75 : 74)) {
      parts.push(part);
      part = "";
    }
    part += char;
  }
  parts.push(part);
  return parts.join("\r\n ");
}

/** Only a path on this site. Stops a sign-in link from sending people to another website. */
export function safePath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  try {
    const url = new URL(value, site.url);
    // "//evil.example" and "/\evil.example" both turn into another website.
    if (url.origin !== new URL(site.url).origin) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
