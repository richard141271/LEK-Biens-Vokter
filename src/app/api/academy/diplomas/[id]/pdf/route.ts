import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Server-side PDF-generering av LEK-Bieakademiet™-diplom.
 *
 * Henter diplomet (BK_diplomas-raden inneholder et frosset snapshot av
 * alle diplomvariablene), verifiserer at innlogget bruker eier diplomet
 * eller er akademi-staff, genererer QR-kode mot verifiseringssiden og
 * rendrer en A4-landsside med Puppeteer/Chromium.
 *
 * Søkerens identitet sjekkes med server-klienten (RLS), mens selve
 * diplomet hentes med service-role slik at vi kan lese raden uavhengig
 * av RLS og samtidig gjøre vår egen tilgangskontroll.
 */

function escapeHtml(s: string | null | undefined): string {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleDateString('nb-NO', {
      day: '2-digit', month: 'long', year: 'numeric',
    });
  } catch {
    return iso;
  }
}

function resolveOrigin(req: NextRequest): string {
  const rawHost =
    req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host;
  const host = (rawHost.split(',')[0] || '').trim();
  const proto = (req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '') || 'https').split(',')[0].trim();
  return `${proto}://${host}`;
}

async function isStaff(admin: any, userId: string): Promise<boolean> {
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();
  if (profile?.role === 'admin') return true;

  const { data: roles } = await admin
    .from('user_roles')
    .select('role_key')
    .eq('user_id', userId);
  return Array.isArray(roles) && roles.some((r: any) =>
    ['bk_instructor', 'bk_course_admin', 'bk_certifier'].includes(r.role_key)
  );
}

