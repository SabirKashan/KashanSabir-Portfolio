import { site } from "@/config/site";
import { localePath } from "@/i18n/config";
import { getTranslate } from "@/i18n/server";
import { whatsAppShare } from "@/lib/links";
import { OutLink } from "./link";

/** Opens WhatsApp with a short text and the link to this page. */
export async function WhatsAppButton({ text, path }: { text: string; path: string }) {
  const t = await getTranslate();
  return (
    <OutLink href={whatsAppShare(text, site.url + localePath(t.locale, path))} className="button">
      {t("share.whatsapp")}
    </OutLink>
  );
}
