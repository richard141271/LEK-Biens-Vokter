'use client';

import { useEffect, useState } from 'react';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';
import { Bell } from 'lucide-react';
import { useRouter } from 'next/navigation';

type AdminNotification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  user_id: string | null;
  is_read: boolean;
  created_at: string;
};

/**
 * Viser en rød prikk på en klokke-ikon når det finnes ubehandlede
 * admin-varsler (f.eks. pilot-forespørsler).
 *
 * Klikk: navigér til neste ventende beslutning og merk varselet som lest.
 */
export function PilotRequestBadge({
  onClick,
  variant = 'light',
}: {
  onClick?: () => void;
  variant?: 'light' | 'dark';
}) {
  const supabase = createClient();
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(false);

  const isDark = variant === 'dark';
  const iconColor = isDark ? 'text-gray-300' : 'text-gray-600';
  const hoverBg = isDark ? 'hover:bg-gray-800' : 'hover:bg-gray-100';
  const dotBorder = isDark ? 'border-gray-900' : 'border-white';

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      try {
        const user = await getUserWithSessionFallback(supabase);
        if (!user) return;

        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        if (profile?.role !== 'admin') {
          if (isMounted) setIsAdmin(false);
          return;
        }
        if (isMounted) setIsAdmin(true);

        // Tell ubehandlede varsler
        const { count } = await supabase
          .from('admin_notifications')
          .select('*', { count: 'exact', head: true })
          .eq('is_read', false);

        if (isMounted) setCount(count || 0);
      } catch {
        // ignore
      }
    };
    load().catch(() => {});
    return () => { isMounted = false; };
  }, [supabase]);

  if (!isAdmin) return null;

  // Map notifikasjonstype til URL
  const getNotificationUrl = (type: string): string => {
    switch (type) {
      case 'pilot_request':
        return '/dashboard/admin/pilot-interesser?tab=app_users';
      // Legg til flere typer her etterhvert
      default:
        return '/dashboard/admin';
    }
  };

  const handleClick = async () => {
    if (loading) return;
    setLoading(true);

    try {
      // Hent eldste ulest varsel
      const { data: notifications } = await supabase
        .from('admin_notifications')
        .select('*')
        .eq('is_read', false)
        .order('created_at', { ascending: true })
        .limit(1);

      const next = notifications?.[0] as AdminNotification | undefined;

      if (next) {
        // Merk dette varselet som lest (bare ett, ikke alle)
        await supabase
          .from('admin_notifications')
          .update({ is_read: true })
          .eq('id', next.id);

        // Naviger til riktig side
        const url = getNotificationUrl(next.type);
        setCount(prev => Math.max(0, prev - 1));
        router.push(url);
      } else {
        // Ingen uleste varsler - gå til admin-oversikt
        router.push('/dashboard/admin');
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
      if (onClick) onClick();
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className={`relative p-2 rounded-lg ${hoverBg} transition-colors disabled:opacity-50`}
      title={count > 0 ? `${count} ubehandlede varsler — klikk for å håndtere` : 'Ingen nye varsler'}
    >
      <Bell className={`w-5 h-5 ${iconColor}`} />
      {count > 0 && (
        <span className={`absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 ${dotBorder} animate-pulse`} />
      )}
    </button>
  );
}
