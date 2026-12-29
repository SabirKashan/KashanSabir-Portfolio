import "server-only";
import type { Translate } from "@/i18n/translate";
import { listCities } from "./data/places";
import { FormProblem, readForm } from "./form-reader";
import { findPlace } from "./places";

/** The id of the town that someone typed. An empty field is null. */
export async function readOptionalPlace(t: Translate, data: FormData, label: string): Promise<string | null> {
  const typed = readForm(t, data).text("city", label, 80);
  if (!typed) return null;
  const place = findPlace(await listCities(), typed);
  if (!place) throw new FormProblem(t("place.choose"));
  return place.id;
}

export async function readPlace(t: Translate, data: FormData, label: string): Promise<string> {
  const id = await readOptionalPlace(t, data, label);
  if (!id) throw new FormProblem(t("form.error.required", { field: label }));
  return id;
}
