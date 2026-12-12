import type { Region, RegionCode } from "./types";
import { NO } from "./no";
import { RW } from "./rw";

export const regions: Record<RegionCode, Region> = { NO, RW };

// Standardregion for deployen. RW-appen setter NEXT_PUBLIC_APP_REGION=RW.
export const DEFAULT_REGION: RegionCode =
  process.env.NEXT_PUBLIC_APP_REGION === "RW" ? "RW" : "NO";

export function getRegion(code: string | null | undefined): Region {
  if (code === "RW" || code === "NO") return regions[code];
  return regions[DEFAULT_REGION];
}

export function listRegions(): Region[] {
  return [regions.NO, regions.RW];
}

export * from "./types";
