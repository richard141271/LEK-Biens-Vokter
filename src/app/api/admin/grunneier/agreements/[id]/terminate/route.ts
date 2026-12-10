import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: 'Ikke logget inn' }, { status: 401 });
    }

    const adminVerifier = await createAdminClient();
    const { data: adminProfile } = await adminVerifier
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();

    if (adminProfile?.role !== 'admin') {
      return NextResponse.json({ error: 'Ingen tilgang' }, { status: 403 });
    }

    const { id: agreementIdRaw } = await params;
    const agreementId = String(agreementIdRaw || '').trim();
    if (!agreementId) {
      return NextResponse.json({ error: 'Mangler id' }, { status: 400 });
    }

    const admin = await createAdminClient();
    const { data: agreement, error: agreementError } = await admin
      .from('grunneier_agreements')
      .select('apiary_id, contact_id')
      .eq('id', agreementId)
      .maybeSingle();

    if (agreementError) {
      return NextResponse.json({ error: agreementError.message }, { status: 500 });
    }
    if (!agreement) {
      return NextResponse.json({ error: 'Fant ikke avtale' }, { status: 404 });
    }

    const apiaryId = String((agreement as any)?.apiary_id || '').trim();
    const contactId = String((agreement as any)?.contact_id || '').trim();

    const update = admin
      .from('grunneier_agreements')
      .update({
        status: 'terminated',
        terminated_at: new Date().toISOString(),
        terminated_by: user.id,
        updated_at: new Date().toISOString(),
      });

    const { error } =
      apiaryId && contactId ? await update.eq('apiary_id', apiaryId).eq('contact_id', contactId) : await update.eq('id', agreementId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Ukjent feil' }, { status: 500 });
  }
}
