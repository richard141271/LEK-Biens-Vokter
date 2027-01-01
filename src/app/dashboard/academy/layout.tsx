'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { isAcademyStaff } from '@/lib/access';
import { isPilotFeatureEnabled } from '@/lib/pilot';
import { GraduationCap, Loader2, LayoutGrid, School, Award, Settings } from 'lucide-react';

export default function AcademyLayout({ children }: { children: React.ReactNode }) {
  const supabase = createClient();
  const pathname = usePathname();
  const [status, setStatus] = useState<'loading' | 'ok' | 'denied'>('loading');
  const [isStaff, setIsStaff] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setStatus('denied'); return; }

      const staff = await isAcademyStaff(supabase, user.id);
      setIsStaff(staff);

      let allowed = staff;
      if (!allowed) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('is_pilot_user, feature_overrides, role')
          .eq('id', user.id)
          .maybeSingle();
        allowed = isPilotFeatureEnabled(profile, 'bieakademiet');
      }
      if (!allowed) {
        const { data: enr } = await supabase
          .from('bk_enrollments')
          .select('id')
          .eq('user_id', user.id)
          .limit(1);
        allowed = Array.isArray(enr) && enr.length > 0;
      }
      setStatus(allowed ? 'ok' : 'denied');
    })();
  }, []);

  if (status === 'loading') {
    return (
      <div className="max-w-4xl mx-auto p-8 text-center">
        <Loader2 className="mx-auto animate-spin text-amber-600" />
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div className="max-w-md mx-auto p-8 text-center">
        <GraduationCap className="mx-auto mb-4 text-gray-400" size={48} />
        <h1 className="text-xl font-bold mb-2">🎓 LEK-Bieakademiet™</h1>
        <p className="text-gray-600">
          Akademiet er foreløpig i pilot. Ta kontakt med admin for å få pilottilgang til kurset.
        </p>
        <Link href="/dashboard" className="text-amber-600 hover:underline mt-4 inline-block">
          ← Tilbake til Min Side
        </Link>
      </div>
    );
  }

  const tabs: { href: string; label: string; icon: React.ReactNode; staffOnly?: boolean }[] = [
    { href: '/dashboard/academy', label: 'Mine kurs', icon: <LayoutGrid size={16} /> },
    { href: '/dashboard/academy/kursbigard', label: 'Kursbigård', icon: <School size={16} /> },
    { href: '/dashboard/academy/diplom', label: 'Diplom', icon: <Award size={16} /> },
    { href: '/dashboard/academy/admin', label: 'Administrasjon', icon: <Settings size={16} />, staffOnly: true },
  ];

  const visibleTabs = tabs.filter((t) => !t.staffOnly || isStaff);

  return (
    <div className="max-w-6xl mx-auto p-4">
      <div className="flex items-center gap-2 mb-1">
        <GraduationCap size={24} className="text-amber-600" />
        <h1 className="text-2xl font-bold">LEK-Bieakademiet™</h1>
      </div>
      <p className="text-sm text-gray-500 mb-4">Nettkurs i birøkt med moduler, leksjoner, quiz og diplom.</p>

      <nav className="flex flex-wrap gap-1 border-b mb-6">
        {visibleTabs.map((t) => {
          const active =
            t.href === '/dashboard/academy'
              ? pathname === '/dashboard/academy'
              : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-t border-b-2 -mb-px transition-colors ${
                active
                  ? 'border-amber-600 text-amber-700 font-semibold bg-amber-50'
                  : 'border-transparent text-gray-600 hover:text-gray-900'
              }`}
            >
              {t.icon}
              {t.label}
            </Link>
          );
        })}
      </nav>

      {children}
    </div>
  );
}
