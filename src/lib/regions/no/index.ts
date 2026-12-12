import type { Region } from "../types";
import { messages } from "./messages";

// Norge: ett språk (bokmål), Mattilsynet, én sesong (sommer), norske bier og varroa.
export const NO: Region = {
  code: "NO",
  name: "Norge",
  flag: "🇳🇴",
  defaultLanguage: "nb",
  languages: [{ code: "nb", label: "Norsk", messages }],
  authorities: [{ name: "Mattilsynet", url: "https://www.mattilsynet.no" }],
  regulations: [
    {
      key: "biehelseregisteret",
      title: "Biehelseregisteret",
      summary: "Rapportering til Mattilsynet ved sykdom.",
    },
  ],
  seasons: [{ name: "Sommer", months: [5, 6, 7, 8], focus: "Honningsesong" }],
  beeSpecies: ["Apis mellifera mellifera"],
  pests: ["Varroa destructor"],
  dateFormat: "dd.MM.yyyy",
  units: { area: "m²", volume: "L", currency: "NOK" },
};
