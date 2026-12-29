import { listCities } from "@/lib/data/places";

/** Every town, for the fields that help someone to find theirs. A phone loads it only when it needs it. */
export async function GET() {
  const places = (await listCities()).map(({ slug, name, name_ur, lat, lng }) => ({ slug, name, name_ur, lat, lng }));
  return Response.json(places, { headers: { "cache-control": "public, max-age=3600, s-maxage=86400" } });
}
