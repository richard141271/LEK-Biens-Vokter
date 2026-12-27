'use client';

import { createClient } from '@/utils/supabase/client';
import { getUserRole } from '@/lib/access';
import { ACTIVE_OWNER_KEY } from '@/lib/constants';
import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Eye, X } from 'lucide-react';

/**
 * Viser en tydelig banner når den innloggede brukeren ser data for en ANNEN bruker
 * (f.eks. admin som inspiserer en birøktes bigårder, eller et medlem som ser en delt konto).
 * Banneret viser hvem du ser data for, og har en knapp for å gå tilbake til egen konto.
 */
export default function AccountContextBanner() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [activeOwnerName, setActiveOwnerName] = useState<string | null>(null);
  const [activeOwnerId, setActiveOwnerId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  /** Sti for hvilken den siste validerte sjekken gjelder. Forhindrer at
   *  banneret rendres med stale-state under navigasjon (flimmer). */
  const [checkedPath, setCheckedPath] = useState<string | null>(null);

  const isProtectedPath = useMemo(() => {
    // Banneret skal kun vises på sider som faktisk laster data for
    // lek_active_owner_id (apiaries, hives). Sider som dashboard,
    // settings, scan bruker alltid den innloggede brukerens egen data.
    const protectedPrefixes = [
      '/apiaries',
      '/hives',
    ];
    return protectedPrefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      // Nullstill umiddelbart for å unngå stale-render under navigasjon.
      setActiveOwnerId(null);
      setActiveOwnerName(null);
      setCheckedPath(null);

      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) setCurrentUserId(null);
          setCheckedPath(pathname);
          return;
        }
        if (!cancelled) setCurrentUserId(user.id);

        let stored: string | null = null;
        try {
          stored = window.localStorage.getItem(ACTIVE_OWNER_KEY);
        } catch {}

        // Bare vis banner hvis aktiv eier er en annen enn den innloggede brukeren
        if (!stored || stored === user.id) {
          if (!cancelled) {
            setActiveOwnerId(null);
            setActiveOwnerName(null);
          }
          setCheckedPath(pathname);
          return;
        }

        // Valider at den lagrede eier-ID-en faktisk er en konto brukeren har tilgang til.
        // Admin kan se alle kontoer. Vanlige brukere kan bare se egne + delte kontoer.
        // Hvis ID-en er ugyldig/gammel, ryddes den opp og banneret vises ikke.
        const role = await getUserRole(supabase, user.id);
        const isAdmin = role === 'admin';

        if (!isAdmin) {
          let validOwnerIds = new Set<string>([user.id]);
          try {
            const res = await fetch('/api/access/list', { method: 'GET', cache: 'no-store' });
            const json = await res.json().catch(() => ({}));
            const incoming = Array.isArray(json?.incoming) ? json.incoming : [];
            for (const row of incoming) {
              const ownerId = String(row?.owner_id || '').trim();
              if (ownerId) validOwnerIds.add(ownerId);
            }
          } catch {
            // Ved feil: ikke vis banner for ukjent eier (trygg fallback)
          }

          if (!validOwnerIds.has(stored)) {
            // Gammel/ugyldig verdi — rydd opp og ikke vis banner
            try {
              window.localStorage.setItem(ACTIVE_OWNER_KEY, user.id);
            } catch {}
            if (!cancelled) {
              setActiveOwnerId(null);
              setActiveOwnerName(null);
            }
            setCheckedPath(pathname);
            return;
          }
        }

        if (!cancelled) setActiveOwnerId(stored);

        // Hent navn på eieren
        const { data: ownerProfile } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', stored)
          .maybeSingle();

        if (!cancelled) {
          const name = ownerProfile?.full_name || stored.slice(0, 8);
          setActiveOwnerName(name);
        }
        setCheckedPath(pathname);
      } catch {
        if (!cancelled) {
          setActiveOwnerId(null);
          setActiveOwnerName(null);
        }
        setCheckedPath(pathname);
      }
    };

    check();
    return () => { cancelled = true; };
  }, [supabase, pathname]);

  const handleBackToOwn = () => {
    try {
      if (currentUserId) {
        window.localStorage.setItem(ACTIVE_OWNER_KEY, currentUserId);
      } else {
        window.localStorage.removeItem(ACTIVE_OWNER_KEY);
      }
    } catch {}
    setActiveOwnerId(null);
    setActiveOwnerName(null);
    router.push('/dashboard');
  };

  if (!isProtectedPath) return null;
  if (checkedPath !== pathname) return null;
  if (!activeOwnerId || !activeOwnerName) return null;

  return (
    <div className="print:hidden bg-amber-500 text-black text-sm font-semibold z-50 relative">
      <div className="md:pl-64 px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 flex-shrink-0" />
          <span>
            Du ser nå data for:{' '}
            <span className="font-bold">{activeOwnerName}</span>
          </span>
        </div>
        <button
          type="button"
          onClick={handleBackToOwn}
          className="flex items-center gap-1 bg-black text-amber-500 px-3 py-1 rounded text-xs font-bold hover:bg-gray-800 transition-colors"
        >
          <X className="w-3 h-3" />
          Tilbake til min konto
        </button>
      </div>
    </div>
  );
}
