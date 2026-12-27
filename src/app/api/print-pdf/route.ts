import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Server-side PDF-generering ved hjelp av Puppeteer/Chromium.
 *
 * Klienten sender den rendrede HTML-en for utskriftsvisningen + base-URL.
 * Serveren stripper <script>-tagger (forhindrer at React/Supabase kjører
 * på nytt og holder nettverkstilkoblinger åpne), injiserer <base> slik at
 * CSS/JS lenker løses riktig, og genererer PDF med print-media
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

    // 1. Fjern alle <script> og <noscript> tagger.
    //    Disse vil prøve å kjøre på nytt i Puppeteer, gjøre API-kall,
    //    opprette websockets osv. som forhindrer at siden blir "ferdig".
    let cleaned = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');
    cleaned = cleaned.replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, '');
    // Fjern også on* event handlers for å unngå kjøring
    cleaned = cleaned.replace(/\son\w+\s*=\s*"[^"]*"/gi, '');
    cleaned = cleaned.replace(/\son\w+\s*=\s*'[^']*'/gi, '');

    // 2. Bygg fullstendig HTML-dokument.
    //    Hvis klienten sendte hele <html>-elementet (documentElement.outerHTML),
    //    pakker vi det ikke inn i en ny <html> (det gir ugyldig nesting).
    const hasHtmlTag = /<html[\s>]/i.test(cleaned);
    const baseTag = `<base href="${baseUrl || ''}">`;
    let fullHtml: string;

    if (hasHtmlTag) {
      // Injiser <base> i <head> (eller lag <head> hvis det mangler)
      if (/<head[\s>]/i.test(cleaned)) {
        fullHtml = cleaned.replace(/<head([^>]*)>/i, `<head$1>${baseTag}`);
      } else {
        fullHtml = cleaned.replace(/<html([^>]*)>/i, `<html$1><head>${baseTag}</head>`);
      }
    } else {
      fullHtml = `<!DOCTYPE html><html><head>${baseTag}<meta charset="utf-8"></head><body>${cleaned}</body></html>`;
    }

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
    // Bruker 'load' i stedet for 'networkidle0'. Ettersom vi har strippet
    // alle scripts, er det ingen vedvarende nettverkstilkoblinger.
    // 'load' venter på at CSS og bilder er lastet.
    await page.setContent(fullHtml, { waitUntil: 'load', timeout: 20000 });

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
