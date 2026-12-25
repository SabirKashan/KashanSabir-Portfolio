import { notFound } from "next/navigation";
import { getScreenshot } from "@/lib/data/challenges";

/** The screenshot of a run. The database gives it only to the runner and to the admin. */
export async function GET(_: Request, { params }: RouteContext<"/screenshot/[id]">) {
  const { id } = await params;
  const image = await getScreenshot(id);
  if (!image) notFound();
  return new Response(image, { headers: { "content-type": "image/jpeg", "cache-control": "private, no-store" } });
}
