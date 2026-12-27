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

    const isInspector =
      role === 'mattilsynet' || role === 'admin';

    if (!isInspector) {
      return NextResponse.json(
        { error: 'Ingen tilgang: Krever Mattilsynet- eller admin-rolle' },
        { status: 403 }
      );
    }

    const adminClient = await createAdminClient();

    // 1. Hent alle profiler (birøktere)
    const { data: beekeepers, error: beekeeperError } = await adminClient
      .from('profiles')
      .select('*');

    if (beekeeperError) {
      console.error('Feil ved henting av birøktere:', beekeeperError);
      return NextResponse.json(
        { error: 'Kunne ikke hente birøktere' },
        { status: 500 }
      );
    }

    // 2. Hent e-postadresser fra Auth API (da de ikke ligger i profiles)
    let enrichedBeekeepers = beekeepers || [];
    try {
      const { data: { users: authUsers }, error: authError } = await adminClient.auth.admin.listUsers({
        perPage: 1000
      });

      if (!authError && authUsers) {
        const emailMap = new Map(authUsers.map(u => [u.id, u.email]));

        enrichedBeekeepers = enrichedBeekeepers.map(b => ({
          ...b,
          email: emailMap.get(b.id) || null
        }));
      } else {
        console.error('Kunne ikke hente brukere fra Auth:', authError);
      }
    } catch (err) {
      console.error('Feil ved berikelse av e-post:', err);
    }

    // 3. Hent alle bigårder fra public.apiaries (én sannhet)
    const { data: localApiaries, error: apiaryError } = await adminClient
      .from('apiaries')
      .select('id, user_id, name, location, created_at');

    if (apiaryError) {
      console.error('Feil ved henting av bigårder:', apiaryError);
    }

    // Bygg map for eier -> full_name
    const ownerNameMap = new Map<string, string>();
    for (const b of enrichedBeekeepers) {
      ownerNameMap.set(b.id, b.full_name || '');
    }

    // Bygg sekvensielle BG-NNN per eier (basert på created_at)
    const apiaryIndexMap = new Map<string, number>();
    if (localApiaries && localApiaries.length > 0) {
      const byOwner = new Map<string, any[]>();
      for (const a of localApiaries) {
        const list = byOwner.get(a.user_id) || [];
        list.push(a);
        byOwner.set(a.user_id, list);
      }
      byOwner.forEach((list) => {
        list
          .sort((a, b) => {
            const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
            const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
            return aTime - bTime;
          })
          .forEach((a, idx) => {
            apiaryIndexMap.set(a.id, idx + 1);
          });
      });
    }

    const apiaries =
      localApiaries?.map((a: any) => {
        const index = apiaryIndexMap.get(a.id) || 0;
        const indexStr = index ? index.toString().padStart(3, '0') : '';
        return {
          id: a.id,
          apiary_number: indexStr ? `BG-${indexStr}` : a.id,
          name: a.name,
          location: a.location || '',
          type: 'bigård',
          beekeeper_id: a.user_id,
          profiles: ownerNameMap.has(a.user_id)
            ? { full_name: ownerNameMap.get(a.user_id) }
            : null,
        };
      }) || [];

    const apiaryMap = new Map(apiaries.map((a: any) => [a.id, a]));

    // 4. Hent alle kuber fra public.hives (én sannhet)
    const { data: localHives, error: hiveError } = await adminClient
      .from('hives')
      .select('id, apiary_id, status, created_at');

    if (hiveError) {
      console.error('Feil ved henting av kuber:', hiveError);
    }

    // Bygg sekvensielle KUBE-NNN per eier (basert på created_at)
    const hiveIndexMap = new Map<string, number>();
    if (localHives && localHives.length > 0) {
      const byOwner = new Map<string, any[]>();
      for (const h of localHives) {
        const apiary = apiaryMap.get(h.apiary_id);
        const ownerId = apiary?.beekeeper_id;
        if (!ownerId) continue;
        const list = byOwner.get(ownerId) || [];
        list.push(h);
        byOwner.set(ownerId, list);
      }
      byOwner.forEach((list) => {
        list
          .sort((a, b) => {
            const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
            const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
            return aTime - bTime;
          })
          .forEach((h, idx) => {
            hiveIndexMap.set(h.id, idx + 1);
          });
      });
    }

    const hives =
      localHives?.map((h: any) => {
        const apiary = apiaryMap.get(h.apiary_id);
        const ownerName = apiary?.profiles?.full_name;
        const index = hiveIndexMap.get(h.id) || 0;
        const indexStr = index ? index.toString().padStart(3, '0') : '';
        return {
          id: h.id,
          hive_number: indexStr ? `KUBE-${indexStr}` : h.id,
          apiary_id: h.apiary_id,
          status: h.status || 'aktiv',
          apiaries: apiary
            ? {
                name: apiary.name,
                location: apiary.location,
              }
            : null,
          profiles: ownerName
            ? {
                full_name: ownerName,
              }
            : null,
        };
      }) || [];

    return NextResponse.json(
      {
        beekeepers: enrichedBeekeepers,
        apiaries,
        hives,
      },
      { status: 200 }
    );
  } catch (e) {
    console.error('Uventet feil i Mattilsynet registry API:', e);
    return NextResponse.json(
      { error: 'Uventet feil ved henting av register' },
      { status: 500 }
    );
  }
}
