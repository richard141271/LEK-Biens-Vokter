import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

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

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdmin();
  if (!auth.isAdmin && auth.errorResponse) return auth.errorResponse;

  const adminClient = await createAdminClient();

  try {
    const { error: newError } = await adminClient
      .from('pilot_interest')
      .delete()
      .eq('id', (await params).id);

    if (newError) {
      console.error(
        'Feil ved sletting av pilot-interesse (pilot_interest)',
        newError
      );
      return NextResponse.json(
        { error: 'Kunne ikke slette pilot-interesse' },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (e) {
    console.error('Uventet feil ved sletting av pilot-interesse', e);
    return NextResponse.json(
      { error: 'Uventet feil ved sletting av pilot-interesse' },
      { status: 500 }
    );
  }
}
