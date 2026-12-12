// Server-side auto-oversettelse av tilbakemeldinger til norsk.
// Bruker DeepL (TRANSLATE_API_KEY). Feiler trygt: returnerer "" hvis nøkkel mangler
// eller tjenesten svarer med feil — da lagres tilbakemeldingen uten oversettelse.

const DEEPL_URL = "https://api-free.deepl.com/v2/translate";

function isLikelyNorwegian(text: string): boolean {
  const t = text.toLowerCase();
  return /\b(og|ikke|jeg|er|det|som|har|til|med)\b/.test(t);
}

export function detectLanguage(text: string): string {
  const t = text.toLowerCase();
  if (/\b(na|ku|mu|cyane|amazi|ubuki|inzuki|amasanduku)\b/.test(t)) return "rw";
  if (/\b(the|and|is|are|hive|bee|honey|apiary)\b/.test(t)) return "en";
  if (isLikelyNorwegian(text)) return "nb";
  return "en";
}

export async function translateToNorwegian(
  text: string,
  sourceLanguage: string
): Promise<string> {
  if (!text.trim()) return "";
  if (sourceLanguage === "nb" || sourceLanguage === "no") return text;
  if (isLikelyNorwegian(text)) return text;

  const key = process.env.TRANSLATE_API_KEY;
  if (!key) return "";

  try {
    const res = await fetch(DEEPL_URL, {
      method: "POST",
      headers: {
        Authorization: `DeepL-Auth-Key ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ text: [text], target_lang: "NB" }),
    });
    if (!res.ok) return "";
    const data = await res.json();
    return data?.translations?.[0]?.text ?? "";
  } catch {
    return "";
  }
}
