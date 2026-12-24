import { redirect } from "next/navigation";
import { localePath } from "@/i18n/config";
import { getLocale } from "@/i18n/server";
import { getMyProfile, requireUser } from "@/lib/auth";

/** "Me" in the menu. It opens your own page, or the sign-in page. */
export default async function MePage() {
  await requireUser("/me");
  const profile = await getMyProfile();
  redirect(localePath(await getLocale(), profile ? `/r/${profile.handle}` : "/sign-in"));
}
