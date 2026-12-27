'use client';

import { createClient, getUserWithSessionFallback, withTimeout } from '@/utils/supabase/client';
import { stripImageUrlsFromNotes } from '@/utils/inspection-notes';
import { computeRisk } from '@/lib/varroa';
import { ACTIVE_OWNER_KEY } from '@/lib/constants';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Filter, Box, MapPin, Calendar, ArrowRight, Printer, Download } from 'lucide-react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { generateHiveLabelsPDF } from '@/utils/hive-labels-pdf';
import { getUserRole } from '@/lib/access';
import { printPage, downloadPdf } from '@/utils/print-system';

export default function AllHivesPage() {
  const [hives, setHives] = useState<any[]>([]);
  const [twoQueenSideStatusByHiveId, setTwoQueenSideStatusByHiveId] = useState<Record<string, { 1?: string; 2?: string }>>({});
  const [queenSideSupported, setQueenSideSupported] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [accounts, setAccounts] = useState<{ id: string; label: string }[]>([]);
  const [activeOwnerId, setActiveOwnerId] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [rentalsMap, setRentalsMap] = useState<Map<string, any>>(new Map());
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [isMassModePage, setIsMassModePage] = useState(false);
  const [pendingMassScanIds, setPendingMassScanIds] = useState<string[] | null>(null);
  
  // Print State
  const [selectedHives, setSelectedHives] = useState<string[]>([]);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [printLayout, setPrintLayout] = useState<'cards' | 'list' | 'qr' | 'varroa' | null>(null);
  const [printData, setPrintData] = useState<{ [key: string]: { inspections: any[], logs: any[] } }>({});
  const [loadingPrintData, setLoadingPrintData] = useState(false);
  
  // Print Options Modal
  const [isPrintOptionsOpen, setIsPrintOptionsOpen] = useState(false);
  const [printOptions, setPrintOptions] = useState({
      includeHistory: true,
      includeLogs: true,
      includeImages: true,
      includeNotes: true,
      inspectionLimit: 'last5',
      includeVarroa: false,
      dateRange: { start: '', end: '' }
  });

  // Mass Action State
  const [isMassActionModalOpen, setIsMassActionModalOpen] = useState(false);
  const [massActionType, setMassActionType] = useState<'inspeksjon' | 'logg' | null>(null);
  const [isSubmittingMassAction, setIsSubmittingMassAction] = useState(false);
  
  // Mass Inspection Form
  const [massInspectionData, setMassInspectionData] = useState({
    queen_seen: false,
    eggs_seen: false,
    honey_stores: 'middels',
    temperament: 'rolig',
    notes: '',
    actions: [] as string[],
    other_action: ''
  });

  // Mass Log Form
  const [massLogData, setMassLogData] = useState({
    action: 'BEHANDLING',
    details: ''
  });

  const supabase = createClient();
  const router = useRouter();

  const isMissingColumn = (err: any, col: string) => {
    const code = String(err?.code || '');
    const msg = String(err?.message || err || '').toLowerCase();
    return code === '42703' || msg.includes(`column \"${col}\"`) || (msg.includes(col) && msg.includes('does not exist'));
  };

  const fetchTwoQueenSideStatuses = async (hivesList: any[]) => {
    try {
      const twoQueenIds = (Array.isArray(hivesList) ? hivesList : [])
        .filter((h: any) => Boolean(h?.two_queen_drift))
        .map((h: any) => String(h?.id || '').trim())
        .filter(Boolean);

      if (twoQueenIds.length === 0) {
        setTwoQueenSideStatusByHiveId({});
        setQueenSideSupported(null);
        return;
      }

      const sideStatus: Record<string, { 1?: string; 2?: string }> = {};
      const fetchSide = async (side: 1 | 2) => {
        const res = await supabase
          .from('inspections')
          .select('hive_id, status, created_at, queen_side')
          .in('hive_id', twoQueenIds)
          .eq('queen_side', side)
          .order('created_at', { ascending: false })
          .limit(2000);

        if (res.error) throw res.error;
        return Array.isArray(res.data) ? res.data : [];
      };

      try {
        const [s1, s2] = await Promise.all([fetchSide(1), fetchSide(2)]);
        for (const row of s1) {
          const hiveId = String((row as any)?.hive_id || '').trim();
          if (!hiveId) continue;
          if (!sideStatus[hiveId]) sideStatus[hiveId] = {};
          if (sideStatus[hiveId][1] != null) continue;
          sideStatus[hiveId][1] = String((row as any)?.status || '').trim() || '-';
        }
        for (const row of s2) {
          const hiveId = String((row as any)?.hive_id || '').trim();
          if (!hiveId) continue;
          if (!sideStatus[hiveId]) sideStatus[hiveId] = {};
          if (sideStatus[hiveId][2] != null) continue;
          sideStatus[hiveId][2] = String((row as any)?.status || '').trim() || '-';
        }

        setTwoQueenSideStatusByHiveId(sideStatus);
        setQueenSideSupported(true);
        return;
      } catch (e: any) {
        if (isMissingColumn(e, 'queen_side')) {
          setTwoQueenSideStatusByHiveId({});
          setQueenSideSupported(false);
          return;
        }
        throw e;
      }
    } catch {
      setTwoQueenSideStatusByHiveId({});
    }
  };

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const isMass = params.get('mass') === '1';
      setIsMassModePage(isMass);
      if (!isMass) return;
      setLoading(true);
      const raw = localStorage.getItem('lek_mass_scan_hive_ids');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const ids = Array.isArray(parsed) ? parsed.map((x) => String(x || '').trim()).filter(Boolean) : [];
      if (ids.length > 0) setPendingMassScanIds(Array.from(new Set(ids)));
      localStorage.removeItem('lek_mass_scan_hive_ids');
    } catch {}
  }, []);

  useEffect(() => {
    if (!pendingMassScanIds) return;
    (async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/scan/resolve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ hiveIds: pendingMassScanIds }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !Array.isArray(data?.hives)) {
          setHives([]);
          setSelectedHives([]);
          setIsSelectionMode(false);
          setIsMassActionModalOpen(false);
          return;
        }
        const resolvedHives = data.hives as any[];
        setHives(resolvedHives);
        setSelectedHives(resolvedHives.map((h) => String(h?.id || '').trim()).filter(Boolean));
        setIsSelectionMode(true);
        setMassActionType(null);
        setIsMassActionModalOpen(true);
      } finally {
        setPendingMassScanIds(null);
        setLoading(false);
      }
    })();
  }, [pendingMassScanIds]);

  useEffect(() => {
    if (isMassModePage) return;
    fetchHives();
  }, [isMassModePage]);

  const fetchHives = async (forcedOwnerId?: string) => {
    if (!navigator.onLine) {
      try {
        const offlineData = localStorage.getItem('offline_data');
        if (offlineData) {
          const parsed = JSON.parse(offlineData);
          if (parsed.profile) setProfile(parsed.profile);
          let targetUserId: string | null = null;
          try {
            const params = new URLSearchParams(window.location.search);
            targetUserId = params.get('user_id');
          } catch {}
          if (!targetUserId) targetUserId = forcedOwnerId || null;
          if (parsed.hives) {
            const list = Array.isArray(parsed.hives) ? parsed.hives : [];
            setHives(targetUserId ? list.filter((h: any) => String(h?.user_id || '') === String(targetUserId)) : list);
          }
        }
      } catch {}
      setTwoQueenSideStatusByHiveId({});
      setQueenSideSupported(null);
      setLoading(false);
      return;
    }

    try {
    const user = await getUserWithSessionFallback(supabase);
    if (!user) {
      router.push('/login');
      return;
    }
    setCurrentUserId(user.id);

    let isDemoView = false;
    let demoOwnerId: string | null = null;
    let demoSessionId: string | null = null;
    try {
      const params = new URLSearchParams(window.location.search);
      isDemoView = params.get('demo') === '1';
    } catch {}
    if (isDemoView) {
      try {
        demoOwnerId = localStorage.getItem('lek_demo_owner_id');
        demoSessionId = localStorage.getItem('lek_demo_session_id');
      } catch {}
    }

    // Fetch Profile
    const profileData = await withTimeout(
      supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single(),
      8000,
      'Profilen svarte ikke'
    )
      .then((res) => res.data)
      .catch(() => null);
    
    setProfile(profileData);

    let urlUserId: string | null = null;
    try {
      const params = new URLSearchParams(window.location.search);
      urlUserId = params.get('user_id');
    } catch {}
    let targetUserId: string = (isDemoView && demoOwnerId) ? demoOwnerId : (forcedOwnerId || urlUserId || user.id);
    // Les lagret aktiv eier fra localStorage (f.eks. etter admin-overblikk på bigårder)
    if (!forcedOwnerId && !urlUserId && !isDemoView) {
      try {
        const stored = localStorage.getItem(ACTIVE_OWNER_KEY);
        if (stored && stored !== user.id) targetUserId = stored;
      } catch {}
    }
    setActiveOwnerId(targetUserId);

    if (isDemoView && demoOwnerId && demoSessionId) {
      setAccounts([{ id: demoOwnerId, label: 'Demo konto' }]);
      targetUserId = demoOwnerId;
      setActiveOwnerId(demoOwnerId);
    } else {
      try {
        const data = await withTimeout(
          fetch('/api/access/list', { method: 'GET' }).then((res) => res.json().catch(() => ({}))),
          7000,
          'Kontotilgang svarte ikke'
        );
        const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
        const owners = new Map<string, string>();
        const myLabel = profileData?.full_name ? String(profileData.full_name) : 'Min konto';
        owners.set(user.id, myLabel === 'Min konto' ? 'Min konto' : `Min konto (${myLabel})`);
        for (const row of incoming) {
          const ownerId = String(row?.owner_id || '').trim();
          if (!ownerId) continue;
          const name = row?.ownerProfile?.full_name ? String(row.ownerProfile.full_name) : ownerId.slice(0, 8);
          owners.set(ownerId, name);
        }

        // Admin kan se alle brukeres kuber via ?user_id= (admin-overblikk)
        const isAdmin = profileData?.role === 'admin';
        if (isAdmin && urlUserId) {
          // Sørg for at den valgte brukeren også finnes i kontolisten
          if (!owners.has(urlUserId)) {
            owners.set(urlUserId, urlUserId.slice(0, 8));
          }
          targetUserId = urlUserId;
          setActiveOwnerId(urlUserId);
        } else if (!targetUserId || (!owners.has(targetUserId) && !isAdmin)) {
          // Admin kan se alle kontoer - behold lagret aktiv eier selv om den ikke er i access-lista
          targetUserId = user.id;
          setActiveOwnerId(user.id);
        }
        setAccounts(Array.from(owners.entries()).map(([id, label]) => ({ id, label })));
      } catch (e) {
        console.error('[hives] access/list failed:', e);
      }
    }

    // Fetch all hives with apiary info (valgfritt filtrert på spesifikk bruker)
    let hiveQuery = supabase
      .from('hives')
      .select('*, apiaries(name, location)')
      .order('created_at', { ascending: true });

    if (isDemoView && demoSessionId) hiveQuery = hiveQuery.eq('demo_session_id', demoSessionId);
    if (targetUserId) hiveQuery = hiveQuery.eq('user_id', targetUserId);

    const data = await withTimeout(hiveQuery, 12000, 'Bikuber svarte ikke')
      .then((res) => res.data)
      .catch((e) => { console.error('[hives] hive query failed:', e); return null; });

    if (data) {
      const list = Array.isArray(data) ? data : [];
      setHives(list);
      void fetchTwoQueenSideStatuses(list);
    } else {
      // Nettverksfeil (f.eks. WiFi uten internett): fall tilbake til
      // offline-cache slik at brukeren fortsatt ser kubene sine.
      try {
        const offlineData = localStorage.getItem('offline_data');
        if (offlineData) {
          const parsed = JSON.parse(offlineData);
          if (parsed.profile) setProfile(parsed.profile);
          const list = Array.isArray(parsed.hives) ? parsed.hives : [];
          setHives(targetUserId ? list.filter((h: any) => String(h?.user_id || '') === String(targetUserId)) : list);
        }
      } catch {}
      setTwoQueenSideStatusByHiveId({});
      setQueenSideSupported(null);
    }

    // Oppdater offline-cache, men bare hvis vi faktisk fikk data fra
    // nettet. Hvis data er null (nettverksfeil), vil `hives: data || []`
    // overskrive den eksisterende cache-en med en tom liste — slik at
    // neste gang brukeren er offline, ser han ingen kuber.
    if (data) {
      try {
        const existingRaw = localStorage.getItem('offline_data');
        const existing = existingRaw ? JSON.parse(existingRaw) : {};
        localStorage.setItem(
          'offline_data',
          JSON.stringify({
            ...existing,
            hives: Array.isArray(data) ? data : [],
            profile: profileData || existing.profile || null,
            timestamp: Date.now(),
          })
        );
      } catch {}
    }
    } catch (e) {
      console.error('[hives] fetchHives error:', e);
    } finally {
      setLoading(false);
    }
  };

  // Filter hives based on search term
  const filteredHives = hives.filter(hive => {
    if (!hive) return false;
    const term = searchTerm.toLowerCase();
    const hiveNum = hive.hive_number?.toLowerCase() || '';
    const apiaryName = hive.apiaries?.name?.toLowerCase() || '';
    const apiaryLoc = hive.apiaries?.location?.toLowerCase() || '';
    const status = String(hive?.status || (hive?.active === false ? 'inaktiv' : 'aktiv')).toLowerCase();
    const type = (hive.type || 'produksjon').toLowerCase();
    const name = hive.name?.toLowerCase() || ''; // Added name search
    
    // Check if it's a rental hive
    const rental = rentalsMap.get(hive.apiary_id);
    const isRental = !!rental;
    const rentalName = rental ? rental.contact_name.toLowerCase() : '';

    if (hiveNum.includes(term) || 
           apiaryName.includes(term) || 
           apiaryLoc.includes(term) || 
           status.includes(term) ||
           type.includes(term) ||
           name.includes(term) ||
           (isRental && 'utleie'.includes(term)) ||
           rentalName.includes(term)) return true;

    // Numeric loose match (e.g. "002" matches "2")
    const cleanTerm = term.replace(/\D/g, '').replace(/^0+/, '');
    const cleanNum = hiveNum.replace(/\D/g, '').replace(/^0+/, '');
    
    if (cleanTerm && cleanNum && cleanTerm === cleanNum) return true;

    return false;
  });

  const toggleSelection = (id: string) => {
    setSelectedHives(prev => 
      prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
    );
  };

  const generateHiveLabelsPDFLocal = async (hivesToPrint: any[]) => {
    await generateHiveLabelsPDF(hivesToPrint);
  };

  const handlePrint = async (layout: 'cards' | 'list' | 'qr' | 'varroa', action: 'print' | 'pdf' = 'pdf', skipOptions = false) => {
    // If cards and options not skipped, open modal first
    if (layout === 'cards' && !skipOptions) {
        setIsPrintOptionsOpen(true);
        return;
    }

    setLoadingPrintData(true);
    
    // Determine which hives to print
    const hivesToPrint = hives
        .filter(h => filteredHives.includes(h)) // Only search results
        .filter(h => selectedHives.length === 0 || selectedHives.includes(h.id));

    if (layout === 'qr') {
      try {
        await generateHiveLabelsPDFLocal(hivesToPrint);
      } catch (e) {
        console.error(e);
        alert('Kunne ikke generere PDF. Prøv igjen.');
      } finally {
        setLoadingPrintData(false);
      }
      return;
    }

    const hiveIds = hivesToPrint.map(h => h.id);

    // Varroa-rapport: hent alle varroa-observasjoner for valgte kuber
    if (layout === 'varroa') {
        if (hiveIds.length > 0) {
            const { data: varroaData } = await supabase
                .from('varroa_observations')
                .select('*')
                .in('hive_id', hiveIds)
                .order('observed_at', { ascending: false });
            setPrintData({ varroa: varroaData || [], hives: hivesToPrint } as any);
        } else {
            setPrintData({ varroa: [], hives: hivesToPrint } as any);
        }
        setLoadingPrintData(false);
        setPrintLayout('varroa');
        await new Promise((r) => setTimeout(r, 300));
        await runPrintAction(action, 'Varroa-rapport', `${hiveIds.length}-kuber`);
        return;
    }

    if (hiveIds.length > 0) {
        // Fetch inspections and logs ONLY if not QR mode (QR mode doesn't need them)
        const { data: inspections } = await supabase
            .from('inspections')
            .select('*')
            .in('hive_id', hiveIds)
            .order('inspection_date', { ascending: false });

        const { data: logs } = await supabase
            .from('hive_logs')
            .select('*')
            .in('hive_id', hiveIds)
            .order('created_at', { ascending: false });

        // Group data by hive_id
        const newData: { [key: string]: { inspections: any[], logs: any[] } } = {};
        hiveIds.forEach(id => {
            newData[id] = {
                inspections: inspections?.filter(i => i.hive_id === id) || [],
                logs: logs?.filter(l => l.hive_id === id) || []
            };
        });
        setPrintData(newData);
    }

    setLoadingPrintData(false);
    setPrintLayout(layout);
    
    // Vent på at DOM rendrer før vi fanger den
    await new Promise((r) => setTimeout(r, 300));
    const label = layout === 'cards' ? 'Bikubekort' : layout === 'list' ? 'Bikube-liste' : 'Utskrift';
    await runPrintAction(action, label, `${hiveIds.length}-kuber`);
  };

  // Hjelpefunksjon for å velge mellom print og PDF-nedlasting
  const runPrintAction = async (action: 'print' | 'pdf', label: string, identifier: string) => {
    if (action === 'print') {
      printPage(label, identifier);
      return;
    }
    try {
      await downloadPdf(label, identifier);
    } catch (e) {
      console.error(e);
      alert('Kunne ikke generere PDF. Prøv "Skriv ut" i stedet.');
    }
  };

  const handleMassActionSubmit = async () => {
    if (selectedHives.length === 0 || !massActionType) return;
    setIsSubmittingMassAction(true);

    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const ownerIdByHiveId = new Map<string, string>();
        for (const h of hives) {
          const hiveId = String(h?.id || '').trim();
          if (!hiveId) continue;
          const ownerId = String(h?.user_id || '').trim();
          if (ownerId) ownerIdByHiveId.set(hiveId, ownerId);
        }

        if (massActionType === 'inspeksjon') {
            const now = new Date();
            const today = now.toISOString().split('T')[0];
            const hhmm = now.toTimeString().slice(0, 5);

            const hasNonOwned = selectedHives.some((id) => {
              const ownerId = ownerIdByHiveId.get(String(id)) || activeOwnerId || '';
              return ownerId && String(ownerId) !== String(user.id);
            });
            if (hasNonOwned) {
              alert('Tilgang/Familie/Avløser må ta minst ett bilde per inspeksjon. Massehandling for inspeksjon støtter ikke bilder.');
              return;
            }

            const actionList = [
              ...(massInspectionData.actions || []),
              ...(massInspectionData.other_action?.trim() ? [`Annet: ${massInspectionData.other_action.trim()}`] : []),
            ];
            const inspections = selectedHives.map(id => ({
                id: crypto.randomUUID(),
                hive_id: id,
                user_id: ownerIdByHiveId.get(String(id)) || activeOwnerId || user.id,
                inspection_date: today,
                time: hhmm,
                queen_seen: massInspectionData.queen_seen,
                eggs_seen: massInspectionData.eggs_seen,
                status: 'OK',
                brood_condition: 'normal',
                honey_stores: massInspectionData.honey_stores,
                temperament: massInspectionData.temperament,
                notes: massInspectionData.notes,
                actions: actionList.length > 0 ? actionList : null
            }));

            const { error } = await supabase.from('inspections').insert(inspections);
            if (error) throw error;

            try {
              const existingRaw = localStorage.getItem('offline_data');
              const existing = existingRaw ? JSON.parse(existingRaw) : {};
              const prevInspections = Array.isArray(existing?.inspections) ? existing.inspections : [];
              const nextIds = new Set(inspections.map((i: any) => String(i?.id || '')));
              const merged = [
                ...inspections,
                ...prevInspections.filter((i: any) => !nextIds.has(String(i?.id || ''))),
              ];

              const prevHives = Array.isArray(existing?.hives) ? existing.hives : [];
              const selectedSet = new Set(selectedHives.map((x) => String(x || '').trim()).filter(Boolean));
              const mergedHives = prevHives.map((h: any) => {
                if (!selectedSet.has(String(h?.id || '').trim())) return h;
                return { ...h, last_inspection_date: today };
              });
              localStorage.setItem(
                'offline_data',
                JSON.stringify({
                  ...existing,
                  inspections: merged,
                  hives: mergedHives,
                  timestamp: Date.now(),
                })
              );
            } catch {}

            const { error: hiveUpdateError } = await supabase
              .from('hives')
              .update({ last_inspection_date: today })
              .in('id', selectedHives);
            if (hiveUpdateError) throw hiveUpdateError;

            if (actionList.length > 0) {
              const logs = selectedHives.map(id => {
                const ownerId = ownerIdByHiveId.get(String(id)) || activeOwnerId || user.id;
                return {
                  hive_id: id,
                  user_id: ownerId,
                  action: 'BEHANDLING',
                  details: `Masseinspeksjon: ${actionList.join(', ')}${massInspectionData.notes ? `. ${massInspectionData.notes}` : ''}`
                };
              });
              const { error: logError } = await supabase.from('hive_logs').insert(logs);
              if (logError) throw logError;
            }
        } else {
            const hasNonOwned = selectedHives.some((id) => {
              const ownerId = ownerIdByHiveId.get(String(id)) || activeOwnerId || '';
              return ownerId && String(ownerId) !== String(user.id);
            });

            const rawDetails = String(massLogData.details || '').trim();
            if (hasNonOwned) {
              let isPrivileged = false;
              let performerName = '';
              try {
                const role = await getUserRole(supabase, user.id);
                const { data: me } = await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle();
                isPrivileged = role === 'admin' || role === 'mattilsynet';
                performerName = String((me as any)?.full_name || user.email || '').trim();
              } catch {}

              if (!isPrivileged && rawDetails.length === 0) {
                alert('Tilgang/Familie/Avløser må skrive notat i detaljer ved massehandling (Logghendelse).');
                return;
              }

              const tag = performerName ? `[[LEK_UTFORT_AV:${performerName}]]` : '';
              const logs = selectedHives.map((id) => {
                const ownerId = ownerIdByHiveId.get(String(id)) || activeOwnerId || user.id;
                const isNonOwned = ownerId && String(ownerId) !== String(user.id);
                const details = isNonOwned && tag ? `${tag}\n${rawDetails}` : rawDetails;
                return {
                  hive_id: id,
                  user_id: ownerId,
                  action: massLogData.action,
                  details,
                };
              });

              const { error } = await supabase.from('hive_logs').insert(logs);
              if (error) throw error;
            } else {
              const logs = selectedHives.map((id) => ({
                hive_id: id,
                user_id: ownerIdByHiveId.get(String(id)) || activeOwnerId || user.id,
                action: massLogData.action,
                details: rawDetails,
              }));

              const { error } = await supabase.from('hive_logs').insert(logs);
              if (error) throw error;
            }
        }

        alert(`${massActionType === 'inspeksjon' ? 'Inspeksjoner' : 'Logger'} registrert på ${selectedHives.length} kuber!`);
        setIsMassActionModalOpen(false);
        setMassActionType(null);
        setSelectedHives([]);
        setIsSelectionMode(false);
        // Reset forms
        setMassInspectionData({
            queen_seen: false,
            eggs_seen: false,
            honey_stores: 'middels',
            temperament: 'rolig',
            notes: '',
            actions: [],
            other_action: ''
        });
        setMassLogData({
            action: 'BEHANDLING',
            details: ''
        });

    } catch (error: any) {
        alert('Feil ved masseregistrering: ' + error.message);
    } finally {
        setIsSubmittingMassAction(false);
    }
  };

  const getStatusColor = (hive: any) => {
    if (!hive) return 'bg-gray-100 text-gray-500 border-gray-200';
    const status = String(hive?.status || '').trim().toUpperCase();
    if (status === 'SOLGT') return 'bg-blue-100 text-blue-800 border-blue-200';
    if (status === 'DESTRUERT' || status === 'SYKDOM') return 'bg-red-100 text-red-800 border-red-200';
    if (status === 'DØD') return 'bg-red-100 text-red-800 border-red-200';
    if (status === 'SVAK') return 'bg-orange-100 text-orange-800 border-orange-200';
    if (status === 'AVSLUTTET') return 'bg-gray-100 text-gray-800 border-gray-200';
    
    if (hive?.active === false) return 'bg-gray-100 text-gray-500 border-gray-200';
    
    switch (hive?.status) {
      case 'DØD': return 'bg-red-100 text-red-800 border-red-200';
      case 'SVAK': return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'AKTIV': return 'bg-green-100 text-green-800 border-green-200';
      default: return 'bg-green-100 text-green-800 border-green-200'; // Default to active green
    }
  };

  const getStatusText = (hive: any) => {
    if (!hive) return '-';
    const status = String(hive?.status || '').trim().toUpperCase();
    if (status) return status;
    if (hive?.active === false) return 'INAKTIV';
    return 'AKTIV';
  };

  const massLogNeedsDetails = (() => {
    if (massActionType !== 'logg') return false;
    const me = String(currentUserId || '').trim();
    if (!me) return false;
    const ownerIdByHiveId = new Map<string, string>();
    for (const h of hives) {
      const hiveId = String(h?.id || '').trim();
      if (!hiveId) continue;
      const ownerId = String(h?.user_id || '').trim();
      if (ownerId) ownerIdByHiveId.set(hiveId, ownerId);
    }
    return selectedHives.some((id) => {
      const ownerId = ownerIdByHiveId.get(String(id)) || activeOwnerId || '';
      return ownerId && String(ownerId) !== me;
    });
  })();

  if (loading) return <div className="p-8 text-center">Laster bikuber...</div>;

  return (
    <div className="min-h-screen bg-gray-50 pb-24 print:bg-white print:pb-0">
      {/* PRINT: VARROA REPORT (all selected hives) */}
      {printLayout === 'varroa' && (
        <div className="hidden print:block p-8">
          <h1 className="text-2xl font-bold text-black mb-2">VARROA-RAPPORT</h1>
          <p className="text-sm text-gray-600 mb-6">Alle kuber</p>

          {((printData as any)?.varroa || []).length === 0 ? (
            <p className="text-gray-500 italic">Ingen varroa-tellinger registrert for valgte kuber.</p>
          ) : (
            <>
              <table className="w-full text-sm text-left mb-6">
                <thead>
                  <tr className="border-b-2 border-black">
                    <th className="py-2">Kube</th>
                    <th className="py-2">Bigård</th>
                    <th className="py-2">Dato</th>
                    <th className="py-2">Midd</th>
                    <th className="py-2">Risiko</th>
                    <th className="py-2">Bistyrke</th>
                    <th className="py-2">Eksponering</th>
                  </tr>
                </thead>
                <tbody>
                  {((printData as any)?.varroa || []).map((obs: any) => {
                    const miteCount = Number(obs?.mite_count ?? 0);
                    const risk = computeRisk(miteCount, obs?.brood_frames ?? null, obs?.exposure_duration_h ?? null);
                    const obsHive = ((printData as any)?.hives || []).find((h: any) => h.id === obs.hive_id);
                    const expH = Number(obs?.exposure_duration_h ?? 0);
                    return (
                      <tr key={obs.id} className="border-b border-gray-300">
                        <td className="py-2 align-top">{obsHive?.hive_number || obsHive?.name || '-'}</td>
                        <td className="py-2 align-top">{obsHive?.apiaries?.name || '-'}</td>
                        <td className="py-2 align-top">{obs?.observed_at ? new Date(obs.observed_at).toLocaleDateString() : '-'}</td>
                        <td className="py-2 align-top font-bold">{miteCount}</td>
                        <td className="py-2 align-top">{risk.label}</td>
                        <td className="py-2 align-top">{obs?.brood_frames != null ? `${obs.brood_frames} rammer` : '-'}</td>
                        <td className="py-2 align-top">{expH > 0 ? `${expH.toFixed(1)}t` : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="text-sm text-gray-700 space-y-1">
                <div><strong>Totalt antall tellinger:</strong> {((printData as any)?.varroa || []).length}</div>
                <div><strong>Totalt antall midd:</strong> {((printData as any)?.varroa || []).reduce((s: number, o: any) => s + Number(o?.mite_count ?? 0), 0)}</div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Print Content (Hidden on Screen) */}
      {printLayout && (
        <div className="hidden print:block p-8">
          <div className="mb-8">
            <h1 className="text-2xl font-bold mb-2">Bikubeoversikt</h1>
            <p className="text-sm text-gray-500">Utskriftsdato: {new Date().toLocaleDateString()}</p>
          </div>

          {printLayout === 'list' ? (
             // LIST VIEW (Table)
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b-2 border-black">
                  <th className="py-2 font-bold w-12">Bilde</th>
                  <th className="py-2 font-bold w-16">Kube #</th>
                  <th className="py-2 font-bold w-32">Navn/Lokasjon</th>
                  <th className="py-2 font-bold w-16">Status</th>
                  <th className="py-2 font-bold w-64">Siste Inspeksjon</th>
                  <th className="py-2 font-bold">Siste Logg</th>
                </tr>
              </thead>
              <tbody>
                {filteredHives
                  .filter(h => selectedHives.length === 0 || selectedHives.includes(h.id))
                  .map(hive => {
                    const lastInsp = printData[hive.id]?.inspections?.[0];
                    const lastLog = printData[hive.id]?.logs?.[0];
                    return (
                      <tr key={hive.id} className="border-b border-gray-300 break-inside-avoid">
                        <td className="py-2 align-top">
                            {lastInsp?.image_url && (
                                <img src={lastInsp.image_url} alt="" className="w-8 h-8 object-cover rounded border border-gray-300" />
                            )}
                        </td>
                        <td className="py-2 align-top font-mono font-bold">{hive.hive_number}</td>
                        <td className="py-2 align-top">
                            <div className="font-bold">{hive.name}</div>
                            <div className="text-gray-600">{hive.apiaries?.name}</div>
                            <div className="text-gray-500 uppercase text-[10px]">{hive.type || 'PRODUKSJON'}</div>
                        </td>
                        <td className="py-2 align-top">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${getStatusColor(hive)}`}>
                                {getStatusText(hive)}
                            </span>
                        </td>
                        <td className="py-2 align-top">
                            {lastInsp ? (
                                <div>
                                    <div className="font-bold">{new Date(lastInsp.inspection_date).toLocaleDateString()}</div>
                                    <div className="flex gap-1 flex-wrap mt-0.5">
                                        {lastInsp.queen_seen && <span className="text-[10px] bg-green-50 text-green-700 px-1 rounded">Dronning</span>}
                                        {lastInsp.eggs_seen && <span className="text-[10px] bg-green-50 text-green-700 px-1 rounded">Egg</span>}
                                    </div>
                                    {lastInsp.notes && <div className="text-gray-600 italic mt-1 line-clamp-3">{stripImageUrlsFromNotes(lastInsp.notes)}</div>}
                                </div>
                            ) : '-'}
                        </td>
                        <td className="py-2 align-top">
                            {lastLog ? (
                                <div>
                                    <div className="font-bold">{new Date(lastLog.created_at).toLocaleDateString()}</div>
                                    <div className="text-[10px] uppercase font-bold text-gray-500">{lastLog.action}</div>
                                    <div className="text-gray-600 line-clamp-2">{lastLog.details}</div>
                                </div>
                            ) : '-'}
                        </td>
                      </tr>
                    );
                })}
              </tbody>
            </table>
          ) : printLayout === 'qr' ? (
            // QR CODE VIEW - Optimized for 4 per row (approx 20-24 per page)
            <div className="grid grid-cols-4 gap-2 print:gap-2 p-4 print:p-0">
              {filteredHives
                .filter(h => selectedHives.length === 0 || selectedHives.includes(h.id))
                .map(hive => (
                  <div key={hive.id} className="border border-black p-2 rounded-lg flex flex-col items-center justify-center text-center break-inside-avoid h-[160px]">
                    <h2 className="text-sm font-bold mb-0.5 leading-tight">{hive.hive_number}</h2>
                    <p className="text-[10px] text-gray-600 mb-1 truncate max-w-full px-1">{hive.name}</p>
                    
                    <QRCodeSVG 
                      value={`${window.location.origin}/hives/${hive.id}`}
                      size={80}
                      level="H"
                      includeMargin={true}
                    />
                    
                    <p className="text-[8px] text-gray-500 mt-1 truncate max-w-full">{hive.apiaries?.name}</p>
                  </div>
                ))}
            </div>
          ) : (
            // CARD VIEW (Grouped by Apiary)
            <div className="space-y-8">
                {Object.entries(
                    filteredHives
                        .filter(h => selectedHives.length === 0 || selectedHives.includes(h.id))
                        .reduce((acc, hive) => {
                            const apiaryName = hive.apiaries?.name || 'Ingen Bigård';
                            if (!acc[apiaryName]) acc[apiaryName] = [];
                            acc[apiaryName].push(hive);
                            return acc;
                        }, {} as {[key: string]: any[]})
                ).map(([apiaryName, hives]) => {
                    const apiaryHives = hives as any[];
                    const activeHives = apiaryHives.filter(h => h.active !== false).length;
                    const inactiveHives = apiaryHives.length - activeHives;

                    return (
                        <div key={apiaryName} className="mb-12">
                            {/* Apiary Header / Summary */}
                            <div className="border-b-4 border-black pb-4 mb-8 break-before-page">
                                <h2 className="text-4xl font-bold uppercase">{apiaryName}</h2>
                                <div className="flex gap-8 mt-2 text-xl">
                                    <div><strong>Antall kuber:</strong> {apiaryHives.length}</div>
                                    <div><strong>Aktive:</strong> {activeHives}</div>
                                    <div><strong>Inaktive:</strong> {inactiveHives}</div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-8">
                                {apiaryHives.map(hive => {
                                    const hiveInspections = printData[hive.id]?.inspections || [];
                                    const hiveLogs = printData[hive.id]?.logs || [];
                                    const lastInsp = hiveInspections[0];

                                    return (
                                        <div key={hive.id} className="break-inside-avoid border-2 border-black rounded-xl p-6 page-break-auto relative overflow-hidden">
                                            <div className="flex justify-between items-start mb-4 border-b-2 border-black pb-4">
                                                <div>
                                                    <h2 className="text-3xl font-bold mb-1">{hive.hive_number}</h2>
                                                    <p className="text-xl">{hive.name}</p>
                                                </div>
                                                <div className="text-right">
                                                    <div className="text-lg font-bold uppercase">{hive.type || 'PRODUKSJON'}</div>
                                                    <div className="text-gray-600">{hive.apiaries?.name}</div>
                                                </div>
                                            </div>
                                            
                                            <div className="flex gap-6">
                                                <div className="flex-1">
                                                    <div className="grid grid-cols-2 gap-4 mb-4">
                                                        <div>
                                                            <h3 className="font-bold border-b border-gray-400 mb-1 text-sm">STATUS</h3>
                                                            <div className="text-base">
                                                                {getStatusText(hive)} 
                                                                <span className="text-xs text-gray-500 ml-2">({hive.active === false ? 'Inaktiv' : 'Aktiv'})</span>
                                                            </div>
                                                        </div>
                                                        
                                                        <div>
                                                            <h3 className="font-bold border-b border-gray-400 mb-1 text-sm">SISTE INSPEKSJON</h3>
                                                            <div className="text-base">{hive.last_inspection_date || 'Aldri'}</div>
                                                        </div>
                                                    </div>

                                                    {/* Inspection History Table */}
                                    {printOptions.includeHistory && (
                                        <div className="mb-4">
                                            <h3 className="font-bold border-b border-black mb-1 text-sm">INSPEKSJONSHISTORIKK</h3>
                                            {hiveInspections.length > 0 ? (
                                                <table className="w-full text-xs text-left">
                                                    <thead>
                                                        <tr className="border-b border-gray-400">
                                                            <th className="py-1 w-20">Dato</th>
                                                            <th className="py-1 w-20">Status</th>
                                                            <th className="py-1">Notater</th>
                                                            <th className="py-1 w-24">Detaljer</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {hiveInspections
                                                            .filter((insp: any) => {
                                                                if (printOptions.inspectionLimit === 'all') return true;
                                                                if (printOptions.inspectionLimit === 'dateRange') {
                                                                     // If no dates selected, show all
                                                                     if (!printOptions.dateRange.start && !printOptions.dateRange.end) return true;
                                                                     
                                                                     const date = new Date(insp.inspection_date);
                                                                     const start = printOptions.dateRange.start ? new Date(printOptions.dateRange.start) : new Date(0);
                                                                     // Set end date to end of day
                                                                     const end = printOptions.dateRange.end ? new Date(printOptions.dateRange.end) : new Date(8640000000000000);
                                                                     if (printOptions.dateRange.end) end.setHours(23, 59, 59, 999);
                                                                     
                                                                     return date >= start && date <= end;
                                                                }
                                                                return true; // For last5, we slice next
                                                            })
                                                            .slice(0, printOptions.inspectionLimit === 'last5' ? 5 : undefined)
                                                            .map((insp: any) => (
                                                            <tr key={insp.id} className="border-b border-gray-200">
                                                                <td className="py-1 align-top">{new Date(insp.inspection_date).toLocaleDateString()}</td>
                                                                <td className="py-1 align-top">{insp.status}</td>
                                                                <td className="py-1 align-top italic text-gray-600 line-clamp-1">{stripImageUrlsFromNotes(String(insp.notes || '').replace(/\[\[LEK_UTFORT_AV:[^\]]+\]\](?:\r?\n)?/, '')) || '-'}</td>
                                                                <td className="py-1 align-top text-[10px]">
                                                                    {insp.queen_seen && <span className="mr-1">👑</span>}
                                                                    {insp.eggs_seen && <span className="mr-1">🥚</span>}
                                                                    {insp.honey_stores && <span className="mr-1">🍯 {insp.honey_stores}</span>}
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                                </table>
                                                            ) : (
                                                                <p className="text-gray-500 italic text-xs">Ingen inspeksjoner.</p>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Logs */}
                                                    {printOptions.includeLogs && (
                                                        <div className="mb-4">
                                                            <h3 className="font-bold border-b border-black mb-1 text-sm">LOGG</h3>
                                                            {hiveLogs.length > 0 ? (
                                                                <ul className="text-xs space-y-1">
                                                                    {hiveLogs.slice(0, 3).map((log: any) => (
                                                                        <li key={log.id} className="flex gap-2">
                                                                            <span className="font-mono text-gray-500 w-20 flex-shrink-0">
                                                                                {new Date(log.created_at).toLocaleDateString()}
                                                                            </span>
                                                                            <span className="font-bold uppercase w-16 flex-shrink-0 mt-0.5">{log.action}</span>
                                                                            <span className="text-gray-700 line-clamp-1">{log.details}</span>
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            ) : (
                                                                <p className="text-gray-500 italic text-xs">Ingen loggføringer.</p>
                                                            )}
                                                        </div>
                                                    )}
                                                    
                                                    {/* Manual Notes Area */}
                                                    {printOptions.includeNotes && (
                                                        <div className="mt-2 border-t border-black pt-2 break-inside-avoid">
                                                            <h3 className="font-bold mb-1 text-xs">NOTATER:</h3>
                                                            <div className="min-h-[4rem] p-2 border border-gray-300 rounded bg-gray-50 text-sm whitespace-pre-wrap">
                                                                {stripImageUrlsFromNotes(lastInsp?.notes || '') || ''}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>

                                                {/* Image Column */}
                                                {printOptions.includeImages && lastInsp?.image_url && (
                                                    <div className="w-1/3 flex flex-col gap-2">
                                                        <div className="font-bold border-b border-gray-400 mb-1 text-sm">SISTE BILDE</div>
                                                        <div className="rounded-lg border border-gray-300 overflow-hidden bg-gray-100">
                                                            <img 
                                                                src={lastInsp.image_url} 
                                                                alt="Siste inspeksjon" 
                                                                className="w-full h-48 object-cover"
                                                            />
                                                        </div>
                                                        <div className="text-xs text-gray-500 italic text-center">
                                                            {new Date(lastInsp.inspection_date).toLocaleDateString()}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
          )}
        </div>
      )}

      {/* Screen Header */}
      <div className="bg-white border-b border-gray-200 px-4 py-4 print:hidden">
        <div className="flex justify-between items-center mb-4">
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-gray-900">Alle Bikuber</h1>
              {accounts.length > 1 ? (
                <div className="mt-2 flex items-center gap-2">
                  <span className="text-xs font-bold text-gray-500 uppercase">Konto</span>
                  <select
                    value={activeOwnerId || currentUserId || ''}
                    onChange={(e) => {
                      const next = e.target.value;
                      setActiveOwnerId(next);
                      setIsSelectionMode(false);
                      setSelectedHives([]);
                      setLoading(true);
                      fetchHives(next);
                    }}
                    className="text-sm border border-gray-300 rounded-lg px-3 py-2 bg-white max-w-[260px]"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="text-xs text-gray-500 mt-1">
                  Konto: {profile?.full_name ? String(profile.full_name) : 'Min konto'}
                </div>
              )}
            </div>
        </div>
        
        {/* Search Bar */}
        <div className="relative mb-4">
          <input
            type="text"
            placeholder="Søk på nummer, lokasjon, status..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 bg-gray-100 border-none rounded-xl text-gray-900 placeholder-gray-500 focus:ring-2 focus:ring-honey-500 outline-none transition-all"
          />
          <Search className="absolute left-3 top-3.5 w-5 h-5 text-gray-400" />
        </div>

        {/* Action Menu */}
        <div className="flex gap-2 overflow-x-auto pb-2 no-scrollbar">
            {isSelectionMode ? (
                <>
                    <button 
                        onClick={() => {
                            if (selectedHives.length === filteredHives.length) {
                                setSelectedHives([]);
                            } else {
                                setSelectedHives(filteredHives.map(h => h.id));
                            }
                        }}
                        className="bg-gray-200 text-gray-800 px-3 py-1.5 rounded-lg text-sm font-medium hover:bg-gray-300 transition-colors whitespace-nowrap"
                    >
                        {selectedHives.length === filteredHives.length ? 'Velg ingen' : 'Velg alle'}
                    </button>
                    <button 
                        onClick={() => {
                            handlePrint('list');
                        }}
                        className="bg-gray-900 text-white px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap"
                    >
                        Liste
                    </button>
                    <button 
                        onClick={() => {
                            handlePrint('cards');
                        }}
                        className="bg-gray-900 text-white px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap"
                    >
                        Kort
                    </button>
                    <button 
                            onClick={() => {
                                handlePrint('qr');
                            }}
                            className="bg-gray-900 text-white px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap"
                        >
                            QR-Koder
                        </button>
                        <button 
                            onClick={() => setIsMassActionModalOpen(true)}
                            className="bg-honey-500 hover:bg-honey-600 text-white px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap"
                        >
                            Registrer Hendelse
                        </button>
                        <button 
                            onClick={() => {
                                setIsSelectionMode(false);
                                setSelectedHives([]);
                            }}
                        className="text-gray-500 px-3 py-1.5 whitespace-nowrap"
                    >
                        Avbryt
                    </button>
                </>
            ) : (
                profile?.role !== 'tenant' && (
                <button 
                    onClick={() => setIsSelectionMode(true)}
                    className="bg-honey-100 text-honey-700 px-3 py-1.5 rounded-lg text-sm font-medium flex items-center gap-1 w-full justify-center"
                >
                    <Printer className="w-4 h-4" />
                    Velg / Skriv ut
                </button>
                )
            )}
        </div>
      </div>

      <main className="p-4 space-y-4 print:hidden">
        <div className="flex justify-between items-center text-sm text-gray-500 px-1">
          <span>
            {isSelectionMode 
                ? `${selectedHives.length} valgt av ${filteredHives.length}`
                : `${filteredHives.length} bikuber funnet`
            }
          </span>
          {!isSelectionMode && (
            <button className="flex items-center gap-1 text-honey-600 font-medium">
                <Filter className="w-4 h-4" />
                Filtrer
            </button>
          )}
        </div>

        {filteredHives.length === 0 ? (
          <div className="text-center py-12 text-gray-500">
            <Box className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>Ingen bikuber funnet som matcher søket.</p>
          </div>
        ) : (
          filteredHives.map((hive) => (
            <div key={hive.id} className="relative group">
                {isSelectionMode && (
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 z-20">
                        <input 
                            type="checkbox" 
                            checked={selectedHives.includes(hive.id)}
                            onChange={() => toggleSelection(hive.id)}
                            className="w-6 h-6 rounded border-gray-300 text-honey-600 focus:ring-honey-500"
                        />
                    </div>
                )}
                
                <Link
                  href={isSelectionMode ? '#' : `/hives/${hive.id}`}
                  onClick={(e) => {
                    if (isSelectionMode) {
                      e.preventDefault();
                      return;
                    }
                  }}
                >
                <div 
                    onClick={() => isSelectionMode && toggleSelection(hive.id)}
                    className={`bg-white p-4 rounded-xl border border-gray-200 shadow-sm transition-all cursor-pointer ${
                        isSelectionMode ? 'pl-14' : ''
                    } ${
                        selectedHives.includes(hive.id) ? 'border-honey-500 ring-1 ring-honey-500' : 'hover:border-honey-500'
                    }`}
                >
                    <div className="flex justify-between items-start mb-2 gap-2">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center font-bold font-mono text-lg shrink-0 ${
                            hive.active === false ? 'bg-gray-100 text-gray-400' : 'bg-honey-50 text-honey-600'
                        }`}>
                        {hive.hive_number}
                        </div>
                        <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                            <h3 className={`font-bold transition-colors truncate ${
                                hive.active === false ? 'text-gray-500' : 'text-gray-900 group-hover:text-honey-600'
                            }`}>
                                {hive.name || `Kube ${hive.hive_number}`}
                            </h3>
                            {/* Type Indicator */}
                            {hive.type === 'AVLEGGER' && (
                                <span className="text-[10px] bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide shrink-0">
                                    Avlegger
                                </span>
                            )}
                             {hive.type === 'PRODUKSJON' && (
                                <span className="text-[10px] bg-purple-50 text-purple-600 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide shrink-0">
                                    PROD
                                </span>
                            )}
                            {hive.two_queen_drift && (
                                <span className="text-[10px] bg-honey-50 text-honey-800 px-1.5 py-0.5 rounded font-bold uppercase tracking-wide shrink-0 border border-honey-100">
                                    Todronning
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1 text-xs text-gray-500 min-w-0">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="truncate">{hive.apiaries?.name || 'Ingen lokasjon'}</span>
                        </div>
                        {hive.two_queen_drift && queenSideSupported !== false && (
                          <div className="mt-1 text-[11px] text-gray-600">
                            <span className="font-bold">D-1:</span> {twoQueenSideStatusByHiveId[String(hive.id)]?.[1] || '-'} /{' '}
                            <span className="font-bold">D-2:</span> {twoQueenSideStatusByHiveId[String(hive.id)]?.[2] || '-'}
                          </div>
                        )}
                        </div>
                    </div>
                    
                    {/* Status Badge */}
                    <div className={`px-2 py-1 rounded text-xs font-medium border ${getStatusColor(hive)}`}>
                        {getStatusText(hive)}
                    </div>
                    </div>
                    
                    <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-50 text-sm text-gray-500">
                    <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        <span>Sist inspisert: {hive.last_inspection_date || 'Aldri'}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity text-honey-500" />
                    </div>
                </div>
                </Link>
            </div>
          ))
        )}
      </main>
      {/* Print Options Modal */}
      {isPrintOptionsOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 print:hidden">
            <div className="bg-white rounded-xl p-6 w-full max-w-sm">
                <h3 className="text-xl font-bold mb-4">Utskriftsvalg</h3>
                <div className="space-y-3 mb-6">
                    <label className="flex items-center gap-3 p-3 border rounded-lg hover:bg-gray-50 cursor-pointer">
                        <input 
                            type="checkbox"
                            checked={printOptions.includeVarroa}
                            onChange={e => setPrintOptions({...printOptions, includeVarroa: e.target.checked})}
                            className="w-5 h-5 text-honey-600 rounded"
                        />
                        <div className="flex-1">
                            <div className="font-bold">Varroa-rapport</div>
                            <div className="text-xs text-gray-500">Alle varroa-tellinger for valgte kuber</div>
                        </div>
                    </label>

                    <div className="border rounded-lg overflow-hidden">
                        <label className="flex items-center gap-3 p-3 hover:bg-gray-50 cursor-pointer">
                            <input 
                                type="checkbox"
                                checked={printOptions.includeHistory}
                                onChange={e => setPrintOptions({...printOptions, includeHistory: e.target.checked})}
                                className="w-5 h-5 text-honey-600 rounded"
                            />
                            <div className="flex-1">
                                <div className="font-bold">Inspeksjonshistorikk</div>
                            </div>
                        </label>
                        
                        {printOptions.includeHistory && (
                            <div className="p-3 bg-gray-50 border-t space-y-2">
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="inspectionLimit"
                                        value="last5"
                                        checked={printOptions.inspectionLimit === 'last5'}
                                        onChange={() => setPrintOptions({...printOptions, inspectionLimit: 'last5'})}
                                        className="text-honey-600 focus:ring-honey-500"
                                    />
                                    <span className="text-sm">Siste 5 inspeksjoner</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="inspectionLimit"
                                        value="all"
                                        checked={printOptions.inspectionLimit === 'all'}
                                        onChange={() => setPrintOptions({...printOptions, inspectionLimit: 'all'})}
                                        className="text-honey-600 focus:ring-honey-500"
                                    />
                                    <span className="text-sm">Alle inspeksjoner</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input 
                                        type="radio" 
                                        name="inspectionLimit"
                                        value="dateRange"
                                        checked={printOptions.inspectionLimit === 'dateRange'}
                                        onChange={() => setPrintOptions({...printOptions, inspectionLimit: 'dateRange'})}
                                        className="text-honey-600 focus:ring-honey-500"
                                    />
                                    <span className="text-sm">Velg periode</span>
                                </label>

                                {printOptions.inspectionLimit === 'dateRange' && (
                                    <div className="flex gap-2 mt-2">
                                        <input 
                                            type="date" 
                                            value={printOptions.dateRange.start}
                                            onChange={e => setPrintOptions({...printOptions, dateRange: {...printOptions.dateRange, start: e.target.value}})}
                                            className="w-full p-1 text-sm border rounded"
                                        />
                                        <span className="self-center">-</span>
                                        <input 
                                            type="date" 
                                            value={printOptions.dateRange.end}
                                            onChange={e => setPrintOptions({...printOptions, dateRange: {...printOptions.dateRange, end: e.target.value}})}
                                            className="w-full p-1 text-sm border rounded"
                                        />
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <label className="flex items-center gap-3 p-3 border rounded-lg hover:bg-gray-50 cursor-pointer">
                        <input 
                            type="checkbox"
                            checked={printOptions.includeLogs}
                            onChange={e => setPrintOptions({...printOptions, includeLogs: e.target.checked})}
                            className="w-5 h-5 text-honey-600 rounded"
                        />
                        <div className="flex-1">
                            <div className="font-bold">Logg</div>
                            <div className="text-xs text-gray-500">Siste 3 hendelser</div>
                        </div>
                    </label>

                    <label className="flex items-center gap-3 p-3 border rounded-lg hover:bg-gray-50 cursor-pointer">
                        <input 
                            type="checkbox"
                            checked={printOptions.includeImages}
                            onChange={e => setPrintOptions({...printOptions, includeImages: e.target.checked})}
                            className="w-5 h-5 text-honey-600 rounded"
                        />
                        <div className="flex-1">
                            <div className="font-bold">Bilder</div>
                            <div className="text-xs text-gray-500">Bilde fra siste inspeksjon</div>
                        </div>
                    </label>

                    <label className="flex items-center gap-3 p-3 border rounded-lg hover:bg-gray-50 cursor-pointer">
                        <input 
                            type="checkbox"
                            checked={printOptions.includeNotes}
                            onChange={e => setPrintOptions({...printOptions, includeNotes: e.target.checked})}
                            className="w-5 h-5 text-honey-600 rounded"
                        />
                        <div className="flex-1">
                            <div className="font-bold">Notatfelt</div>
                            <div className="text-xs text-gray-500">Tomt felt for manuelle notater</div>
                        </div>
                    </label>
                </div>

                <div className="flex gap-2">
                    <button
                        onClick={() => setIsPrintOptionsOpen(false)}
                        className="py-2 px-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg text-sm"
                    >
                        Avbryt
                    </button>
                    <button
                        onClick={() => {
                            setIsPrintOptionsOpen(false);
                            const targetLayout = printOptions.includeVarroa ? 'varroa' : 'cards';
                            handlePrint(targetLayout, 'print', true);
                        }}
                        className="flex-1 py-2 bg-gray-700 hover:bg-gray-800 text-white font-bold rounded-lg flex items-center justify-center gap-2 text-sm"
                    >
                        <Printer className="w-4 h-4" />
                        Skriv ut
                    </button>
                    <button
                        onClick={() => {
                            setIsPrintOptionsOpen(false);
                            const targetLayout = printOptions.includeVarroa ? 'varroa' : 'cards';
                            handlePrint(targetLayout, 'pdf', true);
                        }}
                        className="flex-1 py-2 bg-honey-500 hover:bg-honey-600 text-white font-bold rounded-lg flex items-center justify-center gap-2 text-sm"
                    >
                        <Download className="w-4 h-4" />
                        Last ned PDF
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* Mass Action Modal */}
      {isMassActionModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <h3 className="text-xl font-bold mb-4">Massehandling ({selectedHives.length} kuber)</h3>
            
            {!massActionType ? (
                <div className="space-y-3">
                    <p className="text-gray-600 mb-4">Hva vil du registrere for disse kubene?</p>
                    <button
                        onClick={() => setMassActionType('inspeksjon')}
                        className="w-full p-4 rounded-lg border border-gray-200 hover:border-honey-500 hover:bg-honey-50 flex items-center gap-3 transition-colors text-left"
                    >
                        <Calendar className="w-6 h-6 text-honey-500" />
                        <div>
                            <div className="font-bold text-gray-900">Inspeksjon</div>
                            <div className="text-sm text-gray-500">Registrer samme inspeksjon på alle</div>
                        </div>
                    </button>
                    <button
                        onClick={() => setMassActionType('logg')}
                        className="w-full p-4 rounded-lg border border-gray-200 hover:border-blue-500 hover:bg-blue-50 flex items-center gap-3 transition-colors text-left"
                    >
                        <Box className="w-6 h-6 text-blue-500" />
                        <div>
                            <div className="font-bold text-gray-900">Logghendelse</div>
                            <div className="text-sm text-gray-500">F.eks. fôring eller behandling</div>
                        </div>
                    </button>
                </div>
            ) : massActionType === 'inspeksjon' ? (
                <div className="space-y-4">
                    <div className="flex gap-2 flex-wrap">
                         <label className="flex items-center gap-2 border p-2 rounded cursor-pointer hover:bg-gray-50">
                            <input 
                                type="checkbox" 
                                checked={massInspectionData.queen_seen}
                                onChange={e => setMassInspectionData({...massInspectionData, queen_seen: e.target.checked})}
                                className="w-4 h-4 text-honey-600"
                            />
                            <span>Dronning sett</span>
                        </label>
                        <label className="flex items-center gap-2 border p-2 rounded cursor-pointer hover:bg-gray-50">
                            <input 
                                type="checkbox" 
                                checked={massInspectionData.eggs_seen}
                                onChange={e => setMassInspectionData({...massInspectionData, eggs_seen: e.target.checked})}
                                className="w-4 h-4 text-honey-600"
                            />
                            <span>Egg sett</span>
                        </label>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">Felles handlinger</label>
                      <div className="flex gap-2 flex-wrap">
                        {['Medisinering', 'Varroabehandling'].map((a) => (
                          <label key={a} className="flex items-center gap-2 border p-2 rounded cursor-pointer hover:bg-gray-50">
                            <input
                              type="checkbox"
                              checked={(massInspectionData.actions || []).includes(a)}
                              onChange={(e) => {
                                const next = new Set(massInspectionData.actions || []);
                                if (e.target.checked) next.add(a);
                                else next.delete(a);
                                setMassInspectionData({ ...massInspectionData, actions: Array.from(next) });
                              }}
                              className="w-4 h-4 text-honey-600"
                            />
                            <span>{a}</span>
                          </label>
                        ))}
                      </div>
                      <input
                        value={massInspectionData.other_action}
                        onChange={(e) => setMassInspectionData({ ...massInspectionData, other_action: e.target.value })}
                        className="w-full p-2 border rounded-lg mt-2"
                        placeholder="Andre viktige handlinger (valgfritt)"
                      />
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Fôrstatus</label>
                        <select 
                            value={massInspectionData.honey_stores}
                            onChange={e => setMassInspectionData({...massInspectionData, honey_stores: e.target.value})}
                            className="w-full p-2 border rounded-lg"
                        >
                            <option value="lite">Lite</option>
                            <option value="middels">Middels</option>
                            <option value="mye">Mye</option>
                        </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-1">Temperament</label>
                      <select
                        value={massInspectionData.temperament}
                        onChange={e => setMassInspectionData({ ...massInspectionData, temperament: e.target.value })}
                        className="w-full p-2 border rounded-lg"
                      >
                        <option value="rolig">Rolig</option>
                        <option value="urolig">Urolig</option>
                        <option value="aggressiv">Aggressiv</option>
                      </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Notater (gjelder alle)</label>
                        <textarea
                            value={massInspectionData.notes}
                            onChange={e => setMassInspectionData({...massInspectionData, notes: e.target.value})}
                            className="w-full p-2 border rounded-lg h-24"
                            placeholder="Skriv notat..."
                        />
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                     <div>
                        <label className="block text-sm font-medium mb-1">Handling</label>
                        <select 
                            value={massLogData.action}
                            onChange={e => setMassLogData({...massLogData, action: e.target.value})}
                            className="w-full p-2 border rounded-lg"
                        >
                            <option value="BEHANDLING">Behandling (f.eks. Varroa)</option>
                            <option value="FÔRING">Fôring</option>
                            <option value="ANNET">Annet</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium mb-1">Detaljer</label>
                        <textarea
                            value={massLogData.details}
                            onChange={e => setMassLogData({...massLogData, details: e.target.value})}
                            className="w-full p-2 border rounded-lg h-24"
                            placeholder="Beskriv hva som ble gjort..."
                        />
                    </div>
                </div>
            )}

            <div className="flex gap-3 mt-6">
                <button
                    onClick={() => {
                        if (massActionType) setMassActionType(null);
                        else setIsMassActionModalOpen(false);
                    }}
                    className="flex-1 py-3 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-lg"
                >
                    {massActionType ? 'Tilbake' : 'Avbryt'}
                </button>
                {massActionType && (
                    <button
                        onClick={handleMassActionSubmit}
                        disabled={isSubmittingMassAction || (massActionType === 'logg' && massLogNeedsDetails && !String(massLogData.details || '').trim())}
                        className="flex-1 py-3 px-4 bg-honey-500 hover:bg-honey-600 text-white font-bold rounded-lg disabled:opacity-50"
                    >
                        {isSubmittingMassAction ? 'Lagrer...' : 'Bekreft'}
                    </button>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
