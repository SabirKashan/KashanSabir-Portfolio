import { getChallenge, getLogo } from "@/lib/data/challenges";

/** A see-through picture of one pixel, for a brand without a logo. */
const nothing = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

/** The logo of the brand behind a challenge. */
export async function GET(_: Request, { params }: RouteContext<"/logo/[slug]">) {
  const { slug } = await params;
  const challenge = await getChallenge(slug);
  const logo = challenge && (await getLogo(challenge.id));
  return new Response(logo ?? nothing, {
    headers: {
      "content-type": logo ? "image/png" : "image/gif",
      "cache-control": challenge?.published ? "public, max-age=300" : "private, no-store",
    },
  });
}
