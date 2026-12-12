import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

export const dynamic = 'force-dynamic';

async function requireAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      user: null,
      isAdmin: false,
      errorResponse: NextResponse.json(
        { error: 'Ikke logget inn' },
        { status: 401 }
      ),
    };
  }

  const adminVerifier = await createAdminClient();
  const { data: adminProfile, error: profileError } = await adminVerifier
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profileError) {
    console.error('Feil ved henting av admin-profil:', profileError);
    return {
      user,
      isAdmin: false,
      errorResponse: NextResponse.json(
        { error: 'Kunne ikke verifisere tilgang' },
        { status: 500 }
      ),
    };
  }

  const isAdmin = adminProfile?.role === 'admin';

  if (!isAdmin) {
    return {
      user,
      isAdmin: false,
      errorResponse: NextResponse.json(
        { error: 'Ingen tilgang: Krever admin-rettigheter' },
        { status: 403 }
      ),
    };
  }

  return { user, isAdmin: true, errorResponse: null };
}

export async function GET() {
  const auth = await requireAdmin();
  if (!auth.isAdmin && auth.errorResponse) return auth.errorResponse;

  const adminClient = await createAdminClient();

  try {
    let interests: any[] = [];

    const { data, error } = await adminClient
      .from('pilot_interest')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Feil ved henting av pilot-interesser (pilot_interest)', error);
      return NextResponse.json(
        { error: 'Kunne ikke hente pilot-interesser' },
        { status: 500 }
      );
    } else {
      interests = data || [];
    }

    // Hent app-brukere som har bedt om pilottilgang (pilot_requested_at er satt)
    let appPilotRequests: any[] = [];
    try {
      const { data: appUsers, error: appError } = await adminClient
        .from('profiles')
        .select('id, full_name, email, is_pilot_user, pilot_requested_at, pilot_requested_features, created_at')
        .not('pilot_requested_at', 'is', null)
        .order('pilot_requested_at', { ascending: false });

      if (!appError && appUsers) {
        // Hent e-post fra auth.users for de som mangler
        const { data: { users: authUsers } } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
        appPilotRequests = appUsers.map(p => {
          const authUser = authUsers?.find(u => u.id === p.id);
          return {
            ...p,
            email: p.email || authUser?.email || '',
          };
        });
      }
    } catch (e) {
      console.error('Feil ved henting av app-pilotforespørsler:', e);
    }

    return NextResponse.json(
      {
        interests,
        appPilotRequests,
      },
      { status: 200 }
    );
  } catch (e) {
    console.error('Uventet feil i pilot-interesse API', e);
    return NextResponse.json(
      { error: 'Uventet feil ved henting av pilot-interesser' },
      { status: 500 }
    );
  }
}
