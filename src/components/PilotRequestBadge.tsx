'use client';

import { useEffect, useState } from 'react';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';
import { Bell } from 'lucide-react';

/**
 * Viser en rød prikk på en klokke-ikon når det finnes ubehandlede
 * admin-varsler (f.eks. pilot-forespørsler). Klikkes for å markere som lest.
 */
export function PilotRequestBadge({ onClick }: { onClick?: () => void }) {
  const supabase = createClient();
  const [count, setCount] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);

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

  const markAsRead = async () => {
    try {
      await supabase
        .from('admin_notifications')
        .update({ is_read: true })
        .eq('is_read', false);
      setCount(0);
    } catch {
      // ignore
    }
    if (onClick) onClick();
  };

  return (
    <button
      onClick={markAsRead}
      className="relative p-2 rounded-lg hover:bg-gray-100 transition-colors"
      title={count > 0 ? `${count} ubehandlede varsler` : 'Ingen nye varsler'}
    >
      <Bell className="w-5 h-5 text-gray-600" />
      {count > 0 && (
        <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white animate-pulse" />
      )}
    </button>
  );
}
