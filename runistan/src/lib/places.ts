/** The names of a town. "Mingora (Swat)" has a second name between the brackets. */
export interface PlaceName {
  slug: string;
  name: string;
  name_ur: string;
}

export interface Spot extends PlaceName {
  lat: number;
  lng: number;
}

/** The same letters, however someone types them: small letters, one kind of ye, ke and he, single spaces. */
export const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064b-\u0655\u0670]/g, "")
    .toLowerCase()
    .replace(/[يىئ]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ةه]/g, "ہ")
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const namesOf = (place: PlaceName) =>
  [place.name, place.name_ur].flatMap((name) => [plain(name), ...name.split(/[()]/).map(plain)]).filter(Boolean);

/** How well a place fits: 0 is the whole name, 1 the start of it, 2 the start of a word. */
function fit(place: PlaceName, text: string): number | null {
  const names = namesOf(place);
  if (names.includes(text)) return 0;
  if (names.some((name) => name.startsWith(text))) return 1;
  return names.some((name) => name.includes(` ${text}`)) ? 2 : null;
}

/** The places whose name fits, in English or Urdu. The best ones come first. */
export function matchPlaces<T extends PlaceName>(places: T[], typed: string): T[] {
  const text = plain(typed);
  if (!text) return [];
  return places
    .map((place) => ({ place, rank: fit(place, text) }))
    .filter((one): one is { place: T; rank: number } => one.rank !== null)
    .sort((a, b) => a.rank - b.rank)
    .map(({ place }) => place);
}

/** The one place that someone means, or null when the text fits none or several. */
export function findPlace<T extends PlaceName>(places: T[], typed: string): T | null {
  const text = plain(typed);
  const matches = matchPlaces(places, typed);
  const whole = matches.filter((place) => fit(place, text) === 0);
  if (whole.length > 0) return whole.length === 1 ? whole[0] : null;
  return matches.length === 1 ? matches[0] : null;
}

const RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const half =
    Math.sin(radians(b.lat - a.lat) / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(radians(b.lng - a.lng) / 2) ** 2;
  return 2 * RADIUS_KM * Math.asin(Math.sqrt(half));
}

/** No point in the settled parts of Pakistan is this far from a place on the list. */
const TOO_FAR_KM = 200;

/** The town closest to a point, or null when the point is far from every town in Pakistan. */
export function nearestPlace<T extends Spot>(places: T[], point: { lat: number; lng: number }): T | null {
  let best: { place: T; km: number } | null = null;
  for (const place of places) {
    const km = kmBetween(place, point);
    if (!best || km < best.km) best = { place, km };
  }
  return best && best.km <= TOO_FAR_KM ? best.place : null;
}
