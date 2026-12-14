import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { getUserRole } from '@/lib/access';

export const dynamic = 'force-dynamic';

/**
 * Returnerer data som trengs i navigasjonsmenyer (AdminNav, DesktopNav, BottomNav):
 * - actionNeeded / upcomingMeetings (for admin-varsel)
 * - nextMeeting (for gründer-varsel)
 *
 * Dette er en read-only API-route i stedet for en server action, fordi
 * server actions i Next.js trigger en re-rendering av route sine
 * server-komponenter, som igjen kan føre til at klient-komponenter
 * remountes i en loop (spesielt når action kalles i useEffect).
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ actionNeeded: 0, upcomingMeetings: 0, nextMeeting: null });
  }

  let actionNeeded = 0;
  let upcomingMeetings = 0;
  let nextMeeting: string | null = null;

  try {
    const adminClient = await createAdminClient();
    const role = await getUserRole(adminClient, user.id);

    if (role === 'admin') {
      const { count: actionCount } = await adminClient
        .from('founder_followups')
        .select('*', { count: 'exact', head: true })
        .in('internal_status', ['needs_action', 'critical']);

      const now = new Date();
      const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const { count: meetingCount } = await adminClient
        .from('founder_followups')
        .select('*', { count: 'exact', head: true })
        .gte('next_followup_date', now.toISOString())
        .lte('next_followup_date', tomorrow.toISOString());

      actionNeeded = actionCount || 0;
      upcomingMeetings = meetingCount || 0;
    }
  } catch {
    // ignore — returner 0
  }

  try {
    const { data } = await supabase
      .from('founder_followups')
      .select('next_followup_date')
      .eq('user_id', user.id)
      .gt('next_followup_date', new Date().toISOString())
      .order('next_followup_date', { ascending: true })
      .limit(1)
      .single();
    nextMeeting = data?.next_followup_date || null;
  } catch {
    nextMeeting = null;
  }

  return NextResponse.json({ actionNeeded, upcomingMeetings, nextMeeting });
}
