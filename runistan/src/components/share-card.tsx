import { getTranslate } from "@/i18n/server";
import type { Result } from "@/lib/data/results";
import { officialSeconds } from "@/lib/results/best-times";
import { formatDuration } from "@/lib/results/duration";
import { ShareCardPicture } from "./share-card-picture";

/** The picture for an Instagram or WhatsApp story. Only the runner sees this part of the page. */
export async function ShareCard({ result, isPublic, main = false }: { result: Result; isPublic: boolean; main?: boolean }) {
  const t = await getTranslate();
  return (
    <>
      <p className="mb-3">
        {t("result.cardText")} {!isPublic && t("result.cardPrivate")}
      </p>
      <ShareCardPicture
        src={`/share/${result.id}?lang=${t.locale}`}
        fileName={`${result.race_slug}.png`}
        alt={t("result.cardAlt", { time: formatDuration(officialSeconds(result)!), race: result.race_name })}
        shareText={t("result.cardShare")}
        saveText={t("result.cardDownload")}
        main={main}
      />
    </>
  );
}
