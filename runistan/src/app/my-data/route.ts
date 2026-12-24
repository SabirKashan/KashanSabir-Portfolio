import { redirect } from "next/navigation";
import { getDb } from "@/lib/supabase/server";

/** "Download my data": one file with everything that belongs to the person who is signed in. */
export async function GET() {
  const db = await getDb();
  const { data } = await db.rpc("get_my_data");
  if (!data) redirect("/sign-in?next=/settings");
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="my-data.json"',
      "cache-control": "no-store",
    },
  });
}
