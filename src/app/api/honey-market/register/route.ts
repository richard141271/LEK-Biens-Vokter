import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function asString(v: any) {
  return typeof v === 'string' ? v : '';
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPhone(phone: string) {
  // Tillatt: 8 siffer (Norge) eller internasjonalt format
  const cleaned = phone.replace(/[\s\-+]/g, '');
  return /^\d{8,15}$/.test(cleaned);
}

// Generer et tilfeldig midlertidig passord
function generateTempPassword() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$';
  let pass = '';
  for (let i = 0; i < 16; i++) {
    pass += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pass;
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const email = asString(body?.email).trim().toLowerCase();
    const fullName = asString(body?.fullName).trim();
    const phone = asString(body?.phone).trim();

    if (!email || !isValidEmail(email)) {
      return NextResponse.json({ error: 'Ugyldig e-postadresse' }, { status: 400 });
    }
    if (!fullName || fullName.length < 2) {
      return NextResponse.json({ error: 'Vennligst oppgi navn' }, { status: 400 });
    }
    if (!phone || !isValidPhone(phone)) {
      return NextResponse.json({ error: 'Vennligst oppgi et gyldig telefonnummer' }, { status: 400 });
    }

    const admin = await createAdminClient();

    // Opprett auth-bruker med midlertidig passord
    const tempPassword = generateTempPassword();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: 'market_visitor',
      },
    });

    if (error) {
      const msg = String(error.message || '');
      const alreadyExists =
        msg.toLowerCase().includes('already registered') ||
        msg.toLowerCase().includes('already') ||
        msg.toLowerCase().includes('exists');

      if (alreadyExists) {
        // Bruker finnes allerede - logg inn istedenfor
        return NextResponse.json({
          success: true,
          exists: true,
          message: 'Du har allerede en konto. Vennligst logg inn.',
        });
      }

      return NextResponse.json({ error: msg || 'Kunne ikke opprette konto' }, { status: 500 });
    }

    const userId = data.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Kunne ikke opprette konto' }, { status: 500 });
    }

    // Opprett profil med market_visitor-rolle via RPC
    const { error: profileError } = await admin.rpc('create_market_visitor_profile', {
      p_user_id: userId,
      p_full_name: fullName,
      p_phone: phone,
    });

    if (profileError) {
      console.error('Kunne ikke opprette profil for markedsbesøker:', profileError);
      // Ikke returner feil - brukeren er opprettet, profilen kan fikses senere
    }

    // Send passord-reset e-post slik at brukeren kan sette eget passord
    await admin.auth.resetPasswordForEmail(email).catch((e) => {
      console.error('Kunne ikke sende passord-reset e-post:', e);
    });

    return NextResponse.json({
      success: true,
      created: true,
      message: 'Konto opprettet! Sjekk e-posten din for å sette passord.',
    });
  } catch (e: any) {
    console.error('[API][honey-market/register] Feil:', e?.message || e);
    return NextResponse.json(
      { error: e?.message || 'Kunne ikke opprette konto' },
      { status: 500 }
    );
  }
}
