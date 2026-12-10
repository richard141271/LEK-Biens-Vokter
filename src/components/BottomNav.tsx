'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Map, Box, Settings, Package, ChevronRight } from 'lucide-react';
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

  // BankID-stil lang-trykk meny for Innstillinger
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const pressTimerRef = useRef<number | null>(null);
  const menuTriggeredRef = useRef(false);

  const startSettingsPress = () => {
    menuTriggeredRef.current = false;
    pressTimerRef.current = window.setTimeout(() => {
      menuTriggeredRef.current = true;
      setShowSettingsMenu(true);
    }, 500);
  };

  const endSettingsPress = () => {
    if (pressTimerRef.current != null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  // Kort klikk → innstillinger (hvis menyen ikke ble trigget)
  const handleSettingsClick = () => {
    if (menuTriggeredRef.current) {
      menuTriggeredRef.current = false;
      return;
    }
    router.push('/settings');
  };

  // Forhindre at iOS viser sin native callout/tekstmeny ved lang-trykk
  const preventCallout = (e: React.SyntheticEvent) => {
    e.preventDefault();
  };

  // Lukk meny ved klikk utenfor
  useEffect(() => {
    if (!showSettingsMenu) return;
    const onClick = () => setShowSettingsMenu(false);
    const onScroll = () => setShowSettingsMenu(false);
    window.addEventListener('click', onClick);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('click', onClick);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [showSettingsMenu]);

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
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 pb-safe z-[100] no-callout select-none">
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

        <div className="relative flex flex-col items-center justify-center w-full h-full no-callout select-none">
          <button
            type="button"
            onClick={handleSettingsClick}
            onMouseDown={startSettingsPress}
            onMouseUp={endSettingsPress}
            onMouseLeave={endSettingsPress}
            onTouchStart={startSettingsPress}
            onTouchEnd={endSettingsPress}
            onContextMenu={preventCallout}
            onSelect={preventCallout}
            className={`flex flex-col items-center justify-center w-full h-full focus:outline-none no-callout select-none ${isActive('/settings') ? 'text-honey-600' : 'text-gray-400 hover:text-gray-600'}`}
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

          {/* BankID-stil popup-meny ved lang-trykk */}
          {showSettingsMenu && (
            <div
              className="absolute bottom-full right-2 mb-2 w-48 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden animate-menu-pop"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3 py-2 bg-gray-50 border-b border-gray-100">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Gå til</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSettingsMenu(false);
                  router.push('/settings');
                }}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left"
              >
                <Settings className="w-5 h-5 text-gray-500" />
                <div className="flex-1">
                  <div className="font-bold text-sm text-gray-900">Innstillinger</div>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-300" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSettingsMenu(false);
                  router.push('/settings#toolbox');
                }}
                className="w-full flex items-center gap-3 px-4 py-3 hover:bg-honey-50 transition-colors text-left border-t border-gray-100"
              >
                <Package className="w-5 h-5 text-honey-600" />
                <div className="flex-1">
                  <div className="font-bold text-sm text-gray-900">Verktøykassen</div>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-300" />
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
