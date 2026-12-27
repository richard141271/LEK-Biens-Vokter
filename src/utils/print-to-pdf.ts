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

/** Sjekk om enheten kjører iOS (iPhone/iPad) inkl. iPadOS desktop-mode. */
function isIOS(): boolean {
  const ua = navigator.userAgent || '';
  if (/iPad|iPhone|iPod/.test(ua)) return true;
  // iPadOS 13+ masquerer som Mac men har touch
  return (
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1
  );
}

/**
 * Åpne eller last ned en PDF-blob på en plattform-sikker måte.
 *
 * iOS tillater ikke å navigere et forhåndsåpnet tomt vindu til en blob:-URL,
 * og `window.open(blobUrl)` blir blokkert etter en `await`. Derfor bruker vi
 * en `<a download>`-klikk på iOS (samme mønster som `doc.save()` /
 * QR-etikett-funksjonen som allerede fungerer).
 *
 * På desktop åpner vi PDF-en i ny fane for forhåndsvisning.
 */
function deliverPdf(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);

  if (isIOS()) {
    // iOS: trigger nedlasting via <a download>
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } else {
    // Desktop: åpne i ny fane for forhåndsvisning
    const win = window.open(url, '_blank');
    if (!win) {
      // Fallback hvis popup-blokkert: last ned istedenfor
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }

  // Rydd opp blob URL-en etter et øyeblikk
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/**
 * Skriv ut hele siden (document.body) som en PDF.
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
 */
export async function printPageToPdf(filename: string): Promise<void> {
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

  const blob = pdf.output('blob');
  deliverPdf(blob, filename);
}
