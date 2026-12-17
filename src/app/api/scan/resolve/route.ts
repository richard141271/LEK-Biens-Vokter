import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { isAdminUser, resolveAccess, getAccessibleOwnerIds } from '@/lib/access';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function toPath(input: string) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      return new URL(raw).pathname || '';
    } catch {
      return '';
    }
  }
  return raw;
}

function extractEntity(pathname: string) {
  const p = String(pathname || '').trim();
  const hiveMatch = p.match(/^\/hives\/([^/]+)/i);
  if (hiveMatch?.[1]) return { kind: 'hive' as const, id: hiveMatch[1] };
  const apiaryMatch = p.match(/^\/apiaries\/([^/]+)/i);
  if (apiaryMatch?.[1]) return { kind: 'apiary' as const, id: apiaryMatch[1] };
  return null;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const hiveIdsRaw = Array.isArray(body?.hiveIds) ? body.hiveIds : null;
  const decodedText = String(body?.decodedText || '');

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.id) {
    return NextResponse.json({ success: false, error: 'Ikke logget inn' }, { status: 401 });
  }

  let admin: Awaited<ReturnType<typeof createAdminClient>> | null = null;
  try {
    admin = await createAdminClient();
  } catch {
    admin = null;
  }

  const db = admin ?? supabase;
  const isAdmin = await isAdminUser(db, user.id);

  if (hiveIdsRaw) {
    const hiveIds = Array.from(
      new Set(
        hiveIdsRaw
          .map((x: any) => String(x || '').trim())
          .filter(Boolean)
          .slice(0, 100)
      )
    );

    if (hiveIds.length === 0) {
      return NextResponse.json({ success: false, error: 'Ingen kuber valgt' }, { status: 400 });
    }

    const { data: hives, error: hivesError } = await db
      .from('hives')
      .select('id, user_id, hive_number, apiary_id, apiaries(name, location)')
      .in('id', hiveIds);

    if (hivesError) {
      return NextResponse.json({ success: false, error: hivesError.message }, { status: 500 });
    }

    const list = Array.isArray(hives) ? (hives as any[]) : [];
    const owners = Array.from(
      new Set(
        list
          .map((h) => String(h?.user_id || '').trim())
          .filter(Boolean)
          .filter((id) => id !== user.id)
      )
    );

    const allowedOwners = await getAccessibleOwnerIds(db, user.id, owners, isAdmin);

    const allowedHives = list.filter((h) => allowedOwners.has(String(h?.user_id || '').trim()));
    return NextResponse.json({ success: true, kind: 'hives', hives: allowedHives });
  }

  const pathname = toPath(decodedText);
  const entity = extractEntity(pathname);

  // Støtt manuell inntasting av kube-nummer (f.eks. KUBE-001) eller bigård (BG-001).
  // QR-koder inneholder URL med UUID, men når man skriver manuelt bruker man kube-nummeret.
  if (!entity) {
    const upper = decodedText.trim().toUpperCase();
    if (upper.startsWith('KUBE-')) {
      const num = decodedText.trim();
      const { data: hive, error: hiveError } = await db
        .from('hives')
        .select('id, user_id')
        .eq('hive_number', num)
        .maybeSingle();
      if (hiveError) {
        return NextResponse.json({ success: false, error: hiveError.message }, { status: 500 });
      }
      if (!hive?.id) {
        return NextResponse.json({ success: false, error: 'Kube ikke funnet' }, { status: 404 });
      }
      const ownerId = String((hive as any).user_id || '').trim();
      if (!ownerId) {
        return NextResponse.json({ success: false, error: 'Kube mangler eier' }, { status: 500 });
      }
      const hiveAccess = await resolveAccess(db, user.id, ownerId);
      if (hiveAccess === 'none') {
        return NextResponse.json({ success: false, error: 'Ingen tilgang til denne kuben' }, { status: 403 });
      }
      return NextResponse.json({ success: true, kind: 'hive', id: hive.id, ownerId, redirectTo: `/hives/${hive.id}` });
    }
    if (upper.startsWith('BG-')) {
      // BG- prefix er ikke i bruk enda, men håndter det som ugyldig for nå
      return NextResponse.json({ success: false, error: 'Ugyldig ID' }, { status: 400 });
    }
    return NextResponse.json({ success: false, error: 'Ugyldig QR-kode' }, { status: 400 });
  }

  if (entity.kind === 'hive') {
    const { data: hive, error: hiveError } = await db
      .from('hives')
      .select('id, user_id')
      .eq('id', entity.id)
      .single();

    if (hiveError || !hive?.id) {
      return NextResponse.json({ success: false, error: 'Kube ikke funnet' }, { status: 404 });
    }

    const ownerId = String((hive as any).user_id || '').trim();
    if (!ownerId) {
      return NextResponse.json({ success: false, error: 'Kube mangler eier' }, { status: 500 });
    }

    const hiveAccess = await resolveAccess(db, user.id, ownerId);
    if (hiveAccess === 'none') {
      return NextResponse.json({ success: false, error: 'Ingen tilgang til denne kuben' }, { status: 403 });
    }

    return NextResponse.json({ success: true, kind: 'hive', id: hive.id, ownerId, redirectTo: `/hives/${hive.id}` });
  }

  const { data: apiary, error: apiaryError } = await db
    .from('apiaries')
    .select('id, user_id')
    .eq('id', entity.id)
    .single();

  if (apiaryError || !apiary?.id) {
    return NextResponse.json({ success: false, error: 'Bigård ikke funnet' }, { status: 404 });
  }

  const ownerId = String((apiary as any).user_id || '').trim();
  if (!ownerId) {
    return NextResponse.json({ success: false, error: 'Bigård mangler eier' }, { status: 500 });
  }

  const apiaryAccess = await resolveAccess(db, user.id, ownerId);
  if (apiaryAccess === 'none') {
    return NextResponse.json({ success: false, error: 'Ingen tilgang til denne bigården' }, { status: 403 });
  }

  return NextResponse.json({ success: true, kind: 'apiary', id: apiary.id, ownerId, redirectTo: `/apiaries/${apiary.id}` });
}
