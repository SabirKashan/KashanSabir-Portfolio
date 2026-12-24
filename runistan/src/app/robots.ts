import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { site } from "@/config/site";

/** Pages about one person are not blocked here. They say "noindex", and Google has to read that. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  // The address of the site comes from the server that runs the app, not from the computer that built it.
  await connection();
  const closed = ["/admin", "/settings", "/me", "/sign-in"];
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [...closed, ...closed.map((path) => `/ur${path}`), "/auth/", "/lang/", "/my-data", "/share/"],
    },
    sitemap: `${site.url}/sitemap.xml`,
  };
}
