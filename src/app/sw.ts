import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { CacheFirst, NetworkFirst, NetworkOnly, Serwist, StaleWhileRevalidate } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: WorkerGlobalScope & typeof globalThis;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  fallbacks: {
    entries: [
      {
        // Bruk den statiske offline.html (som er precachet) i stedet for
        // /offline-routen (som ikke er cachet). Når en navigasjon feiler
        // offline, ser brukeren en riktig offline-side i stedet for
        // nettleserens generiske "no internet"-side.
        url: "/offline.html",
        matcher: ({ request }) => request.mode === "navigate",
      },
    ],
  },
  runtimeCaching: [
    // ALL non-GET requests (POST/PUT/DELETE, inkludert server actions)
    // må gå direkte til nettverket. Cache API støtter ikke caching av
    // non-GET-responser, og serwist-handlere returnerer "no-response"
    // hvis de prøver. Uten denne regelen vil alle server actions (f.eks.
    // submitSicknessReport) feile med "no-response".
    {
      matcher: ({ request }) => request.method !== "GET",
      handler: new NetworkOnly(),
    },
    {
      matcher: /^https:\/\/fonts\.(?:gstatic|googleapis)\.com\/.*/i,
      handler: new CacheFirst({
        cacheName: "google-fonts",
      }),
    },
    {
      matcher: /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,
      handler: new StaleWhileRevalidate({
        cacheName: "static-font-assets",
      }),
    },
    {
      matcher: /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      handler: new StaleWhileRevalidate({
        cacheName: "static-image-assets",
      }),
    },
    {
      matcher: /\/_next\/image\?url=.+$/i,
      handler: new StaleWhileRevalidate({
        cacheName: "next-image",
      }),
    },
    {
      matcher: /\.(?:mp3|wav|ogg)$/i,
      handler: new CacheFirst({
        cacheName: "static-audio-assets",
      }),
    },
    {
      matcher: /\.(?:css|less)$/i,
      handler: new StaleWhileRevalidate({
        cacheName: "static-style-assets",
      }),
    },
    // JS-chunks (/_next/static/*.js) inneholder server-action-hasjer som
    // endres ved hver deploy. CacheFirst ville gitt gamle chunks med ugyldige
    // hasher → "Server Action not found". Bruk NetworkFirst slik at nye
    // chunks alltid hentes etter deploy, med cache-fallback når offline.
    {
      matcher: /\/_next\/static.+\.js$/i,
      handler: new NetworkFirst({
        cacheName: "next-static-js-assets-v2",
        networkTimeoutSeconds: 10,
      }),
    },
    {
      matcher: /\.(?:js)$/i,
      handler: new NetworkFirst({
        cacheName: "static-js-assets-v2",
        networkTimeoutSeconds: 10,
      }),
    },
    {
      matcher: /\.(?:json|xml|csv)$/i,
      handler: new NetworkFirst({
        cacheName: "static-data-assets",
      }),
    },
    // Never cache cross-origin requests (e.g. Supabase API/auth calls)
    {
      matcher: ({ sameOrigin }) => !sameOrigin,
      handler: new NetworkOnly(),
    },
    // API-forespørsler returnerer alltid dynamiske data (f.eks.
    // varroa-innsendinger, admin-lister). IKKE cache dem — ellers
    // viser admin-siden gamle data etter nye innsendinger er laget.
    // Alltid gå direkte til nettverket.
    {
      matcher: ({ sameOrigin, url: { pathname } }) =>
        sameOrigin && pathname.startsWith("/api/"),
      handler: new NetworkOnly(),
    },
    // HTML-sider (navigasjon) og RSC-payloads inneholder server-action-hasjer
    // som endres ved hver deploy. Hvis disse caches, får brukeren gamle
    // action-hasjer → "Failed to find Server Action" og ingenting skjer ved
    // klikk på knapper som kaller server actions. Bruk NetworkFirst med kort
    // timeout slik at frisk HTML alltid hentes når nettet er oppe.
    {
      matcher: ({ request, sameOrigin, url: { pathname } }) =>
        sameOrigin &&
        !pathname.startsWith("/api/") &&
        (request.mode === "navigate" ||
          request.headers.get("RSC") === "1" ||
          request.headers.get("Content-Type")?.includes("text/html")),
      handler: new NetworkFirst({
        cacheName: "next-html-pages-v2",
        networkTimeoutSeconds: 3,
      }),
    },
    ...defaultCache,
  ],
});

serwist.addEventListeners();

// EKSTRA SIKKERHET: Slett ALLE gamle caches som ikke er v2.
// Dette sikrer at ingen utdaterte JS-chunks (med gamle server-action-hasjer)
// blir servert etter en deploy, selv om cleanupOutdatedCaches skulle savne
// noen runtime-caches.
self.addEventListener("activate", (event: any) => {
  event.waitUntil(
    caches.keys().then((cacheNames) =>
      Promise.all(
        cacheNames
          .filter((name) => !name.includes("-v2"))
          .map((name) => caches.delete(name)),
      ),
    ),
  );
});
