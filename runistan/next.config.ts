import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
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
  ],
};

export default nextConfig;
