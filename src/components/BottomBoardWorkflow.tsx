'use client';

import { useState, useEffect, useRef } from 'react';
import { createClient } from '@/utils/supabase/client';
import { X, ScanLine, CheckCircle, Clock, TrendingUp, AlertTriangle } from 'lucide-react';
import type { VarroaBoardCase, VarroaObservationInput, VarroaScanResult } from '@/lib/varroa';
import { nowLocalIso, getSeason } from '@/lib/task-dates';

type Hive = {
  id: string;
  apiary_id?: string | null;
  user_id?: string | null;
  hive_number?: string | null;
  name?: string | null;
};

type Props = {
  hive: Hive;
};

/**
 * LEK-VarroaScan™ bunnbrett-workflow.
 *
 * Håndterer hele saken:
 *   1. Sett inn bunnbrett (registrerer tidspunkt + bistyrke)
 *   2. Skann bunnbrett (AI teller midd, normalisert for liggetid)
 *   3. Avslutt sak (kan generere en inspeksjonsrapport)
 */
export default function BottomBoardWorkflow({ hive }: Props) {
  const supabase = createClient();
  const [userId, setUserId] = useState<string>('');

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id) setUserId(user.id);
    })();
  }, [supabase]);

  const [activeCase, setActiveCase] = useState<VarroaBoardCase | null>(null);
  const [loading, setLoading] = useState(true);

  // Modal-tilstander
  const [showInsert, setShowInsert] = useState(false);
  const [showScan, setShowScan] = useState(false);
  const [showReport, setShowReport] = useState(false);

  // "Sett inn"-skjema
  const [broodFrames, setBroodFrames] = useState('');
  const [strength, setStrength] = useState<'STERK' | 'OK' | 'SVAK'>('OK');
  const [inserting, setInserting] = useState(false);

  // Skann
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<VarroaScanResult | null>(null);
  const [manualCount, setManualCount] = useState<string>('');
  const [lastScanAt, setLastScanAt] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Hent aktiv sak
  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase
        .from('varroa_board_cases')
        .select('*')
        .eq('hive_id', hive.id)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (mounted) {
        setActiveCase(data as VarroaBoardCase | null);
        setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [hive.id, supabase]);

  const hoursSinceInsert = activeCase
    ? Math.max(0, (Date.now() - new Date(activeCase.board_inserted_at).getTime()) / 3_600_000)
    : 0;

  // ── 1. Sett inn bunnbrett ──────────────────────────────────────────
  const handleInsert = async () => {
    if (!userId) return;
    setInserting(true);
    try {
      const broodFramesNum = parseFloat(broodFrames) || null;
      const { data } = await supabase.rpc('start_varroa_board_case', {
        p_hive_id: hive.id,
        p_apiary_id: hive.apiary_id || null,
        p_owner_id: hive.user_id || userId,
        p_bees_estimate: null,
        p_brood_frames: broodFramesNum,
        p_notes: `Bistyrke: ${strength}`,
      });
      // Hent den nye/eksisterende saken
      const { data: caseData } = await supabase
        .from('varroa_board_cases')
        .select('*')
        .eq('id', data as string)
        .single();
      setActiveCase(caseData as VarroaBoardCase);
      setShowInsert(false);
      setBroodFrames('');
      setStrength('OK');
    } catch (e) {
      console.error('[bottomboard] insert failed:', e);
      setScanError('Kunne ikke registrere bunnbrett. Prøv igjen.');
    } finally {
      setInserting(false);
    }
  };

  // ── 2. Skann bunnbrett ─────────────────────────────────────────────
  const handleScan = async (file: File) => {
    if (!activeCase) return;
    // Rate-limit: forhindre dobbeltskanning innen 10 sekunder
    const now = Date.now();
    if (now - lastScanAt < 10_000) {
      setScanError('Vennligst vent noen sekunder mellom hver skanning.');
      return;
    }
    setLastScanAt(now);
    setScanLoading(true);
    setScanError(null);
    setScanResult(null);
    try {
      const { compressVarroaImage, validateVarroaImage, scanVarroaImage, annotateVarroaImage } = await import('@/lib/varroa');

      const compressed = await compressVarroaImage(file);
      const quality = await validateVarroaImage(compressed);
      if (!quality.pass) {
        setScanError(quality.message);
        return;
      }

      // Last opp bilde
      const ext = (compressed.name.split('.').pop() || 'jpg').toLowerCase();
      const path = `varroa-boards/${hive.id}/${crypto.randomUUID()}.${ext}`;
      await supabase.storage.from('inspection-images').upload(path, compressed, { contentType: compressed.type || 'image/jpeg', upsert: true });
      const { data: pub } = supabase.storage.from('inspection-images').getPublicUrl(path);

      // Beregn exposure time
      const exposureH = hoursSinceInsert > 0 ? hoursSinceInsert : 24;
      const broodFramesNum = activeCase.brood_frames ?? null;

      const result = await scanVarroaImage(pub.publicUrl, path, broodFramesNum, exposureH);
      setScanResult(result);

      // Annoter
      try {
        const annotated = await annotateVarroaImage(compressed, result.boxes);
        const annPath = `varroa-boards/${hive.id}/${crypto.randomUUID()}_annotated.jpg`;
        await supabase.storage.from('inspection-images').upload(annPath, new Blob([annotated.blob], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: true });
      } catch { /* annotering er ikke kritisk */ }

      // Lagre observasjon
      const input: VarroaObservationInput = {
        hiveId: hive.id,
        apiaryId: hive.apiary_id || '',
        ownerId: hive.user_id || userId,
        observedBy: userId,
        method: 'bunnbrett',
        miteCount: result.count,
        confidence: result.confidence,
        beesEstimate: broodFramesNum ? Math.round(broodFramesNum * 2500) : null,
        broodFrames: broodFramesNum,
        boardInsertedAt: activeCase.board_inserted_at,
        exposureDurationHours: exposureH,
        caseId: activeCase.id,
        observedAt: nowLocalIso(),
        images: [pub.publicUrl],
        treatmentContext: {
          season: getSeason(),
          exposure_hours: exposureH,
        },
      };
      const { recordVarroaObservation } = await import('@/lib/varroa');
      await recordVarroaObservation(supabase as any, input);
    } catch (e) {
      console.error('[bottomboard] scan failed:', e);
      setScanError(e instanceof Error ? e.message : 'Skanning feilet');
    } finally {
      setScanLoading(false);
    }
  };

  const handleSaveScan = async () => {
    if (!activeCase || !scanResult) return;
    const manual = parseInt(manualCount, 10);
    if (Number.isFinite(manual) && manual !== scanResult.count) {
      // Oppdater med manuelt antall
      const exposureH = hoursSinceInsert > 0 ? hoursSinceInsert : 24;
      const input: VarroaObservationInput = {
        hiveId: hive.id,
        apiaryId: hive.apiary_id || '',
        ownerId: hive.user_id || userId,
        observedBy: userId,
        method: 'bunnbrett',
        miteCount: manual,
        miteCountManual: manual,
        confidence: scanResult.confidence,
        broodFrames: activeCase.brood_frames ?? null,
        boardInsertedAt: activeCase.board_inserted_at,
        exposureDurationHours: exposureH,
        caseId: activeCase.id,
        observedAt: nowLocalIso(),
      };
      try {
        const { recordVarroaObservation } = await import('@/lib/varroa');
        await recordVarroaObservation(supabase as any, input);
      } catch (e) {
        console.error('[bottomboard] manual update failed:', e);
      }
    }
    setShowScan(false);
    setScanResult(null);
    setManualCount('');
  };

  // ── 3. Avslutt sak ─────────────────────────────────────────────────
  const handleComplete = async () => {
    if (!activeCase) return;
    await supabase.rpc('complete_varroa_board_case', { p_case_id: activeCase.id });
    setActiveCase(null);
    setShowReport(false);
  };

  if (loading) {
    return <div className="text-sm text-gray-500">Laster bunnbrett-status…</div>;
  }

  // Ingen aktiv sak → vis "Sett inn"-knapp
  if (!activeCase) {
    return (
      <>
        <button
          onClick={() => setShowInsert(true)}
          className="col-span-2 p-4 bg-emerald-50 border-2 border-emerald-300 rounded-xl shadow-sm flex flex-col items-center justify-center gap-2 hover:bg-emerald-100 transition-colors"
        >
          <ScanLine className="w-8 h-8 text-emerald-600" />
          <span className="font-medium text-emerald-800">Sett inn bunnbrett</span>
        </button>

        {showInsert && (
          <div className="fixed inset-0 bg-black/60 flex items-start md:items-center justify-center pt-4 z-[100] p-2">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
              <div className="px-4 py-3 border-b flex items-center justify-between">
                <h3 className="font-bold text-gray-900">Sett inn bunnbrett</h3>
                <button onClick={() => setShowInsert(false)} className="p-1 rounded-full hover:bg-gray-100">
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>
              <div className="px-4 py-4 space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-1">
                    Bistyrke (yngelrammer)
                  </label>
                  <input
                    type="number"
                    inputMode="decimal"
                    value={broodFrames}
                    onChange={(e) => setBroodFrames(e.target.value)}
                    placeholder="f.eks. 6"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Samlet inntrykk
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(['STERK', 'OK', 'SVAK'] as const).map((s) => (
                      <button
                        key={s}
                        onClick={() => setStrength(s)}
                        className={`py-2 rounded-lg border-2 font-bold text-sm ${
                          strength === s
                            ? s === 'STERK' ? 'bg-green-600 text-white border-green-600'
                              : s === 'SVAK' ? 'bg-red-600 text-white border-red-600'
                              : 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-700 border-gray-200'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Tidspunktet for innsetting registreres automatisk. Brettet bør ligge i minst 24 timer før første skanning.
                </p>
              </div>
              <div className="px-4 py-3 border-t">
                <button
                  onClick={handleInsert}
                  disabled={inserting}
                  className="w-full py-2.5 bg-emerald-600 text-white font-bold rounded-xl disabled:opacity-50"
                >
                  {inserting ? 'Registrerer…' : 'Registrer bunnbrett innlagt'}
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }

  // Aktiv sak → grønn boks
  return (
    <>
      <div className="col-span-2 p-4 bg-emerald-50 border-2 border-emerald-400 rounded-xl shadow-sm space-y-3">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            <div>
              <div className="font-bold text-emerald-900 text-sm">Bunnbrett pågår</div>
              <div className="text-xs text-emerald-700">
                Innlagt {new Date(activeCase.board_inserted_at).toLocaleString('nb-NO')}
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs text-emerald-800">
          <Clock className="w-4 h-4" />
          <span>Har ligget i {hoursSinceInsert.toFixed(1)} timer</span>
          {hoursSinceInsert < 24 && (
            <span className="text-amber-700">({Math.ceil(24 - hoursSinceInsert)}t til anbefalt skanning)</span>
          )}
          {activeCase.brood_frames != null && (
            <span className="ml-auto text-emerald-700">~{activeCase.brood_frames} rammer</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => { setShowScan(true); setScanResult(null); setScanError(null); }}
            className="py-2.5 bg-emerald-600 text-white font-bold rounded-lg flex items-center justify-center gap-1.5 text-sm"
          >
            <ScanLine className="w-4 h-4" />
            Skann bunnbrett
          </button>
          <button
            onClick={() => setShowReport(true)}
            className="py-2.5 bg-white text-emerald-700 font-bold rounded-lg border-2 border-emerald-300 flex items-center justify-center gap-1.5 text-sm"
          >
            <TrendingUp className="w-4 h-4" />
            Avslutt &amp; rapport
          </button>
        </div>
      </div>

      {/* Skann-modal */}
      {showScan && (
        <div className="fixed inset-0 bg-black/60 flex items-start md:items-center justify-center pt-4 z-[100] p-2">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b flex items-center justify-between shrink-0">
              <h3 className="font-bold text-gray-900">Skann bunnbrett</h3>
              <button onClick={() => setShowScan(false)} className="p-1 rounded-full hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="px-4 py-4 space-y-3 overflow-y-auto flex-1">
              <div className="text-sm text-gray-600">
                Bunnbrett har ligget i <strong>{hoursSinceInsert.toFixed(1)} timer</strong>.
                Midd-antallet normaliseres til per 24t.
              </div>

              {!scanResult && !scanLoading && (
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-6 border-2 border-dashed border-emerald-400 rounded-xl text-emerald-700 font-bold flex flex-col items-center gap-2"
                >
                  <ScanLine className="w-8 h-8" />
                  Ta bilde av bunnbrett
                </button>
              )}

              {scanLoading && (
                <div className="py-8 text-center text-gray-500">
                  <div className="animate-spin w-8 h-8 border-4 border-emerald-200 border-t-emerald-600 rounded-full mx-auto mb-2" />
                  Skanner…
                </div>
              )}

              {scanError && (
                <div className="p-3 bg-red-50 text-red-700 rounded-lg text-sm flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                  {scanError}
                </div>
              )}

              {scanResult && (
                <div className="space-y-3">
                  <div className={`p-4 rounded-xl ${scanResult.risk.color}`}>
                    <div className="text-xs font-semibold opacity-75">Midd (normalisert per 24t)</div>
                    <div className="text-3xl font-bold">{scanResult.count}</div>
                    <div className="text-xs mt-1">
                      Lav: {scanResult.countLow} · Høy: {scanResult.countHigh} · {scanResult.countLow === scanResult.countHigh ? '' : `Konfidens: ${(scanResult.confidence ?? 0).toFixed(2)}`}
                    </div>
                  </div>
                  <div className={`p-3 rounded-lg ${scanResult.risk.color} font-semibold text-sm`}>
                    Risiko: {scanResult.risk.label}
                  </div>
                  <p className="text-xs text-gray-600">{scanResult.risk.advice}</p>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Manuelt korrigert antall (valgfritt)
                    </label>
                    <input
                      type="number"
                      value={manualCount}
                      onChange={(e) => setManualCount(e.target.value)}
                      placeholder={String(scanResult.count)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    />
                  </div>

                  <button
                    onClick={handleSaveScan}
                    className="w-full py-2.5 bg-emerald-600 text-white font-bold rounded-lg"
                  >
                    Lagre skanning
                  </button>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleScan(f);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Avslutt-modal */}
      {showReport && (
        <div className="fixed inset-0 bg-black/60 flex items-start md:items-center justify-center pt-4 z-[100] p-2">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-4 py-3 border-b flex items-center justify-between">
              <h3 className="font-bold text-gray-900">Avslutt bunnbrett-sak</h3>
              <button onClick={() => setShowReport(false)} className="p-1 rounded-full hover:bg-gray-100">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="px-4 py-4 space-y-3">
              <p className="text-sm text-gray-600">
                Avslutter saken for <strong>{hive.hive_number || hive.name || 'kube'}</strong>.
                Du finner alle skanninger i varroa-historikken.
              </p>
              <div className="p-3 bg-amber-50 text-amber-800 rounded-lg text-xs">
                Tips: For å lage en full inspeksjonsrapport med alle detaljer, bruk «Ny inspeksjon» og velg LEK-VarroaScan™ der.
              </div>
            </div>
            <div className="px-4 py-3 border-t flex gap-2">
              <button
                onClick={() => setShowReport(false)}
                className="flex-1 py-2.5 bg-gray-100 text-gray-700 font-bold rounded-lg"
              >
                Avbryt
              </button>
              <button
                onClick={handleComplete}
                className="flex-1 py-2.5 bg-emerald-600 text-white font-bold rounded-lg"
              >
                Avslutt sak
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
