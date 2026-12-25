import { notFound } from "next/navigation";
import qrcode from "qrcode-generator";
import { site } from "@/config/site";
import { getAttendanceCode } from "@/lib/data/attendance";

/** The QR code of this moment as a picture. Only the leader of the run gets it. */
export async function GET(_: Request, { params }: RouteContext<"/qr/[id]">) {
  const { id } = await params;
  const code = await getAttendanceCode(id);
  if (!code) notFound();
  const qr = qrcode(0, "M");
  qr.addData(`${site.url}/runs/${id}/here?c=${code}`);
  qr.make();
  return new Response(qr.createSvgTag({ cellSize: 8, margin: 32, scalable: true }), {
    headers: { "content-type": "image/svg+xml", "cache-control": "private, no-store" },
  });
}
