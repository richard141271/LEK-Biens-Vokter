'use client';

import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, MapPin, CheckCircle2, XCircle, AlertTriangle, ArrowLeft, Save, Loader2 } from 'lucide-react';

// Fast sjekkliste for Mattilsynet-kontroll.
// Lagres som JSONB i control_inspections.checklist slik at den kan bli
// dynamisk/konfigurerbar senere uten endring av tabellstruktur.
const DEFAULT_CHECKLIST = [
  { key: 'registered', label: 'Bigården er registrert hos Mattilsynet' },
  { key: 'certification_valid', label: 'Sertifisering er gyldig' },
  { key: 'no_active_sickness', label: 'Ingen pågående sykdomshendelser' },
  { key: 'varroa_tests_done', label: 'Varroa-tellinger er foretatt (jf. §5)' },
  { key: 'treatments_documented', label: 'Behandlinger er dokumentert' },
  { key: 'hygiene_ok', label: 'Hygiene og drift er tilfredsstillende' },
  { key: 'no_illegal_contact', label: 'Ingen ulovlig kontakt med andre bigårder' },
  { key: 'geo_matches', label: 'Geoposisjon stemmer med registeret' },
] as const;

type ChecklistKey = typeof DEFAULT_CHECKLIST[number]['key'];

export default function ControlInspectionPage() {
  const params = useParams();
  const router = useRouter();
  const supabase = createClient();
  const apiaryId = String(params?.apiary_id || '');

  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [profile, setProfile] = useState<any>(null);
  const [apiary, setApiary] = useState<any>(null);
  const [owner, setOwner] = useState<any>(null);
  const [certification, setCertification] = useState<any>(null);
  const [hives, setHives] = useState<any[]>([]);
  const [hiveStatuses, setHiveStatuses] = useState<Record<string, any>>({});
  const [selectedHive, setSelectedHive] = useState<string | null>(null);

  const [checklist, setChecklist] = useState<Record<ChecklistKey, boolean>>(
    Object.fromEntries(DEFAULT_CHECKLIST.map((c) => [c.key, false])) as Record<ChecklistKey, boolean>,
  );
  const [notes, setNotes] = useState('');
  const [result, setResult] = useState<'godkjent' | 'ikke_godkjent' | 'merknader'>('merknader');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    checkAuthAndLoad();
  }, []);

  const checkAuthAndLoad = async () => {
    try {
      const user = await getUserWithSessionFallback(supabase);
      if (!user) {
        router.push(`/mattilsynet?redirect=/kontroll/${apiaryId}`);
        return;
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (!profileData || !['mattilsynet', 'admin'].includes(profileData.role)) {
        setAuthError(true);
        setLoading(false);
        return;
      }

      setProfile(profileData);
      await loadApiaryData();
    } catch (e) {
      console.error('Control auth error', e);
      setAuthError(true);
    } finally {
      setLoading(false);
    }
  };

  const loadApiaryData = async () => {
    try {
      // Apiary
      const { data: apiaryData } = await supabase
        .from('apiaries')
        .select('*')
        .eq('id', apiaryId)
        .single();

      if (!apiaryData) {
        setAuthError(true);
        return;
      }
      setApiary(apiaryData);

      // Owner profile (separate query to avoid FK-name issues)
      if (apiaryData.user_id) {
        const { data: ownerData } = await supabase
          .from('profiles')
          .select('full_name, phone_number, email')
          .eq('id', apiaryData.user_id)
          .single();
        setOwner(ownerData || null);
      }

      // Sertifisering
      const { data: certData } = await supabase
        .from('apiary_certifications')
        .select('*')
        .eq('apiary_id', apiaryId)
        .order('created_at', { ascending: false })
        .limit(1);
      setCertification(certData?.[0] || null);

      // Hives
      const { data: hivesData } = await supabase
        .from('hives')
        .select('*')
        .eq('apiary_id', apiaryId)
        .order('hive_number', { ascending: true });
      setHives(hivesData || []);

      // For hver kube: siste inspeksjon, varroa, sykdom
      if (hivesData?.length) {
        const statusMap: Record<string, any> = {};
        await Promise.all(
          hivesData.map(async (h: any) => {
            const [inspectionRes, varroaRes, sicknessRes] = await Promise.all([
              supabase
                .from('inspections')
                .select('*')
                .eq('hive_id', h.id)
                .order('inspection_date', { ascending: false })
                .limit(1),
              supabase
                .from('varroa_observations')
                .select('*')
                .eq('hive_id', h.id)
                .order('observed_at', { ascending: false })
                .limit(1),
              supabase
                .from('hive_logs')
                .select('*')
                .eq('hive_id', h.id)
                .eq('action', 'SYKDOM')
                .order('created_at', { ascending: false })
                .limit(3),
            ]);
            statusMap[h.id] = {
              latestInspection: inspectionRes.data?.[0] || null,
              latestVarroa: varroaRes.data?.[0] || null,
              sicknessLogs: sicknessRes.data || [],
            };
          }),
        );
        setHiveStatuses(statusMap);
      }
    } catch (e) {
      console.error('Load apiary data error', e);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const user = await getUserWithSessionFallback(supabase);
      if (!user) return;

      // 1. Lagre kontrollbesøk
      const { data: controlData, error: controlError } = await supabase
        .from('control_inspections')
        .insert({
          apiary_id: apiaryId,
          inspector_id: user.id,
          checklist,
          notes: notes || null,
          result,
        })
        .select('id')
        .single();

      if (controlError) throw controlError;

      // 2. Legg inn i bigårdsloggen (apiary_notes) slik at det synes i historikken
      const noteText = `Kontroll av Mattilsynet (${result.toUpperCase()})\n\n${Object.entries(checklist)
        .filter(([, v]) => v)
        .map(([k]) => DEFAULT_CHECKLIST.find((c) => c.key === k)?.label)
        .filter(Boolean)
        .map((l) => `✓ ${l}`)
        .join('\n')}${notes ? `\n\nMerknader: ${notes}` : ''}`;

      await supabase.from('apiary_notes').insert({
        apiary_id: apiaryId,
        owner_id: apiary?.user_id,
        created_by: user.id,
        note: noteText,
        control_inspection_id: controlData?.id || null,
      });

      setSaved(true);
    } catch (e) {
      console.error('Save control error', e);
      alert('Kunne ikke lagre kontrollen. Prøv igjen.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
      </div>
    );
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-200 max-w-md text-center">
          <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-gray-900 mb-2">Ingen tilgang</h1>
          <p className="text-gray-600 mb-6">Du må være logget inn som Mattilsynet eller admin for å utføre kontroll.</p>
          <Link href="/mattilsynet" className="inline-flex items-center gap-2 bg-slate-800 text-white px-4 py-2 rounded-lg font-medium">
            Gå til innlogging
          </Link>
        </div>
      </div>
    );
  }

  if (!apiary) return null;

  const certActive = certification
    ? new Date(certification.certified_to) >= new Date()
    : false;

  const sickHives = hives.filter((h) => h.status === 'SYKDOM').length;
  const checkedCount = Object.values(checklist).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      {/* Header */}
      <header className="bg-slate-800 text-white shadow-md">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/dashboard/mattilsynet" className="p-2 hover:bg-slate-700 rounded-full">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <ShieldCheck className="w-7 h-7 text-green-400" />
            <span className="font-bold text-lg">Mattilsynet-kontroll</span>
          </div>
          <div className="text-sm text-slate-300">
            {profile?.full_name || profile?.email}
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Apiary info */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
              {apiary.name || apiary.apiary_number || 'Bigård'}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Systemnr: {apiary.apiary_number} • {apiary.location || ''}
            </p>
            {apiary.latitude && apiary.longitude && (
              <a
                href={`https://www.google.com/maps?q=${apiary.latitude},${apiary.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline mt-2"
              >
                <MapPin className="w-4 h-4" />
                Vis på kart ({apiary.latitude.toFixed(5)}, {apiary.longitude.toFixed(5)})
              </a>
            )}
          </div>
          {owner && (
            <div className="text-right text-sm">
              <p className="font-medium text-gray-900">{owner.full_name}</p>
              {owner.phone_number && <p className="text-gray-500">{owner.phone_number}</p>}
            </div>
          )}
          </div>
        </div>

        {/* Status cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className={`p-4 rounded-xl border ${certActive ? 'bg-green-50 border-green-200' : certification ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-200'}`}>
            <p className="text-xs font-medium text-gray-500 uppercase">Sertifisering</p>
            <p className={`text-lg font-bold mt-1 ${certActive ? 'text-green-700' : certification ? 'text-amber-700' : 'text-gray-600'}`}>
              {certActive ? 'Sertifisert' : certification ? 'Utløpt' : 'Ikke sertifisert'}
            </p>
            {certification && (
              <p className="text-xs text-gray-500 mt-1">
                {new Date(certification.certified_from).toLocaleDateString('nb-NO')} –{' '}
                {new Date(certification.certified_to).toLocaleDateString('nb-NO')}
              </p>
            )}
          </div>

          <div className={`p-4 rounded-xl border ${sickHives > 0 ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200'}`}>
            <p className="text-xs font-medium text-gray-500 uppercase">Sykdom</p>
            <p className={`text-lg font-bold mt-1 ${sickHives > 0 ? 'text-red-700' : 'text-green-700'}`}>
              {sickHives > 0 ? `${sickHives} syk(e) kube(r)` : 'Ingen sykdom'}
            </p>
          </div>

          <div className="p-4 rounded-xl border bg-blue-50 border-blue-200">
            <p className="text-xs font-medium text-gray-500 uppercase">Kuber</p>
            <p className="text-lg font-bold mt-1 text-blue-700">{hives.length} kuben</p>
          </div>
        </div>

        {/* Hives list */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="font-bold text-gray-900">Kuber i bigården</h2>
            <p className="text-xs text-gray-500 mt-0.5">Klikk på en kube for å se helsestatus</p>
          </div>
          <div className="divide-y divide-gray-100">
            {hives.map((h) => {
              const st = hiveStatuses[h.id] || {};
              const isSick = h.status === 'SYKDOM';
              return (
                <div key={h.id}>
                  <button
                    onClick={() => setSelectedHive(selectedHive === h.id ? null : h.id)}
                    className="w-full px-6 py-4 text-left hover:bg-gray-50 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-medium text-gray-900">
                        {h.name || h.hive_number}
                      </span>
                      <span className="text-sm text-gray-500 ml-2">{h.hive_number}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isSick ? (
                        <span className="px-2 py-0.5 text-xs font-bold bg-red-100 text-red-700 rounded-full">SYKDOM</span>
                      ) : (
                        <span className="px-2 py-0.5 text-xs font-bold bg-green-100 text-green-700 rounded-full">{h.status || 'OK'}</span>
                      )}
                    </div>
                  </button>
                  {selectedHive === h.id && (
                    <div className="px-6 py-4 bg-slate-50 border-t border-gray-100 space-y-2 text-sm">
                      {st.latestInspection ? (
                        <div>
                          <span className="text-gray-500">Siste inspeksjon:</span>{' '}
                          <span className="font-medium">
                            {new Date(st.latestInspection.inspection_date).toLocaleDateString('nb-NO')}
                            {st.latestInspection.status ? ` — ${st.latestInspection.status}` : ''}
                          </span>
                        </div>
                      ) : (
                        <div className="text-gray-400">Ingen inspeksjon registrert</div>
                      )}
                      {st.latestVarroa && (
                        <div>
                          <span className="text-gray-500">Siste varroa-telling:</span>{' '}
                          <span className="font-medium">
                            {new Date(st.latestVarroa.observed_at).toLocaleDateString('nb-NO')}
                            {` — ${st.latestVarroa.method}: ${st.latestVarroa.mite_count ?? st.latestVarroa.mite_count_manual ?? '?'} midd`}
                          </span>
                        </div>
                      )}
                      {st.sicknessLogs?.length > 0 && (
                        <div>
                          <span className="text-gray-500">Sykdomsmeldinger:</span>
                          <ul className="mt-1 space-y-1">
                            {st.sicknessLogs.map((s: any) => (
                              <li key={s.id} className="text-red-600">
                                {new Date(s.created_at).toLocaleDateString('nb-NO')}: {s.details?.slice(0, 80) || 'Sykdom'}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Checklist */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200">
          <h2 className="font-bold text-gray-900 mb-4">Kontrollsjekkliste</h2>
          <div className="space-y-3">
            {DEFAULT_CHECKLIST.map((item) => (
              <label
                key={item.key}
                className="flex items-start gap-3 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checklist[item.key]}
                  onChange={(e) =>
                    setChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                  }
                  className="mt-0.5 w-5 h-5 rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                />
                <span className="text-gray-700">{item.label}</span>
              </label>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-4">
            {checkedCount}/{DEFAULT_CHECKLIST.length} punkter avkrysset
          </p>
        </div>

        {/* Notes & Result */}
        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Merknader</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={4}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              placeholder="Skriv eventuelle merknader fra kontrollen..."
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Resultat</label>
            <div className="flex gap-2">
              {(['godkjent', 'merknader', 'ikke_godkjent'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setResult(r)}
                  className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border ${
                    result === r
                      ? r === 'godkjent'
                        ? 'bg-green-600 text-white border-green-600'
                        : r === 'ikke_godkjent'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-amber-500 text-white border-amber-500'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {r === 'godkjent' ? 'Godkjent' : r === 'merknader' ? 'Med merknader' : 'Ikke godkjent'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Save */}
        <div className="flex items-center justify-between">
          {saved && (
            <span className="text-green-600 text-sm flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" /> Kontroll lagret i bigårdsloggen
            </span>
          )}
          <button
            onClick={handleSave}
            disabled={saving}
            className="ml-auto flex items-center gap-2 bg-slate-800 text-white px-6 py-3 rounded-lg font-bold hover:bg-slate-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
            Lagre kontroll
          </button>
        </div>
      </main>
    </div>
  );
}
