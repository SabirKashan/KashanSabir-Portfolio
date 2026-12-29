"use server";

import type { Locale } from "@/i18n/config";
import { FormProblem, readForm } from "@/lib/form-reader";
import type { FormState } from "@/lib/forms";
import { readPlace } from "@/lib/place-form";
import { dayOf } from "@/lib/time";
import { done, explain, forUser } from "./shared";

/** "Tell us about a race". It is on the site only after the admin has checked it. */
export async function suggestRace(locale: Locale, _: FormState, data: FormData): Promise<FormState> {
  return forUser(locale, async ({ t, db, user }) => {
    const form = readForm(t, data);
    const day = data.get("date") ? form.day("date") : null;
    if (day && day < dayOf(new Date())) throw new FormProblem(t("form.error.dateOver"));
    const { error } = await db.from("race_suggestions").insert({
      user_id: user.id,
      name: form.needed("name", t("addRace.name"), 120),
      city_id: await readPlace(t, data, t("place.town")),
      village: form.text("village", t("place.village"), 60),
      race_date: day,
      link: form.link("link", t("addRace.link")),
      about: form.text("about", t("addRace.about"), 500),
    });
    return error ? explain(t, error) : done(t("addRace.sent"));
  }, { quiet: true });
}
