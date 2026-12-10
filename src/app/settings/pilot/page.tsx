'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Sparkles, CheckCircle2, Clock, Send } from 'lucide-react';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';
import { listPilotFeatures, getPilotAccess } from '@/lib/pilot';

export default function PilotSettingsPage() {
  const supabase = useMemo(() => createClient(), []);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const pilotFeatures = listPilotFeatures();
  const pilotAccess = getPilotAccess(profile);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      try {
        const user = await getUserWithSessionFallback(supabase);
        if (!user) return;
        const { data } = await supabase
          .from('profiles')
          .select('is_pilot_user, feature_overrides, pilot_requested_at, pilot_requested_features, full_name, email')
          .eq('id', user.id)
          .maybeSingle();
        if (isMounted) setProfile(data || {});
      } catch {
        // ignore
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load().catch(() => {});
    return () => { isMounted = false; };
  }, [supabase]);

  const handleRequestAccess = async () => {
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch('/api/pilot/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ features: pilotFeatures.map((f) => f.key) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Noe gikk galt');
      setMessage({ text: 'Forespørsel sendt! Du hører fra oss snart.', type: 'success' });
      setProfile((p: any) => ({ ...p, pilot_requested_at: new Date().toISOString() }));
    } catch (e: any) {
      setMessage({ text: e.message || 'Kunne ikke sende forespørsel', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <p className="text-gray-500">Laster...</p>
      </div>
    );
  }

  const hasRequested = profile?.pilot_requested_at && !pilotAccess.isPilot;

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      <div className="bg-white p-4 border-b border-gray-200 flex items-center gap-3 sticky top-0 z-10">
        <Link href="/settings" className="p-2 rounded-full hover:bg-gray-100">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </Link>
        <h1 className="text-xl font-bold text-gray-900">Test nye funksjoner</h1>
      </div>

      <div className="max-w-2xl mx-auto p-4 space-y-4">
        {/* Status card */}
        <div className={`rounded-xl p-5 border-2 ${pilotAccess.isPilot ? 'border-purple-300 bg-purple-50' : hasRequested ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-white'}`}>
          <div className="flex items-start gap-3">
            <div className={`p-2 rounded-full ${pilotAccess.isPilot ? 'bg-purple-100' : hasRequested ? 'bg-amber-100' : 'bg-gray-100'}`}>
              {pilotAccess.isPilot ? (
                <CheckCircle2 className="w-6 h-6 text-purple-600" />
              ) : hasRequested ? (
                <Clock className="w-6 h-6 text-amber-600" />
              ) : (
                <Sparkles className="w-6 h-6 text-gray-500" />
              )}
            </div>
            <div>
              <h2 className="font-bold text-gray-900">
                {pilotAccess.isPilot ? 'Du er pilottester!' : hasRequested ? 'Forespørsel sendt' : 'Bli pilottester'}
              </h2>
              <p className="text-sm text-gray-600 mt-1">
                {pilotAccess.isPilot
                  ? 'Du har tilgang til følgende pilot-funksjoner:'
                  : hasRequested
                    ? 'Takk for interessen! Vi gjennomgår forespørselen din og gir deg tilgang snart.'
                    : 'Som pilottester får du prøve ut nye funksjoner før de slippes for alle. Tilbakemeldinger er veldig velkommen!'}
              </p>
            </div>
          </div>

          {pilotAccess.isPilot && (
            <div className="mt-4 space-y-2">
              {pilotFeatures.map((f) => (
                <div key={f.key} className="flex items-center gap-2 text-sm">
                  {pilotAccess.features.includes(f.key as any) ? (
                    <CheckCircle2 className="w-4 h-4 text-purple-600" />
                  ) : (
                    <Clock className="w-4 h-4 text-gray-400" />
                  )}
                  <span className={pilotAccess.features.includes(f.key as any) ? 'text-gray-900 font-medium' : 'text-gray-500'}>
                    {f.label}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!pilotAccess.isPilot && !hasRequested && (
            <button
              onClick={handleRequestAccess}
              disabled={submitting}
              className="mt-4 w-full bg-purple-600 text-white font-bold py-3 rounded-xl hover:bg-purple-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Sender...' : 'Meld interesse'}
            </button>
          )}
        </div>

        {/* Available features */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-bold text-gray-900 mb-3">Tilgjengelige pilot-funksjoner</h3>
          <div className="space-y-3">
            {pilotFeatures.map((f) => (
              <div key={f.key} className="flex items-start gap-3 p-3 rounded-lg bg-gray-50">
                <Sparkles className="w-5 h-5 text-purple-500 mt-0.5" />
                <div>
                  <div className="font-medium text-gray-900">{f.label}</div>
                  <div className="text-sm text-gray-600">{f.description}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {message && (
          <div className={`p-3 rounded-lg text-sm font-medium ${message.type === 'success' ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
            {message.text}
          </div>
        )}
      </div>
    </div>
  );
}
