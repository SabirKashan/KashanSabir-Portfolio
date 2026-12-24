import type { ComponentProps, ReactNode } from "react";
import { localePath } from "@/i18n/config";
import { getLocale, getTranslate } from "@/i18n/server";
import { PendingLink } from "./pending-link";

/** A link to another page of this app. It stays in the language of the visitor. */
export async function AppLink({ href, ...props }: Omit<ComponentProps<typeof PendingLink>, "href"> & { href: string }) {
  return <PendingLink href={localePath(await getLocale(), href)} {...props} />;
}

/** A link to another website. */
export async function OutLink({ href, className = "link", children }: { href: string; className?: string; children: ReactNode }) {
  const t = await getTranslate();
  return (
    <a href={href} target="_blank" rel="noopener" className={className}>
      {children}
      <span className="sr-only">{t("nav.newTab")}</span>
    </a>
  );
}
