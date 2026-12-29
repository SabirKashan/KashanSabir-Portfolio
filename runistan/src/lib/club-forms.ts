import type { Translate } from "@/i18n/translate";
import { levels, runTypes } from "./data/runs";
import { FormProblem, readForm } from "./form-reader";
import { parsePace } from "./format";
import { readPlace } from "./place-form";

const oneOf = <T extends string>(list: T[], value: string | null): T | null => list.find((item) => item === value) ?? null;

export function readWeeklyRun(t: Translate, data: FormData) {
  const form = readForm(t, data);
  const pace = (name: "paceMin" | "paceMax") => {
    const text = form.text(name, t(`admin.run.${name}`), 10);
    const seconds = text && parsePace(text);
    if (text && (!seconds || seconds < 120 || seconds > 1800)) {
      throw new FormProblem(t("form.error.number", { field: t(`admin.run.${name}`) }));
    }
    return seconds || null;
  };
  const [fastest, slowest] = [pace("paceMin"), pace("paceMax")];
  if (fastest && slowest && fastest > slowest) throw new FormProblem(t("form.error.paceOrder"));
  
  return {
    title: form.needed("title", t("admin.run.title"), 80),
    weekday: form.number("weekday", t("admin.run.weekday"), { min: 1, max: 7, whole: true })!,
    start_time: form.clock("time"),
    time_is_approximate: form.ticked("about"),
    area: form.needed("area", t("admin.run.area"), 80),
    meeting_point: form.needed("place", t("admin.run.place"), 160),
    map_url: form.link("map", t("admin.run.map")),
    distance_km: form.number("km", t("admin.run.km"), { min: 0.1, max: 200 }),
    pace_min: fastest,
    pace_max: slowest,
    level: oneOf(levels, form.text("level", t("admin.run.level"), 20)),
    run_type: oneOf(runTypes, form.text("type", t("admin.run.type"), 20)) ?? "mixed",
    women_only: form.ticked("women"),
    active: form.ticked("active"),
  };
}

/** What a club says about itself. The name, the address and "verified" are not in here. */
export async function readClub(t: Translate, data: FormData) {
  const form = readForm(t, data);
  return {
    city_id: await readPlace(t, data, t("place.town")),
    village: form.text("village", t("place.village"), 60),
    about: form.text("about", t("admin.club.about"), 1000),
    website: form.link("website", t("admin.club.website")),
    instagram: form.link("instagram", t("admin.club.instagram")),
    strava_club: form.link("strava", t("admin.club.strava")),
    women_only: form.ticked("women"),
  };
}
