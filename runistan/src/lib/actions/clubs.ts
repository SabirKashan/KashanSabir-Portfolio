"use server";

import type { Locale } from "@/i18n/config";
import { readForm } from "@/lib/form-reader";
import type { FormState } from "@/lib/forms";
import { done, explain, forUser } from "./shared";

/** "Claim this club". The admin reads the message and decides. */
export async function claimClub(locale: Locale, clubId: string, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const message = readForm(t, data).needed("message", t("club.claimMessage"), 500);
    const { error } = await db.from("club_claims").insert({ club_id: clubId, user_id: user.id, message });
    return error ? explain(t, error) : done(t("club.claimSent"));
  });
}

export async function takeBackClubClaim(locale: Locale, clubId: string): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const { error } = await db.from("club_claims").delete().eq("club_id", clubId).eq("user_id", user.id).eq("status", "pending");
    return error ? explain(t, error) : null;
  });
}
