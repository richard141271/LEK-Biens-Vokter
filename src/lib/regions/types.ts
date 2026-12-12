// Regionlaget styrer alt som er landavhengig (språk, myndigheter, regelverk,
// sesonger, bier, skadedyr, enheter). Regionen er "rot" — språk er ett av flere lag.

export type RegionCode = "NO" | "RW";

export type Language = {
  code: string; // "nb" | "rw" | "en"
  label: string; // "Norsk" | "Kinyarwanda" | "English"
  messages: Record<string, string>;
};

export type Authority = { name: string; url: string };

export type Regulation = { key: string; title: string; summary: string };

export type Season = { name: string; months: number[]; focus: string };

export type Region = {
  code: RegionCode;
  name: string; // "Norge" | "Rwanda"
  flag: string; // emoji
  languages: Language[];
  defaultLanguage: string; // "nb" | "rw"
  authorities: Authority[];
  regulations: Regulation[];
  seasons: Season[];
  beeSpecies: string[];
  pests: string[];
  dateFormat: string; // "dd.MM.yyyy" | "dd/MM/yyyy"
  units: { area: string; volume: string; currency: string };
};
