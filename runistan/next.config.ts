import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // A ready-made page is renewed after 5 minutes (see app/[locale]/visitor). When nobody came for a while,
  // the next visitor waits for a new one: nobody ever reads advice about the air that is 15 minutes old.
  expireTime: 900,
  // Draws the preview images and the share card. It has native code, so it stays outside the bundle.
  serverExternalPackages: ["@napi-rs/canvas"],
  // A host that copies only the files it can trace also needs the fonts for those images.
  outputFileTracingIncludes: {
    "/og/**": ["./assets/fonts/*.ttf"],
    "/medal/**": ["./assets/fonts/*.ttf"],
    "/share/**": ["./assets/fonts/*.ttf"],
  },
  experimental: {
    // Room for a result file with 10,000 rows.
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
      ],
    },
    // Search engines ask for these all day. The network of the host keeps them for an hour.
    ...["/robots.txt", "/sitemap.xml"].map((source) => ({
      source,
      headers: [{ key: "CDN-Cache-Control", value: "public, max-age=3600" }],
    })),
  ],
};

export default nextConfig;
