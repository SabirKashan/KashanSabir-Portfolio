import { notFound } from "next/navigation";
import { site } from "@/config/site";
import { getRace } from "@/lib/data/races";
import { calendarFile } from "@/lib/links";

/** /calendar/lahore-marathon-2027.ics. A race without a confirmed date has no calendar file. */
export async function GET(_: Request, { params }: RouteContext<"/calendar/[file]">) {
  const slug = /^([a-z0-9-]+)\.ics$/.exec((await params).file)?.[1];
  const race = slug ? await getRace(slug) : null;
  if (!race?.date_confirmed) notFound();
  const event = {
    id: race.id,
    title: race.name,
    day: race.race_date,
    place: race.venue ? `${race.venue}, ${race.city.name}` : race.city.name,
    url: `${site.url}/races/${race.slug}`,
  };
  return new Response(calendarFile(event, new Date()), {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${race.slug}.ics"`,
      "cache-control": "public, max-age=300",
    },
  });
}
