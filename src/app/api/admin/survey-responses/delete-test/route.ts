import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

async function requireAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { user: null, isAdmin: false, errorResponse: NextResponse.json({ error: 'Ikke logget inn' }, { status: 401 }) };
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

export async function POST() {
  const auth = await requireAdmin();
  if (!auth.isAdmin && auth.errorResponse) return auth.errorResponse;

  const adminClient = await createAdminClient();

  try {
    const { error } = await adminClient
      .from('survey_responses')
      .delete()
      .neq('id', '00000000-0000-0000-0000-000000000000'); // Hack to delete all rows

    if (error) {
      console.error('Feil ved masse-sletting av testdata', error);
      return NextResponse.json(
        { error: 'Kunne ikke slette testdata' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e) {
    console.error('Uventet feil ved masse-sletting av testdata', e);
    return NextResponse.json(
      { error: 'Uventet feil ved sletting av testdata' },
      { status: 500 }
    );
  }
}
