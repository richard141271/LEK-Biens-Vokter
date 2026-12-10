'use client';

import { ReactNode, useEffect, useMemo, useState } from 'react';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';
import { isPilotFeatureEnabled, type PilotFeatureKey } from '@/lib/pilot';
import { Lock, Sparkles } from 'lucide-react';

type PilotGateProps = {
  feature: PilotFeatureKey | string;
  children: ReactNode;
  /** Vises når brukeren ikke har tilgang. Default: låst-kort. */
  fallback?: ReactNode;
  /** Tillat tilgang for disse rollene (uavhengig av pilot-status). */
  allowRoles?: string[];
};

/**
 * Viser barnet bare hvis den innloggede brukeren har pilot-tilgang
 * til den oppgitte funksjonen, eller har en av rollene i allowRoles.
 * Ellers vises en "låst"-melding.
 */
export function PilotGate({ feature, children, fallback, allowRoles }: PilotGateProps) {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const load = async () => {
      try {
        const user = await getUserWithSessionFallback(supabase);
        if (!user) {
          if (isMounted) setHasAccess(false);
          return;
        }

        const { data } = await supabase
          .from('profiles')
          .select('is_pilot_user, feature_overrides, role')
          .eq('id', user.id)
          .maybeSingle();

        if (isMounted) {
          const profile: any = data || {};
          // Sjekk om brukeren har en tillatt rolle
          const roleOk = allowRoles?.includes(profile.role) || false;
          // Sjekk om brukeren har pilot-tilgang
          const pilotOk = isPilotFeatureEnabled(profile, feature);
          setHasAccess(roleOk || pilotOk);
        }
      } catch {
        if (isMounted) setHasAccess(false);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    load().catch(() => {});
    return () => {
      isMounted = false;
    };
  }, [supabase, feature, allowRoles]);

  if (loading) {
    return <div className="p-4 text-sm text-gray-500">Laster...</div>;
  }

  if (hasAccess) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  return (
    <div className="rounded-xl border-2 border-dashed border-amber-300 bg-amber-50 p-6 text-center">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
        <Lock className="h-6 w-6 text-amber-600" />
      </div>
      <h3 className="mb-1 font-semibold text-amber-900">
        Denne funksjonen er i pilot
      </h3>
      <p className="mb-3 text-sm text-amber-800">
        Du trenger pilottilgang for å bruke denne funksjonen.
      </p>
      <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-200 px-3 py-1 text-xs font-medium text-amber-900">
        <Sparkles className="h-3.5 w-3.5" />
        Pilottilgang kreves
      </div>
      <p className="mt-3 text-xs text-amber-700">
        Gå til Innstillinger → «Test nye funksjoner» for å melde interesse.
      </p>
    </div>
  );
}
