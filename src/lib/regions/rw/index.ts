import type { Region } from "../types";
import { messages as rw } from "./messages";
import { messages as en } from "./messages.en";

// Rwanda: Kinyarwanda + engelsk, RAB/RICA, to regntider, afrikanske bier.
export const RW: Region = {
  code: "RW",
  name: "Rwanda",
  flag: "🇷🇼",
  defaultLanguage: "rw",
  languages: [
    { code: "rw", label: "Kinyarwanda", messages: rw },
    { code: "en", label: "English", messages: en },
  ],
  authorities: [
    { name: "RAB (Rwanda Agriculture Board)", url: "https://www.rab.gov.rw" },
    {
      name: "RICA (Rwanda Inspectorate, Competition & Consumer Protection)",
      url: "",
    },
  ],
  regulations: [
    {
      key: "rab-guidelines",
      title: "RAB beekeeping guidelines",
      summary:
        "Følg RAB-retningslinjer for kubestell og skadedyrkontroll. Risikoterskler for varroa: lav ≤3, middels 4–19, høy ≥20.",
    },
  ],
  seasons: [
    {
      name: "Itumba (regntid 1)",
      months: [3, 4, 5],
      focus: "Hovedtrekk, lav inngripen i kuben",
    },
    {
      name: "Umuhindo (regntid 2)",
      months: [9, 10, 11],
      focus: "Honningsesong",
    },
  ],
  beeSpecies: [
    "Apis mellifera scutellata",
    "Apis mellifera adansonii",
  ],
  pests: ["Varroa destructor", "Small hive beetle", "Ants"],
  dateFormat: "dd/MM/yyyy",
  units: { area: "m²", volume: "L", currency: "RWF" },
};
