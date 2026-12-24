import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { getUserRole } from '@/lib/access';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Ikke logget inn' }, { status: 401 });
    }

    const adminVerifier = await createAdminClient();
    const role = await getUserRole(adminVerifier, user.id);

    const isAdmin = role === 'admin';

    if (!isAdmin) {
      return NextResponse.json(
        { error: 'Ingen tilgang: Krever admin-rettigheter' },
        { status: 403 }
      );
    }

    const adminClient = await createAdminClient();
    const { data: profiles, error } = await adminClient
      .from('profiles')
      .select('role');

    if (error || !profiles) {
      console.error('Feil ved henting av profiler for stats:', error);
      return NextResponse.json(
        { error: 'Kunne ikke hente brukerstats' },
        { status: 500 }
      );
    }

    const totalUsers = profiles.length;
    const admins = profiles.filter((p) => p.role === 'admin').length;
    const mattilsynet = profiles.filter((p) => p.role === 'mattilsynet').length;
    const beekeepers = profiles.filter(
      (p) => p.role !== 'admin' && p.role !== 'mattilsynet'
    ).length;

    const { count: activeAlertsCount, error: alertsError } = await adminClient
      .from('hive_logs')
      .select('*', { count: 'exact', head: true })
      .eq('action', 'SYKDOM')
      .eq('shared_with_mattilsynet', true)
      .neq('admin_status', 'resolved');

    if (alertsError) {
      console.error('Feil ved henting av sykdomsvarsler for admin-stats:', alertsError);
    }

    return NextResponse.json(
      {
        totalUsers,
        admins,
        mattilsynet,
        beekeepers,
        activeAlerts: activeAlertsCount || 0,
      },
      { status: 200 }
    );
  } catch (e) {
    console.error('Uventet feil i admin stats API:', e);
    return NextResponse.json(
      { error: 'Uventet feil ved henting av statistikk' },
      { status: 500 }
    );
  }
}
