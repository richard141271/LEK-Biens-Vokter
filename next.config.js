const withSerwist = require("@serwist/next").default({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  reloadOnOnline: true,
  disable: process.env.NODE_ENV !== "production",
  // Ekskluder brukerinnhold fra precache (mellomrom/spesialtegn i
  // filnavn forårsaker 404 under SW-installasjon -> SW installeres aldri,
  // og klienten sitter fast med gammel JS som bruker CacheFirst på statiske chunks).
  exclude: [
    /\.DS_Store$/,
    /^BARNA\//,
    /^BILDER\//,
    /^KL.*R\//,
    /^Temadag plakater\//,
    /^varroa-samples\//,
    /^images\//,
    /^IMG_\d+\.(JPG|PNG)$/,
    /^logo\.png$/,
    /^icon-192\.png$/,
    /^icon-512\.png$/,
  ],
});

let buildRevision =
  process.env.NEXT_PUBLIC_BUILD_REVISION ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.GITHUB_SHA ||
  "";

if (!buildRevision) {
  try {
    const { execSync } = require("child_process");
    buildRevision = String(execSync("git rev-parse HEAD")).trim();
  } catch {}
}

if (!buildRevision) {
  buildRevision = String(Date.now());
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_BUILD_REVISION: buildRevision,
  },
  transpilePackages: [
    "@react-leaflet/core",
    "@supabase/auth-js",
    "@supabase/functions-js",
    "@supabase/postgrest-js",
    "@supabase/realtime-js",
    "@supabase/storage-js",
    "@supabase/ssr",
    "@supabase/supabase-js",
    "fast-png",
    "heic2any",
    "html2canvas",
    "iceberg-js",
    "jspdf",
    "react-leaflet",
    "tailwind-merge",
  ],
  serverExternalPackages: ["puppeteer", "@sparticuz/chromium"],
  async headers() {
    const noCacheHeaders = [
      { key: "Cache-Control", value: "public, max-age=0, must-revalidate" },
    ];

    return [
      {
        source: "/sw.js",
        headers: [
          ...noCacheHeaders,
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/manifest.json",
        headers: noCacheHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/mattillsynet",
        destination: "/mattilsynet",
        permanent: true,
      },
    ];
  },
};

module.exports = withSerwist(nextConfig);
