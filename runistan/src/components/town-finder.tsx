import { getTranslate } from "@/i18n/server";
import { cityName, type City } from "@/lib/data/places";
import { AppLink } from "./link";
import { TownFinder } from "./place-input";

interface FindTownProps {
  target?: "best-time" | "ramadan";
  /** Only one button on a screen gets the "main" look. */
  isMain?: boolean;
}

export async function FindTown({ target = "best-time", isMain = false }: FindTownProps) {
  const t = await getTranslate();
  return (
    <TownFinder
      id="find-town"
      locale={t.locale}
      target={target}
      isMain={isMain}
      texts={{
        label: t("place.find"),
        hint: t("place.findHint"),
        show: t("place.show"),
        near: t("place.near"),
        looking: t("place.looking"),
        denied: t("place.denied"),
        far: t("place.far"),
        unknown: t("place.unknown"),
      }}
    />
  );
}

/** Links to a few towns. All others are found by name. */
export async function TownLinks({ cities, target = "best-time" }: { cities: City[]; target?: "best-time" | "ramadan" }) {
  const t = await getTranslate();
  return (
    <ul className="flex flex-wrap gap-x-6">
      {cities.map((city) => (
        <li key={city.id}>
          <AppLink href={`/${target}/${city.slug}`} className="link link-row">
            {cityName(t.locale, city)}
          </AppLink>
        </li>
      ))}
    </ul>
  );
}
