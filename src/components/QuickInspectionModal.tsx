'use client';

import { useState } from 'react';
import { X, Crown, Bug, Activity, Droplet, CheckCircle, AlertCircle } from 'lucide-react';
import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';

interface QuickInspectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  hive: { id: string; hive_number?: string | null; name?: string | null; user_id?: string | null } | null;
  onSuccess?: () => void;
}

type QuickField =
  | 'queen'
  | 'brood'
  | 'broodFrames'
  | 'honey'
  | 'status';

export default function QuickInspectionModal({ isOpen, onClose, hive, onSuccess }: QuickInspectionModalProps) {
  const supabase = createClient();
  const [queenSeen, setQueenSeen] = useState<boolean | null>(null);
  const [broodCondition, setBroodCondition] = useState<'Bra' | 'Dårlig' | null>(null);
  const [broodFrames, setBroodFrames] = useState<'STERK' | 'SVAK' | 'OK' | null>(null);
  const [honeyStores, setHoneyStores] = useState<'Bra' | 'Dårlig' | null>(null);
  const [status, setStatus] = useState<'OK' | 'Oppfølging' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !hive) return null;

  const allSet = queenSeen !== null && broodCondition !== null && broodFrames !== null && honeyStores !== null && status !== null;

  const resetForm = () => {
    setQueenSeen(null);
    setBroodCondition(null);
    setBroodFrames(null);
    setHoneyStores(null);
    setStatus(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  const handleSubmit = async () => {
    if (!allSet || !hive) return;
    setSubmitting(true);
    try {
      const user = await getUserWithSessionFallback(supabase);
      const now = new Date();
      const date = now.toISOString().slice(0, 10);
      const time = now.toTimeString().slice(0, 5);

      // Map quick values to inspection fields
      const broodMap =
        broodCondition === 'Bra'
          ? 'Egg:Normal;Larver:Normal;Yngel:Normal;Droner:Normal'
          : 'Egg:Lite;Larver:Lite;Yngel:Lite;Droner:Lite';

      const broodFramesMap =
        broodFrames === 'STERK' ? 10 : broodFrames === 'SVAK' ? 2 : 5;

      const honeyMap = honeyStores === 'Bra' ? 'mye' : 'lite';

      const statusMap = status === 'OK' ? 'OK' : 'Svak';

      const inspectionId = crypto.randomUUID();

      const { error } = await supabase.from('inspections').insert({
        id: inspectionId,
        hive_id: hive.id,
        user_id: String(hive.user_id || user?.id || ''),
        inspection_date: date,
        time,
        queen_seen: queenSeen,
        eggs_seen: broodCondition === 'Bra',
        brood_condition: broodMap,
        brood_frames: broodFramesMap,
        honey_stores: honeyMap,
        temperament: 'rolig',
        status: statusMap,
        notes: '[Hurtiginspeksjon]',
        performed_actions: [],
      });

      if (error) throw error;

      // Oppdater kube-status og siste inspeksjonsdato
      await supabase
        .from('hives')
        .update({ status: statusMap, last_inspection_date: date })
        .eq('id', hive.id);

      alert(`Hurtiginspeksjon lagret for ${hive.hive_number || hive.name || 'kube'}.`);
      handleClose();
      if (onSuccess) onSuccess();
    } catch (e: any) {
      console.error(e);
      alert('Kunne ikke lagre hurtiginspeksjon: ' + (e?.message || 'ukjent feil'));
    } finally {
      setSubmitting(false);
    }
  };

  // Store knapper (todelt / tredelt)
  const renderSplitButton = (
    field: QuickField,
    label: string,
    icon: React.ReactNode,
    leftLabel: string,
    rightLabel: string,
    leftValue: any,
    rightValue: any,
    state: any,
    setter: (v: any) => void,
  ) => (
    <div className="space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
        {icon}
        {label}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setter(leftValue)}
          className={`py-4 rounded-xl border-2 font-bold text-lg transition-all ${
            state === leftValue
              ? 'bg-green-600 text-white border-green-600'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          {leftLabel}
        </button>
        <button
          type="button"
          onClick={() => setter(rightValue)}
          className={`py-4 rounded-xl border-2 font-bold text-lg transition-all ${
            state === rightValue
              ? 'bg-red-600 text-white border-red-600'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          {rightLabel}
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/60 flex items-end md:items-center justify-center p-4 z-[100]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white p-4 border-b border-gray-200 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Hurtiginspeksjon</h2>
            <p className="text-xs text-gray-500">
              {hive.hive_number || hive.name || 'Kube'} — 5 klikk, ferdig
            </p>
          </div>
          <button onClick={handleClose} className="p-2 rounded-full hover:bg-gray-100" type="button">
            <X className="w-5 h-5 text-gray-600" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* 1. Dronning */}
          {renderSplitButton(
            'queen',
            'Dronning',
            <Crown className="w-4 h-4" />,
            'Sett',
            'Ikke sett',
            true,
            false,
            queenSeen,
            setQueenSeen,
          )}

          {/* 2. Egg/larver/yngel */}
          {renderSplitButton(
            'brood',
            'Egg / larver / yngel',
            <Bug className="w-4 h-4" />,
            'Bra',
            'Dårlig',
            'Bra',
            'Dårlig',
            broodCondition,
            setBroodCondition,
          )}

          {/* 3. Bistyrke (tredelt) */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
              <Activity className="w-4 h-4" />
              Bistyrke
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['STERK', 'OK', 'SVAK'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setBroodFrames(val)}
                  className={`py-4 rounded-xl border-2 font-bold text-base transition-all ${
                    broodFrames === val
                      ? val === 'STERK'
                        ? 'bg-green-600 text-white border-green-600'
                        : val === 'SVAK'
                          ? 'bg-red-600 text-white border-red-600'
                          : 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          {/* 4. Mattilgang */}
          {renderSplitButton(
            'honey',
            'Mattilgang',
            <Droplet className="w-4 h-4" />,
            'Bra',
            'Dårlig',
            'Bra',
            'Dårlig',
            honeyStores,
            setHoneyStores,
          )}

          {/* 5. Status */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-700">
              <CheckCircle className="w-4 h-4" />
              Status
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStatus('OK')}
                className={`py-4 rounded-xl border-2 font-bold text-lg transition-all flex items-center justify-center gap-2 ${
                  status === 'OK'
                    ? 'bg-green-600 text-white border-green-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <CheckCircle className="w-5 h-5" />
                OK
              </button>
              <button
                type="button"
                onClick={() => setStatus('Oppfølging')}
                className={`py-4 rounded-xl border-2 font-bold text-lg transition-all flex items-center justify-center gap-2 ${
                  status === 'Oppfølging'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <AlertCircle className="w-5 h-5" />
                Trenger oppfølging
              </button>
            </div>
          </div>
        </div>

        <div className="sticky bottom-0 bg-white p-4 border-t border-gray-200 rounded-b-2xl">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!allSet || submitting}
            className="w-full py-3 bg-honey-600 text-white font-bold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed hover:bg-honey-700 transition-colors"
          >
            {submitting ? 'Lagrer...' : allSet ? 'Lagre hurtiginspeksjon' : `Velg alle felt (${[queenSeen, broodCondition, broodFrames, honeyStores, status].filter((v) => v !== null).length}/5)`}
          </button>
        </div>
      </div>
    </div>
  );
}
