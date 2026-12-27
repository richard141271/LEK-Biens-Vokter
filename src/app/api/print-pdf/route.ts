import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Server-side PDF-generering ved hjelp av Puppeteer/Chromium.
 *
 * Klienten sender den rendrede HTML-en for utskriftsvisningen + base-URL.
 * Serveren setter den inn i et fullstendig HTML-dokument med <base>-tag
 * slik at相对 CSS/JS-loader riktig, og genererer PDF med print-media
 * (Tailwind `print:`-klasser brukes automatisk av page.pdf()).
 *
 * PDF-en returneres med Content-Disposition: attachment, noe som trigget
 * en naturlig nettleser-nedlasting på ALLE plattformer (inkl. iOS) uten
 * blob-URL-er, popup-blokkering eller <a download>-problemer.
 */
export async function POST(req: NextRequest) {
  let browser;
  try {
    const { html, baseUrl, filename } = await req.json();

    if (!html || typeof html !== 'string') {
      return NextResponse.json({ error: 'Manglende html' }, { status: 400 });
    }

    // Sett sammen et fullstendig HTML-dokument
    // <base> sørger for at相对 CSS-lenker (/_next/static/...) løses riktig
    const fullHtml = `<!DOCTYPE html><html><head><base href="${baseUrl || ''}"><meta charset="utf-8"></head><body>${html}</body></html>`;

    // Start Chromium (samme mønster som andre PDF-ruter i prosjektet).
    // Bruker systemets chromium via PUPPETEER_EXECUTABLE_PATH (Docker setter
    // dette til /usr/bin/chromium). @sparticuz/chromium sin pakke chromium
    // er kompatibilitetsproblematisk på Alpine, så vi bruker systemets.
    if (process.env.NODE_ENV === 'production') {
      const puppeteerCore = require('puppeteer-core');
      browser = await puppeteerCore.launch({
        executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/usr/bin/chromium',
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
        headless: 'new',
      });
    } else {
      const puppeteer = require('puppeteer');
      browser = await puppeteer.launch({ headless: 'new' });
    }

    const page = await browser.newPage();
    // Vent på at alle ressurser (CSS, bilder) er lastet
    await page.setContent(fullHtml, { waitUntil: 'networkidle0' });

    // page.pdf() bruker print-media som standard → Tailwind print:-klasser
    // (print:hidden, print:block) brukes automatisk
    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
    });

    await browser.close();

    const safeFilename = (filename || 'utskrift.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'Content-Length': String(pdfBuffer.length),
      },
    });
  } catch (error) {
    console.error('PDF-generering feilet:', error);
    if (browser) {
      try { await browser.close(); } catch { /* ignore */ }
    }
    return NextResponse.json(
      { error: 'Kunne ikke generere PDF', details: String(error) },
      { status: 500 }
    );
  }
}
