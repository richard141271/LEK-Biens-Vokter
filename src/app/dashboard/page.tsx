'use client';

import { createClient, getUserWithSessionFallback, withTimeout } from '@/utils/supabase/client';
import { useEffect, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ShieldCheck, User, LogOut, Activity, Database, ExternalLink, Settings, Plus, X, ChevronDown, Camera, ShieldAlert, Mail, Building, HeartHandshake, Calendar, GraduationCap, Download, MessageSquare } from 'lucide-react';
import dynamic from 'next/dynamic';
import WeatherWidget from '@/components/WeatherWidget';
import BeekeeperAlertsPoller from './components/BeekeeperAlertsPoller';
import { TOOLBOX_TOOLS, getDefaultToolEnabled } from '@/lib/toolbox';
import { isPilotFeatureEnabled } from '@/lib/pilot';

const SicknessRegistrationModal = dynamic(() => import('@/components/SicknessRegistrationModal'), { ssr: false });
const InspectionModal = dynamic(() => import('@/components/InspectionModal'), { ssr: false });



export default function DashboardPage() {
  const ACTIVE_OWNER_KEY = 'lek_active_owner_id';
  const [profile, setProfile] = useState<any>(null);
  const [isFranchiseOwner, setIsFranchiseOwner] = useState(false);
  const [honeyStatus, setHoneyStatus] = useState('Ikke klar');
  const [loading, setLoading] = useState(true);
  const [loadingStage, setLoadingStage] = useState('Sjekker innlogging...');
  const [loadingError, setLoadingError] = useState<string | null>(null);
  const [isServiceWorkerControlling, setIsServiceWorkerControlling] = useState<boolean | null>(null);
  const [offlineReady, setOfflineReady] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [toolStateById, setToolStateById] = useState<Record<string, boolean>>({});
  const [stats, setStats] = useState({
    apiaries: 0,
    hives: 0,
    activeHives: 0
  });
  const [recentLogs, setRecentLogs] = useState<any[]>([]);
  const [apiaryTaskCards, setApiaryTaskCards] = useState<
    Array<{ apiaryId: string; apiaryName: string; openCount: number; nextTaskTitle: string }>
  >([]);
  
  // Create Hive State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createCount, setCreateCount] = useState(1);
  const [isCreating, setIsCreating] = useState(false);
  const [accounts, setAccounts] = useState<{ id: string; label: string }[]>([]);
  const [createOwnerId, setCreateOwnerId] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [selectedApiaryId, setSelectedApiaryId] = useState('');
  const [availableApiaries, setAvailableApiaries] = useState<any[]>([]);
  const createCountRepeatTimeoutRef = useRef<number | null>(null);
  const createCountRepeatIntervalRef = useRef<number | null>(null);

  // Wizard State
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardApiaryName, setWizardApiaryName] = useState('');

  const [nearbyAlerts, setNearbyAlerts] = useState<any[]>([]); // New State for Alerts

  // Sickness Modal
  const [isSicknessModalOpen, setIsSicknessModalOpen] = useState(false);

  // Inspection Modal
  const [isInspectionModalOpen, setIsInspectionModalOpen] = useState(false);
  
  // Rental & Mission State
  const [latestHiveLog, setLatestHiveLog] = useState<any>(null); // New State for Tenant Log
  const [pendingMissionsCount, setPendingMissionsCount] = useState(0);
  const [meetingDate, setMeetingDate] = useState<string | null>(null);

  // Data State
  const [allHives, setAllHives] = useState<any[]>([]);

  const supabase = createClient();
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDemoParam = searchParams?.get('demo') === '1';
  const [isDemoActive, setIsDemoActive] = useState(isDemoParam);

  const isToolEnabled = (toolId: string) => {
    if (Object.prototype.hasOwnProperty.call(toolStateById, toolId)) {
      return Boolean(toolStateById[toolId]);
    }
    return getDefaultToolEnabled(toolId);
  };

  useEffect(() => {
    if (!currentUserId) return;

    let cancelled = false;
    const loadToolState = async () => {
      try {
        const { data, error } = await supabase
          .from('user_tools')
          .select('tool_id, enabled')
          .eq('user_id', currentUserId);

        if (error) {
          const message = String(error.message || '').toLowerCase();
          if (message.includes('does not exist') && (message.includes('relation') || message.includes('user_tools'))) {
            return;
          }
          return;
        }

        const nextMap: Record<string, boolean> = {};
        (data || []).forEach((row: any) => {
          if (row?.tool_id) nextMap[String(row.tool_id)] = Boolean(row.enabled);
        });

        if (!cancelled) {
          setToolStateById(nextMap);
        }
      } catch {
      }
    };

    const refresh = () => {
      void loadToolState();
    };

    refresh();

    window.addEventListener('focus', refresh);
    window.addEventListener('toolbox-changed', refresh as EventListener);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('toolbox-changed', refresh as EventListener);
    };
  }, [currentUserId, supabase]);

  const pinnedExtraTools = TOOLBOX_TOOLS.filter((t) => {
    if (!isToolEnabled(t.id)) return false;
    if (!t.directHref) return false;
    // Live-verktøy som ikke vises som standard
    if (t.status === 'live' && !t.showOnDashboard) return true;
    // Pilot-verktøy med egen side (unntatt dem som allerede er hardkodet på Min Side)
    if (t.status === 'pilot' && t.directHref) {
      if (t.id === 'honey_exchange' || t.id === 'apiary_tasks') return false;
      // Sjekk pilottilgang hvis verktøyet er portebak en pilot-nøkkel
      if (t.pilotFeatureKey && !isPilotFeatureEnabled(profile, t.pilotFeatureKey)) return false;
      return true;
    }
    return false;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) {
      setIsServiceWorkerControlling(false);
      return;
    }

    const update = () => {
      setIsServiceWorkerControlling(!!navigator.serviceWorker.controller);
    };

    update();
    navigator.serviceWorker.addEventListener('controllerchange', update);
    navigator.serviceWorker.ready.then(update).catch(() => setIsServiceWorkerControlling(false));

    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', update);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('offline_data');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if ((parsed?.hives?.length || 0) > 0 || (parsed?.apiaries?.length || 0) > 0) setOfflineReady(true);
    } catch {}
  }, []);

  const handleOfflineDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    setDownloadProgress(0);

    try {
      if (!navigator.onLine) {
        alert('Slå på nett først, trykk «Last ned», og slå av nett etterpå.');
        return;
      }

      try {
        await navigator.serviceWorker?.register?.('/sw.js', { scope: '/' });
      } catch {}

      const existingRaw = localStorage.getItem('offline_data');
      let existing: any = {};
      if (existingRaw) {
        try {
          existing = JSON.parse(existingRaw);
        } catch {}
      }

      let demoSessionId: string | null = null;
      if (isDemoActive) {
        try {
          demoSessionId = localStorage.getItem('lek_demo_session_id');
        } catch {}
      }

      let apiaryQuery = supabase
        .from('apiaries')
        .select(
          `
          *,
          hives (*)
        `
        )
        .order('created_at', { ascending: false });

      if (isDemoActive && demoSessionId) {
        apiaryQuery = apiaryQuery.eq('demo_session_id', demoSessionId);
      }

      const { data: apiariesData } = await apiaryQuery;

      const apiaries = Array.isArray(apiariesData) ? apiariesData : [];
      const hives = apiaries.reduce((all: any[], apiary: any) => all.concat(apiary?.hives || []), []);
      const hiveIds = hives.map((h: any) => h?.id).filter(Boolean);

      const documentPaths: string[] = ['/dashboard', '/apiaries', '/hives', '/settings'];
      apiaries.forEach((a: any) => documentPaths.push(`/apiaries/${a.id}`));
      hiveIds.forEach((id: string) => documentPaths.push(`/hives/${id}`));
      [
        '/dashboard/smittevern/veileder',
        '/dashboard/smittevern/sykdommer/varroa',
        '/dashboard/smittevern/sykdommer/lukket-yngelrate',
        '/dashboard/smittevern/sykdommer/apen-yngelrate',
        '/dashboard/smittevern/sykdommer/kalkyngel',
        '/dashboard/smittevern/sykdommer/nosema',
        '/dashboard/smittevern/sykdommer/frisk-kube',
      ].forEach((p) => documentPaths.push(p));

      const assetUrls = [
        '/images/sykdommer/sykdommer.png',
        '/images/sykdommer/varroa.png',
        '/images/sykdommer/lukket_yngelrate.png',
        '/images/sykdommer/apen_yngelrate.png',
        '/images/sykdommer/kalkyngel.png',
        '/images/sykdommer/nosema.png',
        '/images/sykdommer/frisk_kube.jpg',
      ];

      const totalSteps = 3 + documentPaths.length + assetUrls.length;
      let completed = 0;
      const bump = () => {
        completed += 1;
        setDownloadProgress(Math.min(100, Math.round((completed / totalSteps) * 100)));
      };

      // Hent inspeksjoner og logger — men bare hvis det finnes kuber.
      // .in('hive_id', []) genererer ugyldig SQL (IN ()) og kaster feil,
      // noe som gjorde at hele offline-nedlastningen feilet for brukere
      // uten kuber.
      let inspectionsData: any[] = [];
      let logsData: any[] = [];
      if (hiveIds.length > 0) {
        const inspectionsRes = await supabase
          .from('inspections')
          .select('*')
          .in('hive_id', hiveIds)
          .order('inspection_date', { ascending: false });
        inspectionsData = inspectionsRes.data || [];
        bump();

        const logsRes = await supabase
          .from('hive_logs')
          .select('*')
          .in('hive_id', hiveIds)
          .order('created_at', { ascending: false });
        logsData = logsRes.data || [];
        bump();
      } else {
        // Ingen kuber — hopp over inspeksjoner/logg, men tell to steg
        // slik at progress-beregningen stemmer.
        bump();
        bump();
      }

      const offlineData = {
        ...existing,
        apiaries,
        hives,
        inspections: inspectionsData.length > 0 ? inspectionsData : existing.inspections || [],
        logs: logsData.length > 0 ? logsData : existing.logs || [],
        profile: profile || existing.profile || null,
        timestamp: Date.now(),
      };

      try {
        localStorage.setItem('offline_data', JSON.stringify(offlineData));
      } catch (e) {
        // localStorage har vanligvis 5-10 MB kvote. Hvis dataene er for
        // store (mange kuber/inspeksjoner), sier ifra til brukeren i
        // stedet for å la hele nedlastningen feile stille.
        console.error('offline_data: localStorage quota exceeded', e);
        alert('⚠️ Offline-dataene er for store for nettleseren. Prøv å fjerne gamle inspeksjoner eller kontakt support.');
        return;
      }
      bump();

      for (const path of documentPaths) {
        try {
          await (router as any).prefetch?.(path);
        } catch {}
        bump();
      }

      for (const url of assetUrls) {
        await fetch(url, { cache: 'reload' }).catch(() => {});
        bump();
      }

      setOfflineReady(true);
      alert('Offline er klart: bigårder, bikuber og inspeksjoner er lagret lokalt.');
    } catch (e) {
      console.error(e);
      alert('❌ Noe gikk galt. Sjekk nettet ditt og prøv igjen.');
    } finally {
      setIsDownloading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isDemoParam) {
      setIsDemoActive(true);
      return;
    }
    try {
      if (window.localStorage.getItem('lek_demo_session_id')) setIsDemoActive(true);
    } catch {}
  }, [isDemoParam]);

  const getApiaryTypeLabel = (t?: string) => {
    if (t === 'bigård') return 'Bigård';
    if (t === 'utleie' || t === 'rental') return 'Utleie';
    if (t === 'lager') return 'Lager';
    if (t === 'bil') return 'Bil';
    if (t === 'oppstart') return 'Oppstart';
    return 'Lokasjon';
  };

  const stopCreateCountRepeat = () => {
    if (createCountRepeatTimeoutRef.current != null) {
      window.clearTimeout(createCountRepeatTimeoutRef.current);
      createCountRepeatTimeoutRef.current = null;
    }
    if (createCountRepeatIntervalRef.current != null) {
      window.clearInterval(createCountRepeatIntervalRef.current);
      createCountRepeatIntervalRef.current = null;
    }
  };

  const startCreateCountRepeat = (delta: number) => {
    stopCreateCountRepeat();
    setCreateCount((c) => Math.max(0, c + delta));
    createCountRepeatTimeoutRef.current = window.setTimeout(() => {
      createCountRepeatIntervalRef.current = window.setInterval(() => {
        setCreateCount((c) => Math.max(0, c + delta));
      }, 60);
    }, 250);
  };

  const getSeasonEndDate = () => {
    const now = new Date();
    const currentMonth = now.getMonth();
    if (currentMonth >= 6) {
      return `Oktober ${now.getFullYear() + 1}`;
    }
    return `Oktober ${now.getFullYear()}`;
  };

  const cleanAlertText = (text: string) => {
    if (!text) return '';
    // Remove image URLs
    let cleaned = text.replace(/Bilder: https?:\/\/\S+/g, '');
    cleaned = cleaned.replace(/https?:\/\/\S+/g, '');
    // Remove AI analysis part
    cleaned = cleaned.replace(/\[AI Analyse][\s\S]*$/, '');
    return cleaned.trim();
  };

  useEffect(() => {
    fetchData().catch(e => {
        console.error("Dashboard fetch error:", e);
        setLoadingError('Vi fikk ikke lastet oversikten. Kontroller internett og prøv igjen.');
        setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!loading) return;

    const timeout = window.setTimeout(() => {
      setLoadingError('Det tar for lang tid å hente oversikten. Prøv igjen.');
      setLoading(false);
    }, 20000);

    return () => window.clearTimeout(timeout);
  }, [loading]);

  useEffect(() => {
    if (!isCreateModalOpen) stopCreateCountRepeat();
    return () => stopCreateCountRepeat();
  }, [isCreateModalOpen]);

  const fetchApiariesForOwner = async (ownerId: string) => {
    const resolvedOwnerId = String(ownerId || '').trim();
    if (!resolvedOwnerId) {
      setAvailableApiaries([]);
      setSelectedApiaryId('');
      return;
    }

    if (!navigator.onLine) {
      try {
        const offlineRaw = localStorage.getItem('offline_data');
        if (offlineRaw) {
          const parsed = JSON.parse(offlineRaw);
          const offlineApiariesAll = Array.isArray(parsed.apiaries) ? parsed.apiaries : [];
          const offlineApiaries = offlineApiariesAll.filter((a: any) => String(a?.user_id || '') === resolvedOwnerId);
          const list = offlineApiaries.map((a: any) => ({ id: a.id, name: a.name, type: a.type, user_id: a.user_id }));
          setAvailableApiaries(list);
          setSelectedApiaryId(list[0]?.id || '');
          return;
        }
      } catch {}
      setAvailableApiaries([]);
      setSelectedApiaryId('');
      return;
    }

    const { data: apiariesData } = await supabase
      .from('apiaries')
      .select('id, name, type, user_id')
      .eq('user_id', resolvedOwnerId)
      .order('name');

    const list = Array.isArray(apiariesData) ? apiariesData : [];
    setAvailableApiaries(list);
    setSelectedApiaryId(list[0]?.id || '');
  };

  useEffect(() => {
    if (!isCreateModalOpen) return;
    const ownerId = createOwnerId || currentUserId;
    if (!ownerId) return;
    fetchApiariesForOwner(ownerId).catch(() => {});
  }, [isCreateModalOpen, createOwnerId, currentUserId]);

  useEffect(() => {
    const handleProfileUpdated = () => {
      fetchData().catch(() => {});
    };
    window.addEventListener('profile_updated', handleProfileUpdated);
    return () => {
      window.removeEventListener('profile_updated', handleProfileUpdated);
    };
  }, []);

  const fetchData = async () => {
    try {
          setLoadingError(null);
          setLoadingStage('Sjekker innlogging...');
        if (!navigator.onLine) {
            try {
                const offlineRaw = localStorage.getItem('offline_data');
                if (offlineRaw) {
                    const parsed = JSON.parse(offlineRaw);
                    if (parsed.profile) setProfile(parsed.profile);

                    const offlineApiaries = Array.isArray(parsed.apiaries) ? parsed.apiaries : [];
                    const offlineHives = Array.isArray(parsed.hives) ? parsed.hives : [];

                    const activeHives = offlineHives.filter((h: any) => h?.active !== false).length;

                    setStats({
                        apiaries: offlineApiaries.length,
                        hives: offlineHives.length,
                        activeHives,
                    });

                    setAvailableApiaries(
                        offlineApiaries.map((a: any) => ({
                            id: a.id,
                            name: a.name,
                            type: a.type,
                        }))
                    );
                    if (offlineApiaries.length > 0) setSelectedApiaryId(offlineApiaries[0].id);
                }
            } catch {}
            setLoading(false);
            return;
        }

        const user = await getUserWithSessionFallback(supabase, setLoadingStage);
        if (!user) {
            router.push('/login');
            return;
        }
        setCurrentUserId(user.id);
          setLoadingStage('Henter profilen din...');

        // Fetch Profile Data
          const { data: profileData } = await withTimeout(
            supabase
              .from('profiles')
              .select('*')
              .eq('id', user.id)
              .single(),
            10000,
            'Profilen svarte ikke'
          );
        
        // Merge with metadata to ensure we get latest flags (like is_course_friend)
        const isCourseFriend = user.user_metadata?.is_course_friend || profileData?.is_course_friend;
        const isFounder = user.user_metadata?.is_founder || profileData?.is_founder;

        // Fetch LEK Core Beekeeper ID (BR-ID)
        let brId: string | null = null;
          let lekBeekeeper: any = null;
          try {
            const result = await withTimeout(
              supabase
                .from('lek_core_beekeepers')
                .select('beekeeper_id')
                .eq('auth_user_id', user.id)
                .maybeSingle(),
              5000,
              'Birøkter-ID svarte ikke'
            );
            lekBeekeeper = result.data;
          } catch {}

        if (lekBeekeeper?.beekeeper_id) {
          brId = lekBeekeeper.beekeeper_id as string;
        }

        const mergedProfile = {
            ...(profileData || {}),
            full_name: profileData?.full_name || user.user_metadata?.full_name || user.email,
            is_course_friend: isCourseFriend,
            is_founder: isFounder,
            // Ensure email alias is also synced if possible, though usually in profile
            email_alias: profileData?.email_alias || user.user_metadata?.email_alias,
            email_enabled: profileData?.has_email_access, // Map has_email_access to email_enabled
            br_id: brId
        };

        setProfile(mergedProfile);

        // Alltid start på brukerens EGEN konto. Kontobytte skjer eksplisitt
        // via dropdownen under — ikke fra en stale localStorage-verdi.
        let ownerIdForCreate = user.id;
        let ownerIdForStats = user.id;
        let demoSessionId: string | null = null;

        if (isDemoActive) {
          let demoOwnerId: string | null = null;
          try {
            demoOwnerId = localStorage.getItem('lek_demo_owner_id');
            demoSessionId = localStorage.getItem('lek_demo_session_id');
          } catch {}

          if (demoOwnerId) {
            ownerIdForCreate = demoOwnerId;
            ownerIdForStats = demoOwnerId;
            setAccounts([{ id: demoOwnerId, label: 'Demo konto' }]);
          } else {
            setAccounts([{ id: user.id, label: 'Min konto' }]);
          }
        } else {
          try {
              setLoadingStage('Henter kontotilgang...');
              const data = await withTimeout(
                fetch('/api/access/list', { method: 'GET' }).then((res) => res.json().catch(() => ({}))),
                7000,
                'Kontotilgang svarte ikke'
              );
            const incoming = Array.isArray(data?.incoming) ? data.incoming : [];
            const owners = new Map<string, string>();
            const myLabel = mergedProfile?.full_name ? String(mergedProfile.full_name) : 'Min konto';
            owners.set(user.id, myLabel === 'Min konto' ? 'Min konto' : `Min konto (${myLabel})`);
            for (const row of incoming) {
              const ownerId = String(row?.owner_id || '').trim();
              if (!ownerId) continue;
              const name = row?.ownerProfile?.full_name ? String(row.ownerProfile.full_name) : ownerId.slice(0, 8);
              owners.set(ownerId, name);
            }
            setAccounts(Array.from(owners.entries()).map(([id, label]) => ({ id, label })));
            if (!owners.has(ownerIdForCreate)) ownerIdForCreate = user.id;
          } catch {
            setAccounts([{ id: user.id, label: 'Min konto' }]);
            ownerIdForCreate = user.id;
          }
        }

        setCreateOwnerId(ownerIdForCreate);
        try {
          localStorage.setItem(ACTIVE_OWNER_KEY, ownerIdForCreate);
        } catch {}

          setLoadingStage('Henter bigårder og kuber...');
          const [franchiseRes, apiaryCountRes, hivesRes] = await withTimeout(
            Promise.all([
              supabase.from('franchise_units').select('*', { count: 'exact', head: true }).eq('owner_id', user.id),
              supabase.from('apiaries').select('*', { count: 'exact', head: true }).eq('user_id', ownerIdForStats),
              supabase.from('hives').select('id, hive_number, active, apiaries(name)').eq('user_id', ownerIdForStats).order('hive_number', { ascending: true }),
            ]),
            12000,
            'Bigårder og kuber svarte ikke'
          );

        const franchiseCount = franchiseRes.count || 0;
        const apiaryCount = apiaryCountRes.count || 0;
        const hivesData = hivesRes.data || [];

        if (profileData?.role === 'franchisee' || franchiseCount > 0) {
          setIsFranchiseOwner(true);
        }

        const totalHives = hivesData.length || 0;
        const activeHives = hivesData.filter((h: any) => h.active).length || 0;

        setAllHives(hivesData);
        setStats({
          apiaries: apiaryCount,
          hives: totalHives,
          activeHives: activeHives,
        });

          // Show the core dashboard before optional task and owner lookups finish.
          setLoading(false);
          setLoadingError(null);

          setLoadingStage('Henter oppgaver...');
        try {
          const { data: apiariesList } = await supabase
            .from('apiaries')
            .select('id, name')
            .eq('user_id', ownerIdForStats);

          const apiaryList = Array.isArray(apiariesList) ? apiariesList : [];
          const apiaryIds = apiaryList.map((a: any) => String(a?.id || '')).filter(Boolean);

          if (apiaryIds.length === 0) {
            setApiaryTaskCards([]);
          } else {
            const { data: tasksData } = await supabase
              .from('apiary_tasks')
              .select('apiary_id, title, due_kind, due_date, created_at')
              .in('apiary_id', apiaryIds)
              .is('completed_at', null);

            const tasks = Array.isArray(tasksData) ? tasksData : [];
            const byApiary = new Map<string, any[]>();
            for (const t of tasks) {
              const apiaryId = String((t as any)?.apiary_id || '').trim();
              if (!apiaryId) continue;
              const list = byApiary.get(apiaryId) || [];
              list.push(t);
              byApiary.set(apiaryId, list);
            }

            const nameById = new Map<string, string>(
              apiaryList.map((a: any) => [String(a?.id || ''), String(a?.name || 'Bigård')])
            );

            const cards = Array.from(byApiary.entries())
              .map(([apiaryId, list]) => {
                const sorted = list
                  .slice()
                  .sort((a, b) => {
                    const aHasDate = Boolean((a as any)?.due_date);
                    const bHasDate = Boolean((b as any)?.due_date);
                    if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
                    const aDue = (a as any)?.due_date ? new Date(String((a as any).due_date)).getTime() : 0;
                    const bDue = (b as any)?.due_date ? new Date(String((b as any).due_date)).getTime() : 0;
                    if (aDue !== bDue) return aDue - bDue;
                    const aCreated = (a as any)?.created_at ? new Date(String((a as any).created_at)).getTime() : 0;
                    const bCreated = (b as any)?.created_at ? new Date(String((b as any).created_at)).getTime() : 0;
                    return aCreated - bCreated;
                  });

                return {
                  apiaryId,
                  apiaryName: nameById.get(apiaryId) || 'Bigård',
                  openCount: list.length,
                  nextTaskTitle: String((sorted[0] as any)?.title || 'Oppgave'),
                };
              })
              .sort((a, b) => b.openCount - a.openCount);

            setApiaryTaskCards(cards);
          }
        } catch {
          setApiaryTaskCards([]);
        }

        await fetchApiariesForOwner(ownerIdForCreate);

        if (apiaryCount === 0 && profileData?.role !== 'tenant') {
          setIsWizardOpen(true);
        }

        void (async () => {
          try {
            if (isDemoActive) {
              if (demoSessionId) {
                const { data: logs } = await supabase
                  .from('hive_logs')
                  .select('*, hives(hive_number)')
                  .eq('demo_session_id', demoSessionId)
                  .order('created_at', { ascending: false })
                  .limit(5);
                if (logs) setRecentLogs(logs);
              } else {
                setRecentLogs([]);
              }
              setNearbyAlerts([]);
              setLatestHiveLog(null);
              setPendingMissionsCount(0);
              return;
            }

            const role = profileData?.role || '';
            const shouldFetchMissions = role === 'beekeeper' || role === 'admin';

            const [logsRes2, alertsRes2, pendingRes, rentalRes] = await Promise.all([
              supabase.from('hive_logs').select('*, hives(hive_number)').order('created_at', { ascending: false }).limit(5),
              supabase
                .from('hive_logs')
                .select('*, hives(apiaries(location))')
                .eq('action', 'SYKDOM')
                .order('created_at', { ascending: false })
                .limit(10),
              shouldFetchMissions
                ? supabase.from('rentals').select('*', { count: 'exact', head: true }).eq('status', 'active').is('apiary_id', null)
                : Promise.resolve({ count: 0 } as any),
              supabase
                .from('rentals')
                .select(
                  `
                  *,
                  assigned_beekeeper:assigned_beekeeper_id (
                      full_name,
                      phone_number,
                      email
                  )
              `
                )
                .eq('user_id', user.id)
                .in('status', ['pending', 'assigned', 'active'])
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
            ]);

            if (logsRes2.data) setRecentLogs(logsRes2.data);

            const alerts = alertsRes2.data || [];
            const activeAlerts = alerts.filter((a: any) => a.admin_status !== 'resolved').slice(0, 3);
            setNearbyAlerts(activeAlerts);

            setPendingMissionsCount(pendingRes?.count || 0);

            const rental = rentalRes.data || null;
            if (rental?.apiary_id) {
              const { data: hives } = await supabase.from('hives').select('id').eq('apiary_id', rental.apiary_id);
              if (hives && hives.length > 0) {
                const hiveIds = hives.map((h: any) => h.id);
                const { data: log } = await supabase
                  .from('hive_logs')
                  .select('*')
                  .in('hive_id', hiveIds)
                  .eq('action', 'INSPEKSJON')
                  .order('created_at', { ascending: false })
                  .limit(1)
                  .single();
                if (log) setLatestHiveLog(log);
              }
            }
          } catch {}
        })();
    } catch (e) {
        console.error("Critical error in dashboard fetch:", e);
        // Nettverksfeil mens online (f.eks. WiFi uten internett): fall
        // tilbake til offline-cache slik at brukeren ser oversikten sin.
        try {
          const offlineRaw = localStorage.getItem('offline_data');
          if (offlineRaw) {
            const parsed = JSON.parse(offlineRaw);
            if (parsed.profile) setProfile(parsed.profile);
            const offlineApiaries = Array.isArray(parsed.apiaries) ? parsed.apiaries : [];
            const offlineHives = Array.isArray(parsed.hives) ? parsed.hives : [];
            const activeHives = offlineHives.filter((h: any) => h?.active !== false).length;
            setStats({ apiaries: offlineApiaries.length, hives: offlineHives.length, activeHives });
            setAvailableApiaries(offlineApiaries.map((a: any) => ({ id: a.id, name: a.name, type: a.type, user_id: a.user_id })));
            setRecentLogs(Array.isArray(parsed.logs) ? parsed.logs.slice(0, 10) : []);
            setLoadingError(null);
          } else {
            setLoadingError('Vi fikk ikke lastet oversikten. Kontroller internett og prøv igjen.');
          }
        } catch {
          setLoadingError('Vi fikk ikke lastet oversikten. Kontroller internett og prøv igjen.');
        }
    } finally {
        setLoading(false);
    }
  };

  const handleWizardCreateApiary = async () => {
    if (!wizardApiaryName) return;
    
    try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        if (isDemoActive) {
          const res = await fetch('/api/demo/write/apiary', {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-lek-demo-source': 'demo-ui' },
            body: JSON.stringify({ name: wizardApiaryName, type: 'bigård', location: 'Hjemme' }),
          });
          const payload = await res.json().catch(() => ({}));
          if (!res.ok || !payload?.success || !payload?.apiary?.id) {
            throw new Error(payload?.error || 'Kunne ikke opprette bigård i demo');
          }

          const createdApiaryId = String(payload.apiary.id);
          setStats(prev => ({ ...prev, apiaries: prev.apiaries + 1 }));
          setAvailableApiaries(prev => [...prev, { id: createdApiaryId, name: wizardApiaryName, type: 'bigård' }]);
          setSelectedApiaryId(createdApiaryId);
          setWizardStep(2);
          return;
        }

        // Generate sequential number for user
        const { data: existingApiaries } = await supabase
            .from('apiaries')
            .select('apiary_number')
            .eq('user_id', user.id);

        let nextNum = 1;
        if (existingApiaries && existingApiaries.length > 0) {
            const maxNum = existingApiaries.reduce((max, apiary) => {
                if (!apiary.apiary_number) return max;
                // Handle both "BG-XXX" and potential legacy formats
                const parts = apiary.apiary_number.split('-');
                if (parts.length >= 2) {
                    const num = parseInt(parts[parts.length - 1], 10);
                    return !isNaN(num) && num > max ? num : max;
                }
                return max;
            }, 0);
            nextNum = maxNum + 1;
        }

        const apiaryNumber = `BG-${nextNum.toString().padStart(3, '0')}`;

        const { data, error } = await supabase
            .from('apiaries')
            .insert({
                user_id: user.id,
                name: wizardApiaryName,
                apiary_number: apiaryNumber,
                type: 'bigård', // Default
                location: 'Hjemme'
            })
            .select()
            .single();

        if (error) throw error;

        try {
          await fetch('/api/lek-core/create-apiary', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiaryName: wizardApiaryName, apiaryId: data.id }),
          });
        } catch (e) {
          console.error('LEK Core apiary creation failed', e);
        }
        
        // Refresh apiaries
        setStats(prev => ({ ...prev, apiaries: prev.apiaries + 1 }));
        setAvailableApiaries(prev => [...prev, { id: data.id, name: data.name, type: data.type }]);
        setSelectedApiaryId(data.id);
        
        // Go to next step
        setWizardStep(2);

    } catch (e: any) {
        alert('Feil: ' + e.message);
    }
  };

  const handleCreateSubmit = async () => {
    if (!selectedApiaryId) {
        alert('Du må velge en bigård/lokasjon først.');
        return;
    }
    if (createCount < 1) {
      alert('Velg antall kuber (minst 1).');
      return;
    }
    
    setIsCreating(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      if (isDemoActive) {
        const res = await fetch('/api/demo/write/hives', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-lek-demo-source': 'demo-ui' },
          body: JSON.stringify({ apiaryId: selectedApiaryId, count: createCount }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.error || 'Kunne ikke opprette kuber i demo');
        }

        setStats(prev => ({
            ...prev,
            hives: prev.hives + createCount,
            activeHives: prev.activeHives + createCount
        }));

        setIsCreateModalOpen(false);
        setCreateCount(1);
        alert(`${createCount} nye kuber opprettet!`);
        return;
      }

      const selectedApiary = availableApiaries.find((a: any) => String(a?.id || '') === String(selectedApiaryId));
      const ownerId = String(selectedApiary?.user_id || createOwnerId || user.id);

      // Fetch all hive numbers for this konto to determine the next available number safely
      const { data: hivesData, error: hivesError } = await supabase
        .from('hives')
        .select('hive_number')
        .eq('user_id', ownerId);
      
      if (hivesError) throw hivesError;

      let maxNum = 0;
      if (hivesData && hivesData.length > 0) {
        maxNum = hivesData.reduce((max, hive) => {
          // Extract number from "KUBE-XXX"
          const match = hive.hive_number?.match(/KUBE-(\d+)/);
          if (match) {
            const num = parseInt(match[1], 10);
            return num > max ? num : max;
          }
          return max;
        }, 0);
      }
      
      let startNum = maxNum + 1;
      const newHives: any[] = [];

      for (let i = 0; i < createCount; i++) {
        const hiveNumber = `KUBE-${(startNum + i).toString().padStart(3, '0')}`;
        newHives.push({
          user_id: ownerId,
          apiary_id: selectedApiaryId,
          hive_number: hiveNumber,
          status: 'aktiv'
        });
      }

      const { data: createdHives, error } = await supabase
        .from('hives')
        .insert(newHives)
        .select('id, apiary_id');
      if (error) throw error;

      try {
        if (createdHives && createdHives.length > 0) {
          await Promise.all(
            createdHives.map(hive =>
              fetch('/api/lek-core/create-hive', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ apiaryId: hive.apiary_id, hiveLocalId: hive.id }),
              }).catch(e => {
                console.error('LEK Core hive creation failed', e);
              })
            )
          );
        }
      } catch (e) {
        console.error('LEK Core hive creation failed', e);
      }
      
      // Update stats locally
      setStats(prev => ({
          ...prev,
          hives: prev.hives + createCount,
          activeHives: prev.activeHives + createCount
      }));

      setIsCreateModalOpen(false);
      setCreateCount(1);
      alert(`${createCount} nye kuber opprettet!`);
      
    } catch (error: any) {
      alert('Feil ved opprettelse: ' + error.message);
    } finally {
      setIsCreating(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/');
  };

  const retryDashboardLoad = () => {
    setLoadingError(null);
    setLoadingStage('Sjekker innlogging...');
    setLoading(true);
    void fetchData();
  };

  if (loading) {
    return (
      <div className="min-h-[40vh] p-8 text-center" role="status" aria-live="polite">
        <p className="font-medium">Laster oversikt...</p>
        <p className="mt-2 text-sm text-gray-500">{loadingStage}</p>
      </div>
    );
  }

  if (loadingError && !profile) {
    return (
      <div className="mx-auto mt-10 max-w-md rounded-xl border border-amber-200 bg-amber-50 p-6 text-center" role="alert">
        <h1 className="text-lg font-bold text-gray-900">Vi fikk ikke lastet oversikten</h1>
        <p className="mt-2 text-sm text-gray-700">{loadingError}</p>
        <p className="mt-2 text-xs text-gray-500">Stoppet under: {loadingStage}</p>
        <button
          onClick={retryDashboardLoad}
          type="button"
          className="mt-4 rounded-lg bg-orange-600 px-5 py-3 font-semibold text-white"
        >
          Prøv igjen
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-24">
      {loadingError && (
        <div className="mx-auto mt-4 max-w-lg rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-gray-800" role="alert">
          <p>{loadingError}</p>
          <p className="mt-1 text-xs text-gray-500">Stoppet under: {loadingStage}</p>
          <button
            onClick={retryDashboardLoad}
            type="button"
            className="mt-3 rounded-lg bg-orange-600 px-4 py-2 font-semibold text-white"
          >
            Last inn på nytt
          </button>
        </div>
      )}
      <BeekeeperAlertsPoller />
      
      <main className="p-2 space-y-2 max-w-lg mx-auto">
          
          {/* Meeting Alert */}
          {meetingDate && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex items-start gap-4 animate-in slide-in-from-top-2">
                <div className="bg-blue-100 p-2 rounded-full shrink-0">
                    <Calendar className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                    <h3 className="font-bold text-blue-900 text-sm">Oppfølgingsmøte planlagt</h3>
                    <p className="text-blue-700 text-xs mt-1 break-words">
                        Du har et oppfølgingsmøte med Aurora & Richard: <br/>
                        <span className="font-semibold">{new Date(meetingDate).toLocaleString('nb-NO', { dateStyle: 'long', timeStyle: 'short' })}</span>
                    </p>
                    <div className="mt-2">
                        <a 
                            href="https://calendar.google.com" 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="text-[10px] bg-blue-600 text-white px-3 py-1.5 rounded-lg hover:bg-blue-700 transition-colors inline-flex items-center gap-1"
                        >
                            <ExternalLink className="w-3 h-3" />
                            Åpne Kalender
                        </a>
                    </div>
                </div>
            </div>
          )}

          {/* Nearby Sickness Alerts */}
          {nearbyAlerts.length > 0 && (
            <div className="space-y-2 animate-in slide-in-from-top-4 duration-700">
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-4 animate-pulse">
                    <div className="bg-red-100 p-2 rounded-full shrink-0">
                        <ShieldAlert className="w-6 h-6 text-red-600" />
                    </div>
                    <div>
                        <h3 className="font-bold text-red-900 text-sm flex items-center gap-2">
                            SMITTEVARSEL I OMRÅDET
                            {nearbyAlerts.length > 1 && (
                                <span className="text-[10px] bg-red-200 text-red-800 px-1.5 py-0.5 rounded-full">
                                    +{nearbyAlerts.length - 1} andre
                                </span>
                            )}
                        </h3>
                        <p className="text-red-700 text-xs mt-1 break-words">
                            {cleanAlertText(nearbyAlerts[0].details)}
                        </p>
                        <p className="text-[10px] text-red-500 mt-2 font-medium">
                            Sist oppdatert: {new Date(nearbyAlerts[0].created_at).toLocaleString('nb-NO')}
                        </p>
                    </div>
                </div>
            </div>
          )}

          {/* Profile Card */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 relative">
              <button 
                onClick={handleSignOut}
                className="absolute top-3 right-3 text-gray-400 hover:text-red-500 transition-colors"
                title="Logg ut"
              >
                <LogOut className="w-4 h-4" />
              </button>
              <Link
                href="/settings"
                aria-label={`Åpne Innstillinger for ${profile?.full_name || 'profilen din'}`}
                className="flex min-w-0 items-center gap-3 mb-2 rounded-lg pr-8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-honey-500"
              >
                  <div className="w-8 h-8 bg-honey-100 rounded-full flex items-center justify-center text-honey-600">
                      <User className="w-4 h-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-bold text-gray-900 break-words">{profile?.full_name || 'Laster...'}</h2>
                      {profile?.br_id && (
                        <p className="text-[10px] text-gray-700 font-semibold">BR-{String(profile.br_id).replace(/^BR-/, '')}</p>
                      )}
                      <p className="text-[10px] text-gray-500">
                        Medlem #{profile?.member_number || (profile?.br_id ? String(profile.br_id).replace(/^BR-/, '') : 'Ikke registrert')}
                      </p>
                  </div>
                  <Settings className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              </Link>
              
              <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-700">
                      <ShieldCheck className={`w-3 h-3 ${profile?.is_norges_birokterlag_member ? 'text-green-600' : 'text-gray-300'}`} />
                      <span className={profile?.is_norges_birokterlag_member ? 'text-gray-900' : 'text-gray-400'}>
                          Norges Birøkterlag
                      </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-700">
                      <ShieldCheck className={`w-3 h-3 ${profile?.is_lek_honning_member ? 'text-green-600' : 'text-gray-300'}`} />
                      <span className={profile?.is_lek_honning_member ? 'text-gray-900' : 'text-gray-400'}>
                          LEK-Honning™
                      </span>
                  </div>
              </div>
          </div>

          {/* Mail & Founder/Kursvenn Grid */}
          {(profile?.email_enabled || profile?.is_founder || profile?.is_course_friend) && (
            <div className="grid grid-cols-2 gap-2">
              {/* KIAS Mail Card */}
              {profile?.email_enabled && (
                <div className={`bg-white rounded-xl border border-gray-200 shadow-sm p-3 relative ${(!profile?.is_founder && !profile?.is_course_friend) ? 'col-span-2' : ''}`}>
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center text-blue-600">
                            <Mail className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-gray-900">Min e-post</h2>
                            <p className="text-[10px] text-gray-500 break-all">{profile.email_alias}</p>
                        </div>
                    </div>
                    <div className="mt-2">
                        <Link href="/dashboard/mail" className="block w-full text-center py-2 px-4 bg-blue-500 hover:bg-blue-600 text-white rounded-lg text-xs font-bold transition-colors">
                            Åpne webmail
                        </Link>
                    </div>
                </div>
              )}

              {/* Founder Card */}
              {profile?.is_founder && (
                <div className={`bg-white rounded-xl border border-gray-200 shadow-sm p-3 relative ${!profile?.email_enabled ? 'col-span-2' : ''}`}>
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center text-amber-600">
                            <HeartHandshake className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-gray-900">Gründer</h2>
                            <p className="text-[10px] text-gray-500">Vennskapsavtale</p>
                        </div>
                    </div>
                    <div className="mt-2">
                        <Link href="/dashboard/founder" className="block w-full text-center py-2 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-colors">
                            Åpne modul
                        </Link>
                    </div>
                </div>
              )}

              {/* Kursvenn Card (Only if not Founder) */}
              {profile?.is_course_friend && (
          <div className={`bg-white rounded-xl border border-gray-200 shadow-sm p-3 relative ${!profile?.email_enabled ? 'col-span-2' : ''}`}>
                    <div className="flex items-center gap-3 mb-2">
                        <div className="w-8 h-8 bg-amber-100 rounded-full flex items-center justify-center text-amber-600">
                            <GraduationCap className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-gray-900">Kursvenner</h2>
                            <p className="text-[10px] text-gray-500">Tilgang til War Room</p>
                        </div>
                    </div>
                    <div className="mt-2">
                        <Link href="/dashboard/founder/community" className="block w-full text-center py-2 px-4 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-bold transition-colors">
                            Åpne War Room
                        </Link>
                    </div>
                </div>
              )}
            </div>
          )}

          {/* Franchise Portal Card */}
          {isFranchiseOwner && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3 relative">
                <div className="flex items-center gap-3 mb-2">
                    <div className="w-8 h-8 bg-purple-100 rounded-full flex items-center justify-center text-purple-600">
                        <Building className="w-4 h-4" />
                    </div>
                    <div>
                        <h2 className="text-sm font-bold text-gray-900">Franchise-portal</h2>
                        <p className="text-[10px] text-gray-500">Administrer din enhet</p>
                    </div>
                </div>
                <div className="mt-2">
                    <Link href="/dashboard/franchise" className="block w-full text-center py-2 px-4 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-colors">
                        Åpne portal
                    </Link>
                </div>
            </div>
          )}

          {/* Honningstatus (Only for Beekeepers) - HIDDEN FOR DEMO */}
          {/* {profile?.role !== 'tenant' && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
              <div className="flex justify-between items-center mb-2">
                  <div className="flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-honey-500" />
                      <h3 className="font-bold text-gray-900 text-xs">Honningstatus</h3>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      honeyStatus === 'Klar' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                  }`}>
                      {honeyStatus}
                  </span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                  <button 
                    onClick={() => setHoneyStatus('Klar')} 
                    className="py-1 px-2 bg-green-50 text-green-700 font-medium text-[10px] rounded-lg hover:bg-green-100 border border-green-200"
                  >
                    Sett Klar
                  </button>
                  <button 
                    onClick={() => setHoneyStatus('Ikke klar')} 
                    className="py-1 px-2 bg-gray-50 text-gray-700 font-medium text-[10px] rounded-lg hover:bg-gray-100 border border-gray-200"
                  >
                    Ikke klar
                  </button>
              </div>
          </div>
          )} */}

          {/* Tenant Hive Updates */}
          {profile?.role === 'tenant' && latestHiveLog && (
             <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
                 <div className="flex items-center gap-1.5 mb-3">
                      <Activity className="w-3.5 h-3.5 text-honey-500" />
                      <h3 className="font-bold text-gray-900 text-xs">Siste nytt fra bikuben</h3>
                  </div>
                  
                  {latestHiveLog ? (
                      <div className="space-y-2">
                          <div className="text-xs text-gray-600 bg-gray-50 p-2 rounded-lg border border-gray-100">
                              <p className="font-bold mb-1 text-gray-900">
                                  {new Date(latestHiveLog.created_at).toLocaleDateString('no-NO')} - Inspeksjon
                              </p>
                              <p className="italic">&quot;{latestHiveLog.details}&quot;</p>
                          </div>
                      </div>
                  ) : (
                      <p className="text-xs text-gray-500 italic">Ingen inspeksjoner registrert enda.</p>
                  )}
             </div>
          )}

          {/* ALERTS SECTION (Pilot Firewall) */}
          {nearbyAlerts.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-2 animate-pulse">
                <div className="flex items-center gap-2 mb-2">
                    <Activity className="w-4 h-4 text-red-600" />
                    <h3 className="font-bold text-red-800 text-xs uppercase">Smittevarsel i området</h3>
                </div>
                <div className="space-y-2">
                    {nearbyAlerts.map((alert) => (
                        <div key={alert.id} className="bg-white/60 p-2 rounded-lg text-[10px] text-red-700 break-words">
                            <span className="font-bold block mb-0.5">⚠️ Mulig smitte oppdaget</span>
                            {alert.details}
                        </div>
                    ))}
                </div>
            </div>
          )}

          {/* RENTAL STATUS REMOVED FROM HERE - MOVED TO SETTINGS */}

          {/* MISSIONS ALERT (For Beekeepers) */}
          {pendingMissionsCount > 0 && profile?.role === 'beekeeper' && (
              <Link href="/dashboard/beekeeper/rentals" className="block mb-2">
                <div className="bg-red-500 text-white rounded-xl p-4 shadow-lg flex items-center justify-between animate-pulse">
                    <div>
                        <h3 className="font-bold text-sm flex items-center gap-2">
                            <ShieldCheck className="w-4 h-4" />
                            Nye Oppdrag Tilgjengelig!
                        </h3>
                        <p className="text-xs text-red-100 mt-1">{pendingMissionsCount} leietakere i ditt område venter på hjelp.</p>
                    </div>
                    <ChevronDown className="w-5 h-5 -rotate-90" />
                </div>
              </Link>
          )}

          {/* Navigation Cards (formerly Stats) */}
          <div className="grid grid-cols-2 gap-2">
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex overflow-hidden min-w-0">
                <Link
                  href="/hives"
                  className="flex min-w-0 flex-1 flex-col justify-center p-2.5 text-left hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-honey-500"
                >
                  <div className="font-bold text-sm text-gray-900 mb-0.5">BIKUBER</div>
                  <p className="text-gray-500 text-[10px] mb-0.5">Aktive kuber</p>
                  <div className="flex items-end gap-1">
                    <span className="text-lg font-bold text-gray-900">{stats.activeHives}</span>
                    <span className="text-gray-400 text-[10px] mb-1">/ {stats.hives} totalt</span>
                  </div>
                </Link>
                {profile?.role !== 'mattilsynet' && (
                  <>
                    <div className="w-px bg-honey-100" />
                    <button
                      type="button"
                      onClick={() => setIsCreateModalOpen(true)}
                      className="flex w-20 shrink-0 flex-col items-center justify-center gap-1 bg-honey-500 px-2 text-white transition-colors hover:bg-honey-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900"
                      aria-label="Opprett ny kube"
                    >
                      <Plus className="h-5 w-5" />
                      <span className="text-center text-[10px] font-bold leading-tight">NY KUBE</span>
                    </button>
                  </>
                )}
              </div>
              <div className="bg-white rounded-xl border border-gray-200 shadow-sm flex overflow-hidden min-w-0">
                <Link
                  href="/apiaries"
                  className="flex min-w-0 flex-1 flex-col justify-center p-2.5 text-left hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-honey-500"
                >
                  <div className="font-bold text-sm text-gray-900 mb-0.5">BIGÅRDER</div>
                  <p className="text-gray-500 text-[10px] mb-0.5">Antall</p>
                  <div className="flex items-end gap-1">
                    <span className="text-lg font-bold text-gray-900">{stats.apiaries}</span>
                  </div>
                </Link>
                {profile?.role !== 'tenant' && (
                  <>
                    <div className="w-px bg-honey-100" />
                    <Link
                      href="/apiaries/new"
                      className="flex w-20 shrink-0 flex-col items-center justify-center gap-1 bg-honey-500 px-2 text-white transition-colors hover:bg-honey-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gray-900"
                      aria-label="Opprett ny bigård"
                    >
                      <Plus className="h-5 w-5" />
                      <span className="text-center text-[10px] font-bold leading-tight">NY BIGÅRD</span>
                    </Link>
                  </>
                )}
              </div>
          </div>

          {isToolEnabled('apiary_tasks') && (
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="font-black text-gray-900 leading-tight">📝 Bigårdsoppgaver</div>
              <Link href="/apiaries" className="text-xs font-bold text-honey-700 hover:underline">
                Se alle
              </Link>
            </div>

            {apiaryTaskCards.length === 0 ? (
              <div className="text-xs text-gray-500 mt-2">Ingen åpne oppgaver.</div>
            ) : (
              <div className="mt-3 space-y-2">
                {apiaryTaskCards.slice(0, 4).map((c) => (
                  <Link
                    key={c.apiaryId}
                    href={`/apiaries/${c.apiaryId}`}
                    className="block rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors p-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-gray-900 truncate">{c.apiaryName}</div>
                        <div className="text-[11px] text-gray-700 mt-0.5 truncate">Neste: {c.nextTaskTitle}</div>
                      </div>
                      <div className="shrink-0 px-2 py-1 rounded-lg bg-honey-50 border border-honey-100 text-honey-800 font-black text-xs">
                        {c.openCount}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
          )}
          
          {/* Weather Widget */}
          {isToolEnabled('weather') && <WeatherWidget />}

          {/* Honningbørsen (pilot + verktøykasse) */}
          {isToolEnabled('honey_exchange') && isPilotFeatureEnabled(profile, 'honey_exchange') && (
            <Link href="/honey-exchange" className="block">
              <div className="rounded-2xl p-4 shadow-sm border border-amber-100 bg-gradient-to-r from-amber-50 via-orange-50 to-yellow-50 hover:from-amber-100 hover:via-orange-100 hover:to-yellow-100 transition-colors">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-white/80 border border-amber-100 flex items-center justify-center text-amber-600 text-xl">
                        🍯
                      </div>
                      <div className="min-w-0">
                        <div className="font-black text-gray-900 leading-tight">Honningbørsen</div>
                        <div className="text-xs font-bold text-amber-800">
                          Kjøp og salg av honning
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <div className="px-4 py-2 rounded-xl bg-white text-amber-700 font-black text-sm border border-amber-100 shadow-sm">
                      Åpne
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          )}

          {pinnedExtraTools.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="font-black text-gray-900 leading-tight">🧰 Verktøy</div>
                <Link href="/settings#toolbox" className="text-xs font-bold text-honey-700 hover:underline">
                  Verktøykasse
                </Link>
              </div>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
                {pinnedExtraTools.map((tool) => (
                  <Link
                    key={tool.id}
                    href={tool.directHref || `/settings?tool=${encodeURIComponent(tool.id)}#toolbox`}
                    className="block rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 transition-colors p-3"
                  >
                    <div className="font-bold text-sm text-gray-900">{tool.name}</div>
                    <div className="text-[11px] text-gray-600 mt-0.5">{tool.description}</div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <Link href="/feedback" className="block">
            <div className="rounded-2xl p-4 shadow-sm border border-indigo-100 bg-gradient-to-r from-indigo-50 via-blue-50 to-purple-50 hover:from-indigo-100 hover:via-blue-100 hover:to-purple-100 transition-colors">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-white/80 border border-indigo-100 flex items-center justify-center text-indigo-600">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-black text-gray-900 leading-tight">💬 Tilbakemelding</div>
                      <div className="text-xs font-bold text-indigo-700 uppercase tracking-wide">Feil • Ønsker • Forslag</div>
                    </div>
                  </div>
                  <div className="text-xs text-gray-700 mt-2">Hjelp oss gjøre LEK bedre</div>
                </div>
                <div className="shrink-0">
                  <div className="px-4 py-2 rounded-xl bg-white text-indigo-700 font-black text-sm border border-indigo-100 shadow-sm">
                    Send inn
                  </div>
                </div>
              </div>
            </div>
          </Link>

          {isToolEnabled('varroascan') && (
            <Link href="/dashboard/smittevern/varroa" className="block">
              <div className="rounded-2xl p-4 shadow-sm border border-emerald-100 bg-gradient-to-r from-emerald-50 via-cyan-50 to-sky-50 hover:from-emerald-100 hover:via-cyan-100 hover:to-sky-100 transition-colors">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-white/80 border border-emerald-100 flex items-center justify-center text-emerald-700">
                        <Camera className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-black text-gray-900 leading-tight">LEK-VarroaScan ™️</div>
                        <div className="text-xs font-bold text-emerald-800">
                          Tell midd på bunnbrett med KI
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <div className="px-4 py-2 rounded-xl bg-white text-emerald-800 font-black text-sm border border-emerald-100 shadow-sm">
                      Åpne
                    </div>
                  </div>
                </div>
              </div>
            </Link>
          )}

          {/* Quick Actions - Compact Grid */}
          <div className="grid grid-cols-2 gap-2">
              {isToolEnabled('health_ai') && (
                <Link
                  href="/dashboard/smittevern"
                  className="bg-red-50 border border-red-100 hover:bg-red-100 text-red-600 p-2 rounded-xl shadow-sm flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 h-20"
                >
                  <ShieldAlert className="w-5 h-5" />
                  <span className="font-bold text-[10px] text-center leading-tight">HELSE & AI</span>
                </Link>
              )}

              {isToolEnabled('offline') && (
                <button
                  type="button"
                  onClick={handleOfflineDownload}
                  disabled={isDownloading}
                  className={`border border-blue-100 p-2 rounded-xl shadow-sm flex flex-col items-center justify-center gap-1 transition-transform active:scale-95 h-20 ${
                    isDownloading ? 'bg-blue-600 text-white' : 'bg-white hover:border-blue-500 text-blue-700'
                  }`}
                  title="Last ned for offline"
                >
                  {isDownloading ? (
                    <span className="text-xs font-black">{downloadProgress}%</span>
                  ) : (
                    <div className="relative">
                      <Download className="w-5 h-5 text-blue-500" />
                      <span
                        className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${
                          offlineReady || isServiceWorkerControlling ? 'bg-green-500' : 'bg-yellow-500'
                        }`}
                      ></span>
                    </div>
                  )}
                  <span className="font-bold text-[10px] text-center leading-tight">OFFLINE</span>
                </button>
              )}
          </div>



          {/* Birøkter Checklist Promo - HIDDEN PER USER REQUEST */}
          {/* {profile?.role !== 'tenant' && profile?.role !== 'mattilsynet' && (
          <Link href="/dashboard/beekeeper/rentals" className="block mt-2">
            <div className={`rounded-xl p-4 text-white shadow-lg flex items-center justify-between transition-colors
                ${pendingMissionsCount > 0 ? 'bg-gradient-to-r from-red-600 to-red-500 animate-pulse' : 'bg-gradient-to-r from-gray-900 to-gray-800'}
            `}>
                <div>
                    <h3 className="font-bold text-sm mb-1 flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-white" />
                        Birøkter-oppdrag
                    </h3>
                    <p className="text-[10px] text-white/90">
                        {pendingMissionsCount > 0 
                            ? `Du har ${pendingMissionsCount} nye oppdrag som venter!` 
                            : 'Ingen nye oppdrag for øyeblikket'}
                    </p>
                </div>
                <div className="bg-white/20 p-2 rounded-full">
                    <ClipboardCheck className="w-5 h-5" />
                </div>
            </div>
          </Link>
          )} */}

          {/* External Links (toggle via verktøykasse) */}
          {isToolEnabled('useful_links') && (
            <div className="space-y-1 pt-1">
                <h3 className="text-[10px] font-bold text-gray-500 uppercase px-1">Nyttige lenker</h3>
                <div className="grid grid-cols-3 gap-1.5">
                    <ExternalLinkButton href="https://leksystem.no/" label="LEKSYSTEM" imageSrc="/images/logos/lek_honning.png" />
                    <ExternalLinkButton href="https://reddenbie.no/" label="REDD EN BIE" imageSrc="/images/logos/reddenbie.svg" />
                    <ExternalLinkButton href="https://norges-birokterlag.no" label="BIRØKTERLAG" imageSrc="/images/logos/norbi.svg" />
                    <ExternalLinkButton href="https://honninglandet.no/nyheter/nm-i-honning-2025/" label="NM HONNING" imageSrc="/images/logos/honninglandet.png" />
                    <ExternalLinkButton href="https://mattilsynet.no" label="MATTILSYNET" imageSrc="/images/logos/mattilsynet.png" />
                    <ExternalLinkButton href="https://biehelse.no" label="BIEHELSE" imageSrc="/images/logos/biehelse.svg" />
                </div>
            </div>
          )}

          {/* Recent Activity */}
          {recentLogs.length > 0 && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-3">
                <div className="flex items-center gap-1.5 mb-2">
                    <Database className="w-3.5 h-3.5 text-honey-500" />
                    <h3 className="font-bold text-gray-900 text-xs">Siste Aktivitet</h3>
                </div>
                <div className="space-y-2">
                    {recentLogs.map((log) => (
                        <div key={log.id} className="flex gap-2 text-xs border-b border-gray-100 last:border-0 pb-2 last:pb-0">
                            <div className="w-1.5 h-1.5 mt-1.5 rounded-full bg-honey-400 shrink-0" />
                            <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-gray-900 text-[10px]">{log.action}</span>
                                    {log.hives?.hive_number && (
                                        <span className="text-[9px] bg-gray-100 px-1 py-0.5 rounded text-gray-600 font-mono">
                                            {log.hives.hive_number}
                                        </span>
                                    )}
                                    {log.admin_status === 'resolved' && (
                                        <span className="text-[9px] bg-green-100 px-1 py-0.5 rounded text-green-700 font-bold uppercase">
                                            LØST
                                        </span>
                                    )}
                                </div>
                                <p className="text-gray-600 mt-0.5 text-[10px]">{log.details}</p>
                                <p className="text-gray-400 text-[9px] mt-0.5">
                                    {new Date(log.created_at).toLocaleDateString()}
                                </p>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
          )}

          <p className="text-center text-gray-400 text-[9px] mt-2">© 2025 - LEK-Honning™ v1.0.0</p>
      </main>

      {/* CREATE HIVE MODAL */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-gray-900">Registrer nye kuber</h3>
              <button onClick={() => setIsCreateModalOpen(false)}><X className="w-6 h-6 text-gray-400" /></button>
            </div>
            
            <div className="space-y-4">
                {accounts.length > 1 && (
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Velg konto</label>
                        <div className="relative">
                            <select
                                value={createOwnerId || currentUserId || ''}
                                onChange={(e) => {
                                  const next = e.target.value;
                                  setCreateOwnerId(next);
                                  try {
                                    localStorage.setItem(ACTIVE_OWNER_KEY, next);
                                  } catch {}
                                  setSelectedApiaryId('');
                                  fetchApiariesForOwner(next).catch(() => {});
                                }}
                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg appearance-none font-medium text-gray-900 pr-10"
                            >
                                {accounts.map((a) => (
                                    <option key={a.id} value={a.id}>
                                        {a.label}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-3 top-3.5 w-5 h-5 text-gray-400 pointer-events-none" />
                        </div>
                    </div>
                )}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Velg lokasjon</label>
                    <div className="relative">
                        <select
                            value={selectedApiaryId}
                            onChange={(e) => setSelectedApiaryId(e.target.value)}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg appearance-none font-medium text-gray-900 pr-10"
                        >
                            <option value="" disabled>Velg en bigård...</option>
                            {availableApiaries.map(apiary => (
                                <option key={apiary.id} value={apiary.id}>
                                    {apiary.name} ({getApiaryTypeLabel(apiary.type)})
                                </option>
                            ))}
                        </select>
                        <ChevronDown className="absolute right-3 top-3.5 w-5 h-5 text-gray-400 pointer-events-none" />
                    </div>
                    {availableApiaries.length === 0 && (
                        <p className="text-xs text-red-500 mt-1">Du må opprette en bigård først.</p>
                    )}
                </div>

                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Antall kuber</label>
                    <div className="flex items-center justify-center gap-3">
                        <button 
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              startCreateCountRepeat(-1);
                            }}
                            onPointerUp={stopCreateCountRepeat}
                            onPointerLeave={stopCreateCountRepeat}
                            onPointerCancel={stopCreateCountRepeat}
                            style={{ touchAction: 'none' }}
                            className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-xl font-bold hover:bg-gray-200"
                        >
                            -
                        </button>
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          value={createCount}
                          onChange={(e) => {
                            const raw = e.target.value;
                            const next = raw === '' ? 0 : parseInt(raw, 10);
                            setCreateCount(Number.isFinite(next) ? Math.max(0, next) : 0);
                          }}
                          className="w-28 text-center text-3xl font-bold text-honey-600 bg-transparent outline-none"
                        />
                        <button 
                            type="button"
                            onPointerDown={(e) => {
                              e.preventDefault();
                              startCreateCountRepeat(1);
                            }}
                            onPointerUp={stopCreateCountRepeat}
                            onPointerLeave={stopCreateCountRepeat}
                            onPointerCancel={stopCreateCountRepeat}
                            style={{ touchAction: 'none' }}
                            className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center text-xl font-bold hover:bg-gray-200"
                        >
                            +
                        </button>
                    </div>
                </div>

                <button
                onClick={handleCreateSubmit}
                disabled={isCreating || !selectedApiaryId || createCount < 1}
                className="w-full bg-honey-500 text-white font-bold py-3 rounded-xl hover:bg-honey-600 disabled:opacity-50 mt-4"
                >
                {isCreating ? 'Oppretter...' : `Opprett ${createCount} kuber`}
                </button>
            </div>
          </div>
        </div>
      )}

      {/* Startup Wizard Modal */}
      {isWizardOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center p-4 z-[60]">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-md p-8 text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Velkommen til LEK-Biens Vokter! 🐝</h2>
            <p className="text-gray-600 mb-8">La oss sette opp din første bigård så du kan komme i gang.</p>
            
            {wizardStep === 1 && (
                <div className="space-y-4">
                <div className="text-left">
                    <label className="block text-sm font-medium text-gray-700 mb-1">Hva heter bigården din?</label>
                    <input 
                        type="text" 
                        value={wizardApiaryName}
                        onChange={(e) => setWizardApiaryName(e.target.value)}
                        placeholder="F.eks. Hjemmehagen"
                        className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-honey-500 outline-none"
                    />
                </div>
                <button 
                    onClick={handleWizardCreateApiary}
                    disabled={!wizardApiaryName}
                    className="w-full bg-honey-500 text-white font-bold py-3 rounded-xl hover:bg-honey-600 disabled:opacity-50"
                >
                    Opprett Bigård
                </button>
                </div>
            )}

            {wizardStep === 2 && (
                <div className="space-y-4">
                <div className="bg-green-100 text-green-800 p-4 rounded-lg mb-4">
                    Bigård opprettet! 🎉
                </div>
                <p className="text-sm text-gray-600">Nå kan du registrere dine første kuber.</p>
                <button 
                    onClick={() => {
                        setIsWizardOpen(false);
                        setIsCreateModalOpen(true);
                    }}
                    className="w-full bg-honey-500 text-white font-bold py-3 rounded-xl hover:bg-honey-600"
                >
                    Registrer Kuber
                </button>
                <button 
                    onClick={() => setIsWizardOpen(false)}
                    className="text-gray-400 text-sm hover:underline mt-4"
                >
                    Hopp over for nå
                </button>
                </div>
            )}
            </div>
        </div>
      )}
      
      {/* INSPECTION MODAL */}
      <InspectionModal 
        isOpen={isInspectionModalOpen} 
        onClose={() => setIsInspectionModalOpen(false)}
        allHives={allHives}
        onSuccess={() => {
            fetchData();
            setIsInspectionModalOpen(false);
        }}
      />

      {/* SICKNESS REPORT MODAL */}
      <SicknessRegistrationModal 
        isOpen={isSicknessModalOpen} 
        onClose={() => setIsSicknessModalOpen(false)}
        allHives={allHives}
        profile={profile}
        onSuccess={() => {
            fetchData();
            setIsSicknessModalOpen(false);
        }}
      />
    </div>
  );
}

function ExternalLinkButton({ href, label, imageSrc }: { href: string, label: string, imageSrc?: string }) {
    return (
        <a href={href} target="_blank" rel="noopener noreferrer" className="flex flex-col items-center justify-center w-full bg-white border border-gray-200 text-gray-700 p-2 rounded-lg hover:bg-gray-50 transition-colors group text-center h-full relative overflow-hidden">
            {imageSrc ? (
                <div className="w-full h-8 flex items-center justify-center mb-1">
                     <img src={imageSrc} alt={label} className="max-w-full max-h-full object-contain" />
                </div>
            ) : (
                <span className="font-bold text-[9px] leading-tight mb-1">{label}</span>
            )}
             {imageSrc && <span className="text-[6px] text-gray-400 font-medium uppercase tracking-wider">{label}</span>}
            {!imageSrc && <ExternalLink className="w-3 h-3 text-gray-400 group-hover:text-honey-500 transition-colors shrink-0" />}
        </a>
    );
}
