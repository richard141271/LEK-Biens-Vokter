'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { DEFAULT_REGION, getRegion, type Region, type RegionCode } from "@/lib/regions";

// Nøkler for lagring i localStorage (språk/region huskes mellom besøk).
const STORAGE_REGION = "lek.region";
const STORAGE_LANGUAGE = "lek.language";

type LanguageContextValue = {
  region: Region; // aktiv region (metadata: myndigheter, sesonger, bier ...)
  regionCode: RegionCode;
  languageCode: string; // "nb" | "rw" | "en"
  setRegionCode: (code: RegionCode) => void;
  setLanguageCode: (code: string) => void;
  t: (key: string) => string; // slå opp tekst på aktivt språk
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [regionCode, setRegionCodeState] = useState<RegionCode>(DEFAULT_REGION);
  const [languageCode, setLanguageCodeState] = useState<string>(
    getRegion(DEFAULT_REGION).defaultLanguage
  );

  // Les lagrede valg fra localStorage ved oppstart.
  useEffect(() => {
    const storedRegion = localStorage.getItem(STORAGE_REGION) as RegionCode | null;
    const nextRegion: RegionCode =
      storedRegion === "NO" || storedRegion === "RW" ? storedRegion : DEFAULT_REGION;
    setRegionCodeState(nextRegion);

    const region = getRegion(nextRegion);
    const storedLang = localStorage.getItem(STORAGE_LANGUAGE);
    const lang = region.languages.some((l) => l.code === storedLang)
      ? (storedLang as string)
      : region.defaultLanguage;
    setLanguageCodeState(lang);
  }, []);

  const region = useMemo(() => getRegion(regionCode), [regionCode]);
  const noMessages = useMemo(
    () => getRegion("NO").languages.find((l) => l.code === "nb")?.messages ?? {},
    []
  );

  const setRegionCode = useCallback((code: RegionCode) => {
    const next = getRegion(code);
    setRegionCodeState(code);
    setLanguageCodeState(next.defaultLanguage);
    localStorage.setItem(STORAGE_REGION, code);
    localStorage.setItem(STORAGE_LANGUAGE, next.defaultLanguage);
  }, []);

  const setLanguageCode = useCallback((code: string) => {
    setLanguageCodeState(code);
    localStorage.setItem(STORAGE_LANGUAGE, code);
  }, []);

  // Fallback-kjede: aktivt språk → engelsk → norsk → nøkkelen selv (synlig hull).
  const t = useCallback(
    (key: string) => {
      const active = region.languages.find((l) => l.code === languageCode)?.messages;
      const en = region.languages.find((l) => l.code === "en")?.messages;
      return active?.[key] ?? en?.[key] ?? noMessages[key] ?? key;
    },
    [region, languageCode, noMessages]
  );

  const value = useMemo(
    () => ({ region, regionCode, languageCode, setRegionCode, setLanguageCode, t }),
    [region, regionCode, languageCode, setRegionCode, setLanguageCode, t]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useRegion() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useRegion må brukes innenfor en LanguageProvider");
  return ctx;
}