function buildDiplomaHtml(d: any, qrDataUrl: string, verifyUrl: string): string {
  const holder = escapeHtml(d.holder_name || 'Navn ikke registrert');
  const course = escapeHtml(d.course_title || 'Kurs');
  const version = d.course_version ? `v${escapeHtml(String(d.course_version))}` : '';
  const scope = d.scope_hours != null ? `${d.scope_hours} timer` : '—';
  const practical = d.practical_hours != null ? `${d.practical_hours} timer` : '0 timer';
  const issuedDate = formatDate(d.issued_at);
  const number = escapeHtml(d.diploma_number);
  const place = escapeHtml(d.issued_place || '');
  const signedBy = escapeHtml(d.signed_by || 'LEK-Bieakademiet™');

  return `<!DOCTYPE html>
<html lang="nb">
<head>
<meta charset="utf-8">
<style>
  @page { size: A4 landscape; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    width: 297mm; height: 210mm;
    font-family: Georgia, 'Times New Roman', serif;
    color: #f5efdc;
    background: #0f3d26;
  }
  .diploma {
    position: relative;
    width: 100%; height: 100%;
    padding: 14mm;
    background:
      radial-gradient(circle at 50% 0%, rgba(212,175,55,0.16), transparent 60%),
      linear-gradient(135deg, #0f3d26 0%, #12503a 45%, #0f3d26 100%);
  }
  .honeycomb {
    position: absolute; inset: 0;
    opacity: 0.06;
  }
  .frame {
    position: relative;
    width: 100%; height: 100%;
    border: 3px double #d4af37;
    border-radius: 4px;
    padding: 12mm 16mm;
    display: flex; flex-direction: column;
    align-items: center; justify-content: space-between;
    text-align: center;
  }
  .bee { font-size: 30px; line-height: 1; }
  .title {
    font-size: 34px; letter-spacing: 3px; margin: 4px 0 2px;
    color: #f4d77a; text-transform: uppercase;
    font-weight: 700;
  }
  .subtitle {
    font-size: 13px; letter-spacing: 6px; text-transform: uppercase;
    color: #c9b98a; margin: 0 0 10px;
  }
  .preamble { font-size: 14px; color: #d8cfae; margin: 0; }
  .name {
    font-size: 46px; margin: 10px 0 6px;
    color: #ffffff; font-style: italic;
    border-bottom: 1px solid rgba(212,175,55,0.5);
    padding-bottom: 6px; display: inline-block;
  }
  .award { font-size: 16px; color: #d8cfae; margin: 4px 0; }
  .course {
    font-size: 26px; color: #f4d77a; margin: 2px 0 4px; font-weight: 700;
  }
  .meta {
    display: flex; gap: 26px; justify-content: center;
    font-size: 13px; color: #c9b98a; margin-top: 8px;
  }
  .meta b { color: #ffffff; font-weight: 600; }
  .bottom {
    display: flex; align-items: flex-end; justify-content: space-between;
    width: 100%; margin-top: 8px;
  }
  .sign { text-align: center; min-width: 60mm; }
  .sign .line { border-top: 1px solid rgba(212,175,55,0.6); margin-bottom: 4px; }
  .sign .who { font-size: 13px; color: #ffffff; }
  .sign .role { font-size: 11px; color: #c9b98a; }
  .qr { text-align: center; }
  .qr img { width: 28mm; height: 28mm; background: #fff; padding: 2mm; border-radius: 2px; }
  .qr .cap { font-size: 9px; color: #c9b98a; margin-top: 2px; letter-spacing: 1px; }
  .footer {
    font-size: 10px; color: #a9b599; letter-spacing: 2px;
    text-transform: uppercase;
  }
</style>
</head>
<body>
  <div class="diploma">
    <svg class="honeycomb" xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">
      <defs>
        <pattern id="hc" width="46" height="80" patternUnits="userSpaceOnUse" patternTransform="scale(1.1)">
          <path d="M23 0 L46 13 L46 40 L23 53 L0 40 L0 13 Z" fill="none" stroke="#f4d77a" stroke-width="1.2"/>
          <path d="M46 40 L46 67 L23 80 L0 67 L0 40" fill="none" stroke="#f4d77a" stroke-width="1.2"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hc)"/>
    </svg>
    <div class="frame">
      <div>
        <div class="bee">🐝</div>
        <div class="title">Diplom</div>
        <div class="subtitle">LEK-Bieakademiet™</div>
      </div>

      <div style="flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center;">
        <p class="preamble">Dette bekrefter at</p>
        <div class="name">${holder}</div>
        <p class="award">har fullført og bestått</p>
        <div class="course">${course}${version ? ` <span style="font-size:15px;color:#c9b98a;">(${version})</span>` : ''}</div>
        <div class="meta">
          <span>Omfang: <b>${scope}</b></span>
          <span>Praksis: <b>${practical}</b></span>
          <span>Dato: <b>${issuedDate}</b></span>
        </div>
      </div>

      <div style="width:100%;">
        <div class="bottom">
          <div class="sign">
            <div class="line"></div>
            <div class="who">${signedBy}</div>
            <div class="role">Kursansvarlig${place ? ` · ${place}` : ''}</div>
          </div>
          <div class="qr">
            <img src="${qrDataUrl}" alt="Verifiserings-QR">
            <div class="cap">SKAN FOR Å VERIFISERE</div>
          </div>
        </div>
        <div class="footer" style="margin-top:10px;">Diplomnummer ${number} · Verifiser: ${escapeHtml(verifyUrl)}</div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let browser;
  try {
    // 1. Innlogget bruker
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: 'Ikke innlogget' }, { status: 401 });
    }

    // 2. Hent diplomet (service-role) + tilgangskontroll
    const admin = createAdminClient();
    const { data: diploma, error } = await admin
      .from('bk_diplomas')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error || !diploma) {
      return NextResponse.json({ error: 'Diplom ikke funnet' }, { status: 404 });
    }

    const { data: enrollment } = await admin
      .from('bk_enrollments')
      .select('user_id')
      .eq('id', diploma.enrollment_id)
      .maybeSingle();

    const owner = enrollment?.user_id === user.id;
    if (!owner && !(await isStaff(admin, user.id))) {
      return NextResponse.json({ error: 'Ingen tilgang' }, { status: 403 });
    }

    // 3. QR-kode mot verifiseringssiden
    const verifyUrl = `${resolveOrigin(req)}/verifiser/${diploma.diploma_number}`;
    const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
      margin: 1,
      width: 240,
      color: { dark: '#0f3d26', light: '#ffffff' },
    });

    const html = buildDiplomaHtml(diploma, qrDataUrl, verifyUrl);

    // 4. PDF via Puppeteer/Chromium (samme mønster som print-pdf)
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
    await page.setContent(html, { waitUntil: 'load', timeout: 20000 });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    });

    await browser.close();

    const safeFilename = `diplom-${diploma.diploma_number}.pdf`.replace(/[^a-zA-Z0-9._-]/g, '_');

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeFilename}"`,
        'Content-Length': String(pdfBuffer.length),
      },
    });
  } catch (error) {
    console.error('Diplom-PDF feilet:', error);
    if (browser) {
      try { await browser.close(); } catch { /* ignore */ }
    }
    return NextResponse.json(
      { error: 'Kunne ikke generere diplom-PDF', details: String(error) },
      { status: 500 }
    );
  }
}
