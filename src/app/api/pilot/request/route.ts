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
      .select('full_name')
      .eq('id', user.id)
      .single();

    const userName = profile?.full_name || user.email || 'Ukjent bruker';
    const userEmail = user.email || '';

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
      // Hent admin-profiler (profiles har ingen email-kolonne)
      const { data: adminProfiles } = await admin
        .from('profiles')
        .select('id')
        .eq('role', 'admin');

      // Hent e-poster fra auth.users
      const { data: { users: authUsers } } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const adminIds = new Set((adminProfiles || []).map((a: any) => a.id));
      const adminEmails = (authUsers || [])
        .filter((u: any) => adminIds.has(u.id) && u.email)
        .map((u: any) => u.email)
        .filter((e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));

      if (adminEmails.length > 0) {
        const mail = await getMailService(admin);
        const subject = `🚀 Ny pilot-forespørsel: ${userName}`;

        // Bygg absolutt URL til App-brukere-fanen
        const origin = request.headers.get('origin') || request.headers.get('x-forwarded-proto') + '://' + request.headers.get('host') || 'https://staging.lekbie.no';
        const adminLink = `${origin}/dashboard/admin/pilot-interesser?tab=app_users`;

        const text = `${userName} vil bli pilottester i LEK-Biens Vokter.\n\nE-post: ${userEmail}\n${features.length > 0 ? `Ønskede funksjoner: ${features.join(', ')}\n` : ''}\n\nKlikk her for å godkjenne: ${adminLink}`;
        const html = `
          <p><strong>${userName}</strong> vil bli pilottester i LEK-Biens Vokter.</p>
          <p>E-post: ${userEmail}</p>
          ${features.length > 0 ? `<p>Ønskede funksjoner: ${features.join(', ')}</p>` : ''}
          <p style="margin-top: 20px;">
            <a href="${adminLink}" style="display: inline-block; padding: 12px 24px; background-color: #dc2626; color: white; text-decoration: none; border-radius: 8px; font-weight: bold;">
              Godkjenn pilottilgang →
            </a>
          </p>
          <p style="color: #666; font-size: 12px; margin-top: 10px;">
            Eller kopier denne lenken: ${adminLink}
          </p>
        `;

        for (const email of adminEmails) {
          await mail.sendMail('LEK-Biens Vokter', email, subject, text, user.id, undefined, html).catch((e: any) => {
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
