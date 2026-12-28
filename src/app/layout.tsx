import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { headers } from "next/headers";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Birøkter-revolusjonen",
  description: "Fremtidens plattform for birøktere",
  manifest: "/manifest.json",
  themeColor: "#F79009",
};

export const viewport = {
  themeColor: "#F79009",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

import BottomNav from "@/components/BottomNav";
import DesktopNav from "@/components/DesktopNav";
import Header from "@/components/Header";
import MainLayout from "@/components/MainLayout";
import DemoModeBanner from "@/components/DemoModeBanner";
import AccountContextBanner from "@/components/AccountContextBanner";
import { CartProvider } from "@/context/CartContext";
import CartSidebar from "@/components/shop/CartSidebar";
import { PWAProvider } from "@/context/PWAContext";
import { OfflineProvider } from "@/context/OfflineContext";

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const h = await headers();
  const rawHost =
    h.get("x-forwarded-host") ||
    h.get("host") ||
    "";
  const host = rawHost.split(",")[0]?.trim().split(":")[0]?.toLowerCase() || "";
  const appEnv = process.env.NEXT_PUBLIC_APP_ENV || "";
  const isStockHost = host === "aksjer.lekbie.no" || host.startsWith("aksjer.");
  const invokePath = h.get("x-invoke-path") || "";
  const isKontrollRoute = invokePath.startsWith("/kontroll");
  const isStagingHost =
    appEnv === "staging" ||
    process.env.VERCEL_ENV === "preview" ||
    host === "staging.lekbie.no" ||
    host.endsWith(".staging.lekbie.no") ||
    host.startsWith("staging.") ||
    host.includes("lek-biens-vokter-staging") ||
    host.includes("-staging.");
  const isProdTest = appEnv === "prod-test";
  const isDemoEnabled =
    process.env.LEK_DEMO_ENABLED === "1" ||
    process.env.LEK_DEMO_ENABLED === "true" ||
    process.env.NEXT_PUBLIC_LEK_DEMO_ENABLED === "1" ||
    process.env.NEXT_PUBLIC_LEK_DEMO_ENABLED === "true";
  const shortCommitHash =
    process.env.NEXT_PUBLIC_BUILD_REVISION?.slice(0, 7) ||
    process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
    "ukjent";

  return (
    <html lang="no">
      <head>
        <link rel="icon" href="/icon.png" />
        <link rel="apple-touch-icon" href="/icon.png" />
        {isStockHost ? null : (
          <Script
            id="sw-register"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `
                (function () {
                  try {
                    if (!('serviceWorker' in navigator)) return;
                    // Last kun reload én gang når en ny SW tar over.
                    // sessionStorage sørger for at vi ikke havner i en reload-loop.
                    var swReloaded = sessionStorage.getItem('sw_reloaded');
                    var refreshing = false;
                    navigator.serviceWorker.addEventListener('controllerchange', function () {
                      if (refreshing || swReloaded) return;
                      refreshing = true;
                      sessionStorage.setItem('sw_reloaded', '1');
                      // Tøm kun runtime-cacher (ikke precache) før reload.
                      // precache-v2 inneholder app shell (offline.html, osv.)
                      // og må være intakt for at appen skal fungere offline.
                      if (caches && caches.keys) {
                        caches.keys().then(function (keys) {
                          return Promise.all(keys.filter(function (k) {
                            return !k.includes('precache');
                          }).map(function (k) { return caches.delete(k); }));
                        }).then(function () { window.location.reload(); });
                      } else {
                        window.location.reload();
                      }
                    });
                    navigator.serviceWorker.register('/sw.js?v=${process.env.NEXT_PUBLIC_BUILD_REVISION || Date.now()}', { scope: '/' }).then(function (reg) {
                      // IKKE kall reg.update() her — nettleseren sjekker
                      // automatisk for nye SW ved navigasjon, og manuell update()
                      // kan føre til reload-looper når det kombineres med
                      // controllerchange-reload.
                      if (reg.waiting) {
                        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
                      }
                      reg.addEventListener('updatefound', function () {
                        var installing = reg.installing;
                        if (!installing) return;
                        installing.addEventListener('statechange', function () {
                          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                            installing.postMessage({ type: 'SKIP_WAITING' });
                          }
                        });
                      });
                    }).catch(function () {});
                  } catch (e) {}
                })();
              `,
            }}
          />
        )}
      </head>
      <body className={`${inter.className} bg-gray-50`}>
        {isStockHost ? (
          children
        ) : (
          <PWAProvider>
            <OfflineProvider>
              <CartProvider>
                {isProdTest ? (
                  <div className="print:hidden bg-red-600 text-white text-xs font-semibold text-center py-1">
                    PROD
                  </div>
                ) : isStagingHost ? (
                  <div className="print:hidden bg-red-600 text-white text-[11px] font-semibold text-center py-1">
                    TESTMILJØ · {shortCommitHash}
                  </div>
                ) : null}
                <DesktopNav />
                <CartSidebar />

                <MainLayout>
                  <Header isStagingHost={isStagingHost} />
                  <DemoModeBanner isDemoAllowed={isStagingHost || isDemoEnabled} isStagingHost={isStagingHost} />
                  <AccountContextBanner />
                  {children}
                </MainLayout>

                <div className="md:hidden print:hidden">
                  <BottomNav />
                </div>

                {!isKontrollRoute && (
                  <footer className="py-4 text-center text-xs text-gray-400 pb-20 md:pl-64 print:hidden">
                    v0.1.2 · {shortCommitHash}
                  </footer>
                )}
              </CartProvider>
            </OfflineProvider>
          </PWAProvider>
        )}
      </body>
    </html>
  );
}
