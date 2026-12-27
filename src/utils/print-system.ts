/**
 * Robust utskriftssystem for LEK-Biens Vokter.
 *
 * To metoder:
 *   1. printPage()        — window.print() (naturlig utskriftsdialog,
 *                           Lar deg "Lagre som PDF" på Mac / "Lagre til Filer" på iOS)
 *   2. downloadPdf(name)  — Genererer PDF på serveren via Puppeteer og
 *                           laster den ned som en ekte fil (Content-Disposition).
 *                           Fungerer på ALLE plattformer uten blob/popup-problemer.
 *
 * Gamle print-to-pdf.ts (domToCanvas + jsPDF) beholdes som backup inntil
 * dette systemet er verifisert.
 */

/**
 * Åpne nettleserens native utskriftsdialog.
 * På Mac kan man velge "Lagre som PDF" i dialogen.
 * På iOS åpnes utskriftsarket der man kan "Lagre til Filer".
 *
 * Setter document.title til et unikt filnavn slik at "Lagre som PDF"
 * får riktig forslag (f.eks. "Varroa-rapport_Bigard_2026-12-27_1430").
 *
 * @param label      Etikett for filnavnet (f.eks. "Varroa-rapport")
 * @param identifier Valgfri identifikator (f.eks. "KUBE-001")
 */
export function printPage(label?: string, identifier?: string): void {
  if (label) {
    // macOS print-dialog bruker document.title som forslag til filnavn.
    // Fjern .pdf-endelsen da macOS legger til den selv.
    const title = makePrintFilename(label, identifier).replace(/\.pdf$/i, '');
    const originalTitle = document.title;
    document.title = title;
    // Etter at printdialogen er lukket, gjenopprett original tittel.
    const restore = () => {
      document.title = originalTitle;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
  }
  window.print();
}

/**
 * Last ned nåværende side som PDF via server-side Puppeteer-generering.
 *
 * Klienten sender den rendrede HTML-en til /api/print-pdf som returnerer
 * PDF-en med Content-Disposition: attachment. Nettleseren laster filen ned
 * naturlig — ingen blob-URL, ingen popup-blokkering, ingen <a download>-bugs.
 *
 * @param label      Etikett for filnavnet (f.eks. "Varroa-rapport")
 * @param identifier Valgfri identifikator (f.eks. "KUBE-001")
 */
export async function downloadPdf(label: string, identifier?: string): Promise<void> {
  const filename = makePrintFilename(label, identifier);

  // Hent den rendrede HTML-en for hele dokumentet.
  // Tailwind print:-klasser og @media print i globals.css sørger for at
  // bare utskriftsinnholdet er synlig når Puppeteer genererer PDF-en
  // (page.pdf() bruker print-media som standard).
  const html = document.documentElement.outerHTML;
  const baseUrl = window.location.origin;

  const res = await fetch('/api/print-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ html, baseUrl, filename }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`PDF-generering feilet (${res.status}): ${text}`);
  }

  // Hent PDF-blob og last ned via en midlertidig <a>-tag.
  // Siden blob-en kommer fra en server-respons (ikke lokalt generert),
  // fungerer dette på alle plattformer.
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Generer et unikt filnavn for en PDF-utskrift.
 * Format: <label>_<identifier>_<YYYY-MM-DD_HHmm>.pdf
 */
export function makePrintFilename(label: string, identifier?: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;

  const safe = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');

  const parts = [label, identifier, timestamp]
    .filter(Boolean)
    .map((s) => safe(String(s)));

  return `${parts.join('_')}.pdf`;
}
