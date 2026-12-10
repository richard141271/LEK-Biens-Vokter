'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Map, Box, Settings } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getFounderMeeting } from '@/app/actions/founder';
import { useSigningAttention } from '@/hooks/useSigningAttention';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';

export default function BottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const [hasMeeting, setHasMeeting] = useState(false);
  const [hasAdminNotifications, setHasAdminNotifications] = useState(false);
  const { hasAttention: hasSigningAttention, count: signingAttentionCount } = useSigningAttention();

  // Long-press for settings → toolbox
  const pressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const startSettingsPress = () => {
    longPressTriggeredRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      router.push('/settings#toolbox');
    }, 500);
  };

  const endSettingsPress = () => {
    if (pressTimerRef.current != null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  const handleSettingsClick = () => {
    if (longPressTriggeredRef.current) return;
    router.push('/settings');
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!navigator.onLine) return;
    getFounderMeeting()
      .then((date) => {
        if (date) setHasMeeting(true);
      })
      .catch(() => {});
  }, []);

  // Sjekk etter ubehandlede admin-varsler (pilot-forespørsler osv.)
  useEffect(() => {
    let isMounted = true;
    const check = async () => {
      try {
        const supabase = createClient();
        const user = await getUserWithSessionFallback(supabase);
        if (!user) return;
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();
        if (profile?.role !== 'admin') return;
        const { count } = await supabase
          .from('admin_notifications')
          .select('*', { count: 'exact', head: true })
          .eq('is_read', false);
        if (isMounted) setHasAdminNotifications((count || 0) > 0);
      } catch {
        // ignore
      }
    };
    check().catch(() => {});
    return () => { isMounted = false; };
  }, []);

  // Hide on login/register pages
  if (
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/' ||
    pathname === '/about' ||
    pathname === '/signin' ||
    pathname === '/sign' ||
    pathname.startsWith('/sign/') ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/dashboard/admin') ||
    pathname.startsWith('/grunneier') ||
    pathname.startsWith('/feedback') ||
    pathname === '/lei-en-kube' ||
    pathname.startsWith('/info/') ||
    pathname.startsWith('/survey')
  ) return null;

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + '/');

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 pb-safe z-[100]">
      <div className="flex justify-around items-center h-16">
        <Link 
          href="/dashboard" 
          className={`flex flex-col items-center justify-center w-full h-full relative ${isActive('/dashboard') ? 'text-honey-600' : 'text-gray-400 hover:text-gray-600'}`}
        >
          <div className="relative">
            <Home className="w-6 h-6 mb-1" />
            {hasMeeting && (
                <span className="w-2.5 h-2.5 bg-red-500 border-2 border-white rounded-full absolute -top-0.5 -right-0.5 animate-pulse" />
            )}
            {hasAdminNotifications && (
                <span className="w-2.5 h-2.5 bg-red-500 border-2 border-white rounded-full absolute -top-0.5 -left-0.5 animate-pulse" />
            )}
          </div>
          <span className="text-[10px] font-medium">Min side</span>
        </Link>
        
        <Link 
          href="/apiaries" 
          className={`flex flex-col items-center justify-center w-full h-full ${isActive('/apiaries') ? 'text-honey-600' : 'text-gray-600 hover:text-gray-600'}`}
        >
          <Map className="w-6 h-6 mb-1" />
          <span className="text-[10px] font-medium">Bigårder</span>
        </Link>

        <Link 
          href="/hives"
          className={`flex flex-col items-center justify-center w-full h-full ${isActive('/hives') ? 'text-honey-600' : 'text-gray-400 hover:text-gray-600'}`}
        >
          <Box className="w-6 h-6 mb-1" />
          <span className="text-[10px] font-medium">Bikuber</span>
        </Link>

        <button
          type="button"
          onClick={handleSettingsClick}
          onMouseDown={startSettingsPress}
          onMouseUp={endSettingsPress}
          onMouseLeave={endSettingsPress}
          onTouchStart={startSettingsPress}
          onTouchEnd={endSettingsPress}
          onContextMenu={(e) => e.preventDefault()}
          className={`flex flex-col items-center justify-center w-full h-full focus:outline-none ${isActive('/settings') ? 'text-honey-600' : 'text-gray-400 hover:text-gray-600'}`}
        >
          <div className="relative">
            <Settings className="w-6 h-6 mb-1" />
            {hasSigningAttention && (
              <span className="min-w-[18px] h-[18px] px-1 bg-red-500 text-white border-2 border-white rounded-full absolute -top-1.5 -right-2 inline-flex items-center justify-center text-[10px] font-black leading-none animate-pulse">
                {signingAttentionCount > 99 ? '99+' : signingAttentionCount}
              </span>
            )}
          </div>
          <span className="text-[10px] font-medium">Innstillinger</span>
        </button>
      </div>
    </nav>
  );
}
