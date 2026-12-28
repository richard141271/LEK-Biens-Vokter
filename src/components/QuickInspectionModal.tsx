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

export default function QuickInspectionModal({ isOpen, onClose, hive, onSuccess }: QuickInspectionModalProps) {
  const supabase = createClient();
  const [queenSeen, setQueenSeen] = useState<boolean | null>(null);
  const [broodCondition, setBroodCondition] = useState<'Bra' | 'Dårlig' | null>(null);
  const [strength, setStrength] = useState<'STERK' | 'SVAK' | 'OK' | null>(null);
  const [honeyStores, setHoneyStores] = useState<'Bra' | 'Dårlig' | null>(null);
  const [status, setStatus] = useState<'OK' | 'Oppfølging' | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen || !hive) return null;

  const allSet = queenSeen !== null && broodCondition !== null && strength !== null && honeyStores !== null && status !== null;
  const filledCount = [queenSeen, broodCondition, strength, honeyStores, status].filter((v) => v !== null).length;

  const resetForm = () => {
    setQueenSeen(null);
    setBroodCondition(null);
    setStrength(null);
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

      const honeyMap = honeyStores === 'Bra' ? 'mye' : 'lite';
      const statusMap = status === 'OK' ? 'OK' : 'Svak';

      // Bistyrke lagres i notater (ingen egen kolonne i inspections)
      const strengthLabel = strength === 'STERK' ? 'Sterk' : strength === 'SVAK' ? 'Svak' : 'OK';
      const notes = `[Hurtiginspeksjon] Bistyrke: ${strengthLabel}`;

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
        honey_stores: honeyMap,
        temperament: 'rolig',
        status: statusMap,
        notes,
        performed_actions: [],
      });

      if (error) throw error;

      // Tynn hive_logs-peker (aktivitetslogg, ikke inspeksjonsdata)
      try {
        await supabase.from('hive_logs').insert({
          user_id: String(hive.user_id || user?.id || ''),
          hive_id: hive.id,
          action: 'INSPEKSJON',
          details: `Hurtiginspeksjon: ${statusMap}. ${notes}`,
          data: { inspection_id: inspectionId },
        });
      } catch {}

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

  // Kompakt todelt knapp
  const TwoBtn = ({
    label, icon, leftLabel, rightLabel, leftVal, rightVal, state, setter,
  }: {
    label: string; icon: React.ReactNode; leftLabel: string; rightLabel: string;
    leftVal: any; rightVal: any; state: any; setter: (v: any) => void;
  }) => (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
        {icon}
        {label}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setter(leftVal)}
          className={`py-2 rounded-xl border-2 font-bold text-sm transition-all ${
            state === leftVal
              ? 'bg-green-600 text-white border-green-600'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          {leftLabel}
        </button>
        <button
          type="button"
          onClick={() => setter(rightVal)}
          className={`py-2 rounded-xl border-2 font-bold text-sm transition-all ${
            state === rightVal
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
    <div className="fixed inset-0 bg-black/60 flex items-start md:items-center justify-center pt-4 z-[100]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header — kompakt */}
        <div className="bg-white px-4 py-2 border-b border-gray-200 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm font-bold text-gray-900">Hurtiginspeksjon · {hive.name || hive.hive_number || 'Kube'}</h2>
            {hive.hive_number && (
              <p className="text-[10px] text-gray-400 font-mono">{hive.hive_number} — 5 klikk, ferdig</p>
            )}
            {!hive.hive_number && (
              <p className="text-[10px] text-gray-500">5 klikk, ferdig</p>
            )}
          </div>
          <button onClick={handleClose} className="p-1 rounded-full hover:bg-gray-100" type="button">
            <X className="w-4 h-4 text-gray-600" />
          </button>
        </div>

        {/* Innhold — kompakt med scroll */}
        <div className="px-4 py-2.5 space-y-2.5 overflow-y-auto flex-1">
          <TwoBtn
            label="Dronning"
            icon={<Crown className="w-3 h-3" />}
            leftLabel="Sett"
            rightLabel="Ikke sett"
            leftVal={true}
            rightVal={false}
            state={queenSeen}
            setter={setQueenSeen}
          />

          <TwoBtn
            label="Egg / larver / yngel"
            icon={<Bug className="w-3 h-3" />}
            leftLabel="Bra"
            rightLabel="Dårlig"
            leftVal="Bra"
            rightVal="Dårlig"
            state={broodCondition}
            setter={setBroodCondition}
          />

          {/* 3. Bistyrke (tredelt) */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
              <Activity className="w-3 h-3" />
              Bistyrke
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['STERK', 'OK', 'SVAK'] as const).map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStrength(val)}
                  className={`py-2 rounded-xl border-2 font-bold text-xs transition-all ${
                    strength === val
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

          <TwoBtn
            label="Mattilgang"
            icon={<Droplet className="w-3 h-3" />}
            leftLabel="Bra"
            rightLabel="Dårlig"
            leftVal="Bra"
            rightVal="Dårlig"
            state={honeyStores}
            setter={setHoneyStores}
          />

          {/* 5. Status */}
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
              <CheckCircle className="w-3 h-3" />
              Status
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setStatus('OK')}
                className={`py-2 rounded-xl border-2 font-bold text-sm transition-all flex items-center justify-center gap-1 ${
                  status === 'OK'
                    ? 'bg-green-600 text-white border-green-600'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <CheckCircle className="w-3.5 h-3.5" />
                OK
              </button>
              <button
                type="button"
                onClick={() => setStatus('Oppfølging')}
                className={`py-2 rounded-xl border-2 font-bold text-xs transition-all flex items-center justify-center gap-1 ${
                  status === 'Oppfølging'
                    ? 'bg-amber-500 text-white border-amber-500'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                Oppfølging
              </button>
            </div>
          </div>
        </div>

        {/* Lagre-knapp — alltid synlig */}
        <div className="bg-white px-4 py-2.5 border-t border-gray-200 shrink-0">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!allSet || submitting}
            className="w-full py-2.5 bg-honey-600 text-white font-bold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed hover:bg-honey-700 transition-colors text-sm"
          >
            {submitting ? 'Lagrer...' : allSet ? 'Lagre hurtiginspeksjon' : `Velg alle felt (${filledCount}/5)`}
          </button>
        </div>
      </div>
    </div>
  );
}
