import { getTranslate } from "@/i18n/server";
import type { City, Club } from "@/lib/data/places";
import { CheckField, PlaceField, TextArea, TextField } from "./fields";

/** What a club says about itself, for the admin and for its leaders. */
export async function ClubFields({ club, cities }: { club: Club | null; cities: City[] }) {
  const t = await getTranslate();
  return (
    <>
        <PlaceField name="city" label={t("place.town")} hint={t("place.townHint")} city={cities.find(({ id }) => id === club?.city_id)} />
        <TextField name="village" label={t("place.village")} hint={t("place.villageHint")} defaultValue={club?.village ?? ""} maxLength={60} optional dir="auto" />
        <TextArea name="about" label={t("admin.club.about")} defaultValue={club?.about ?? ""} maxLength={1000} optional dir="auto" />
        <TextField type="url" name="website" label={t("admin.club.website")} defaultValue={club?.website ?? ""} optional dir="ltr" />
        <TextField type="url" name="instagram" label={t("admin.club.instagram")} defaultValue={club?.instagram ?? ""} optional dir="ltr" />
        <TextField type="url" name="strava" label={t("admin.club.strava")} defaultValue={club?.strava_club ?? ""} optional dir="ltr" />
        <CheckField name="women" label={t("admin.club.womenOnly")} defaultChecked={club?.women_only} />
    </>
  );
}
