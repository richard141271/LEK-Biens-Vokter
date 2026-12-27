'use client';

import { createClient } from '@/utils/supabase/client';
import { useEffect, useState, use } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, MapPin, Truck, Calendar, Activity, X, Check, Printer, ChevronDown, ChevronUp, History, AlertTriangle, Trash2, Image as ImageIcon, Pencil, Plus, Zap, Download } from 'lucide-react';
import Link from 'next/link';
import { Warehouse, Store } from 'lucide-react';
import { useOffline } from '@/context/OfflineContext';
import { resolveAccess, getUserRole } from '@/lib/access';
import { computeRisk } from '@/lib/varroa';
import QuickInspectionModal from '@/components/QuickInspectionModal';
import { printPage, downloadPdf, makePrintFilename } from '@/utils/print-system';

export default function HiveDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const [hive, setHive] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [inspections, setInspections] = useState<any[]>([]);
  const [varroaObservations, setVarroaObservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState<string | null>(null);
  const [expandedInspectionId, setExpandedInspectionId] = useState<string | null>(null);
  const [accountContextLabel, setAccountContextLabel] = useState<string>('');
  const [statusExpanded, setStatusExpanded] = useState(false);
  const [editingHiveNumber, setEditingHiveNumber] = useState(false);
  const [tempHiveNumber, setTempHiveNumber] = useState('');
  const [originalHiveNumber, setOriginalHiveNumber] = useState('');

  const { isOffline, saveInspection } = useOffline();

  const [offlineInspectionOpen, setOfflineInspectionOpen] = useState(false);
  const [quickInspectionOpen, setQuickInspectionOpen] = useState(false);
  const [offlineSubmitting, setOfflineSubmitting] = useState(false);
  const [offlineDate, setOfflineDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [offlineTime, setOfflineTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [offlineQueenSide, setOfflineQueenSide] = useState<1 | 2>(1);
  const [offlineQueenSeen, setOfflineQueenSeen] = useState(false);
  const [offlineEggsSeen, setOfflineEggsSeen] = useState(false);
  const [offlineBroodCondition, setOfflineBroodCondition] = useState('Bra');
  const [offlineHoneyStores, setOfflineHoneyStores] = useState('middels');
  const [offlineTemperament, setOfflineTemperament] = useState('rolig');
  const [offlineStatus, setOfflineStatus] = useState('OK');
  const [offlineNotes, setOfflineNotes] = useState('');
  const [offlineImages, setOfflineImages] = useState<File[] | null>(null);
  
  const [editInspectionOpen, setEditInspectionOpen] = useState(false);
  const [editInspectionSubmitting, setEditInspectionSubmitting] = useState(false);
  const [editInspection, setEditInspection] = useState<any | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editQueenSeen, setEditQueenSeen] = useState(false);
  const [editEggsSeen, setEditEggsSeen] = useState(false);
  const [editBroodCondition, setEditBroodCondition] = useState('Bra');
  const [editHoneyStores, setEditHoneyStores] = useState('middels');
  const [editTemperament, setEditTemperament] = useState('rolig');
  const [editStatus, setEditStatus] = useState('OK');
  const [editTemperature, setEditTemperature] = useState<string>('');
  const [editWeather, setEditWeather] = useState<string>('');
  const [editNotes, setEditNotes] = useState('');
  const [editPerformedByTag, setEditPerformedByTag] = useState<string>('');
  const [editNewImages, setEditNewImages] = useState<File[] | null>(null);
  const [editRemovedUrls, setEditRemovedUrls] = useState<string[]>([]);

  // Move Modal State
  const [isMoveModalOpen, setIsMoveModalOpen] = useState(false);
  const [apiaries, setApiaries] = useState<any[]>([]);
  const [targetApiaryId, setTargetApiaryId] = useState('');
  const [moving, setMoving] = useState(false);

  // Split / Avlegger Modal State
  const [isSplitModalOpen, setIsSplitModalOpen] = useState(false);
  const [splitFramesCount, setSplitFramesCount] = useState<number>(3);
  const [splitQueenChoice, setSplitQueenChoice] = useState<
    'DRONNINGCELLE' | 'PARRET_DRONNING' | 'INGEN_DRONNING'
  >('INGEN_DRONNING');
  const [splitting, setSplitting] = useState(false);

  // Archive Modal State
  const [isArchiveModalOpen, setIsArchiveModalOpen] = useState(false);
  const [archiveType, setArchiveType] = useState<'SOLGT' | 'DESTRUERT' | null>(null);
  const [destructionReason, setDestructionReason] = useState<'ØDELAGT' | 'SYKDOM' | null>(null);
  const [diseaseDetails, setDiseaseDetails] = useState('');
  const [archiving, setArchiving] = useState(false);

  // Print State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printFilter, setPrintFilter] = useState<{
      limit: 'last5' | 'all' | 'dateRange' | 'varroa',
      dateRange: { start: string, end: string }
  }>({
      limit: 'last5',
      dateRange: { start: '', end: '' }
  });

  const supabase = createClient();
  const router = useRouter();
  const { id } = use(params);

  const openImagePopup = (src: string) => {
    const url = String(src || '').trim();
    if (!url) return;
    try {
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const formatApiaryNumber = (raw: any, type?: any) => {
    const s = String(raw || '').trim();
    return s ? s.split('.')[0] : '';
  };

  const saveHiveNumber = async () => {
    const newNum = tempHiveNumber.trim();
    setEditingHiveNumber(false);
    if (!newNum || newNum === hive?.hive_number) return;
    const { error } = await supabase
      .from('hives')
      .update({ hive_number: newNum })
      .eq('id', id);
    if (!error) {
      setHive((prev: any) => (prev ? { ...prev, hive_number: newNum } : prev));
    }
  };

  type PerformedAction = {
    id: string;
    meta?: {
      feedType?: 'nodfor' | 'sukkerlake' | 'annet';
      varroaMethod?: string;
      varroaResult?: string;
    };
  };

  const performedActionDefs: Array<{ id: string; label: string }> = [
    { id: 'FEED_GIVEN', label: 'Gitt fôr' },
    { id: 'VARROA_TREATED', label: 'Behandlet varroa' },
    { id: 'SUPER_ADDED', label: 'Satt på skattekasse' },
    { id: 'HONEY_HARVESTED', label: 'Høstet honning' },
    { id: 'QUEEN_REPLACED', label: 'Byttet dronning' },
    { id: 'QUEEN_CELLS_REMOVED', label: 'Fjernet dronningceller' },
    { id: 'SUPER_REMOVED', label: 'Fjernet skattekasse' },
    { id: 'FRAMES_ADDED', label: 'Satt inn rammer' },
    { id: 'FRAMES_REMOVED', label: 'Fjernet rammer' },
    { id: 'WAX_REPLACED', label: 'Byttet voks' },
    { id: 'SPLIT_MADE', label: 'Laget avlegger' },
    { id: 'HIVE_SPLIT', label: 'Delt kube' },
    { id: 'VARROA_TEST_DONE', label: 'Gjennomført varroatest' },
  ];

  const performedActionLabel = (a: PerformedAction) => {
    const def = performedActionDefs.find((d) => d.id === a.id);
    const base = def?.label || a.id;
    if (a.id === 'FEED_GIVEN') {
      const t = a.meta?.feedType;
      if (t === 'nodfor') return `${base} (nødfôr)`;
      if (t === 'sukkerlake') return `${base} (sukkerlake)`;
      if (t === 'annet') return `${base} (annet)`;
    }
    if (a.id === 'VARROA_TEST_DONE' && a.meta?.varroaResult) {
      const method = a.meta.varroaMethod ? `${a.meta.varroaMethod}, ` : '';
      return `${base} (${method}${a.meta.varroaResult} midd)`;
    }
    if (a.id === 'VARROA_TREATED' && (a.meta?.varroaMethod || a.meta?.varroaResult)) {
      const parts = [a.meta?.varroaMethod, a.meta?.varroaResult].filter(Boolean);
      return `${base}${parts.length ? ` (${parts.join(', ')})` : ''}`;
    }
    return base;
  };

  const parseInspectionNotes = (raw: any) => {
    const s = String(raw || '');
    const performedByMatch = s.match(/\[\[LEK_UTFORT_AV:([^\]]+)\]\](?:\r?\n)?/);
    const actionsMatch = s.match(/\[\[LEK_PERFORMED_ACTIONS:([^\]]+)\]\](?:\r?\n)?/);
    const voiceLogMatch = s.match(/\[\[LEK_VOICE_LOG:([^\]]+)\]\](?:\r?\n)?/);
    const varroaCaseMatch = s.match(/\[\[LEK_VARROA_CASE:([^\]]+)\]\]/);

    const performedBy = performedByMatch ? String(performedByMatch[1] || '').trim() : '';
    const tag = performedBy ? `[[LEK_UTFORT_AV:${performedBy}]]` : '';
    const varroaCaseId = varroaCaseMatch ? String(varroaCaseMatch[1] || '').trim() : null;

    let performedActions: PerformedAction[] = [];
    if (actionsMatch?.[1]) {
      try {
        const rawJson = decodeURIComponent(String(actionsMatch[1]));
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed)) {
          performedActions = parsed.filter(Boolean) as any;
        }
      } catch {}
    }

    // Ekstraher LEK-VarroaScan™-linjen før vi fjerner den
    let varroaScanLine: string | null = null;
    const scanLineMatch = s.match(/^LEK-VarroaScan™:.+$/m);
    if (scanLineMatch) varroaScanLine = scanLineMatch[0].trim();

    let cleanNotes = s;
    if (performedByMatch?.[0]) cleanNotes = cleanNotes.replace(performedByMatch[0], '');
    if (actionsMatch?.[0]) cleanNotes = cleanNotes.replace(actionsMatch[0], '');
    if (voiceLogMatch?.[0]) cleanNotes = cleanNotes.replace(voiceLogMatch[0], '');
    if (varroaCaseMatch?.[0]) cleanNotes = cleanNotes.replace(varroaCaseMatch[0], '');
    // Fjern LEK-VarroaScan™-linjen (vises i eget felt)
    cleanNotes = cleanNotes.replace(/^LEK-VarroaScan™:.+\r?\n?/m, '');

    // Fjern bilde-URL-linjer ("Bilde 2: https://...") — bildene vises separat
    cleanNotes = cleanNotes
      .split('\n')
      .filter((line) => {
        const trimmed = line.trim();
        // Skipp linjer som kun inneholder "Bilde N: <url>" eller bare en URL
        if (/^Bilde\s+\d+:\s*https?:\/\//i.test(trimmed)) return false;
        if (/^https?:\/\/[^\s]+$/.test(trimmed)) return false;
        return true;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    let voiceLog: Array<{ ts: number; text: string }> = [];
    if (voiceLogMatch?.[1]) {
      try {
        const rawJson = decodeURIComponent(String(voiceLogMatch[1]));
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed)) {
          voiceLog = parsed
            .filter(Boolean)
            .map((x: any) => ({ ts: Number(x?.ts || 0), text: String(x?.text || '').trim() }))
            .filter((x: any) => x.text);
        }
      } catch {}
    }

    return { performedBy, tag, performedActions, voiceLog, cleanNotes, varroaCaseId, varroaScanLine };
  };

  useEffect(() => {
    fetchHiveDetails();
  }, [id]);

  useEffect(() => {
    if (!navigator.onLine) return;
    try {
      router.prefetch(`/hives/${id}/new-inspection`);
    } catch {}
  }, [id, router]);

  const fetchHiveDetails = async () => {
    // 0. Check Offline Cache FIRST (if no network)
    if (!navigator.onLine) {
        try {
            const offlineData = localStorage.getItem('offline_data');
            if (offlineData) {
                const parsed = JSON.parse(offlineData);
                const foundHive = parsed.hives?.find((h: any) => h.id === id);
                
                if (foundHive) {
                    // Reconstruct structure expected by page
                    // Apiary info might be flattened or separate, let's try to attach it
                    const foundApiary = parsed.apiaries?.find((a: any) => a.id === foundHive.apiary_id);
                    
                    setHive({
                        ...foundHive,
                        apiaries: foundApiary ? {
                            name: foundApiary.name,
                            location: foundApiary.location,
                            type: foundApiary.type
                        } : undefined
                    });

                    const offlineLogs = (parsed.logs || []).filter((l: any) => l?.hive_id === id);
                    const offlineInspections = (parsed.inspections || []).filter((i: any) => i?.hive_id === id);
                    setLogs(offlineLogs);
                    setInspections(offlineInspections);
                }
            }
        } catch (e) {
            console.error('Offline cache load failed', e);
        }
        setLoading(false);
        return;
    }

    try {
    // Fetch Hive with Apiary info
    const { data: hiveData, error: hiveError } = await supabase
      .from('hives')
      .select('*, apiaries(name, location, type, apiary_number)')
      .eq('id', id)
      .single();

    if (hiveError) {
      console.error('Error fetching hive:', hiveError);
      setLoading(false);
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user?.id) {
        router.push('/login');
        return;
      }

      const ownerId = String(hiveData?.user_id || '').trim();
      if (ownerId && ownerId !== user.id) {
        const level = await resolveAccess(supabase, user.id, ownerId);
        if (level === 'none') {
          setAccessDenied('Ingen tilgang til denne kuben');
          setLoading(false);
          return;
        }
      }
      setAccessDenied(null);
    } catch {
      setAccessDenied('Kunne ikke verifisere tilgang');
      setLoading(false);
      return;
    }

    setHive({
      ...hiveData,
    });

    try {
      const { data: { user } } = await supabase.auth.getUser();
      const res = await fetch('/api/access/list', { method: 'GET' });
      const data = await res.json().catch(() => ({}));
      const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
      const owners = new Map<string, string>();
      if (user?.id) owners.set(String(user.id), 'Min konto');
      for (const row of incoming) {
        const ownerId = String(row?.owner_id || '').trim();
        if (!ownerId) continue;
        const name = row?.ownerProfile?.full_name ? String(row.ownerProfile.full_name) : ownerId.slice(0, 8);
        owners.set(ownerId, name);
      }
      const ownerId = String(hiveData?.user_id || '').trim();
      if (ownerId) {
        setAccountContextLabel(owners.get(ownerId) || ownerId.slice(0, 8));
      } else {
        setAccountContextLabel('');
      }
    } catch {
      setAccountContextLabel('');
    }

    // Fetch Logs
    const { data: logsData } = await supabase
      .from('hive_logs')
      .select('*')
      .eq('hive_id', id)
      .order('created_at', { ascending: false });

    if (logsData) setLogs(logsData);

    // Fetch Inspections
    const { data: inspectionsData } = await supabase
      .from('inspections')
      .select('*')
      .eq('hive_id', id)
      .order('inspection_date', { ascending: false })
      .order('time', { ascending: false });

    const hasInspectionLog = Array.isArray(logsData)
      ? logsData.some((l: any) => String(l?.action || '').toUpperCase() === 'INSPEKSJON')
      : false;
    const list = Array.isArray(inspectionsData) ? inspectionsData : [];

    // Sorter klient-side også (nyeste først på dato + klokkeslett)
    const sortInspections = (arr: any[]) =>
      [...arr].sort((a, b) => {
        const aKey = `${a.inspection_date || ''} ${a.time || ''}`;
        const bKey = `${b.inspection_date || ''} ${b.time || ''}`;
        return bKey.localeCompare(aKey);
      });

    if (list.length === 0 && hasInspectionLog) {
      try {
        await fetch('/api/inspections/repair-owner', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hiveId: id }),
        });
        const { data: repaired } = await supabase
          .from('inspections')
          .select('*')
          .eq('hive_id', id)
          .order('inspection_date', { ascending: false })
          .order('time', { ascending: false });
        if (repaired) setInspections(sortInspections(repaired));
      } catch {}
    } else if (inspectionsData) {
      setInspections(sortInspections(inspectionsData));
    }

    // Fetch Varroa observations
    try {
      const { data: varroaData } = await supabase
        .from('varroa_observations')
        .select('*')
        .eq('hive_id', id)
        .order('observed_at', { ascending: false });
      if (varroaData) setVarroaObservations(varroaData);
    } catch (varroaErr) {
      // Varroa-tabellen kan mangle i eldre miljøer; ikke blokker siden.
      console.warn('[hive detail] varroa observations not available:', varroaErr);
    }
    } catch (e) {
      console.error('[hive detail] fetchHiveDetails error:', e);
      // Nettverksfeil mens online (f.eks. WiFi uten internett): fall
      // tilbake til offline-cache for denne kuben.
      try {
        const offlineData = localStorage.getItem('offline_data');
        if (offlineData) {
          const parsed = JSON.parse(offlineData);
          const foundHive = parsed.hives?.find((h: any) => h.id === id);
          if (foundHive) {
            const foundApiary = parsed.apiaries?.find((a: any) => a.id === foundHive.apiary_id);
            setHive({
              ...foundHive,
              apiaries: foundApiary ? { name: foundApiary.name, location: foundApiary.location, type: foundApiary.type } : undefined,
            });
            const offlineLogs = (parsed.logs || []).filter((l: any) => l?.hive_id === id);
            const offlineInspections = (parsed.inspections || []).filter((i: any) => i?.hive_id === id);
            setLogs(offlineLogs);
            setInspections(offlineInspections);
          }
        }
      } catch {}
    } finally {
      setLoading(false);
    }
  };

  const submitOfflineInspection = async () => {
    if (!hive?.id) return;
    const isTwoQueen = Boolean((hive as any)?.two_queen_drift);
    const opId = crypto.randomUUID();
    setOfflineSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      const hiveOwnerId = String(hive?.user_id || '').trim();
      let computedNotes = offlineNotes;
      if (user?.id && hiveOwnerId && String(user.id) !== String(hiveOwnerId)) {
        if (!offlineImages || offlineImages.length === 0) {
          alert('Tilgang/Familie/Avløser må ta minst ett bilde per inspeksjon.');
          return;
        }
        const role = await getUserRole(supabase, user.id);
        const { data: me } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
        const isPrivileged = role === 'admin' || role === 'mattilsynet';
        if (!isPrivileged) {
          const performerName = String((me as any)?.full_name || user.email || '').trim();
          if (performerName) {
            const tag = `[[LEK_UTFORT_AV:${performerName}]]`;
            computedNotes = `${tag}${offlineNotes ? `\n${offlineNotes}` : ''}`;
          }
        }
      }

      await saveInspection({
        id: opId,
        hiveId: hive.id,
        action: 'FULL_INSPECTION',
        details: `Inspeksjon utført (Offline).${isTwoQueen ? ` Dronning ${offlineQueenSide}.` : ''} Status: ${offlineStatus}.`,
        sharedWithMattilsynet: false,
        images:
          offlineImages && offlineImages.length > 0
            ? offlineImages.map((f) => ({ name: f.name, type: f.type, blob: f }))
            : undefined,
        data: {
          inspection: {
            id: opId,
            hive_id: hive.id,
            inspection_date: offlineDate,
            time: offlineTime,
            ...(isTwoQueen ? { queen_side: offlineQueenSide } : {}),
            queen_seen: offlineQueenSeen,
            eggs_seen: offlineEggsSeen,
            brood_condition: offlineBroodCondition,
            honey_stores: offlineHoneyStores,
            temperament: offlineTemperament,
            notes: computedNotes,
            status: offlineStatus,
            temperature: null,
            weather: null,
          },
          hiveUpdate: {
            status: offlineStatus === 'DØD' ? 'DØD' : 'AKTIV',
            last_inspection_date: offlineDate,
          },
        },
      });
      setOfflineInspectionOpen(false);
      setOfflineNotes('');
      setOfflineImages(null);
      alert('Inspeksjon lagret offline! Den blir sendt når du får nettdekning igjen.');
    } catch (e: any) {
      alert('Kunne ikke lagre inspeksjon offline: ' + (e?.message || 'ukjent feil'));
    } finally {
      setOfflineSubmitting(false);
    }
  };

  const moveHive = async () => {
    const { data, error } = await supabase.from('apiaries').select('*').order('name');
    if (error) {
        console.error('Error fetching apiaries:', error);
        alert('Kunne ikke hente bigårder.');
        return;
    }
    
    // Use hive.apiary_id which is on the hive object itself
    const otherApiaries = data ? data.filter(a => 
      a.id !== hive.apiary_id && String(a.user_id || '') === String(hive.user_id || '')
    ) : [];

    setApiaries(otherApiaries);
    setIsMoveModalOpen(true);
  };

  const handleCreateSplitHive = async () => {
    if (!hive?.apiary_id || !hive?.user_id) return;
    if (isOffline) return;

    setSplitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        alert('Du må være logget inn.');
        return;
      }

      const ownerId = String(hive.user_id || '').trim();
      const apiaryId = String(hive.apiary_id || '').trim();
      if (!ownerId || !apiaryId) {
        alert('Mangler eier eller bigård på foreldrekuben.');
        return;
      }

      const { data: hivesData, error: hivesError } = await supabase
        .from('hives')
        .select('hive_number')
        .eq('user_id', ownerId);

      if (hivesError) throw hivesError;

      let maxNum = 0;
      const list = Array.isArray(hivesData) ? hivesData : [];
      for (const row of list) {
        const value = String((row as any)?.hive_number || '');
        const match = value.match(/KUBE-(\d+)/);
        if (!match) continue;
        const num = parseInt(match[1], 10);
        if (!Number.isNaN(num) && num > maxNum) maxNum = num;
      }

      const nextNum = maxNum + 1;
      const hiveNumber = `KUBE-${nextNum.toString().padStart(3, '0')}`;

      const { data: createdHive, error: createError } = await supabase
        .from('hives')
        .insert({
          user_id: ownerId,
          apiary_id: apiaryId,
          hive_number: hiveNumber,
          status: 'aktiv',
          type: 'AVLEGGER',
        })
        .select('id, apiary_id, hive_number')
        .single();

      if (createError) throw createError;
      if (!createdHive?.id) throw new Error('Kunne ikke opprette kube');

      const queenText =
        splitQueenChoice === 'DRONNINGCELLE'
          ? 'Dronningcelle'
          : splitQueenChoice === 'PARRET_DRONNING'
            ? 'Parret dronning'
            : 'Ingen dronning';

      const parentDetails = `Opprettet avlegger ${createdHive.hive_number || createdHive.id} (tavler: ${splitFramesCount}, dronning: ${queenText})`;
      const childDetails = `Opprettet som avlegger fra ${hive.hive_number || hive.id} (tavler: ${splitFramesCount}, dronning: ${queenText})`;

      try {
        await supabase.from('hive_logs').insert([
          { hive_id: hive.id, user_id: ownerId, action: 'AVLEGGER', details: parentDetails },
          { hive_id: createdHive.id, user_id: ownerId, action: 'OPPRETTET', details: childDetails },
        ]);
      } catch {}

      // Opprett en "lett" inspeksjon på foreldrekuben så handlingen
      // synes i historikken (én sannhet — ikke glemt).
      try {
        const today = new Date().toISOString().split('T')[0];
        const time = new Date().toTimeString().split(' ')[0].substring(0, 5);
        await supabase.from('inspections').insert({
          hive_id: hive.id,
          user_id: ownerId,
          inspection_date: today,
          time,
          performed_actions: [{ id: 'SPLIT_MADE', meta: { childHive: createdHive.hive_number || createdHive.id } }],
          notes: `Laget avlegger ${createdHive.hive_number || createdHive.id} (tavler: ${splitFramesCount}, dronning: ${queenText})`,
          status: 'OK',
        });
      } catch {}

      // Lagre split-kontekst slik at avleggerens første inspeksjon kan
      // forhåndsutfylles. Fjernes etter første bruk.
      try {
        window.localStorage.setItem(
          `lek_split_${createdHive.id}`,
          JSON.stringify({ framesCount: splitFramesCount, queenChoice: splitQueenChoice, parent: hive.hive_number || hive.id }),
        );
      } catch {}

      setIsSplitModalOpen(false);
      setSplitFramesCount(3);
      setSplitQueenChoice('INGEN_DRONNING');
      alert(`Avlegger opprettet: ${createdHive.hive_number || createdHive.id}`);
      router.push(`/hives/${createdHive.id}`);
    } catch (error: any) {
      alert('Feil ved opprettelse av avlegger: ' + (error?.message || 'Ukjent feil'));
    } finally {
      setSplitting(false);
    }
  };

  const handleMoveSubmit = async () => {
    if (!targetApiaryId) return;
    setMoving(true);

    try {
      const targetApiary = apiaries.find(a => a.id === targetApiaryId);
      const { data: { user } } = await supabase.auth.getUser();

      // 1. Update hive location
      const { error: updateError } = await supabase
        .from('hives')
        .update({ apiary_id: targetApiaryId })
        .eq('id', id);

      if (updateError) throw updateError;

      // 2. Log movement
      const moveOwnerId = String(hive?.user_id || user?.id || '');
      const { error: logError } = await supabase
        .from('hive_logs')
        .insert({
          hive_id: id,
          user_id: moveOwnerId,
          action: 'FLYTTET',
          details: `Flyttet fra ${hive.apiaries?.name || 'Ukjent'} til ${targetApiary?.name} (${targetApiary?.apiary_number})`
        });

      if (logError) throw logError;

      // 3. Refresh and close
      await fetchHiveDetails();
      setIsMoveModalOpen(false);
      setTargetApiaryId('');
      alert('Kuben er flyttet!');

    } catch (error: any) {
      alert('Feil ved flytting: ' + error.message);
    } finally {
      setMoving(false);
    }
  };

  const handleTypeChange = async (type: string) => {
    // Optimistic update
    setHive({ ...hive, type });

    const { error } = await supabase
      .from('hives')
      .update({ type })
      .eq('id', id);

    if (error) {
      console.error('Failed to update type', error);
      alert('Kunne ikke oppdatere kubetype');
      fetchHiveDetails(); // Revert on error
    }
  };

  const handleTwoQueenDriftChange = async (twoQueenDrift: boolean) => {
    setHive({ ...hive, two_queen_drift: twoQueenDrift });

    const { error } = await supabase
      .from('hives')
      .update({ two_queen_drift: twoQueenDrift })
      .eq('id', id);

    if (error) {
      console.error('Failed to update two_queen_drift', error);
      const msg = String((error as any)?.message || (error as any)?.details || '');
      const missingCol = msg.toLowerCase().includes('two_queen_drift') && msg.toLowerCase().includes('column');
      if (missingCol) {
        alert('Mangler kolonne i Supabase: two_queen_drift (boolean). Legg den til i tabell hives.');
      } else {
        alert('Kunne ikke oppdatere to dronning drift');
      }
      fetchHiveDetails();
    }
  };

  const handleActiveToggle = async () => {
    const isCurrentlyActive = hive.active !== false; // Default true if undefined

    let updates: any = { active: !isCurrentlyActive };
    let logAction = '';
    let logDetails = '';

    if (!isCurrentlyActive) {
      // REACTIVATING
      const confirm = window.confirm('Vil du gjenaktivere denne kuben? (F.eks. tilbakekjøpt eller feilregistrert)');
      if (!confirm) return;

      updates.archive_reason = null;
      updates.archived_at = null;
      
      // Reset status if it was an end-state
      if (hive?.status && ['SOLGT', 'DESTRUERT', 'DØD', 'SYKDOM'].includes(hive.status)) {
           updates.status = 'OK';
      }

      logAction = 'GJENAKTIVERT';
      logDetails = 'Kuben er aktivert igjen (tilbakekjøpt/angret)';

    } else {
      // DEACTIVATING (Manual toggle, not via archive modal)
      const confirm = window.confirm('Er du sikker på at du vil sette kuben inaktiv manuelt? Bruk heller "Avslutt / Slett" knappen for å arkivere korrekt.');
      if (!confirm) return;
      
      logAction = 'DEAKTIVERT';
      logDetails = 'Satt inaktiv manuelt';
    }

    // Optimistic update
    setHive({ ...hive, ...updates });

    try {
        const { data: { user } } = await supabase.auth.getUser();

        const { error } = await supabase
        .from('hives')
        .update(updates)
        .eq('id', id);

        if (error) throw error;

        // Log it
        if (logAction) {
            const logOwnerId = String(hive?.user_id || user?.id || '');
            await supabase.from('hive_logs').insert({
                hive_id: id,
                user_id: logOwnerId,
                action: logAction,
                details: logDetails
            });
        }
        
        // Refresh to be safe
        fetchHiveDetails();

    } catch (error) {
      console.error('Failed to update active status', error);
      alert('Kunne ikke endre status');
      fetchHiveDetails(); // Revert
    }
  };

  const handleDeleteInspection = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Prevent toggling expansion
    
    if (!confirm('Er du sikker på at du vil slette denne inspeksjonen?')) return;

    const { error } = await supabase
      .from('inspections')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error deleting inspection:', error);
      alert('Kunne ikke slette inspeksjon: ' + error.message);
      return;
    }

    // Update local state
    setInspections(prev => prev.filter(i => i.id !== id));
    if (expandedInspectionId === id) setExpandedInspectionId(null);
  };

  const toggleInspection = (id: string) => {
    if (expandedInspectionId === id) {
      setExpandedInspectionId(null);
    } else {
      setExpandedInspectionId(id);
    }
  };

  const extractInspectionImageUrls = (inspection: any) => {
    const images: string[] = [];
    if (inspection?.image_url) images.push(String(inspection.image_url));
    const notes = String(inspection?.notes || '');
    if (notes) {
      const iter = notes.matchAll(/https?:\/\/[^\s)'"`]+/g) as Iterable<RegExpMatchArray>;
      const urls = Array.from(iter).map((m) => m[0]);
      urls.forEach((u) => {
        if (u.includes('/inspection-images/')) images.push(u);
      });
    }
    return Array.from(new Set(images));
  };

  const openEditInspection = (inspection: any) => {
    const parsed = parseInspectionNotes(inspection?.notes);
    setEditInspection(inspection);
    setEditDate(String(inspection?.inspection_date || '').slice(0, 10));
    setEditTime(String(inspection?.time || '').slice(0, 5));
    setEditQueenSeen(Boolean(inspection?.queen_seen));
    setEditEggsSeen(Boolean(inspection?.eggs_seen));
    setEditBroodCondition(String(inspection?.brood_condition || 'Bra'));
    setEditHoneyStores(String(inspection?.honey_stores || 'middels'));
    setEditTemperament(String(inspection?.temperament || 'rolig'));
    setEditStatus(String(inspection?.status || 'OK'));
    setEditTemperature(inspection?.temperature != null ? String(inspection.temperature) : '');
    setEditWeather(inspection?.weather != null ? String(inspection.weather) : '');
    setEditNotes(String(parsed?.cleanNotes || ''));
    setEditPerformedByTag(String(parsed?.tag || ''));
    setEditNewImages(null);
    setEditRemovedUrls([]);
    setEditInspectionOpen(true);
  };

  const isBucketNotFoundError = (error: any) => {
    const msg = String(error?.message || error?.error_description || error || '').toLowerCase();
    return (msg.includes('bucket') && msg.includes('not found')) || msg.includes('bucket not found');
  };

  const uploadInspectionImage = async (file: File, inspectionId: string, index: number) => {
    const fileExt = file.name.split('.').pop() || 'jpg';
    const filePath = `${id}/${inspectionId}/edit-${Date.now()}-${index}.${fileExt}`;
    const { error: uploadError } = await supabase.storage
      .from('inspection-images')
      .upload(filePath, file, { upsert: true });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from('inspection-images').getPublicUrl(filePath);
    return data.publicUrl;
  };

  const submitEditInspection = async () => {
    if (!editInspection?.id) return;
    setEditInspectionSubmitting(true);
    try {
      const baseNotes = String(editNotes || '');
      const removed = new Set((editRemovedUrls || []).filter(Boolean));
      const existingUrls = extractInspectionImageUrls(editInspection).filter((u) => !removed.has(u));

      const uploadedUrls: string[] = [];
      const files = editNewImages && editNewImages.length > 0 ? editNewImages : [];
      if (files.length > 0) {
        for (let i = 0; i < files.length; i++) {
          try {
            const u = await uploadInspectionImage(files[i], editInspection.id, i + 1);
            uploadedUrls.push(u);
          } catch (e: any) {
            if (isBucketNotFoundError(e)) {
              alert('Bilde-lagring er ikke satt opp (bucket mangler). Endringen lagres uten nye bilder.');
              break;
            }
            throw e;
          }
        }
      }

      const allUrls = [...existingUrls, ...uploadedUrls];

      const chosenPrimary =
        editInspection.image_url && !removed.has(String(editInspection.image_url))
          ? String(editInspection.image_url)
          : allUrls[0] || null;

      let nextNotes = baseNotes;
      Array.from(removed).forEach((u) => {
        nextNotes = nextNotes.split(u).join('');
      });
      nextNotes = nextNotes
        .split('\n')
        .map((l) => l.trimEnd())
        .filter((l) => l.trim() !== '')
        .join('\n');

      const extras = allUrls.filter((u) => u && u !== chosenPrimary);
      const missingExtras = extras.filter((u) => !nextNotes.includes(u));
      if (missingExtras.length > 0) {
        const startIndex = 2;
        const lines = missingExtras.map((u, idx) => `Bilde ${startIndex + idx}: ${u}`);
        nextNotes = `${nextNotes}${nextNotes ? '\n' : ''}${lines.join('\n')}`;
      }

      if (editPerformedByTag) {
        const prefix = `${editPerformedByTag}${nextNotes ? '\n' : ''}`;
        nextNotes = `${prefix}${nextNotes}`;
      }

      const payload: any = {
        inspection_date: editDate,
        time: editTime || null,
        queen_seen: editQueenSeen,
        eggs_seen: editEggsSeen,
        brood_condition: editBroodCondition,
        honey_stores: editHoneyStores,
        temperament: editTemperament,
        notes: nextNotes,
        status: editStatus,
        temperature: editTemperature ? Number(editTemperature) : null,
        weather: editWeather || null,
        image_url: chosenPrimary,
      };

      const { error: updateError } = await supabase.from('inspections').update(payload).eq('id', editInspection.id);
      if (updateError) throw updateError;

      setInspections((prev) =>
        prev.map((i) => (i.id === editInspection.id ? { ...i, ...payload } : i))
      );
      setEditInspectionOpen(false);
    } catch (e: any) {
      alert('Kunne ikke oppdatere inspeksjon: ' + (e?.message || 'Ukjent feil'));
    } finally {
      setEditInspectionSubmitting(false);
    }
  };

  const handlePrint = () => {
    setIsPrintModalOpen(true);
  };

  const executePrint = async (action: 'print' | 'pdf') => {
    // Lukk modalen slik at den ikke er med i utskriften
    setIsPrintModalOpen(false);

    const hiveLabel = hive?.hive_number ? `KUBE-${String(hive.hive_number).padStart(3, '0')}` : 'kuberapport';
    const label = printFilter.limit === 'varroa' ? 'Varroa-rapport' : 'Inspeksjoner';

    if (action === 'print') {
      // Vent et tick slik at modalen er avmontert, så åpne native utskriftsdialog
      await new Promise((r) => setTimeout(r, 100));
      printPage(label, hiveLabel);
      return;
    }

    // Last ned PDF via server-side Puppeteer-generering
    await new Promise((r) => setTimeout(r, 100));
    try {
      await downloadPdf(label, hiveLabel);
    } catch (e) {
      console.error('PDF-nedlasting feilet:', e);
      alert('Kunne ikke generere PDF. Prøv "Skriv ut" i stedet.');
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'lager': return Warehouse;
      case 'butikk': return Store;
      case 'bil': return Truck;
      default: return MapPin;
    }
  };

  const getStatusColor = (hive: any) => {
    // Handle null/undefined input safely
    if (!hive) return 'bg-gray-100 text-gray-500 border-gray-200';

    // Handle if input is just the status string (e.g. from inspection.status)
    const status = typeof hive === 'string' ? hive : hive.status;
    const active = typeof hive === 'object' ? hive.active : undefined;

    // Check specific statuses first, even if inactive
    if (status === 'SOLGT') return 'bg-blue-100 text-blue-800 border-blue-200';
    if (status === 'AVSLUTTET') return 'bg-gray-100 text-gray-800 border-gray-200';
    
    if (active === false) return 'bg-gray-100 text-gray-500 border-gray-200';
    
    switch (status) {
      case 'DØD':
      case 'Død':
      case 'SYKDOM': // Case sensitive match fix
      case 'Sykdom':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'SVAK':
      case 'Svak':
      case 'Bytt dronning':
      case 'Bytt Dronning':
      case 'Sverming':
      case 'Varroa mistanke':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'AKTIV':
      case 'OK':
      case 'Sterk':
      case 'Mottatt fôr':
      case 'Skiftet rammer':
      case 'Byttet voks':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-green-100 text-green-800 border-green-200'; // Default to active green
    }
  };

  const getStatusText = (hive: any) => {
    if (!hive) return '-';
    // Handle string input
    if (typeof hive === 'string') return hive;
    
    if (hive.status === 'SOLGT') return 'SOLGT';
    if (hive.status === 'AVSLUTTET') return 'AVSLUTTET';
    if (hive.active === false) return 'AVSLUTTET'; 
    return hive.status || 'AKTIV';
  };

  const handleArchiveSubmit = async () => {
    if (!archiveType) return;
    if (archiveType === 'DESTRUERT' && !destructionReason) return;
    if (archiveType === 'DESTRUERT' && destructionReason === 'SYKDOM' && !diseaseDetails) return;

    setArchiving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      let details = '';
      if (archiveType === 'SOLGT') {
        details = 'Solgt';
      } else if (archiveType === 'DESTRUERT') {
        details = `Destruert: ${destructionReason === 'ØDELAGT' ? 'Ødelagt/Utdatert' : `Sykdom (${diseaseDetails})`}`;
      }

      // 1. Update hive status
      const { error: updateError } = await supabase
        .from('hives')
        .update({ 
          status: archiveType,
          active: false,
          archive_reason: archiveType === 'DESTRUERT' ? destructionReason : archiveType,
          archived_at: new Date().toISOString()
        })
        .eq('id', id);

      if (updateError) throw updateError;

      // 2. Log archival
      const archiveOwnerId = String(hive?.user_id || user?.id || '');
      const { error: logError } = await supabase
        .from('hive_logs')
        .insert({
          hive_id: id,
          user_id: archiveOwnerId,
          action: archiveType,
          details: details
        });

      if (logError) throw logError;

      alert(`Kube markert som ${archiveType.toLowerCase()}!`);
      router.push('/hives'); // Go back to list

    } catch (error: any) {
      alert('Feil ved arkivering: ' + error.message);
    } finally {
      setArchiving(false);
      setIsArchiveModalOpen(false);
    }
  };

  if (loading) return <div className="p-8 text-center">Laster bikube...</div>;
  if (accessDenied) {
    return (
      <div className="p-8 text-center">
        <div className="text-lg font-bold text-gray-900">Ingen tilgang</div>
        <div className="mt-2 text-sm text-gray-600">{accessDenied}</div>
        <div className="mt-4">
          <Link href="/hives" className="text-honey-600 font-bold hover:underline">Tilbake til bikuber</Link>
        </div>
      </div>
    );
  }
  if (!hive) return <div className="p-8 text-center">Fant ikke bikube</div>;

  return (
    <div className="min-h-screen bg-gray-50 pb-20 print:bg-white print:pb-0 print:min-h-0 print:h-auto">
      <style jsx global>{`
        @media print {
          @page {
            margin: 0.5cm;
            size: auto;
          }
          body {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }
          /* Hide everything by default, only show what we want if needed, 
             but here we rely on tailwind 'print:hidden' classes */
        }
      `}</style>

      {/* Page Title & Actions */}
      <div className="bg-white border-b border-gray-200 px-4 py-4 sticky top-0 z-10 print:hidden">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 -ml-2 hover:bg-gray-100 rounded-full">
              <ArrowLeft className="w-6 h-6 text-gray-600" />
            </button>
            <div>
              <h1
                className="text-2xl font-black text-gray-900 font-mono tracking-tight cursor-pointer hover:text-blue-600 break-words"
                onClick={() => {
                  setEditingHiveNumber(true);
                  setOriginalHiveNumber(hive.hive_number || '');
                  setTempHiveNumber(hive.hive_number || '');
                }}
                title="Klikk for å redigere nummer"
              >
                {editingHiveNumber ? (
                  <input
                    autoFocus
                    value={tempHiveNumber}
                    onChange={(e) => setTempHiveNumber(e.target.value)}
                    onBlur={saveHiveNumber}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveHiveNumber();
                      if (e.key === 'Escape') setEditingHiveNumber(false);
                    }}
                    className="text-2xl font-black text-gray-900 font-mono tracking-tight border-b-2 border-blue-500 outline-none bg-transparent w-full max-w-xs break-words"
                  />
                ) : (
                  hive.hive_number
                )}
              </h1>
              {hive.name && hive.name !== hive.hive_number && (
                <p className="text-sm text-gray-600 break-words">
                  {hive.name}
                </p>
              )}
              {accountContextLabel && (
                <p className="text-[11px] text-gray-500 font-mono mt-1">
                  Konto: {accountContextLabel}
                </p>
              )}
              {hive.hive_number && (
                <p className="text-[11px] text-gray-500 font-mono mt-1">
                  {editingHiveNumber && originalHiveNumber ? (
                    <>Opprinnelig: <span className="text-gray-400 line-through">{originalHiveNumber}</span></>
                  ) : (
                    <>Nr: {hive.hive_number}</>
                  )}
                </p>
              )}
            </div>
          </div>
          <button onClick={handlePrint} className="p-2 hover:bg-gray-100 rounded-full text-gray-600">
            <Printer className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden print:block p-8 pb-0">
        <h1 className="text-3xl font-bold">{hive.name} (#{hive.hive_number})</h1>
        <p>Utskrift dato: {new Date().toLocaleDateString()}</p>
      </div>

      <main className="p-4 space-y-6 print:p-8">
        
        {/* Status Card */}
        <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm print:border-black">
          <button
            type="button"
            onClick={() => setStatusExpanded((v) => !v)}
            className="w-full flex justify-between items-start text-left print:hidden"
          >
             <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-honey-100 rounded-full flex items-center justify-center text-honey-600">
                  <Activity className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900">Status: {hive.name}</h2>
                  <div className="flex flex-wrap gap-2 mt-1 items-center">
                    <span className={`font-medium px-2 py-0.5 rounded-full text-sm border ${getStatusColor(hive)}`}>
                        {getStatusText(hive)}
                    </span>
                    <button
                        onClick={(e) => { e.stopPropagation(); handleActiveToggle(); }}
                        className={`font-medium px-2 py-0.5 rounded-full text-sm border transition-colors ${
                            hive.active !== false
                                ? 'bg-green-50 text-green-700 border-green-200 hover:bg-green-100'
                                : 'bg-gray-100 text-gray-500 border-gray-200 hover:bg-gray-200'
                        }`}
                    >
                        {hive.active !== false ? 'Aktiv' : 'Avsluttet'}
                    </button>
                    {!statusExpanded && (
                      <span className="text-xs text-gray-400 font-medium">
                        {hive.type === 'AVLEGGER' ? 'Avlegger' : 'Produksjon'}
                        {hive.apiaries?.name ? ` · ${hive.apiaries.name}` : ''}
                      </span>
                    )}
                  </div>
                </div>
             </div>
             <div className="text-gray-400 mt-1">
               {statusExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
             </div>
          </button>

          {/* Aktiv-knapp (alltid tilgjengelig, selv i lukket tilstand for print) */}
          <div className="hidden print:block mt-1">
            <span className={`font-medium px-2 py-0.5 rounded-full text-sm border ${getStatusColor(hive)}`}>
                {getStatusText(hive)}
            </span>
            <span className={`ml-2 font-medium px-2 py-0.5 rounded-full text-sm border ${
                hive.active !== false ? 'bg-green-50 text-green-700 border-green-200' : 'bg-gray-100 text-gray-500 border-gray-200'
            }`}>
                {hive.active !== false ? 'Aktiv' : 'Avsluttet'}
            </span>
          </div>

          {statusExpanded && (
            <>
              {/* Hive Type Selection */}
              <div className="mt-4 bg-gray-50 p-3 rounded-lg border border-gray-100 print:hidden">
                <span className="text-xs font-bold text-gray-500 uppercase block mb-2">Kubetype</span>
                <div className="flex gap-4">
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input
                            type="radio"
                            name="hiveType"
                            checked={hive.type === 'PRODUKSJON' || !hive.type}
                            onChange={() => handleTypeChange('PRODUKSJON')}
                            className="text-honey-600 focus:ring-honey-500"
                        />
                        <span className="text-sm font-medium text-gray-700">Produksjonskube</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                        <input
                            type="radio"
                            name="hiveType"
                            checked={hive.type === 'AVLEGGER'}
                            onChange={() => handleTypeChange('AVLEGGER')}
                            className="text-honey-600 focus:ring-honey-500"
                        />
                        <span className="text-sm font-medium text-gray-700">Avlegger</span>
                    </label>
                </div>
                <div className="mt-3">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!!(hive as any)?.two_queen_drift}
                      onChange={(e) => handleTwoQueenDriftChange(e.target.checked)}
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-700">To dronning drift</span>
                  </label>
                </div>
              </div>

              <div className="mt-4 border-t border-gray-100 pt-4 print:border-gray-300">
                <div className="flex items-start gap-3">
                  <MapPin className="w-5 h-5 text-gray-400 mt-0.5 print:hidden" />
                  <div>
                    <p className="text-sm font-medium text-gray-900">Nåværende lokasjon</p>
                    <p className="text-gray-600">{hive.apiaries?.name || 'Ukjent'}</p>
                    <p className="text-xs text-gray-500">{hive.apiaries?.location}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Actions (Hidden on Print) */}
        <div className="grid grid-cols-2 gap-4 print:hidden">
          {/* Dobbelknapp: Ny inspeksjon | Hurtig inspeksjon */}
          <div className="col-span-2 flex overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            {isOffline ? (
              <button
                onClick={() => setOfflineInspectionOpen(true)}
                className="flex flex-1 flex-col items-center justify-center gap-2 p-4 hover:bg-gray-50 transition-colors border-r border-gray-200"
              >
                <Calendar className="w-8 h-8 text-honey-500" />
                <span className="font-medium text-gray-900">Ny inspeksjon</span>
              </button>
            ) : (
              <Link
                href={`/hives/${hive.id}/new-inspection?returnTo=${encodeURIComponent(hive?.apiary_id ? `/apiaries/${hive.apiary_id}` : `/hives/${hive.id}`)}`}
                className="flex flex-1 flex-col items-center justify-center gap-2 p-4 hover:bg-gray-50 transition-colors border-r border-gray-200"
              >
                <Calendar className="w-8 h-8 text-honey-500" />
                <span className="font-medium text-gray-900">Ny inspeksjon</span>
              </Link>
            )}
            <button
              onClick={() => setQuickInspectionOpen(true)}
              className="flex flex-1 flex-col items-center justify-center gap-2 p-4 bg-honey-50 hover:bg-honey-100 transition-colors"
            >
              <Zap className="w-8 h-8 text-honey-600" />
              <span className="font-medium text-honey-800">Hurtig inspeksjon</span>
            </button>
          </div>

          <button
            onClick={moveHive}
            disabled={isOffline}
            className="col-span-2 p-4 bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col items-center justify-center gap-2 hover:bg-gray-50 transition-colors"
          >
            <Truck className="w-8 h-8 text-blue-500" />
            <span className="font-medium text-gray-900">Flytt kube</span>
          </button>

          <button
            onClick={() => setIsSplitModalOpen(true)}
            disabled={isOffline}
            className="col-span-2 p-4 bg-white border border-gray-200 rounded-xl shadow-sm flex flex-col items-center justify-center gap-2 hover:bg-gray-50 transition-colors"
          >
            <Plus className="w-8 h-8 text-green-600" />
            <span className="font-medium text-gray-900">➕ Lag avlegger</span>
          </button>

          <button 
            onClick={() => setIsArchiveModalOpen(true)}
            disabled={isOffline}
            className="col-span-2 p-4 bg-red-50 border border-red-200 rounded-xl shadow-sm flex items-center justify-center gap-2 hover:bg-red-100 transition-colors text-red-700 mt-2"
          >
            <Trash2 className="w-5 h-5" />
            <span className="font-medium">Avslutt / Slett kube</span>
          </button>
        </div>

        {offlineInspectionOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-end md:items-center justify-center z-[200] p-4 print:hidden">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <div>
                  <div className="text-sm text-gray-500">Offline inspeksjon</div>
                  <div className="font-bold text-gray-900">
                    {hive?.hive_number ? `Kube ${hive.hive_number}` : 'Kube'}
                  </div>
                </div>
                <button
                  onClick={() => setOfflineInspectionOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100"
                  type="button"
                >
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Dato</label>
                    <input
                      value={offlineDate}
                      onChange={(e) => setOfflineDate(e.target.value)}
                      type="date"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Tid</label>
                    <input
                      value={offlineTime}
                      onChange={(e) => setOfflineTime(e.target.value)}
                      type="time"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {Boolean((hive as any)?.two_queen_drift) && (
                  <div className="flex items-center justify-between p-2 rounded-lg bg-honey-50 border border-honey-100">
                    <span className="text-sm font-semibold text-honey-800">Todronning drift</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOfflineQueenSide(1)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                          offlineQueenSide === 1 ? 'bg-honey-500 text-white' : 'bg-white text-gray-800 border border-gray-200'
                        }`}
                      >
                        Dronning 1
                      </button>
                      <button
                        type="button"
                        onClick={() => setOfflineQueenSide(2)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                          offlineQueenSide === 2 ? 'bg-honey-500 text-white' : 'bg-white text-gray-800 border border-gray-200'
                        }`}
                      >
                        Dronning 2
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    <input
                      checked={offlineQueenSeen}
                      onChange={(e) => setOfflineQueenSeen(e.target.checked)}
                      type="checkbox"
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-900">Dronning sett</span>
                  </label>
                  <label className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    <input
                      checked={offlineEggsSeen}
                      onChange={(e) => setOfflineEggsSeen(e.target.checked)}
                      type="checkbox"
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-900">Egg sett</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Yngel</label>
                    <select
                      value={offlineBroodCondition}
                      onChange={(e) => setOfflineBroodCondition(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="Bra">Bra</option>
                      <option value="Middels">Middels</option>
                      <option value="Dårlig">Dårlig</option>
                      <option value="Ingen">Ingen</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Honning</label>
                    <select
                      value={offlineHoneyStores}
                      onChange={(e) => setOfflineHoneyStores(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="lite">Lite</option>
                      <option value="middels">Middels</option>
                      <option value="mye">Mye</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Gemytt</label>
                    <select
                      value={offlineTemperament}
                      onChange={(e) => setOfflineTemperament(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="rolig">Rolig</option>
                      <option value="normal">Normal</option>
                      <option value="hissig">Hissig</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Status</label>
                    <select
                      value={offlineStatus}
                      onChange={(e) => setOfflineStatus(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="OK">OK</option>
                      <option value="SVAK">Svak</option>
                      <option value="SYKDOM">Sykdom</option>
                      <option value="DØD">Død</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Notater</label>
                  <textarea
                    value={offlineNotes}
                    onChange={(e) => setOfflineNotes(e.target.value)}
                    rows={4}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    placeholder="Skriv notater (lagres lokalt)"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Bilder (valgfritt)</label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0) return;
                      setOfflineImages((prev) => (prev ? [...prev, ...files] : files));
                      e.currentTarget.value = '';
                    }}
                    className="w-full text-sm"
                  />
                  {offlineImages && offlineImages.length > 0 && (
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {offlineImages.map((f) => (
                        <div
                          key={`${f.name}:${f.size}:${f.lastModified}`}
                          className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-50"
                        >
                          <img src={URL.createObjectURL(f)} alt="Bilde" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setOfflineImages((prev) => {
                                const list = prev || [];
                                const idx = list.findIndex((x) => x === f);
                                if (idx === -1) return prev;
                                const next = [...list.slice(0, idx), ...list.slice(idx + 1)];
                                return next.length > 0 ? next : null;
                              });
                            }}
                            className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-gray-200 flex gap-3 justify-end">
                <button
                  onClick={() => setOfflineInspectionOpen(false)}
                  type="button"
                  className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-gray-900 font-bold"
                >
                  Avbryt
                </button>
                <button
                  onClick={submitOfflineInspection}
                  type="button"
                  disabled={offlineSubmitting}
                  className="px-4 py-2 rounded-lg bg-honey-500 text-white font-bold disabled:opacity-50"
                >
                  {offlineSubmitting ? 'Lagrer...' : 'Lagre offline'}
                </button>
              </div>
            </div>
          </div>
        )}

        {editInspectionOpen && (
          <div className="fixed inset-0 bg-black/40 flex items-end md:items-center justify-center z-[210] p-4 print:hidden">
            <div className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <div>
                  <div className="text-sm text-gray-500">Inspeksjon</div>
                  <div className="font-bold text-gray-900">Rediger inspeksjon</div>
                </div>
                <button
                  onClick={() => setEditInspectionOpen(false)}
                  className="p-2 rounded-full hover:bg-gray-100"
                  type="button"
                >
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Dato</label>
                    <input
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      type="date"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Tid</label>
                    <input
                      value={editTime}
                      onChange={(e) => setEditTime(e.target.value)}
                      type="time"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    <input
                      checked={editQueenSeen}
                      onChange={(e) => setEditQueenSeen(e.target.checked)}
                      type="checkbox"
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-800">Dronning sett</span>
                  </label>
                  <label className="flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-lg px-3 py-2">
                    <input
                      checked={editEggsSeen}
                      onChange={(e) => setEditEggsSeen(e.target.checked)}
                      type="checkbox"
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-800">Egg sett</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Yngel</label>
                    <select
                      value={editBroodCondition}
                      onChange={(e) => setEditBroodCondition(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="Bra">Bra</option>
                      <option value="Middels">Middels</option>
                      <option value="Dårlig">Dårlig</option>
                      <option value="Ingen">Ingen</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Honning</label>
                    <select
                      value={editHoneyStores}
                      onChange={(e) => setEditHoneyStores(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="lite">Lite</option>
                      <option value="middels">Middels</option>
                      <option value="mye">Mye</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Gemytt</label>
                    <select
                      value={editTemperament}
                      onChange={(e) => setEditTemperament(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="rolig">Rolig</option>
                      <option value="normal">Normal</option>
                      <option value="hissig">Hissig</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Status</label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white"
                    >
                      <option value="OK">OK</option>
                      <option value="SVAK">Svak</option>
                      <option value="SYKDOM">Sykdom</option>
                      <option value="DØD">Død</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Temperatur (°C)</label>
                    <input
                      value={editTemperature}
                      onChange={(e) => setEditTemperature(e.target.value)}
                      type="number"
                      inputMode="decimal"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                      placeholder="Valgfritt"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Vær</label>
                    <input
                      value={editWeather}
                      onChange={(e) => setEditWeather(e.target.value)}
                      type="text"
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                      placeholder="Valgfritt"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Notater</label>
                  <textarea
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    rows={4}
                    className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                    placeholder="Skriv notater"
                  />
                </div>

                {editInspection && (() => {
                  const removed = new Set((editRemovedUrls || []).filter(Boolean));
                  const existing = extractInspectionImageUrls(editInspection).filter((u) => !removed.has(u));
                  return existing.length > 0 ? (
                    <div>
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Eksisterende bilder</label>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        {existing.map((src) => (
                          <div key={src} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
                            <img src={src} alt="Bilde" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setEditRemovedUrls((prev) => (prev.includes(src) ? prev : [...prev, src]))}
                              className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null;
                })()}

                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1 flex items-center gap-2">
                    <Plus className="w-4 h-4" />
                    Legg til bilder
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0) return;
                      e.currentTarget.value = '';
                      const { normalizeImage } = await import('@/utils/image');
                      const normalized = await Promise.all(files.map((f) => normalizeImage(f)));
                      setEditNewImages((prev) => (prev ? [...prev, ...normalized] : normalized));
                    }}
                    className="w-full text-sm"
                  />
                  {editNewImages && editNewImages.length > 0 && (
                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {editNewImages.map((f) => (
                        <div
                          key={`${f.name}:${f.size}:${f.lastModified}`}
                          className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-50"
                        >
                          <img src={URL.createObjectURL(f)} alt="Nytt bilde" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setEditNewImages((prev) => {
                                const list = prev || [];
                                const idx = list.findIndex((x) => x === f);
                                if (idx === -1) return prev;
                                const next = [...list.slice(0, idx), ...list.slice(idx + 1)];
                                return next.length > 0 ? next : null;
                              });
                            }}
                            className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-gray-200 flex gap-3 justify-end">
                <button
                  onClick={() => setEditInspectionOpen(false)}
                  type="button"
                  className="px-4 py-2 rounded-lg border border-gray-200 bg-white text-gray-900 font-bold"
                >
                  Avbryt
                </button>
                <button
                  onClick={submitEditInspection}
                  type="button"
                  disabled={editInspectionSubmitting}
                  className="px-4 py-2 rounded-lg bg-honey-500 text-white font-bold disabled:opacity-50"
                >
                  {editInspectionSubmitting ? 'Lagrer...' : 'Lagre endringer'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inspections History - Screen View */}
        <div className="print:hidden">
          <h3 className="text-lg font-bold text-gray-900 mb-3">Inspeksjonshistorikk</h3>
          <div className="space-y-3">
            {inspections.length === 0 ? (
              <p className="text-gray-500 text-center py-4">Ingen inspeksjoner enda.</p>
            ) : (
              inspections.map((inspection) => {
                const parsed = parseInspectionNotes(inspection?.notes);
                const performedBy = String(parsed?.performedBy || '').trim();
                const cleanNotes = String(parsed?.cleanNotes || '').trim();
                const voiceLog = Array.isArray((parsed as any)?.voiceLog) ? ((parsed as any).voiceLog as any[]) : [];
                const performedActionsFromNotes = Array.isArray(parsed?.performedActions) ? parsed.performedActions : [];
                const performedActionsFromColumn = Array.isArray((inspection as any)?.performed_actions)
                  ? ((inspection as any).performed_actions as any[])
                  : [];
                const performedActions: PerformedAction[] =
                  performedActionsFromColumn.length > 0
                    ? (performedActionsFromColumn as any)
                    : (performedActionsFromNotes as any);
                const rawNotes = String(inspection?.notes || '');
                const isSicknessReport = rawNotes.includes('[SYKDOMSMELDING]');
                const varroaCaseId = (parsed as any)?.varroaCaseId || null;
                const varroaScanLine = (parsed as any)?.varroaScanLine || null;
                // Alle observasjoner som tilhører denne bunnbrett-saken
                const caseObservations = varroaCaseId
                  ? varroaObservations.filter((o: any) => String(o?.case_id || '') === varroaCaseId)
                  : [];
                const caseTotalMites = caseObservations.reduce(
                  (s: number, o: any) => s + Number(o?.mite_count ?? 0),
                  0,
                );
                const caseTotalHours = (() => {
                  if (caseObservations.length === 0) return 0;
                  const first = caseObservations[caseObservations.length - 1];
                  const last = caseObservations[0];
                  if (!first?.observed_at || !last?.observed_at) return 0;
                  return Math.max(0, (new Date(last.observed_at).getTime() - new Date(first.observed_at).getTime()) / 3_600_000);
                })();
                const caseAvgPerDay = caseTotalHours > 0 ? (caseTotalMites / (caseTotalHours / 24)) : 0;

                return (
                  <div 
                    key={inspection.id} 
                    className={`bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden transition-all ${
                      expandedInspectionId === inspection.id ? 'ring-2 ring-honey-500' : ''
                    }`}
                  >
                    <button 
                      type="button"
                      onClick={() => toggleInspection(inspection.id)}
                      className="w-full text-left p-4 flex items-center justify-between hover:bg-gray-50 focus:outline-none focus:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="bg-gray-100 p-2 rounded-lg text-center min-w-[3rem]">
                          <div className="text-xs text-gray-500 uppercase font-bold">{new Date(inspection.inspection_date).toLocaleString('default', { month: 'short' })}</div>
                          <div className="text-lg font-bold text-gray-900">{new Date(inspection.inspection_date).getDate()}</div>
                          {inspection.time ? (
                            <div className="text-[10px] text-gray-500 font-medium mt-0.5">{String(inspection.time).slice(0, 5)}</div>
                          ) : null}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                             <span className={`text-xs font-bold px-2 py-0.5 rounded border ${getStatusColor(inspection.status)}`}>
                               {inspection.status}
                             </span>
                             {inspection.queen_side ? (
                               <span className="text-xs font-bold bg-honey-50 text-honey-800 px-2 py-0.5 rounded-full border border-honey-100">
                                 Dronning {inspection.queen_side}
                               </span>
                             ) : null}
                             {inspection.weather && (
                               <span className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                                 {inspection.weather_place ? `${inspection.weather} (${inspection.weather_place})` : inspection.weather}
                               </span>
                             )}
                             {performedBy ? (
                               <span className="text-xs text-gray-500">
                                 Denne inspeksjon er utført av: {performedBy}
                               </span>
                             ) : null}
                             {(inspection.image_url || (rawNotes && rawNotes.includes('/inspection-images/'))) && (
                               <ImageIcon className="w-4 h-4 text-gray-400" />
                             )}
                          </div>
                          <p className="text-sm text-gray-500 truncate max-w-[200px] mt-1">
                            {cleanNotes || 'Ingen notater'}
                          </p>
                          {(varroaScanLine || varroaCaseId) && (
                            <div className="flex items-center gap-1 mt-1">
                              <AlertTriangle className="w-3 h-3 text-amber-500" />
                              <span className="text-xs text-amber-700 font-medium">
                                {varroaCaseId && caseTotalMites > 0
                                  ? `${caseTotalMites} midd totalt`
                                  : varroaScanLine
                                  ? varroaScanLine.replace(/^LEK-VarroaScan™:\s*/, '')
                                  : 'Varroa'}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                      {expandedInspectionId === inspection.id ? (
                        <ChevronUp className="w-5 h-5 text-gray-400" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-gray-400" />
                      )}
                    </button>

                    {/* Expanded Details */}
                    <div className={`${expandedInspectionId === inspection.id ? 'block' : 'hidden'} px-4 pb-4 pt-0 bg-gray-50 border-t border-gray-100`}>
                      <div className="grid grid-cols-2 gap-4 mt-4 text-sm">
                        {!isSicknessReport && (
                          <>
                        <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Dronning</span>
                          <span className={inspection.queen_seen === true ? 'text-green-600 font-bold' : inspection.queen_seen === false ? 'text-red-500' : 'text-gray-400'}>
                            {inspection.queen_seen === true ? 'Observert' : inspection.queen_seen === false ? 'Ikke sett' : 'Ikke kontrollert'}
                          </span>
                        </div>
                        {inspection.queen_side ? (
                          <div>
                            <span className="block text-xs font-bold text-gray-500 uppercase">Dronning-side</span>
                            <span className="text-gray-800">Dronning {inspection.queen_side}</span>
                          </div>
                        ) : (
                          <div>
                            <span className="block text-xs font-bold text-gray-500 uppercase">Dronning-side</span>
                            <span className="text-gray-400">-</span>
                          </div>
                        )}
                        <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Dronningfarge</span>
                          <span className="text-gray-800">{inspection.queen_color || '-'}</span>
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Egg</span>
                          <span className={inspection.eggs_seen === true ? 'text-green-600 font-bold' : inspection.eggs_seen === false ? 'text-red-500' : 'text-gray-400'}>
                            {inspection.eggs_seen === true ? 'Observert' : inspection.eggs_seen === false ? 'Ikke sett' : 'Ikke kontrollert'}
                          </span>
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Årgang</span>
                          <span className="text-gray-800">{inspection.queen_year || '-'}</span>
                        </div>
                          </>
                        )}
                        <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Gemytt</span>
                          <span className="capitalize">{inspection.temperament}</span>
                        </div>
                        {!isSicknessReport && (
                          <>
                         <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Yngel</span>
                          <span className="capitalize">{inspection.brood_condition}</span>
                        </div>
                         <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Fôr</span>
                          <span className="capitalize">{inspection.honey_stores}</span>
                        </div>
                        <div>
                          <span className="block text-xs font-bold text-gray-500 uppercase">Temperatur</span>
                          <span>{inspection.temperature ? `${inspection.temperature}°C` : '-'}</span>
                        </div>
                          </>
                        )}
                      </div>
                      {!isSicknessReport && Array.isArray(inspection.actions) && inspection.actions.length > 0 && (
                        <div className="mt-4 bg-white p-3 rounded border border-gray-200">
                          <span className="block text-xs font-bold text-gray-500 uppercase mb-1">Handlinger</span>
                          <p className="text-gray-800">{inspection.actions.join(', ')}</p>
                        </div>
                      )}
                      {!isSicknessReport && performedActions.length > 0 && (
                        <div className="mt-4 bg-white p-3 rounded border border-gray-200">
                          <span className="block text-xs font-bold text-gray-500 uppercase mb-1">Hva er utført i dag?</span>
                          <p className="text-gray-800">{performedActions.map(performedActionLabel).join(', ')}</p>
                        </div>
                      )}
                      {performedBy ? (
                        <div className="mt-4 bg-white p-3 rounded border border-gray-200">
                          <span className="block text-xs font-bold text-gray-500 uppercase mb-1">Utført av</span>
                          <p className="text-gray-800">{performedBy}</p>
                        </div>
                      ) : null}
                      {cleanNotes ? (
                        <div className="mt-4 bg-white p-3 rounded border border-gray-200">
                          <span className="block text-xs font-bold text-gray-500 uppercase mb-1">Notater</span>
                          <p className="text-gray-800 whitespace-pre-wrap">{cleanNotes}</p>
                        </div>
                      ) : null}
                      {voiceLog.length > 0 ? (
                        <div className="mt-4 bg-white p-3 rounded border border-gray-200">
                          <span className="block text-xs font-bold text-gray-500 uppercase mb-1">Talelog</span>
                          <div className="space-y-1 text-gray-800 text-sm">
                            {voiceLog
                              .slice(-25)
                              .map((x, idx) => (
                                <div key={`${x?.ts || 0}:${idx}`} className="whitespace-pre-wrap">
                                  {String(x?.text || '').trim()}
                                </div>
                              ))}
                          </div>
                          {voiceLog.length > 25 ? (
                            <div className="mt-2 text-xs text-gray-500">Viser siste 25 linjer</div>
                          ) : null}
                        </div>
                      ) : null}
                      {/* LEK-VarroaScan™ — resultat for denne inspeksjonen / bunnbrett-saken */}
                      {(varroaScanLine || varroaCaseId) && (
                        <div className="mt-4 bg-amber-50 border border-amber-200 p-3 rounded-lg">
                          <div className="flex items-center gap-2 mb-2">
                            <AlertTriangle className="w-4 h-4 text-amber-600" />
                            <span className="text-xs font-bold text-amber-800 uppercase">LEK-VarroaScan™</span>
                          </div>
                          {varroaScanLine && (
                            <p className="text-sm text-amber-900 whitespace-pre-wrap mb-2">{varroaScanLine}</p>
                          )}
                          {varroaCaseId && caseObservations.length > 0 && (
                            <>
                              <div className="text-[11px] font-semibold text-amber-800 mb-1 mt-2 border-t border-amber-200 pt-2">
                                Tellinger i bunnbrett-saken ({caseObservations.length} stk)
                              </div>
                              <div className="space-y-1">
                                {caseObservations.map((obs: any) => {
                                  const mc = Number(obs?.mite_count ?? 0);
                                  const r = computeRisk(mc, obs?.brood_frames ?? null, obs?.exposure_duration_h ?? null);
                                  return (
                                    <div key={obs.id} className="flex items-center justify-between text-xs text-amber-900">
                                      <span>
                                        {obs?.observed_at
                                          ? new Date(obs.observed_at).toLocaleString('no-NO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                                          : ''}
                                        {' · '}
                                        <strong>{mc} midd</strong>
                                      </span>
                                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${r.color}`}>
                                        {r.label}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                              <div className="mt-2 pt-2 border-t border-amber-200 text-xs text-amber-900">
                                <div className="font-semibold">
                                  Totalt: {caseTotalMites} midd
                                  {caseTotalHours >= 1 ? ` · snitt ${caseAvgPerDay.toFixed(1)} per døgn` : ''}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                      {(() => {
                        const images: string[] = [];
                        if (inspection.image_url) images.push(inspection.image_url);
                        if (rawNotes) {
                          const iter = rawNotes.matchAll(/https?:\/\/[^\s)'"`]+/g) as Iterable<RegExpMatchArray>;
                          const urls = Array.from(iter).map(m => m[0]);
                          urls.forEach(u => {
                            if (u.includes('/inspection-images/')) images.push(u);
                          });
                        }
                        const uniq = Array.from(new Set(images));
                        return uniq.length > 0 ? (
                          <div className="mt-4">
                            <span className="block text-xs font-bold text-gray-500 uppercase mb-2">Bilder</span>
                            <div className="grid grid-cols-2 gap-3">
                              {uniq.map((src) => (
                                <div key={src} className="rounded-lg overflow-hidden border border-gray-200">
                                  <button
                                    type="button"
                                    className="block w-full"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openImagePopup(src);
                                    }}
                                  >
                                    <img src={src} alt="Inspeksjon" className="w-full h-auto object-cover cursor-zoom-in" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : null;
                      })()}
                      
                      <div className="mt-4 flex justify-end gap-2">
                          <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditInspection(inspection);
                              }}
                              className="flex items-center gap-2 text-gray-700 hover:text-gray-900 hover:bg-gray-100 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                          >
                              <Pencil className="w-4 h-4" />
                              Rediger
                          </button>
                          <button 
                              onClick={(e) => handleDeleteInspection(inspection.id, e)}
                              className="flex items-center gap-2 text-red-600 hover:text-red-700 hover:bg-red-50 px-3 py-2 rounded-lg text-sm font-medium transition-colors"
                          >
                              <Trash2 className="w-4 h-4" />
                              Slett inspeksjon
                          </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Inspections History - Print View */}
        {printFilter.limit !== 'varroa' && (
        <div className="hidden print:block mt-6">
            <h3 className="text-lg font-bold text-black mb-4 border-b-2 border-black pb-2">INSPEKSJONSHISTORIKK</h3>
            <table className="w-full text-sm text-left">
                <thead>
                    <tr className="border-b border-black">
                        <th className="py-2">Dato</th>
                        <th className="py-2">Status</th>
                        <th className="py-2">Notater</th>
                        <th className="py-2">Detaljer</th>
                    </tr>
                </thead>
                <tbody>
                    {inspections
                        .filter(insp => {
                            if (printFilter.limit === 'all') return true;
                            if (printFilter.limit === 'dateRange') {
                                if (!printFilter.dateRange.start && !printFilter.dateRange.end) return true;
                                const date = new Date(insp.inspection_date);
                                const start = printFilter.dateRange.start ? new Date(printFilter.dateRange.start) : new Date(0);
                                const end = printFilter.dateRange.end ? new Date(printFilter.dateRange.end) : new Date(8640000000000000);
                                if (printFilter.dateRange.end) end.setHours(23, 59, 59, 999);
                                return date >= start && date <= end;
                            }
                            return true;
                        })
                        .slice(0, printFilter.limit === 'last5' ? 5 : undefined)
                        .map((inspection) => {
                          const parsed = parseInspectionNotes(inspection?.notes);
                          const performedBy = String(parsed?.performedBy || '').trim();
                          const cleanNotes = String(parsed?.cleanNotes || '').trim();
                          return (
                            <tr key={inspection.id} className="border-b border-gray-300">
                              <td className="py-2 align-top">{new Date(inspection.inspection_date).toLocaleDateString()}</td>
                              <td className="py-2 align-top">{inspection.status}</td>
                              <td className="py-2 align-top max-w-[200px]">{cleanNotes || '-'}</td>
                              <td className="py-2 align-top text-xs">
                                {performedBy ? <div className="mb-1">Utført av: {performedBy}</div> : null}
                                <div className="grid grid-cols-2 gap-x-2">
                                  <span>{inspection.queen_seen ? '👑 Dronning' : '-'}</span>
                                  <span>{inspection.eggs_seen ? '🥚 Egg' : '-'}</span>
                                  {inspection.honey_stores && <span>🍯 {inspection.honey_stores}</span>}
                                  {inspection.temperament && <span>😡 {inspection.temperament}</span>}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                </tbody>
            </table>
            {inspections.length === 0 && <p className="text-gray-500 italic mt-2">Ingen inspeksjoner.</p>}
        </div>
        )}

        {/* Varroa-rapport - Print View */}
        {printFilter.limit === 'varroa' && (
        <div className="hidden print:block mt-6">
            <h3 className="text-lg font-bold text-black mb-4 border-b-2 border-black pb-2">VARROA-RAPPORT</h3>
            {varroaObservations.length === 0 ? (
                <p className="text-gray-500 italic mt-2">Ingen varroa-tellinger registrert.</p>
            ) : (
                <>
                    <table className="w-full text-sm text-left mb-4">
                        <thead>
                            <tr className="border-b border-black">
                                <th className="py-2">Dato</th>
                                <th className="py-2">Midd</th>
                                <th className="py-2">Risiko</th>
                                <th className="py-2">Metode</th>
                                <th className="py-2">Bistyrke</th>
                                <th className="py-2">Eksponering</th>
                            </tr>
                        </thead>
                        <tbody>
                            {varroaObservations.map((obs: any) => {
                                const miteCount = Number(obs?.mite_count ?? 0);
                                const risk = computeRisk(miteCount, obs?.brood_frames ?? null, obs?.exposure_duration_h ?? null);
                                const obsDate = obs?.observed_at || obs?.created_at;
                                const expH = Number(obs?.exposure_duration_h ?? 0);
                                return (
                                    <tr key={obs.id} className="border-b border-gray-300">
                                        <td className="py-2 align-top">{obsDate ? new Date(obsDate).toLocaleDateString() : '-'}</td>
                                        <td className="py-2 align-top font-bold">{miteCount}</td>
                                        <td className="py-2 align-top">{risk.label}</td>
                                        <td className="py-2 align-top">{obs?.method || '-'}</td>
                                        <td className="py-2 align-top">{obs?.brood_frames != null ? `${obs.brood_frames} rammer` : '-'}</td>
                                        <td className="py-2 align-top">{expH > 0 ? `${expH.toFixed(1)}t` : '-'}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    <div className="text-sm text-gray-700 space-y-1">
                        <div><strong>Totalt antall tellinger:</strong> {varroaObservations.length}</div>
                        <div><strong>Totalt antall midd:</strong> {varroaObservations.reduce((s: number, o: any) => s + Number(o?.mite_count ?? 0), 0)}</div>
                        <div><strong>Gjennomsnitt per telling:</strong> {(varroaObservations.reduce((s: number, o: any) => s + Number(o?.mite_count ?? 0), 0) / Math.max(1, varroaObservations.length)).toFixed(1)}</div>
                        <div><strong>Høyeste risiko:</strong> {(() => {
                            const risks = varroaObservations.map((o: any) => computeRisk(Number(o?.mite_count ?? 0), o?.brood_frames ?? null, o?.exposure_duration_h ?? null).level);
                            if (risks.includes('high')) return 'Høy';
                            if (risks.includes('moderate')) return 'Moderat';
                            return 'Lav';
                        })()}</div>
                    </div>
                </>
            )}
        </div>
        )}

        {/* Varroa Observations History */}
        {varroaObservations.length > 0 && (
          <div className="print:hidden">
            <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" /> Varroa-historikk
            </h3>

            {/* Enkel trend-graf (stolper) */}
            {varroaObservations.length >= 2 && (
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4 mb-4">
                <div className="text-xs font-semibold text-gray-500 uppercase mb-2">Trend (midd, siste {Math.min(10, varroaObservations.length)})</div>
                <div className="flex items-end gap-1 h-24">
                  {varroaObservations.slice(0, 10).reverse().map((obs: any) => {
                    const count = Number(obs?.mite_count ?? 0);
                    const maxCount = Math.max(...varroaObservations.slice(0, 10).map((o: any) => Number(o?.mite_count ?? 0)), 1);
                    const height = Math.max(4, (count / maxCount) * 100);
                    const risk = computeRisk(count, obs?.brood_frames ?? null, obs?.exposure_duration_h ?? null);
                    const color = risk.level === 'high' ? 'bg-red-500' : risk.level === 'moderate' ? 'bg-amber-400' : 'bg-emerald-500';
                    return (
                      <div key={obs.id} className="flex-1 flex flex-col items-center gap-1">
                        <div className={`w-full ${color} rounded-t`} style={{ height: `${height}%` }} title={`${count} midd`} />
                        <div className="text-[9px] text-gray-400">
                          {obs?.observed_at ? new Date(obs.observed_at).getDate() : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-3">
              {varroaObservations.map((obs: any) => {
                const miteCount = Number(obs?.mite_count ?? 0);
                const risk = computeRisk(miteCount, obs?.brood_frames ?? null, obs?.exposure_duration_h ?? null);
                const obsDate = obs?.observed_at || obs?.created_at;
                const images: string[] = Array.isArray(obs?.images)
                  ? (obs.images as any[]).map((x: any) => String(x?.url || x || '')).filter(Boolean)
                  : [];
                return (
                  <div
                    key={obs.id}
                    className="bg-white rounded-xl border border-gray-200 shadow-sm p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="bg-amber-50 p-2 rounded-lg text-center min-w-[3rem]">
                          <div className="text-xs text-amber-600 uppercase font-bold">
                            {obsDate ? new Date(obsDate).toLocaleString('default', { month: 'short' }) : ''}
                          </div>
                          <div className="text-lg font-bold text-amber-900">
                            {obsDate ? new Date(obsDate).getDate() : ''}
                          </div>
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-2xl font-extrabold text-amber-900">{miteCount}</span>
                            <span className="text-xs text-amber-700">midd</span>
                            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${risk.color}`}>
                              Risiko: {risk.label}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">
                            {obsDate
                              ? new Date(obsDate).toLocaleString('no-NO', {
                                  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
                                })
                              : ''}
                            {obs?.method ? ` · Metode: ${obs.method}` : ''}
                            {obs?.confidence != null ? ` · Konfidens: ${Math.round(Number(obs.confidence) * 100)}%` : ''}
                          </p>
                        </div>
                      </div>
                    </div>
                    {(obs?.bees_estimate != null || obs?.brood_frames != null) && (
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-600">
                        {obs?.bees_estimate != null && (
                          <span>Biestimat: {Number(obs.bees_estimate).toLocaleString('no-NO')}</span>
                        )}
                        {obs?.brood_frames != null && (
                          <span>Yngelrammer: {obs.brood_frames}</span>
                        )}
                      </div>
                    )}
                    {images.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {images.map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => openImagePopup(src)}
                            className="w-16 h-16 rounded-lg overflow-hidden border border-gray-200 hover:ring-2 hover:ring-honey-400 transition"
                          >
                            <img src={src} alt={`Varroa ${i + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Logs Section (Restored & Filtered for Movements/Important Events) */}
        {logs.length > 0 && (
            <div className="print:hidden">
                <h3 className="text-lg font-bold text-gray-900 mb-3 flex items-center gap-2">
                    <History className="w-5 h-5" /> Logg
                </h3>
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                    {logs.map((log) => (
                        <div key={log.id} className="p-4 border-b border-gray-100 last:border-none flex items-start gap-3">
                            <div className={`mt-1 rounded-full p-1.5 ${
                                log.action === 'FLYTTET' ? 'bg-blue-100 text-blue-600' : 'bg-gray-100 text-gray-500'
                            }`}>
                                {log.action === 'FLYTTET' ? <Truck className="w-4 h-4" /> : <Activity className="w-4 h-4" />}
                            </div>
                            <div>
                                <p className="text-sm font-medium text-gray-900">{log.action}</p>
                                <p className="text-sm text-gray-600">{log.details}</p>
                                <p className="text-xs text-gray-400 mt-1">
                                    {new Date(log.created_at).toLocaleString('no-NO', { 
                                        day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' 
                                    })}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        )}

      </main>

      {/* Split / Avlegger Modal */}
      {isSplitModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 print:hidden">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-honey-50">
              <h3 className="font-bold text-lg text-gray-900">Lag avlegger</h3>
              <button
                onClick={() => (splitting ? null : setIsSplitModalOpen(false))}
                className="p-1 hover:bg-honey-100 rounded-full text-gray-500 disabled:opacity-50"
                disabled={splitting}
                type="button"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <p className="text-sm text-gray-700">
                Opprett ny kube fra {hive?.hive_number || 'denne kuben'}?
              </p>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Antall tavler</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={Number.isFinite(splitFramesCount) ? splitFramesCount : 0}
                  onChange={(e) => setSplitFramesCount(parseInt(e.target.value || '0', 10))}
                  className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <div className="block text-xs font-bold text-gray-500 uppercase mb-2">Dronning</div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="splitQueen"
                      checked={splitQueenChoice === 'DRONNINGCELLE'}
                      onChange={() => setSplitQueenChoice('DRONNINGCELLE')}
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Dronningcelle</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="splitQueen"
                      checked={splitQueenChoice === 'PARRET_DRONNING'}
                      onChange={() => setSplitQueenChoice('PARRET_DRONNING')}
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Parret dronning</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="splitQueen"
                      checked={splitQueenChoice === 'INGEN_DRONNING'}
                      onChange={() => setSplitQueenChoice('INGEN_DRONNING')}
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Ingen dronning</span>
                  </label>
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSplitModalOpen(false)}
                  className="flex-1 px-4 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
                  disabled={splitting}
                >
                  Avbryt
                </button>
                <button
                  type="button"
                  onClick={handleCreateSplitHive}
                  className="flex-1 px-4 py-2 rounded-lg bg-honey-500 text-white font-bold hover:bg-honey-600 disabled:opacity-60"
                  disabled={splitting || isOffline}
                >
                  {splitting ? 'Oppretter…' : 'Opprett'}
                </button>
              </div>

              {isOffline ? (
                <div className="text-xs text-gray-500">
                  Krever nettdekning.
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Move Hive Modal */}
      {isMoveModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 print:hidden">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md overflow-hidden">
            <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-honey-50">
              <h3 className="font-bold text-lg text-gray-900">Flytt {hive.name}</h3>
              <button 
                onClick={() => setIsMoveModalOpen(false)}
                className="p-1 hover:bg-honey-100 rounded-full text-gray-500"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
            
            <div className="p-4">
              <p className="text-sm text-gray-600 mb-4">Velg hvor du vil flytte kuben:</p>
              
              {apiaries.length === 0 ? (
                <div className="text-center py-6">
                    <p className="text-gray-500 mb-4">Du har ingen andre bigårder å flytte til.</p>
                    <Link href="/apiaries" className="text-honey-600 font-bold hover:underline">
                        Opprett en ny bigård
                    </Link>
                </div>
              ) : (
                <>
                <div className="space-y-2 max-h-[60vh] overflow-y-auto mb-4">
                    {apiaries.map((apiary) => {
                    const Icon = getIcon(apiary.type);
                    const isSelected = targetApiaryId === apiary.id;
                    
                    return (
                        <button
                        key={apiary.id}
                        onClick={() => setTargetApiaryId(apiary.id)}
                        className={`w-full p-3 rounded-lg border flex items-center gap-3 transition-all ${
                            isSelected 
                            ? 'border-honey-500 bg-honey-50 ring-1 ring-honey-500' 
                            : 'border-gray-200 hover:border-honey-300'
                        }`}
                        >
                        <div className={`p-2 rounded-full ${isSelected ? 'bg-honey-100 text-honey-600' : 'bg-gray-100 text-gray-500'}`}>
                            <Icon className="w-5 h-5" />
                        </div>
                        <div className="text-left flex-1">
                            <div className="font-medium text-gray-900">{apiary.name}</div>
                            <div className="text-xs text-gray-500">{formatApiaryNumber(apiary.apiary_number, apiary.type)}</div>
                        </div>
                        {isSelected && <Check className="w-5 h-5 text-honey-600" />}
                        </button>
                    );
                    })}
                </div>

                <button
                    onClick={handleMoveSubmit}
                    disabled={!targetApiaryId || moving}
                    className="w-full bg-honey-500 hover:bg-honey-600 text-white font-bold py-3 px-4 rounded-lg transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {moving ? 'Flytter...' : 'Bekreft flytting'}
                </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Archive Modal */}
      {isArchiveModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h3 className="text-xl font-bold mb-4">Avslutt bikube</h3>
            
            {!archiveType ? (
              <div className="space-y-3">
                <p className="text-gray-600 mb-4">Hva vil du gjøre med kuben?</p>
                <button
                  onClick={() => setArchiveType('SOLGT')}
                  className="w-full p-4 rounded-lg border border-gray-200 hover:border-honey-500 hover:bg-honey-50 flex items-center gap-3 transition-colors text-left"
                >
                  <div className="bg-green-100 p-2 rounded-full text-green-600">
                    <Store className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-gray-900">Solgt</div>
                    <div className="text-sm text-gray-500">Kuben er solgt til en annen birøkter</div>
                  </div>
                </button>

                <button
                  onClick={() => setArchiveType('DESTRUERT')}
                  className="w-full p-4 rounded-lg border border-gray-200 hover:border-red-500 hover:bg-red-50 flex items-center gap-3 transition-colors text-left"
                >
                  <div className="bg-red-100 p-2 rounded-full text-red-600">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-bold text-gray-900">Destruert</div>
                    <div className="text-sm text-gray-500">Kuben er ødelagt eller har sykdom</div>
                  </div>
                </button>
              </div>
            ) : archiveType === 'DESTRUERT' && !destructionReason ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 mb-4 text-red-600 bg-red-50 p-3 rounded-lg">
                  <AlertTriangle className="w-5 h-5" />
                  <p className="text-sm font-medium">Hvorfor skal kuben destrueres?</p>
                </div>
                
                <button
                  onClick={() => setDestructionReason('ØDELAGT')}
                  className="w-full p-4 rounded-lg border border-gray-200 hover:border-gray-400 flex items-center gap-3 transition-colors text-left"
                >
                  <div className="font-bold text-gray-900">Ødelagt / Utdatert</div>
                </button>

                <button
                  onClick={() => setDestructionReason('SYKDOM')}
                  className="w-full p-4 rounded-lg border border-gray-200 hover:border-red-500 hover:bg-red-50 flex items-center gap-3 transition-colors text-left"
                >
                  <div className="font-bold text-gray-900">Sykdom</div>
                </button>
              </div>
            ) : archiveType === 'DESTRUERT' && destructionReason === 'SYKDOM' ? (
               <div className="space-y-4">
                 <div className="flex items-center gap-2 mb-2 text-red-600 bg-red-50 p-3 rounded-lg">
                  <AlertTriangle className="w-5 h-5" />
                  <p className="text-sm font-medium">Spesifiser sykdomsårsak</p>
                </div>
                 <div>
                   <label className="block text-sm font-bold text-gray-700 mb-1">Hvilken sykdom/årsak?</label>
                   <input
                     type="text"
                     value={diseaseDetails}
                     onChange={(e) => setDiseaseDetails(e.target.value)}
                     className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 outline-none"
                     placeholder="F.eks. Lukket yngelråte, Kalkyngel..."
                   />
                 </div>
               </div>
            ) : (
              <div className="space-y-4">
                 <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
                    <p className="text-sm text-gray-600 mb-1">Du er i ferd med å markere kuben som:</p>
                    <p className="text-lg font-bold text-gray-900">
                      {archiveType}
                      {archiveType === 'DESTRUERT' && (
                        <span className="text-sm font-normal text-gray-500 block">
                          Årsak: {destructionReason === 'ØDELAGT' ? 'Ødelagt/Utdatert' : `Sykdom (${diseaseDetails})`}
                        </span>
                      )}
                    </p>
                 </div>
                 <p className="text-sm text-gray-500">
                   Kuben vil bli markert som inaktiv og fjernet fra den daglige oversikten, men historikken beholdes.
                 </p>
              </div>
            )}

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  if (destructionReason === 'SYKDOM') {
                    setDestructionReason(null);
                    setDiseaseDetails('');
                  } else if (destructionReason) {
                    setDestructionReason(null);
                  } else if (archiveType) {
                    setArchiveType(null);
                  } else {
                    setIsArchiveModalOpen(false);
                  }
                }}
                className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg transition-colors"
              >
                {archiveType ? 'Tilbake' : 'Avbryt'}
              </button>
              
              {(archiveType === 'SOLGT' || (archiveType === 'DESTRUERT' && destructionReason === 'ØDELAGT') || (archiveType === 'DESTRUERT' && destructionReason === 'SYKDOM' && diseaseDetails)) && (
                <button
                  onClick={handleArchiveSubmit}
                  disabled={archiving}
                  className={`flex-1 py-3 px-4 text-white font-bold rounded-lg transition-colors flex items-center justify-center gap-2 ${
                    archiveType === 'DESTRUERT' 
                      ? 'bg-red-600 hover:bg-red-700' 
                      : 'bg-green-600 hover:bg-green-700'
                  }`}
                >
                  {archiving ? 'Lagrer...' : 'Bekreft'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Print Options Modal */}
      {isPrintModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 print:hidden">
            <div className="bg-white rounded-xl p-6 w-full max-w-sm">
                <h3 className="text-xl font-bold mb-4">Utskriftsvalg</h3>
                
                <div className="space-y-4 mb-6">
                    <div className="text-xs font-semibold text-gray-400 uppercase">Inspeksjoner</div>
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input 
                            type="radio"
                            name="printLimit"
                            checked={printFilter.limit === 'last5'}
                            onChange={() => setPrintFilter({...printFilter, limit: 'last5'})}
                            className="w-4 h-4 text-honey-600"
                        />
                        <span className="text-sm">Siste 5 inspeksjoner (Standard)</span>
                    </label>

                    <label className="flex items-center gap-3 cursor-pointer">
                        <input 
                            type="radio"
                            name="printLimit"
                            checked={printFilter.limit === 'all'}
                            onChange={() => setPrintFilter({...printFilter, limit: 'all'})}
                            className="w-4 h-4 text-honey-600"
                        />
                        <span className="text-sm">Alle inspeksjoner</span>
                    </label>

                    <div className="text-xs font-semibold text-gray-400 uppercase pt-2 border-t border-gray-100">Varroa</div>

                    <label className="flex items-center gap-3 cursor-pointer">
                        <input 
                            type="radio"
                            name="printLimit"
                            checked={printFilter.limit === 'varroa'}
                            onChange={() => setPrintFilter({...printFilter, limit: 'varroa'})}
                            className="w-4 h-4 text-honey-600"
                        />
                        <span className="text-sm">Varroa-rapport (alle tellingene i denne kuben)</span>
                    </label>

                    <label className="flex items-center gap-3 cursor-pointer">
                        <input 
                            type="radio"
                            name="printLimit"
                            checked={printFilter.limit === 'dateRange'}
                            onChange={() => setPrintFilter({...printFilter, limit: 'dateRange'})}
                            className="w-4 h-4 text-honey-600"
                        />
                        <span className="text-sm">Velg periode (inspeksjoner + varroa)</span>
                    </label>

                    {printFilter.limit === 'dateRange' && (
                        <div className="grid grid-cols-2 gap-2 pl-7">
                            <div>
                                <label className="text-xs text-gray-500 block mb-1">Fra</label>
                                <input 
                                    type="date"
                                    value={printFilter.dateRange.start}
                                    onChange={e => setPrintFilter({
                                        ...printFilter, 
                                        dateRange: {...printFilter.dateRange, start: e.target.value}
                                    })}
                                    className="w-full text-sm p-1.5 border rounded"
                                />
                            </div>
                            <div>
                                <label className="text-xs text-gray-500 block mb-1">Til</label>
                                <input 
                                    type="date"
                                    value={printFilter.dateRange.end}
                                    onChange={e => setPrintFilter({
                                        ...printFilter, 
                                        dateRange: {...printFilter.dateRange, end: e.target.value}
                                    })}
                                    className="w-full text-sm p-1.5 border rounded"
                                />
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex gap-2">
                    <button
                        onClick={() => setIsPrintModalOpen(false)}
                        className="py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-sm"
                    >
                        Avbryt
                    </button>
                    <button
                        onClick={() => executePrint('print')}
                        className="flex-1 py-2 bg-gray-700 hover:bg-gray-800 text-white font-bold rounded-lg flex items-center justify-center gap-2 text-sm"
                    >
                        <Printer className="w-4 h-4" />
                        Skriv ut
                    </button>
                    <button
                        onClick={() => executePrint('pdf')}
                        className="flex-1 py-2 bg-honey-500 hover:bg-honey-600 text-white font-bold rounded-lg flex items-center justify-center gap-2 text-sm"
                    >
                        <Download className="w-4 h-4" />
                        Last ned PDF
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* Hurtiginspeksjon */}
      <QuickInspectionModal
        isOpen={quickInspectionOpen}
        onClose={() => setQuickInspectionOpen(false)}
        hive={hive}
        onSuccess={() => {
          fetchHiveDetails();
        }}
      />
    </div>
  );
}
