import { domToCanvas } from 'modern-screenshot';
import { jsPDF } from 'jspdf';

/**
 * Generer et unikt filnavn for en PDF-utskrift.
 * Format: <label>_<identifier>_<YYYY-MM-DD_HHmm>.pdf
 * Eksempel: Varroa-rapport_KUBE-001_2026-12-27_2335.pdf
 */
export function makePrintFilename(label: string, identifier?: string): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}`;

  const safe = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // fjern diakritiske tegn (æøå → aeo)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '');

  const parts = [label, identifier, timestamp]
    .filter(Boolean)
    .map((s) => safe(String(s)));

  return `${parts.join('_')}.pdf`;
}

/**
 * Skriv ut hele siden (document.body) som en PDF og åpne den i en ny fane.
 *
 * VIKTIG (iOS): `window.open()` må kalles **synkront** innenfor brukerens
 * klikk-gesture. Hvis den kalles etter en `await`, blokkerer iOS popup-en
 * (ingen feil, men ingenting skjer).
 *
 * Derfor må kallet åpne vinduet med en gang:
 *   const printWin = window.open('', '_blank');
 *   ...
 *   await printPageToPdf(filename, printWin);
 *
 * `printPageToPdf` navigerer deretter det forhåndsåpnede vinduet til PDF-en.
 *
 * Funksjonen simulerer print-media ved å:
 *   - Vise alle elementer med klassen `print:block`
 *   - Skjule alle elementer med klassen `print:hidden`
 *   - Skjule navigasjon/header/footer (matching globals.css @media print)
 *
 * Vi bruker `modern-screenshot` (ikke html2canvas) fordi den støtter moderne
 * CSS-funksjoner som `oklch()` som Tailwind v4 bruker.
 *
 * @param filename Navn på PDF-filen (bruk makePrintFilename for unikt navn)
 * @param targetWindow Et forhåndsåpnet vindu (window.open('', '_blank') kalt
 *                     synkront i click-handleren). Hvis ikke oppgitt, åpnes
 *                     vinduet her (fungerer kun på desktop, ikke iOS).
 */
export async function printPageToPdf(filename: string, targetWindow?: Window | null): Promise<void> {
  // Hvis ingen vindu er gitt, åpne ett her (fungerer kun hvis vi er innenfor
  // en user gesture — på iOS må kallet åpne vinduet før await).
  const win = targetWindow ?? window.open('', '_blank');
  if (!win) {
    throw new Error('POPUP_BLOCKED');
  }

  const canvas = await domToCanvas(document.body, {
    scale: 2,
    backgroundColor: '#ffffff',
    onclone: (clonedDoc: Document) => {
      // Simuler print-media på den klonede DOM-en
      // 1. Vis elementer med print:block
      clonedDoc.querySelectorAll('.print\\:block').forEach((el) => {
        (el as HTMLElement).style.display = 'block';
      });
      // 2. Skjul elementer med print:hidden
      clonedDoc.querySelectorAll('.print\\:hidden').forEach((el) => {
        (el as HTMLElement).style.display = 'none';
      });
      // 3. Skjul standard navigasjon/headere (matching globals.css @media print)
      clonedDoc
        .querySelectorAll('nav, aside, header:not(.print-header), footer, .sidebar, .no-print')
        .forEach((el) => {
          (el as HTMLElement).style.display = 'none';
        });
    },
  } as any);

  const imgData = canvas.toDataURL('image/png');

  // A4 i mm
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();

  // Skaler bildet til sidens bredde
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  if (imgHeight <= pageHeight) {
    // Én side
    pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, imgHeight);
  } else {
    // Flere sider — del bildet opp
    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 0) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }
  }

  pdf.setProperties({
    title: filename.replace(/\.pdf$/, ''),
    subject: 'LEK-Biens Vokter utskrift',
    creator: 'LEK-Biens Vokter',
  });

  // Naviger det forhåndsåpnede vinduet til PDF-en
  const blob = pdf.output('blob');
  const url = URL.createObjectURL(blob);
  win.location.href = url;

  // Rydd opp blob URL-en etter et øyeblikk
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
