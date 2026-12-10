import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { getMailService } from '@/services/mail';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Ikke logget inn' }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const features = Array.isArray(body.features) ? body.features : [];

    const admin = await createAdminClient();

    // 1. Sett pilot_requested_at på profilen
    const { error: profileError } = await admin
      .from('profiles')
      .update({
        pilot_requested_at: new Date().toISOString(),
        pilot_requested_features: features,
      })
      .eq('id', user.id);

    if (profileError) throw profileError;

    // 2. Hent brukerens navn for varsel/e-post
    const { data: profile } = await admin
      .from('profiles')
      .select('full_name, email')
      .eq('id', user.id)
      .single();

    const userName = profile?.full_name || user.email || 'Ukjent bruker';
    const userEmail = profile?.email || user.email || '';

    // 3. Opprett admin-varsel (rød prikk)
    try {
      await admin.from('admin_notifications').insert({
        type: 'pilot_request',
        title: `Ny pilot-forespørsel: ${userName}`,
        body: `${userName} (${userEmail}) vil bli pilottester.${features.length > 0 ? `\nØnsker tilgang til: ${features.join(', ')}` : ''}`,
        user_id: user.id,
      });
    } catch (e) {
      console.error('Kunne ikke opprette admin-varsel:', e);
    }

    // 4. Send e-post til alle admins
    try {
      const { data: admins } = await admin
        .from('profiles')
        .select('email')
        .eq('role', 'admin');

      const adminEmails = (admins || [])
        .map((a: any) => a.email)
        .filter((e: string) => e && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

      if (adminEmails.length > 0) {
        const mail = await getMailService(admin);
        const subject = `🚀 Ny pilot-forespørsel: ${userName}`;
        const text = `${userName} vil bli pilottester i LEK-Biens Vokter.\n\nE-post: ${userEmail}\n${features.length > 0 ? `Ønskede funksjoner: ${features.join(', ')}\n` : ''}\nGå til Admin → Brukere → Venter for å godkjenne.`;

        for (const email of adminEmails) {
          await mail.sendMail('LEK-Biens Vokter', email, subject, text, user.id).catch((e: any) => {
            console.error(`Kunne ikke sende e-post til ${email}:`, e);
          });
        }
      }
    } catch (e) {
      console.error('Feil ved sending av admin-e-post:', e);
    }

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    console.error('[API][pilot/request] Feil:', error?.message || error);
    return NextResponse.json(
      { error: error?.message || 'Kunne ikke sende forespørsel' },
      { status: 500 }
    );
  }
}
