import { site } from "@/config/site";
import { feeOf, type RaceDistance } from "./races";

/** What Google reads about a race and a club. It says only what the page says too. */

interface RaceInfo {
  slug: string;
  name: string;
  organiser: string;
  race_date: string;
  date_confirmed: boolean;
  venue: string | null;
  signup_url: string | null;
  city: { name: string };
  distances: RaceDistance[];
}

const address = (city: string) => ({ "@type": "PostalAddress", addressLocality: city, addressCountry: "PK" });

export function raceData(race: RaceInfo, pageUrl: string) {
  return {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: race.name,
    sport: "Running",
    url: pageUrl,
    image: `${site.url}/og/en/race/${race.slug}`,
    // Without a confirmed date only the month is known, and "2027-07" says exactly that.
    startDate: race.date_confirmed ? race.race_date : race.race_date.slice(0, 7),
    ...(race.date_confirmed ? { endDate: race.race_date } : {}),
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: { "@type": "Place", name: race.venue ?? race.city.name, address: address(race.city.name) },
    organizer: { "@type": "Organization", name: race.organiser },
    offers: race.distances.flatMap((distance): object[] => {
      const fee = feeOf(distance);
      if (fee.kind === "unknown") return [];
      const shared = { name: distance.label, priceCurrency: site.currency, ...(race.signup_url ? { url: race.signup_url } : {}) };
      if (fee.kind === "fixed") return [{ "@type": "Offer", price: fee.min, ...shared }];
      return [{ "@type": "AggregateOffer", lowPrice: fee.min, ...(fee.kind === "range" ? { highPrice: fee.max } : {}), ...shared }];
    }),
  };
}

interface ClubInfo {
  slug: string;
  name: string;
  about: string | null;
  website: string | null;
  instagram: string | null;
  strava_club: string | null;
}

export function clubData(club: ClubInfo, cityName: string, pageUrl: string) {
  const links = [club.website, club.instagram, club.strava_club].filter((link) => link !== null);
  return {
    "@context": "https://schema.org",
    "@type": "SportsClub",
    name: club.name,
    sport: "Running",
    url: pageUrl,
    image: `${site.url}/og/en/club/${club.slug}`,
    address: address(cityName),
    ...(club.about ? { description: club.about } : {}),
    ...(links.length > 0 ? { sameAs: links } : {}),
  };
}

/** JSON for a <script>. A name with "</script>" in it cannot end the script early. */
export function toScript(data: object): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
