'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Map, Box, Settings, LogOut } from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { useEffect, useState } from 'react';
import { getFounderMeeting } from '@/app/actions/founder';
import Image from 'next/image';
import { useSigningAttention } from '@/hooks/useSigningAttention';
import { PilotRequestBadge } from './PilotRequestBadge';

export default function DesktopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [hasMeeting, setHasMeeting] = useState(false);
  const { hasAttention: hasSigningAttention, count: signingAttentionCount } = useSigningAttention();

  useEffect(() => {
    getFounderMeeting().then(date => {
        if (date) setHasMeeting(true);
    });
  }, []);

  // Hide on login/register/about pages, and dedicated portals (admin/mattilsynet)
  if (pathname === '/login' || 
      pathname === '/register' || 
      pathname === '/' || 
      pathname === '/about' || 
      pathname === '/signin' || 
      pathname === '/sign' ||
      pathname.startsWith('/sign/') ||
      pathname.startsWith('/grunneier') ||
      pathname === '/lei-en-kube' || 
      pathname.startsWith('/info/') ||
      pathname.startsWith('/survey') ||
      pathname.startsWith('/admin') ||
      pathname.startsWith('/mattilsynet') ||
      pathname.startsWith('/dashboard/admin') ||
      pathname.startsWith('/dashboard/mattilsynet')) return null;

  const isActive = (path: string) => pathname === path || pathname.startsWith(path + '/');

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const navItems = [
    { href: '/dashboard', label: 'Min side', icon: Home },
    { href: '/apiaries', label: 'Bigårder', icon: Map },
    { href: '/hives', label: 'Bikuber', icon: Box },
    { href: '/settings', label: 'Innstillinger', icon: Settings },
  ];

  return (
    <aside className="hidden md:flex flex-col w-64 bg-white border-r border-gray-200 h-screen fixed left-0 top-0 z-50 print:hidden">
      <div className="p-6 border-b border-gray-100">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image src="/icon.png" alt="Logo" width={32} height={32} className="w-8 h-8 object-contain" />
            <Link href="/dashboard" className="cursor-pointer text-gray-900 hover:text-gray-900">
              <span className="font-bold text-lg text-gray-900">Biens Vokter</span>
            </Link>
          </div>
          <PilotRequestBadge />
        </div>
      </div>

      <nav className="flex-1 p-4 space-y-2">
        {navItems.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors relative ${
                active 
                  ? 'bg-honey-50 text-honey-700 font-medium' 
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-honey-600' : 'text-gray-400'}`} />
              {item.label}
              {item.label === 'Min side' && hasMeeting && (
                <span className="w-2.5 h-2.5 bg-red-500 border-2 border-white rounded-full absolute top-3 left-7 animate-pulse" />
              )}
              {item.label === 'Innstillinger' && hasSigningAttention && (
                <span className="min-w-[20px] h-5 px-1 bg-red-500 text-white border-2 border-white rounded-full absolute top-2 left-6 inline-flex items-center justify-center text-[11px] font-black leading-none animate-pulse">
                  {signingAttentionCount > 99 ? '99+' : signingAttentionCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-gray-100">
        <button
          onClick={handleSignOut}
          className="flex items-center gap-3 px-4 py-3 w-full text-left text-gray-600 hover:bg-red-50 hover:text-red-600 rounded-xl transition-colors"
        >
          <LogOut className="w-5 h-5" />
          Logg ut
        </button>
      </div>
    </aside>
  );
}
