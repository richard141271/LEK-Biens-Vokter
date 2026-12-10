import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { normalizeSignRequestRecord } from '@/lib/signing';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const token = String((await context.params).token || '').trim();
    if (!token) {
      return NextResponse.json({ error: 'Mangler token' }, { status: 400 });
    }

    const admin = await createAdminClient();
    const { data: signRequest, error } = await admin
      .from('sign_requests')
      .select(
        'id, title, description, pdf_path, completed_pdf_path, recipient_name, status, recipient_signed_at, sender_signed_at, recipient_signature_name, sender_signature_name'
      )
      .eq('token', token)
      .single();

    if (error || !signRequest) {
      return NextResponse.json({ error: 'Fant ikke signering' }, { status: 404 });
    }

    const pdfPath = signRequest.completed_pdf_path || signRequest.pdf_path;
    const { data: signedData, error: signedError } = await admin.storage
      .from('sign-documents')
      .createSignedUrl(pdfPath, 60 * 60);

    if (signedError || !signedData?.signedUrl) {
      return NextResponse.json({ error: 'Kunne ikke hente PDF' }, { status: 500 });
    }

    return NextResponse.json({ request: normalizeSignRequestRecord(signRequest as any), pdfUrl: signedData.signedUrl });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || 'Ukjent feil' }, { status: 500 });
  }
}
