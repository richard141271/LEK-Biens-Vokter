const withSerwist = require("@serwist/next").default({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  reloadOnOnline: true,
  disable: process.env.NODE_ENV !== "production",
  // Kun precache essensielle PWA-filer. IKKE inkluder brukerinnhold
  // (BARNA, BILDER, KLÆR, Temadag plakater, osv.) — filene har mellomrom
  // og spesialtegn i navnene som forårsaker 404 under SW-installasjon.
  // Når SW-installasjonen feiler, fortsetter den gamle SW-en å kjøre med
  // stale JS (CacheFirst på /_next/static/*.js) som igjen fører til
  // "Server Action not found".
  globPublicPatterns: [
    "fallback-*.js",
    "workbox-*.js",
    "manifest.json",
    "offline.html",
    "icon.png",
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
  serverExternalPackages: ["puppeteer", "@sparticuz/chromium", "@xenova/transformers"],
  webpack: (config) => {
    // onnxruntime-node krever glibc og fungerer ikke på Alpine.
    // Bytter til onnxruntime-web (WASM) som fungerer på Alpine.
    config.resolve.alias["onnxruntime-node"] = "onnxruntime-web";
    return config;
  },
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
