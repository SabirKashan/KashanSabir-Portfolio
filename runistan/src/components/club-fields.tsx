import { getTranslate } from "@/i18n/server";
import { cityName, type City, type Club } from "@/lib/data/places";
import { CheckField, SelectField, TextArea, TextField } from "./fields";

/** What a club says about itself, for the admin and for its leaders. */
export async function ClubFields({ club, cities }: { club: Club | null; cities: City[] }) {
  const t = await getTranslate();
  return (
    <>
        <SelectField
          name="city"
          label={t("admin.club.city")}
          defaultValue={club?.city_id}
          options={cities.map((city) => ({ value: city.id, label: cityName(t.locale, city) }))}
        />
        <TextArea name="about" label={t("admin.club.about")} defaultValue={club?.about ?? ""} maxLength={1000} optional dir="auto" />
        <TextField type="url" name="website" label={t("admin.club.website")} defaultValue={club?.website ?? ""} optional dir="ltr" />
        <TextField type="url" name="instagram" label={t("admin.club.instagram")} defaultValue={club?.instagram ?? ""} optional dir="ltr" />
        <TextField type="url" name="strava" label={t("admin.club.strava")} defaultValue={club?.strava_club ?? ""} optional dir="ltr" />
        <CheckField name="women" label={t("admin.club.womenOnly")} defaultChecked={club?.women_only} />
    </>
  );
}
