'use client';

import { createClient, getUserWithSessionFallback } from '@/utils/supabase/client';
import { useEffect, useState, useRef, useCallback, use } from 'react';
import { useInspectionCamera } from '@/hooks/useInspectionCamera';
import { useInspectionAudio } from '@/hooks/useInspectionAudio';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Calendar, Cloud, Thermometer, Info, ClipboardList, Image as ImageIcon, X, Camera, Bug, Sparkles, ChevronDown, ChevronUp, Pencil, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { useOffline } from '@/context/OfflineContext';
import { Voice2Engine } from '@/voice2/engine';
import { isDeviceFeatureEnabled } from '@/utils/device-preferences';
import { PilotGate } from '@/components/PilotGate';
import SicknessRegistrationModal from '@/components/SicknessRegistrationModal';
import type { VarroaScanResult, ImageQualityResult } from '@/lib/varroa';
import VarroaKnowledgePanel from '@/components/VarroaKnowledgePanel';

export default function NewInspectionPage({ params }: { params: Promise<{ id: string }> }) {
  const [hive, setHive] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Auto-save
  const [inspectionId, setInspectionId] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const inspectionIdRef = useRef<string | null>(null);
  const offlineQueuedRef = useRef(false);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  // Setter til true mens vi går over til en ny inspeksjon (f.eks. "Ny telling").
  // Suppresserer auto-save slik at vi ikke lager en tom inspeksjon når state tømmes.
  const isStartingNewInspectionRef = useRef(false);

  const searchParams = useSearchParams();
  const autoVoice = searchParams.get('autoVoice');
  const isDemoParam = searchParams.get('demo') === '1';
  const [isDemoActive, setIsDemoActive] = useState(isDemoParam);
  const [handsfreeReady, setHandsfreeReady] = useState(false);
  
  const { isOffline, saveInspection } = useOffline();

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

  // Voice State
  const [lastCommand, setLastCommand] = useState<string | null>(null);
  const [notesActive, setNotesActive] = useState(false);
  const notesActiveRef = useRef(false);
  const [history, setHistory] = useState<Array<{ type: string; prev: any }>>([]);
  const historyRef = useRef<Array<{ type: string; prev: any }>>([]);
  const pendingVoiceActionRef = useRef<{ label: string; apply: () => void } | null>(null);
  const [pendingVoiceLabel, setPendingVoiceLabel] = useState<string | null>(null);
  const lastUnknownAtRef = useRef<number>(0);
  const lastUnknownTextRef = useRef<string>('');
  const [queenSide, setQueenSide] = useState<1 | 2>(1);
  const [queenSideDbSupported, setQueenSideDbSupported] = useState<boolean | null>(null);
  useEffect(() => { import('@/utils/voice-alias').then(m => m.loadAliases()); }, []);
  // Prøv å synkronisere ventende varroa-observasjoner når siden lastes.
  useEffect(() => {
    import('@/lib/varroa').then(async ({ replayPendingObservations, getPendingObservations }) => {
      const pending = getPendingObservations();
      if (pending.length === 0) return;
      try {
        const { createClient } = await import('@/utils/supabase/client');
        const supabaseClient = createClient();
        const { replayed, failed } = await replayPendingObservations(supabaseClient);
        if (replayed > 0) {
          setLastCommand(`Synkroniserte ${replayed} ventende varroa-observasjon(er)`);
        }
        if (failed > 0) {
          console.warn(`[varroa] ${failed} observasjoner kunne ikke synkroniseres`);
        }
      } catch (e) {
        console.error('[varroa] replay failed on mount:', e);
      }
    });
  }, []);
  useEffect(() => {
    historyRef.current = history;
  }, [history]);
  useEffect(() => {
    notesActiveRef.current = notesActive;
  }, [notesActive]);
  const [voice2Enabled, setVoice2Enabled] = useState(false);
  const [voice2State, setVoice2State] = useState<'idle' | 'listening' | 'speaking' | 'error'>('idle');
  const [voice2Supported, setVoice2Supported] = useState(false);
  const voice2Ref = useRef<Voice2Engine | null>(null);
  const voice2EnabledRef = useRef<boolean>(false);
  const lastVoice2UnknownAtRef = useRef<number>(0);
  const submitInspectionRef = useRef<() => void>(() => {});
  const goToRelativeHiveRef = useRef<(delta: 1 | -1, engine?: Voice2Engine) => Promise<void>>(async () => {});
  const autoStartedVoice2Ref = useRef(false);

  // Camera previews (state leveres av useInspectionCamera-hooken lengre ned)
  const selectedImageRef = useRef<File | null>(null);
  const filePreviewRef = useRef<Map<File, string>>(new Map());
  const getPreviewUrl = (file: File) => {
    const existing = filePreviewRef.current.get(file);
    if (existing) return existing;
    const url = URL.createObjectURL(file);
    filePreviewRef.current.set(file, url);
    return url;
  };


  const [lastCorrection, setLastCorrection] = useState<{ phrase?: string; similarity?: number } | null>(null);

  const handleVoiceCommand = async (text: string) => {
      const raw = text || '';
      const lower = raw.toLowerCase();
      const isTwoQueen = Boolean((hive as any)?.two_queen_drift);
      if (isTwoQueen) {
          const wantsOne =
            /\b(dronning|side)\s*(1|en|ein|første|forste)\b/.test(lower) ||
            /\b(velg|bytt til|gå til)\s+(dronning|side)\s*(1|en|ein|første|forste)\b/.test(lower);
          const wantsTwo =
            /\b(dronning|side)\s*(2|to|andre)\b/.test(lower) ||
            /\b(velg|bytt til|gå til)\s+(dronning|side)\s*(2|to|andre)\b/.test(lower);
          const nextSide: 1 | 2 | null = wantsOne ? 1 : wantsTwo ? 2 : null;
          if (nextSide && nextSide !== queenSide) {
              setQueenSide(nextSide);
              audio.speak(`Dronning ${nextSide}`);
              setLastCommand(`Dronning ${nextSide}`);
              setTimeout(() => setLastCommand(null), 2500);
              if (notesActive) setNotes(prev => prev + (prev ? '\n' : '') + raw);
              return;
          }
      }
      if (/\b(start|aktiver)\s+(body|bodey)?cam\b/.test(lower) || /\bstart kamera\b/.test(lower)) {
          camera.setCameraActive(true);
          audio.speak('Bodycam aktivert');
          setLastCommand('Bodycam aktivert');
          setTimeout(() => setLastCommand(null), 3000);
          if (notesActive) setNotes(prev => prev + (prev ? '\n' : '') + raw);
          return;
      }
      if (/\b(stopp|deaktiver)\s+(body|bodey)?cam\b/.test(lower) || /\bstopp kamera\b/.test(lower)) {
          camera.setCameraActive(false);
          audio.speak('Bodycam stoppet');
          setLastCommand('Bodycam stoppet');
          setTimeout(() => setLastCommand(null), 3000);
          if (notesActive) setNotes(prev => prev + (prev ? '\n' : '') + raw);
          return;
      }
      if (/\bnotat\b(?!\s*avslutt)/.test(lower)) {
          setNotesActive(true);
          audio.speak('Notat startet');
          setLastCommand('Notat startet');
          setTimeout(() => setLastCommand(null), 3000);
          setNotes(prev => prev + (prev ? '\n' : '') + raw.replace(/^\s*notat[:\-\s]*/i, ''));
          return;
      }
      if (/\b(avslutt notat|notat avsluttet|notat avslutt(et)?)\b/.test(lower)) {
          setNotesActive(false);
          audio.speak('Notat avsluttet');
          setLastCommand('Notat avsluttet');
          setTimeout(() => setLastCommand(null), 3000);
          return;
      }
      if (/\b(avbryt siste|angre siste|undo)\b/.test(lower)) {
          const last = history[history.length - 1];
          if (last) {
              if (last.type === 'queenSeen') setQueenSeen(last.prev);
              if (last.type === 'queenColor') setQueenColor(last.prev);
              if (last.type === 'queenYear') setQueenYear(last.prev);
              if (last.type === 'eggsSeen') setEggsSeen(last.prev);
              if (last.type === 'honeyStores') setHoneyStores(last.prev);
              if (last.type === 'temperament') setTemperament(last.prev);
              if (last.type === 'broodEgg') setBroodEgg(last.prev);
              if (last.type === 'broodLarvae') setBroodLarvae(last.prev);
              if (last.type === 'broodYngel') setBroodYngel(last.prev);
              if (last.type === 'broodDrones') setBroodDrones(last.prev);
              if (last.type === 'broodFrames') setBroodFrames(last.prev);
              if (last.type === 'status') setStatus(last.prev);
              if (last.type === 'temperature') setTemperature(last.prev);
              if (last.type === 'weather') setWeather(last.prev);
              if (last.type === 'photo') {
                  setExtraImages((prev) => {
                      const copy = [...(prev || [])];
                      if (copy.length > 0) {
                        copy.pop();
                        setPhotoCount((n) => Math.max(0, n - 1));
                        return copy;
                      }
                      setSelectedImage(null);
                      setImagePreview(null);
                      setPhotoCount((n) => Math.max(0, n - 1));
                      return null;
                  });
              }
              setHistory(prev => prev.slice(0, -1));
              audio.speak('Siste endring avbrutt');
              setLastCommand('Siste endring avbrutt');
              setTimeout(() => setLastCommand(null), 3000);
              return;
          }
      }
      const { parseVoiceCommand } = await import('@/utils/voice-parser');
      const { analyzeAndCorrect } = await import('@/utils/voice-diagnostics');
      let parsed = parseVoiceCommand(text);
      const res = analyzeAndCorrect(text, parsed);
      parsed = res.parsed;
      const p: any = parsed as any;
      let feedback: string[] = [];
      let scrollTarget: string | null = null;
      const setScrollTarget = (id: string) => {
        if (!scrollTarget) scrollTarget = id;
      };
      if (res.corrected && res.matched) {
          setLastCorrection({ phrase: res.matched, similarity: res.similarity });
          feedback.push(`Tolkning brukt: ${res.matched}`);
      }

      // Action: Take Photo
      if (parsed.action === 'TAKE_PHOTO') {
          setScrollTarget('field-camera');
          const check = camera.checkVoiceCapture(text);
          if (camera.pendingCapture || !check.ok) {
              feedback.push("Bilde er allerede tatt");
          } else if (camera.cameraActive) {
              camera.beginVoiceCapture(text);
              try { pauseVoice2(); } catch {}
              audio.speak('Tar bilde', { resume: false });
              camera.capturePhoto();
          } else {
              // Start camera and schedule capture when ready
              if (!camera.pendingCapture) {
                  camera.beginVoiceCapture(text);
                  try { pauseVoice2(); } catch {}
                  audio.speak('Starter kamera og tar bilde', { resume: false });
                  camera.setPendingCapture(true);
                  camera.setCameraActive(true);
              } else {
                  feedback.push("Kamera starter allerede");
              }
          }
      }

      // Action: Save Inspection
      if (parsed.action === 'SAVE_INSPECTION') {
          setScrollTarget('field-save');
          feedback.push("Lagrer inspeksjon...");
          submitInspection();
      }

      // Update State based on parsed result
      if (parsed.queenSeen !== undefined) {
          setScrollTarget('field-queenSeen');
          setHistory(prev => [...prev, { type: 'queenSeen', prev: queenSeen }]);
          setQueenSeen(parsed.queenSeen ? 'ja' : 'nei');
          feedback.push(parsed.queenSeen ? 'Dronning sett' : 'Ingen dronning');
      }

      if (parsed.queenColor) {
          setScrollTarget('field-queenColor');
          setHistory(prev => [...prev, { type: 'queenColor', prev: queenColor }]);
          markTouched('queenColor');
          setQueenColor(parsed.queenColor);
          feedback.push(`Dronningfarge: ${parsed.queenColor}`);
      }

      if (parsed.queenYear) {
          setScrollTarget('field-queenYear');
          setHistory(prev => [...prev, { type: 'queenYear', prev: queenYear }]);
          markTouched('queenYear');
          setQueenYear(parsed.queenYear);
          feedback.push(`Årgang: ${parsed.queenYear}`);
      }

      if (parsed.eggsSeen !== undefined) {
          setScrollTarget('field-eggsSeen');
          setHistory(prev => [...prev, { type: 'eggsSeen', prev: eggsSeen }]);
          setEggsSeen(parsed.eggsSeen ? 'ja' : 'nei');
          feedback.push(parsed.eggsSeen ? 'Egg sett' : 'Ingen egg');
      }

      if (parsed.honeyStores) {
          setScrollTarget('field-honeyStores');
          setHistory(prev => [...prev, { type: 'honeyStores', prev: honeyStores }]);
          markTouched('honeyStores');
          setHoneyStores(parsed.honeyStores);
          feedback.push(`Honning: ${parsed.honeyStores}`);
      }

      if (parsed.temperament) {
          setScrollTarget('field-temperament');
          setHistory(prev => [...prev, { type: 'temperament', prev: temperament }]);
          markTouched('temperament');
          setTemperament(parsed.temperament);
          feedback.push(`Gemytt: ${parsed.temperament}`);
      }

      const normalizeBrood = (v: any): BroodAmount | null => {
          const s = String(v || '').toLowerCase();
          if (s === 'lite') return 'lite';
          if (s === 'mye') return 'mye';
          if (s === 'normal' || s === 'normalt') return 'normal';
          return null;
      };
      const applyBroodAll = (v: any) => {
          const mapped = String(v || '') === 'darlig' ? 'lite' : String(v || '') === 'bra' ? 'mye' : 'normal';
          setHistory(prev => [...prev, { type: 'broodEgg', prev: broodEgg }]);
          setHistory(prev => [...prev, { type: 'broodLarvae', prev: broodLarvae }]);
          setHistory(prev => [...prev, { type: 'broodYngel', prev: broodYngel }]);
          setHistory(prev => [...prev, { type: 'broodDrones', prev: broodDrones }]);
          markTouched('broodEgg');
          markTouched('broodLarvae');
          markTouched('broodYngel');
          markTouched('broodDrones');
          setBroodEgg(mapped as any);
          setBroodLarvae(mapped as any);
          setBroodYngel(mapped as any);
          setBroodDrones(mapped as any);
          feedback.push(`Yngelleie: ${mapped}`);
      };
      if (p.broodCondition) {
          setScrollTarget('field-brood');
          applyBroodAll(p.broodCondition);
      }
      const eggV = normalizeBrood(p.broodEgg);
      if (eggV) {
          setScrollTarget('field-brood');
          setHistory(prev => [...prev, { type: 'broodEgg', prev: broodEgg }]);
          markTouched('broodEgg');
          setBroodEgg(eggV);
          feedback.push(`Egg: ${eggV}`);
      }
      const larvV = normalizeBrood(p.broodLarvae);
      if (larvV) {
          setScrollTarget('field-brood');
          setHistory(prev => [...prev, { type: 'broodLarvae', prev: broodLarvae }]);
          markTouched('broodLarvae');
          setBroodLarvae(larvV);
          feedback.push(`Larver: ${larvV}`);
      }
      const yngV = normalizeBrood(p.broodYngel);
      if (yngV) {
          setScrollTarget('field-brood');
          setHistory(prev => [...prev, { type: 'broodYngel', prev: broodYngel }]);
          markTouched('broodYngel');
          setBroodYngel(yngV);
          feedback.push(`Yngel: ${yngV}`);
      }
      const droV = normalizeBrood(p.broodDrones);
      if (droV) {
          setScrollTarget('field-brood');
          setHistory(prev => [...prev, { type: 'broodDrones', prev: broodDrones }]);
          markTouched('broodDrones');
          setBroodDrones(droV);
          feedback.push(`Droner: ${droV}`);
      }
      if (p.broodFrames != null && String(p.broodFrames).trim().length > 0) {
          setScrollTarget('field-broodFrames');
          const v = String(p.broodFrames).trim().replace(',', '.');
          setHistory(prev => [...prev, { type: 'broodFrames', prev: broodFrames }]);
          markTouched('broodFrames');
          setBroodFrames(v);
          feedback.push(`Bistyrke: ${v} rammer yngel`);
      }

      if (parsed.status) {
          setScrollTarget('field-status');
          setHistory(prev => [...prev, { type: 'status', prev: status }]);
          markTouched('status');
          setStatus(parsed.status);
          feedback.push(`Status: ${parsed.status}`);
      }

      if (parsed.temperature) {
          setScrollTarget('field-weather');
          setHistory(prev => [...prev, { type: 'temperature', prev: temperature }]);
          setTemperature(parsed.temperature);
          feedback.push(`Temp: ${parsed.temperature}°C`);
      }

      if (parsed.weather) {
          setScrollTarget('field-weather');
          setHistory(prev => [...prev, { type: 'weather', prev: weather }]);
          setWeather(parsed.weather);
          feedback.push(`Vær: ${parsed.weather}`);
      }

      // Show feedback if we understood something
      if (feedback.length > 0) {
          setLastCommand(feedback.join(', '));
          const spoken =
            feedback.length <= 2
              ? feedback.join('. ')
              : `${feedback[0]}. Oppdatert.`;
          audio.speak(spoken);
          if (scrollTarget && typeof window !== 'undefined') {
            const id = scrollTarget;
            setTimeout(() => {
              try {
                const el = document.getElementById(id);
                if (el && typeof el.scrollIntoView === 'function') {
                  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
              } catch {}
            }, 60);
          }
          // Clear feedback after 4s
          setTimeout(() => setLastCommand(null), 4000);
      } else if (!notesActive) {
          const heard = String(raw || '').trim();
          if (heard) {
              const now = Date.now();
              const key = heard.toLowerCase();
              const same = key === lastUnknownTextRef.current;
              if (!same || now - lastUnknownAtRef.current > 6000) {
                  lastUnknownAtRef.current = now;
                  lastUnknownTextRef.current = key;
                  setLastCommand(`Hørte: ${heard}`);
                  audio.speak('Forstod ikke.');
                  setTimeout(() => setLastCommand(null), 3000);
              }
          }
      }

      if (notesActive) {
          setNotes(prev => prev + (prev ? '\n' : '') + raw);
      }
  };

  // Voice2 (ny stemmemotor) — erstatter det gamle useVoiceRecognition-systemet.
  const voice2Listening = voice2State === 'listening';
  const pauseVoice2 = useCallback(() => {
    try { voice2Ref.current?.pause(); } catch {}
  }, []);
  const resumeVoice2 = useCallback(() => {
    try { voice2Ref.current?.resume(); } catch {}
  }, []);

  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(new Date().toTimeString().split(' ')[0].substring(0, 5));
  const [queenSeen, setQueenSeen] = useState<'' | 'ja' | 'nei'>('');
  const [queenColor, setQueenColor] = useState<string>('');
  const [queenYear, setQueenYear] = useState<string>('');
  const [eggsSeen, setEggsSeen] = useState<'' | 'ja' | 'nei'>('');
  const [weatherExpanded, setWeatherExpanded] = useState(false);
  const [queenDetailsExpanded, setQueenDetailsExpanded] = useState(false);
  type BroodAmount = 'lite' | 'normal' | 'mye';
  const [broodEgg, setBroodEgg] = useState<BroodAmount>('normal');
  const [broodLarvae, setBroodLarvae] = useState<BroodAmount>('normal');
  const [broodYngel, setBroodYngel] = useState<BroodAmount>('normal');
  const [broodDrones, setBroodDrones] = useState<BroodAmount>('normal');
  const [broodFrames, setBroodFrames] = useState<string>('');
  const [honeyStores, setHoneyStores] = useState('middels');
  const [temperament, setTemperament] = useState('rolig');
  const [notes, setNotes] = useState('');
  const [speechLog, setSpeechLog] = useState<Array<{ ts: number; text: string }>>([]);
  const speechLogRef = useRef<Array<{ ts: number; text: string }>>([]);
  const [status, setStatus] = useState('OK');
  const [showSicknessModal, setShowSicknessModal] = useState(false);
  const [sicknessMode, setSicknessMode] = useState<'mattilsyn' | 'internal'>('mattilsyn');
  const [showSicknessChoice, setShowSicknessChoice] = useState(false);
  // Felt som er låst av sykemeldingen (én kilde til sannhet).
  // Når sykemelding er utfylt, kan ikke disse feltene endres i inspeksjonen.
  const [sicknessLockedFields, setSicknessLockedFields] = useState<Set<string>>(new Set());

  type PerformedAction = {
    id: string;
    meta?: {
      feedType?: 'nodfor' | 'sukkerlake' | 'annet';
      framesCount?: string;
      queenCellsCount?: string;
      varroaMethod?: string;
      varroaResult?: string;
    };
  };

  const performedActionDefs: Array<{ id: string; label: string; group: string; quick?: boolean }> = [
    { id: 'FEED_GIVEN', label: 'Gitt fôr', group: 'Fôr', quick: true },
    { id: 'VARROA_TREATED', label: 'Behandlet varroa', group: 'Varroa', quick: true },
    { id: 'SUPER_ADDED', label: 'Satt på skattekasse', group: 'Produksjon', quick: true },
    { id: 'HONEY_HARVESTED', label: 'Høstet honning', group: 'Produksjon', quick: true },
    { id: 'QUEEN_CELLS_REMOVED', label: 'Fjernet dronningceller', group: 'Dronning' },
    { id: 'SUPER_REMOVED', label: 'Fjernet skattekasse', group: 'Produksjon' },
    { id: 'FRAMES_ADDED', label: 'Satt inn rammer', group: 'Rammer' },
    { id: 'FRAMES_REMOVED', label: 'Fjernet rammer', group: 'Rammer' },
    { id: 'WAX_REPLACED', label: 'Byttet voks', group: 'Rammer' },
    { id: 'SPLIT_MADE', label: 'Laget avlegger', group: 'Kube' },
    { id: 'HIVE_SPLIT', label: 'Delt kube', group: 'Kube' },
    { id: 'VARROA_TEST_DONE', label: 'Gjennomført varroatest', group: 'Varroa' },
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
    if ((a.id === 'FRAMES_ADDED' || a.id === 'FRAMES_REMOVED') && a.meta?.framesCount) {
      return `${base} (${a.meta.framesCount})`;
    }
    if (a.id === 'QUEEN_CELLS_REMOVED' && a.meta?.queenCellsCount) {
      return `${base} (${a.meta.queenCellsCount})`;
    }
    if (a.id === 'VARROA_TEST_DONE' && (a.meta?.varroaMethod || a.meta?.varroaResult)) {
      const m = a.meta?.varroaMethod ? `${a.meta.varroaMethod}` : '';
      const r = a.meta?.varroaResult ? `${a.meta.varroaResult} midd` : '';
      return `${base} (${[m, r].filter(Boolean).join(', ')})`;
    }
    if (a.id === 'VARROA_TREATED' && (a.meta?.varroaMethod || a.meta?.varroaResult)) {
      const m = a.meta?.varroaMethod ? `${a.meta.varroaMethod}` : '';
      const r = a.meta?.varroaResult ? `${a.meta.varroaResult}` : '';
      return `${base} (${[m, r].filter(Boolean).join(', ')})`;
    }
    return base;
  };

  const [performedActions, setPerformedActions] = useState<PerformedAction[]>([]);
  const [showAllPerformedActions, setShowAllPerformedActions] = useState(false);

  const isPerformed = (id: string) => performedActions.some((a) => a.id === id);
  const togglePerformedAction = (id: string) => {
    setPerformedActions((prev) => {
      const exists = prev.some((a) => a.id === id);
      if (exists) return prev.filter((a) => a.id !== id);
      return [...prev, { id }];
    });
  };

  const setPerformedMeta = (id: string, meta: PerformedAction['meta']) => {
    setPerformedActions((prev) =>
      prev.map((a) => (a.id === id ? { ...a, meta: { ...(a.meta || {}), ...(meta || {}) } } : a))
    );
  };

  // Bygg varroa-notat basert på manuell telling (performed_actions) og/eller LEK-VarroaScan™.
  // Denne legges til i inspeksjonsnotatene slik at tellingene alltid er synlige i historikken,
  // uavhengig av om performed_actions-blobben blir lagret riktig.
  const buildVarroaNotesSuffix = (): string => {
    const parts: string[] = [];
    const varroaTest = performedActions.find((a) => a.id === 'VARROA_TEST_DONE');
    if (varroaTest?.meta?.varroaResult) {
      const method = varroaTest.meta.varroaMethod || '';
      parts.push(`Varroatest${method ? ` (${method})` : ''}: ${varroaTest.meta.varroaResult} midd`);
    }
    const scan = varroaScanRef.current;
    if (scan) {
      parts.push(
        `LEK-VarroaScan™: ${scan.count} midd (est. lav: ${scan.countLow} · høy: ${scan.countHigh}) — risiko: ${scan.risk.label}.`
      );
    }
    // Legg til case-tag slik at inspeksjonen kan kobles til bunnbrett-saken
    // og vise alle tellinger + total i historikken.
    const caseId = lastBoardCaseIdRef.current;
    if (caseId) {
      parts.push(`[[LEK_VARROA_CASE:${caseId}]]`);
    }
    return parts.join('\n');
  };

  const appendVarroaToNotes = (base: string): string => {
    const suffix = buildVarroaNotesSuffix();
    if (!suffix) return base;
    return `${base}${base ? '\n' : ''}${suffix}`;
  };

  /**
   * Renders sub-info (extra fields) for a performed action.
   * Returns null if the action has no sub-info or isn't selected.
   * Used inline, directly below the action button.
   */
  const renderActionSubInfo = (actionId: string) => {
    if (!isPerformed(actionId)) return null;

    if (actionId === 'FRAMES_ADDED') {
      const suggested = Math.max(1, Math.round(10 - (parseFloat(broodFrames || '0') || 0)));
      return (
        <div className="col-span-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
          <label className="text-xs font-bold text-gray-700 uppercase block mb-1">Antall rammer satt inn</label>
          <input
            type="number"
            inputMode="numeric"
            value={performedActions.find((a) => a.id === 'FRAMES_ADDED')?.meta?.framesCount || String(suggested)}
            onChange={(e) => setPerformedMeta('FRAMES_ADDED', { framesCount: e.target.value })}
            placeholder="0"
            className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
          />
          <p className="text-[11px] text-amber-700 mt-1.5">💡 Husk å oppdatere Bistyrke (rammer med yngel).</p>
        </div>
      );
    }

    if (actionId === 'FRAMES_REMOVED') {
      return (
        <div className="col-span-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
          <label className="text-xs font-bold text-gray-700 uppercase block mb-1">Antall rammer fjernet</label>
          <input
            type="number"
            inputMode="numeric"
            value={performedActions.find((a) => a.id === 'FRAMES_REMOVED')?.meta?.framesCount || '1'}
            onChange={(e) => setPerformedMeta('FRAMES_REMOVED', { framesCount: e.target.value })}
            placeholder="0"
            className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
          />
          <p className="text-[11px] text-amber-700 mt-1.5">💡 Husk å oppdatere Bistyrke (rammer med yngel).</p>
        </div>
      );
    }

    if (actionId === 'QUEEN_CELLS_REMOVED') {
      return (
        <div className="col-span-2 border border-gray-200 rounded-lg p-3 bg-gray-50">
          <label className="text-xs font-bold text-gray-700 uppercase block mb-1">Antall dronningceller fjernet</label>
          <input
            type="number"
            inputMode="numeric"
            value={performedActions.find((a) => a.id === 'QUEEN_CELLS_REMOVED')?.meta?.queenCellsCount || ''}
            onChange={(e) => setPerformedMeta('QUEEN_CELLS_REMOVED', { queenCellsCount: e.target.value })}
            placeholder="0"
            className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
          />
        </div>
      );
    }

    if (actionId === 'VARROA_TEST_DONE') {
      return (
        <div className="col-span-2 border border-gray-200 rounded-lg p-3 bg-gray-50 space-y-2">
          <label className="text-xs font-bold text-gray-700 uppercase block mb-1">Varroatest</label>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={performedActions.find((a) => a.id === 'VARROA_TEST_DONE')?.meta?.varroaMethod || 'Sukkerstøv'}
              onChange={(e) => setPerformedMeta('VARROA_TEST_DONE', { varroaMethod: e.target.value })}
              className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
            >
              <option value="">Metode</option>
              <option value="Sukkerstøv">Sukkerstøv</option>
              <option value="Washen">Washen</option>
              <option value="Limlim">Limlim</option>
              <option value="Annet">Annet</option>
            </select>
            <input
              type="number"
              inputMode="numeric"
              value={performedActions.find((a) => a.id === 'VARROA_TEST_DONE')?.meta?.varroaResult || ''}
              onChange={(e) => setPerformedMeta('VARROA_TEST_DONE', { varroaResult: e.target.value })}
              placeholder="Antall midd"
              className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
            />
          </div>
        </div>
      );
    }

    if (actionId === 'VARROA_TREATED') {
      return (
        <div className="col-span-2 border border-gray-200 rounded-lg p-3 bg-gray-50 space-y-2">
          <label className="text-xs font-bold text-gray-700 uppercase block mb-1">Varroabehandling</label>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={performedActions.find((a) => a.id === 'VARROA_TREATED')?.meta?.varroaMethod || ''}
              onChange={(e) => setPerformedMeta('VARROA_TREATED', { varroaMethod: e.target.value })}
              className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
            >
              <option value="">Metode</option>
              <option value="Amitraz">Amitraz (ApiVar/Bayan)</option>
              <option value="Bayer">Bayer (Perizin)</option>
              <option value="Oxalsyre">Oxalsyre</option>
              <option value="Myreas">Myreas</option>
              <option value="Termisk">Termisk (røyking)</option>
              <option value="Annet">Annet</option>
            </select>
            <select
              value={performedActions.find((a) => a.id === 'VARROA_TREATED')?.meta?.varroaResult || ''}
              onChange={(e) => setPerformedMeta('VARROA_TREATED', { varroaResult: e.target.value })}
              className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm"
            >
              <option value="">Resultat</option>
              <option value="Effektiv">Effektiv</option>
              <option value="Delvis effektiv">Delvis effektiv</option>
              <option value="Mistenkt">Mistenkt</option>
              <option value="Vent">Vent</option>
            </select>
          </div>
          <p className="text-[11px] text-amber-700">💡 Etter behandling bør det gjøres en ny varroatest for å måle effekten.</p>
        </div>
      );
    }

    return null;
  };


  useEffect(() => {
    voice2EnabledRef.current = voice2Enabled;
  }, [voice2Enabled]);

  useEffect(() => {
    speechLogRef.current = speechLog;
  }, [speechLog]);

  const appendNote = useCallback((line: string) => {
    const l = String(line || '').trim();
    if (!l) return;
    setNotes((prev) => (prev ? `${prev}\n${l}` : l));
  }, []);

  const appendSpeechLog = useCallback((text: string) => {
    const t = String(text || '').trim();
    if (!t) return;
    const entry = { ts: Date.now(), text: t };
    setSpeechLog((prev) => {
      const next = [...prev, entry];
      return next.length > 250 ? next.slice(next.length - 250) : next;
    });
  }, []);

  const buildVoiceLogTag = useCallback((entries: Array<{ ts: number; text: string }>) => {
    const safe = (entries || [])
      .filter(Boolean)
      .map((e) => ({ ts: Number(e.ts || 0), text: String(e.text || '').trim() }))
      .filter((e) => e.text)
      .slice(-200);
    if (safe.length === 0) return '';
    try {
      return `[[LEK_VOICE_LOG:${encodeURIComponent(JSON.stringify(safe))}]]`;
    } catch {
      return '';
    }
  }, []);

  const upsertPerformedAction = useCallback((id: string, meta?: PerformedAction['meta']) => {
    const mid = String(id || '').trim();
    if (!mid) return;
    setPerformedActions((prev) => {
      const exists = prev.some((a) => a.id === mid);
      if (!exists) return [...prev, meta ? { id: mid, meta } : { id: mid }];
      if (!meta) return prev;
      return prev.map((a) => (a.id === mid ? { ...a, meta: { ...(a.meta || {}), ...(meta || {}) } } : a));
    });
  }, []);

  const handleVoice2Text = useCallback(async (text: string) => {
    const engine = voice2Ref.current;
    if (!engine) return;
    appendSpeechLog(text);
    const rawText = String(text || '').trim();
    const { parseVoice2Intent } = await import('@/voice2/parse');
    const { getVoice2AliasIntent } = await import('@/voice2/alias-store');
    const parsed = parseVoice2Intent(text) as any;
    const fromAlias = parsed?.type === 'UNKNOWN' ? getVoice2AliasIntent(text) : null;
    const intent = (fromAlias && typeof fromAlias === 'object' && typeof (fromAlias as any).type === 'string'
      ? (fromAlias as any)
      : parsed) as any;

    const clearPending = () => {
      pendingVoiceActionRef.current = null;
      setPendingVoiceLabel(null);
    };

    const requestConfirm = async (label: string, apply: () => void) => {
      pendingVoiceActionRef.current = { label, apply };
      setPendingVoiceLabel(label);
      setLastCommand(`Bekreft: ${label}`);
      await engine.speak(`${label}. Bekreft?`);
      setTimeout(() => setLastCommand(null), 4000);
    };

    if (intent.type === 'CONFIRM') {
      const pending = pendingVoiceActionRef.current;
      if (!pending) {
        setLastCommand('Ingenting å bekrefte');
        await engine.speak('Ingenting å bekrefte.');
        setTimeout(() => setLastCommand(null), 2500);
        return;
      }
      clearPending();
      try {
        pending.apply();
      } catch {}
      setLastCommand('Bekreftet');
      await engine.speak('Bekreftet.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'CANCEL') {
      if (pendingVoiceActionRef.current) {
        clearPending();
        setLastCommand('Avbrutt');
        await engine.speak('Avbrutt.');
        setTimeout(() => setLastCommand(null), 2500);
        return;
      }
    }

    if (intent.type === 'UNDO_LAST') {
      const h = historyRef.current || [];
      const last = h[h.length - 1];
      if (!last) {
        setLastCommand('Ingenting å angre');
        await engine.speak('Ingenting å angre.');
        setTimeout(() => setLastCommand(null), 2500);
        return;
      }
      setHistory((prev) => prev.slice(0, -1));
      if (last.type === 'queenSeen') setQueenSeen(last.prev);
      if (last.type === 'queenColor') setQueenColor(last.prev);
      if (last.type === 'queenYear') setQueenYear(last.prev);
      if (last.type === 'eggsSeen') setEggsSeen(last.prev);
      if (last.type === 'honeyStores') setHoneyStores(last.prev);
      if (last.type === 'temperament') setTemperament(last.prev);
      if (last.type === 'broodEgg') setBroodEgg(last.prev);
      if (last.type === 'broodLarvae') setBroodLarvae(last.prev);
      if (last.type === 'broodYngel') setBroodYngel(last.prev);
      if (last.type === 'broodDrones') setBroodDrones(last.prev);
      if (last.type === 'broodFrames') setBroodFrames(last.prev);
      if (last.type === 'status') setStatus(last.prev);
      if (last.type === 'temperature') setTemperature(last.prev);
      if (last.type === 'weather') setWeather(last.prev);
      if (last.type === 'notes') setNotes(last.prev);
      if (last.type === 'performedActions') setPerformedActions(last.prev);
      if (last.type === 'showAllPerformedActions') setShowAllPerformedActions(last.prev);
      setLastCommand('Angret');
      await engine.speak('Angret.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'NOTES_START') {
      setNotesActive(true);
      const stripped = rawText.replace(/^\s*notat(er)?[:\-\s]*/i, '').trim();
      if (stripped) {
        setNotes((prev) => {
          setHistory((h) => [...h, { type: 'notes', prev }]);
          return prev ? `${prev}\n${stripped}` : stripped;
        });
      }
      setLastCommand('Notater');
      await engine.speak('Notater.');
      setTimeout(() => setLastCommand(null), 3500);
      return;
    }

    if (intent.type === 'NOTES_STOP') {
      setNotesActive(false);
      setLastCommand('Notat slutt');
      await engine.speak('Notat slutt.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (pendingVoiceActionRef.current) {
      setLastCommand(`Bekreft: ${pendingVoiceActionRef.current.label}`);
      await engine.speak('Bekreft?');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'UNKNOWN') {
      if (notesActiveRef.current && rawText) {
        setNotes((prev) => {
          setHistory((h) => [...h, { type: 'notes', prev }]);
          return prev ? `${prev}\n${rawText}` : rawText;
        });
        setLastCommand('Notert');
        setTimeout(() => setLastCommand(null), 1200);
        return;
      }
      const now = Date.now();
      if (now - lastVoice2UnknownAtRef.current > 9000) {
        lastVoice2UnknownAtRef.current = now;
        setLastCommand(`Hørte: ${rawText}`);
        await engine.speak('Forstod ikke.');
        setTimeout(() => setLastCommand(null), 2500);
      }
      return;
    }

    if (intent.type === 'SHOW_MORE_ACTIONS') {
      setShowAllPerformedActions((prev) => {
        setHistory((h) => [...h, { type: 'showAllPerformedActions', prev }]);
        return true;
      });
      setLastCommand('Viser flere handlinger');
      await engine.speak('Viser flere.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'HIDE_MORE_ACTIONS') {
      setShowAllPerformedActions((prev) => {
        setHistory((h) => [...h, { type: 'showAllPerformedActions', prev }]);
        return false;
      });
      setLastCommand('Skjuler flere handlinger');
      await engine.speak('Skjuler flere.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'RESET_ACTIONS') {
      setPerformedActions((prev) => {
        setHistory((h) => [...h, { type: 'performedActions', prev }]);
        return [];
      });
      setLastCommand('Handlinger nullstilt');
      await engine.speak('Nullstilt.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'NEXT_HIVE') {
      await goToRelativeHiveRef.current(1, engine);
      return;
    }

    if (intent.type === 'PREV_HIVE') {
      await goToRelativeHiveRef.current(-1, engine);
      return;
    }

    if (intent.type === 'TEMPERATURE') {
      const c = Number(intent.celsius);
      if (Number.isFinite(c)) {
        setTemperature((prev) => {
          setHistory((h) => [...h, { type: 'temperature', prev }]);
          return String(Math.round(c));
        });
        setLastCommand(`Temperatur: ${Math.round(c)}°C`);
        await engine.speak(`Temperatur: ${Math.round(c)} grader.`);
        setTimeout(() => setLastCommand(null), 2500);
      }
      return;
    }

    if (intent.type === 'WEATHER') {
      const w = String(intent.weather || '').trim();
      if (w) {
        setWeather((prev) => {
          setHistory((h) => [...h, { type: 'weather', prev }]);
          return w;
        });
        setLastCommand(`Vær: ${w}`);
        await engine.speak(`Vær: ${w}.`);
        setTimeout(() => setLastCommand(null), 2500);
      }
      return;
    }

    if (intent.type === 'PERFORMED_ACTION') {
      const id = String(intent.id || '').trim();
      if (!id) return;
      const def = performedActionDefs.find((d) => d.id === id);
      const label = def?.label || id;
      const risky = new Set(['QUEEN_REPLACED', 'SPLIT_MADE', 'HIVE_SPLIT']);
      const apply = () => {
        setPerformedActions((prev) => {
          setHistory((h) => [...h, { type: 'performedActions', prev }]);
          const exists = prev.some((a) => a.id === id);
          if (!exists) return [...prev, intent.meta ? { id, meta: intent.meta } : { id }];
          if (!intent.meta) return prev;
          return prev.map((a) => (a.id === id ? { ...a, meta: { ...(a.meta || {}), ...(intent.meta || {}) } } : a));
        });
      };
      if (risky.has(id)) {
        await requestConfirm(label, apply);
        return;
      }
      apply();
      setLastCommand(label);
      await engine.speak(`${label}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'QUEEN_SEEN') {
      setQueenSeen((prev) => {
        setHistory((h) => [...h, { type: 'queenSeen', prev }]);
        return 'ja';
      });
      setLastCommand('Dronning sett');
      await engine.speak('Dronning sett.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'QUEEN_NOT_SEEN') {
      setQueenSeen((prev) => {
        setHistory((h) => [...h, { type: 'queenSeen', prev }]);
        return 'nei';
      });
      setLastCommand('Ingen dronning');
      await engine.speak('Ingen dronning.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'QUEEN_COLOR') {
      const mapped =
        intent.color === 'hvit'
          ? 'Hvit'
          : intent.color === 'gul'
            ? 'Gul'
            : intent.color === 'rod'
              ? 'Rød'
              : intent.color === 'gronn'
                ? 'Grønn'
                : 'Blå';
      setQueenColor((prev) => {
        setHistory((h) => [...h, { type: 'queenColor', prev }]);
        return mapped;
      });
      setLastCommand(`Dronningfarge: ${mapped}`);
      await engine.speak(`Dronningfarge: ${mapped}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'QUEEN_YEAR') {
      const y = Number((intent as any).year);
      if (Number.isFinite(y)) {
        const year = Math.max(2000, Math.min(2100, Math.round(y)));
        setQueenYear((prev) => {
          setHistory((h) => [...h, { type: 'queenYear', prev }]);
          return String(year);
        });
        setLastCommand(`Årgang: ${year}`);
        await engine.speak(`Årgang ${year}.`);
        setTimeout(() => setLastCommand(null), 2500);
      }
      return;
    }

    if (intent.type === 'EGGS_SEEN') {
      setEggsSeen((prev) => {
        setHistory((h) => [...h, { type: 'eggsSeen', prev }]);
        return 'ja';
      });
      setLastCommand('Egg sett');
      await engine.speak('Egg sett.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'EGGS_NOT_SEEN') {
      setEggsSeen((prev) => {
        setHistory((h) => [...h, { type: 'eggsSeen', prev }]);
        return 'nei';
      });
      setLastCommand('Ingen egg');
      await engine.speak('Ingen egg.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'BROOD_EGG') {
      setBroodEgg((prev) => {
        setHistory((h) => [...h, { type: 'broodEgg', prev }]);
        return intent.amount;
      });
      setLastCommand(`Egg: ${intent.amount}`);
      await engine.speak(`Egg: ${intent.amount}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'BROOD_LARVAE') {
      setBroodLarvae((prev) => {
        setHistory((h) => [...h, { type: 'broodLarvae', prev }]);
        return intent.amount;
      });
      setLastCommand(`Larver: ${intent.amount}`);
      await engine.speak(`Larver: ${intent.amount}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'BROOD_YNGEL') {
      setBroodYngel((prev) => {
        setHistory((h) => [...h, { type: 'broodYngel', prev }]);
        return intent.amount;
      });
      setLastCommand(`Yngel: ${intent.amount}`);
      await engine.speak(`Yngel: ${intent.amount}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'BROOD_DRONES') {
      setBroodDrones((prev) => {
        setHistory((h) => [...h, { type: 'broodDrones', prev }]);
        return intent.amount;
      });
      setLastCommand(`Droner: ${intent.amount}`);
      await engine.speak(`Droner: ${intent.amount}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'BROOD_FRAMES') {
      const n = Number((intent as any).count);
      if (Number.isFinite(n)) {
        const count = Math.max(0, Math.min(30, Math.round(n)));
        setBroodFrames((prev) => {
          setHistory((h) => [...h, { type: 'broodFrames', prev }]);
          return String(count);
        });
        setLastCommand(`Rammer: ${count}`);
        await engine.speak(`Rammer ${count}.`);
        setTimeout(() => setLastCommand(null), 2500);
      }
      return;
    }

    if (intent.type === 'HONEY_STORES') {
      const mapped = intent.level;
      setHoneyStores((prev) => {
        setHistory((h) => [...h, { type: 'honeyStores', prev }]);
        return mapped;
      });
      setLastCommand(`Honning: ${mapped}`);
      await engine.speak(`Honning: ${mapped}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'TEMPERAMENT') {
      const mapped = intent.temperament;
      setTemperament((prev) => {
        setHistory((h) => [...h, { type: 'temperament', prev }]);
        return mapped;
      });
      setLastCommand(`Gemytt: ${mapped}`);
      await engine.speak(`Gemytt: ${mapped}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'STATUS') {
      const next = String(intent.status || '').trim();
      const isRisky = /\bbytt\b/i.test(next) || /\bsykdom\b/i.test(next) || /\bdød\b/i.test(next);
      const apply = () => {
        setStatus((prev) => {
          setHistory((h) => [...h, { type: 'status', prev }]);
          return next || prev;
        });
      };
      if (isRisky) {
        await requestConfirm(`Status ${next}`, apply);
        return;
      }
      apply();
      setLastCommand(`Status: ${next}`);
      await engine.speak(`Status: ${next}.`);
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'FEED_LOW') {
      appendNote('Lite fôr.');
      setLastCommand('Lite fôr registrert');
      await engine.speak('Lite fôr.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'FEED_GIVEN') {
      upsertPerformedAction('FEED_GIVEN', { feedType: intent.feedType });
      setLastCommand(intent.feedType === 'sukkerlake' ? 'Ga sukkerlake' : 'Gitt fôr');
      await engine.speak(intent.feedType === 'sukkerlake' ? 'Ga sukkerlake.' : 'Gitt fôr.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'VARROA_NONE') {
      appendNote('Ingen varroa.');
      setLastCommand('Ingen varroa');
      await engine.speak('Ingen varroa.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'VARROA_SUSPECT') {
      setStatus('Varroa mistanke');
      setLastCommand('Varroa mistanke');
      await engine.speak('Varroa mistanke.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'VARROA_TREATED') {
      upsertPerformedAction('VARROA_TREATED');
      setLastCommand('Varroa behandlet');
      await engine.speak('Varroa behandlet.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'TAKE_PHOTO') {
      camera.setCameraActive(true);
      camera.setPendingCapture(true);
      setLastCommand('Tar bilde');
      await engine.speak('Tar bilde.');
      setTimeout(() => setLastCommand(null), 2500);
      return;
    }

    if (intent.type === 'SAVE_INSPECTION') {
      setLastCommand('Lagrer inspeksjon');
      setTimeout(() => {
        try {
          submitInspectionRef.current();
        } catch {}
      }, 50);
      setTimeout(() => setLastCommand(null), 3000);
      return;
    }
  }, [appendNote, appendSpeechLog, upsertPerformedAction]);

  const handleVoice2TextRef = useRef<(text: string) => void>(() => {});
  useEffect(() => {
    handleVoice2TextRef.current = (t: string) => {
      void handleVoice2Text(t);
    };
  }, [handleVoice2Text]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (voice2Ref.current) return;
    const engine = new Voice2Engine({
      onText: (t) => {
        try {
          handleVoice2TextRef.current(t);
        } catch {}
      },
      onState: (s) => setVoice2State(s),
      onError: () => setVoice2State('error'),
    });
    voice2Ref.current = engine;
    setVoice2Supported(engine.isSupported());
    void import('@/voice2/alias-store').then(m => m.loadVoice2Aliases());
    return () => {
      try {
        engine.stop();
      } catch {}
    };
  }, []);

  useEffect(() => {
    if (autoVoice !== '1') return;
    if (autoStartedVoice2Ref.current) return;
    if (!voice2Supported) return;
    const engine = voice2Ref.current;
    if (!engine) return;
    autoStartedVoice2Ref.current = true;
    setHandsfreeReady(true);
    setVoice2Enabled(true);
    try {
      engine.start();
    } catch {}
  }, [autoVoice, voice2Supported]);
  
  // Weather State
  const [weather, setWeather] = useState('');
  const [temperature, setTemperature] = useState('');
  const [weatherPlace, setWeatherPlace] = useState<string>('');
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [coordinates, setCoordinates] = useState<{lat: number, lng: number} | null>(null);

  // Image Upload State
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [extraImages, setExtraImages] = useState<File[] | null>(null);
  const [photoCount, setPhotoCount] = useState(0);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  // LEK-VarroaScan™ — pilot: telle midd på bunnbrett
  const [varroaScan, setVarroaScan] = useState<VarroaScanResult | null>(null);
  const [varroaImage, setVarroaImage] = useState<File | null>(null);
  const [varroaImageUrl, setVarroaImageUrl] = useState<string | null>(null);
  const [varroaAnnotatedUrl, setVarroaAnnotatedUrl] = useState<string | null>(null);
  const [varroaLoading, setVarroaLoading] = useState(false);
  const [varroaError, setVarroaError] = useState<string | null>(null);
  const [varroaQuality, setVarroaQuality] = useState<ImageQualityResult | null>(null);
  const varroaFileInputRef = useRef<HTMLInputElement | null>(null);
  const lastVarroaScanAt = useRef<number>(0);
  const MIN_SCAN_INTERVAL_MS = 30_000;
  // Refs slik at persistInspection alltid leser de NYESTE varroa-verdiene (unngår stale closure).
  // OBS: IKKE bruk useEffect for å synkronisere disse med state — det ville ført til at
  // refene nulles når setVarroaScan(null) kalles (f.eks. ved avslutt sak), og da ville
  // den debouncede auto-saven skrive over inspections.notes UTEN varroa-resultatet.
  // Refene settes direkte der state endres (runVarroaScan, clearVarroaScan, osv.).
  const varroaScanRef = useRef<VarroaScanResult | null>(null);
  const varroaImageUrlRef = useRef<string | null>(null);
  const varroaAnnotatedUrlRef = useRef<string | null>(null);

  // Bunnbrett-sak (case) — en aktiv sak per kube. Bruker eksisterende
  // bistyrke (broodFrames) fra inspeksjonen som utgangspunkt.
  const [boardCase, setBoardCase] = useState<{
    id: string;
    board_inserted_at: string;
    brood_frames: number | null;
  } | null>(null);
  const [boardInserting, setBoardInserting] = useState(false);
  // Daglige tellinger innenfor en aktiv bunnbrett-sak
  const [caseObservations, setCaseObservations] = useState<any[]>([]);
  // Holder på siste kjente case-id selv etter at saken er avsluttet,
  // slik at [[LEK_VARROA_CASE:id]]-taggen blir med i inspeksjonsnotatene.
  const lastBoardCaseIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (boardCase?.id) lastBoardCaseIdRef.current = boardCase.id;
  }, [boardCase]);
  // Om siste skanning allerede er lagret som en case-observasjon (for å unngå duplikat i save-flow)
  const [caseObservationSaved, setCaseObservationSaved] = useState(false);
  // Lyd & TTS (AudioContext, server-TTS, nettleser-tale)
  const audio = useInspectionAudio({
    isListening: voice2Listening,
    isOffline,
    pauseListening: pauseVoice2,
    resumeListening: resumeVoice2,
  });

  // Kamera (stream, bilde-uttak, tale-utløste bilder)
  const onPhotoCaptured = (file: File) => {
    const nextPreviewUrl = getPreviewUrl(file);
    setPhotoCount((n) => n + 1);
    setSelectedImage((prev) => {
      if (!prev) return file;
      setExtraImages((old) => (old ? [...old, file] : [file]));
      return prev;
    });
    setImagePreview((prev) => prev || nextPreviewUrl);
  };
  const camera = useInspectionCamera({
    onPhotoCaptured,
    onCommand: setLastCommand,
    speak: audio.speak,
    photoCount,
  });

  const [uploadingImage, setUploadingImage] = useState(false);
  const [zoomImageSrc, setZoomImageSrc] = useState<string | null>(null);
  const [zoomScale, setZoomScale] = useState(1);

  const supabase = createClient();
  const router = useRouter();
  const { id } = use(params);

  const [apiaryHives, setApiaryHives] = useState<Array<{ id: string; hive_number: any; name: any }>>([]);
  const apiaryHivesRef = useRef<Array<{ id: string; hive_number: any; name: any }>>([]);
  useEffect(() => {
    apiaryHivesRef.current = apiaryHives;
  }, [apiaryHives]);

  useEffect(() => {
    const apiaryId = String((hive as any)?.apiary_id || '').trim();
    if (!apiaryId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await supabase
          .from('hives')
          .select('id,hive_number,name')
          .eq('apiary_id', apiaryId)
          .order('hive_number', { ascending: true });
        if (cancelled) return;
        if (res.data && Array.isArray(res.data) && res.data.length > 0) {
          setApiaryHives(res.data as any);
          return;
        }
      } catch {}
      try {
        if (typeof window === 'undefined') return;
        const raw = window.localStorage.getItem('offline_data');
        if (!raw) return;
        const parsed = JSON.parse(raw);
        const all = Array.isArray(parsed?.hives) ? parsed.hives : [];
        const filtered = all
          .filter((x: any) => String(x?.apiary_id || '').trim() === apiaryId)
          .map((x: any) => ({ id: x?.id, hive_number: x?.hive_number, name: x?.name }))
          .filter((x: any) => String(x?.id || '').trim());
        if (cancelled) return;
        if (filtered.length > 0) {
          filtered.sort((a: any, b: any) => Number(a?.hive_number || 0) - Number(b?.hive_number || 0));
          setApiaryHives(filtered as any);
        }
      } catch {}
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase, (hive as any)?.apiary_id]);

  const goToRelativeHive = useCallback(
    async (delta: 1 | -1, engine?: Voice2Engine) => {
      let list = apiaryHivesRef.current || [];
      if (list.length === 0) {
        try {
          if (typeof window !== 'undefined') {
            const apiaryId = String((hive as any)?.apiary_id || '').trim();
            const raw = window.localStorage.getItem('offline_data');
            if (apiaryId && raw) {
              const parsed = JSON.parse(raw);
              const all = Array.isArray(parsed?.hives) ? parsed.hives : [];
              const filtered = all
                .filter((x: any) => String(x?.apiary_id || '').trim() === apiaryId)
                .map((x: any) => ({ id: x?.id, hive_number: x?.hive_number, name: x?.name }))
                .filter((x: any) => String(x?.id || '').trim());
              filtered.sort((a: any, b: any) => Number(a?.hive_number || 0) - Number(b?.hive_number || 0));
              if (filtered.length > 0) {
                list = filtered as any;
                setApiaryHives(filtered as any);
              }
            }
          }
        } catch {}
      }
      const currentId = String(id || '').trim();
      const idx = list.findIndex((x) => String((x as any)?.id || '').trim() === currentId);
      const next = idx >= 0 ? list[idx + delta] : null;
      const nextId = String((next as any)?.id || '').trim();
      if (!nextId) {
        setLastCommand('Ingen flere bikuber');
        if (engine) await engine.speak('Ingen flere bikuber.');
        setTimeout(() => setLastCommand(null), 2500);
        return;
      }
      const label = (next as any)?.hive_number ? `Bikube ${(next as any).hive_number}` : 'Neste bikube';
      setLastCommand(label);
      if (engine) await engine.speak(label);
      setTimeout(() => {
        try {
          router.push(`/hives/${nextId}/new-inspection?${isDemoActive ? 'demo=1&' : ''}autoVoice=1`);
        } catch {}
      }, 120);
      setTimeout(() => setLastCommand(null), 3000);
    },
    [isDemoActive, id, router]
  );

  useEffect(() => {
    goToRelativeHiveRef.current = goToRelativeHive;
  }, [goToRelativeHive]);

  useEffect(() => {
    const shouldHold = Boolean(voice2Enabled || handsfreeReady || camera.cameraActive);
    if (!shouldHold) return;
    const navAny = navigator as any;
    const lockApi = navAny?.wakeLock;
    if (!lockApi?.request) return;
    let lock: any = null;
    let cancelled = false;
    (async () => {
      try {
        lock = await lockApi.request('screen');
      } catch {}
    })();
    const onVis = () => {
      if (cancelled) return;
      if (document.visibilityState !== 'visible') return;
      if (lock) return;
      (async () => {
        try {
          lock = await lockApi.request('screen');
        } catch {}
      })();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      try {
        lock?.release?.();
      } catch {}
      lock = null;
    };
  }, [voice2Enabled, handsfreeReady, camera.cameraActive]);

  type StickyKey =
    | 'queenColor'
    | 'queenYear'
    | 'broodEgg'
    | 'broodLarvae'
    | 'broodYngel'
    | 'broodDrones'
    | 'broodFrames'
    | 'honeyStores'
    | 'temperament'
    | 'status';

  const touchedRef = useRef<Record<StickyKey, boolean>>({
    queenColor: false,
    queenYear: false,
    broodEgg: false,
    broodLarvae: false,
    broodYngel: false,
    broodDrones: false,
    broodFrames: false,
    honeyStores: false,
    temperament: false,
    status: false,
  });

  const markTouched = (key: StickyKey) => {
    touchedRef.current[key] = true;
  };

  const prefillKeyRef = useRef<string>('');
  const savedSidesRef = useRef<Record<1 | 2, boolean>>({ 1: false, 2: false });

  type SideDraft = {
    queenSeen: '' | 'ja' | 'nei';
    eggsSeen: '' | 'ja' | 'nei';
    queenColor: string;
    queenYear: string;
    broodEgg: BroodAmount;
    broodLarvae: BroodAmount;
    broodYngel: BroodAmount;
    broodDrones: BroodAmount;
    broodFrames: string;
    honeyStores: string;
    temperament: string;
    notes: string;
    status: string;
    selectedImage: File | null;
    extraImages: File[] | null;
    photoCount: number;
    imagePreview: string | null;
    touched: Record<StickyKey, boolean>;
  };

  const sideDraftsRef = useRef<Record<1 | 2, SideDraft | null>>({ 1: null, 2: null });
  const prevQueenSideRef = useRef<1 | 2>(1);

  const captureSideDraft = (): SideDraft => {
    return {
      queenSeen,
      eggsSeen,
      queenColor,
      queenYear,
      broodEgg,
      broodLarvae,
      broodYngel,
      broodDrones,
      broodFrames,
      honeyStores,
      temperament,
      notes,
      status,
      selectedImage,
      extraImages,
      photoCount,
      imagePreview,
      touched: { ...touchedRef.current },
    };
  };

  const applySideDraft = (d: SideDraft) => {
    touchedRef.current = { ...d.touched };
    setQueenSeen(d.queenSeen);
    setEggsSeen(d.eggsSeen);
    setQueenColor(d.queenColor);
    setQueenYear(d.queenYear);
    setBroodEgg(d.broodEgg);
    setBroodLarvae(d.broodLarvae);
    setBroodYngel(d.broodYngel);
    setBroodDrones(d.broodDrones);
    setBroodFrames(d.broodFrames);
    setHoneyStores(d.honeyStores);
    setTemperament(d.temperament);
    setNotes(d.notes);
    setStatus(d.status);
    setSelectedImage(d.selectedImage);
    setExtraImages(d.extraImages);
    setPhotoCount(d.photoCount);
    setImagePreview(d.imagePreview);
  };

  const resetForSide = () => {
    touchedRef.current = {
      queenColor: false,
      queenYear: false,
      broodEgg: false,
      broodLarvae: false,
      broodYngel: false,
      broodDrones: false,
      broodFrames: false,
      honeyStores: false,
      temperament: false,
      status: false,
    };
    setQueenSeen('');
    setEggsSeen('');
    setQueenColor('');
    setQueenYear('');
    setBroodEgg('normal');
    setBroodLarvae('normal');
    setBroodYngel('normal');
    setBroodDrones('normal');
    setBroodFrames('');
    setHoneyStores('middels');
    setTemperament('rolig');
    setNotes('');
    setStatus('OK');
    setSelectedImage(null);
    setExtraImages(null);
    setPhotoCount(0);
    setImagePreview(null);
  };

  useEffect(() => {
    prefillKeyRef.current = '';
    savedSidesRef.current = { 1: false, 2: false };
    sideDraftsRef.current = { 1: null, 2: null };
    prevQueenSideRef.current = 1;
    touchedRef.current = {
      queenColor: false,
      queenYear: false,
      broodEgg: false,
      broodLarvae: false,
      broodYngel: false,
      broodDrones: false,
      broodFrames: false,
      honeyStores: false,
      temperament: false,
      status: false,
    };
    setQueenSeen('');
    setEggsSeen('');
    setQueenSide(1);
    setQueenSideDbSupported(null);
  }, [id]);

  useEffect(() => {
    const isTwoQueen = Boolean((hive as any)?.two_queen_drift);
    if (!isTwoQueen) return;
    if (prevQueenSideRef.current === queenSide) return;

    const prev = prevQueenSideRef.current;
    sideDraftsRef.current[prev] = captureSideDraft();
    prevQueenSideRef.current = queenSide;

    const nextDraft = sideDraftsRef.current[queenSide];
    if (nextDraft) {
      applySideDraft(nextDraft);
      return;
    }

    resetForSide();
  }, [
    hive,
    queenSide,
    queenSeen,
    eggsSeen,
    queenColor,
    queenYear,
    broodEgg,
    broodLarvae,
    broodYngel,
    broodDrones,
    broodFrames,
    honeyStores,
    temperament,
    notes,
    status,
    selectedImage,
    extraImages,
    photoCount,
    imagePreview,
  ]);

  useEffect(() => {
    try {
      if (typeof window === 'undefined') return;
      setHandsfreeReady(localStorage.getItem('handsfree_setup_done') === '1');
    } catch {}
  }, []);

  useEffect(() => {
    fetchHiveAndWeather();
  }, [id]);

  useEffect(() => {
    import('@/utils/voice-alias').then(m => m.loadAliases());
  }, []);

  // Tale-annonsering (bruker voice2 hvis tilgjengelig, ellers server/nettleser-TTS)
  const announce = useCallback((text: string, opts?: { resume?: boolean }) => {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    if (voice2EnabledRef.current && voice2Ref.current) {
      try {
        void voice2Ref.current.speak(trimmed);
      } catch {}
      return;
    }
    try {
      audio.speak(trimmed, opts);
    } catch {}
  }, [audio]);


  useEffect(() => {
    selectedImageRef.current = selectedImage;
  }, [selectedImage]);

  useEffect(() => {
    return () => {
      try {
        Array.from(filePreviewRef.current.values()).forEach((url) => {
          try {
            URL.revokeObjectURL(url);
          } catch {}
        });
      } catch {}
      filePreviewRef.current.clear();
    };
  }, []);

  // Last aktiv bunnbrett-sak (hvis noen) for denne kuben.
  useEffect(() => {
    if (isOffline) return;
    if (isDemoActive) return;
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase
          .from('varroa_board_cases')
          .select('id, board_inserted_at, brood_frames')
          .eq('hive_id', id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        if (!error && data) {
          setBoardCase(data as any);
          // Last eksisterende tellinger i denne saken
          try {
            const { data: obs } = await supabase
              .from('varroa_observations')
              .select('id, observed_at, mite_count, exposure_duration_h, brood_frames')
              .eq('case_id', data.id)
              .order('observed_at', { ascending: true });
            if (!cancelled && obs) setCaseObservations(obs);
          } catch {}
        }
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [supabase, id, isOffline, isDemoActive]);

  useEffect(() => {
    if (isOffline) return;
    if (isDemoActive) return;
    if (!hive) return;
    const isTwoQueen = Boolean((hive as any)?.two_queen_drift);
    const key = `${id}:${isTwoQueen ? queenSide : 0}`;
    if (prefillKeyRef.current === key) return;
    prefillKeyRef.current = key;

    const run = async () => {
      try {
        const isMissingColumn = (err: any, col: string) => {
          const code = String(err?.code || '');
          const msg = String(err?.message || err || '').toLowerCase();
          return code === '42703' || msg.includes(`column \"${col}\"`) || (msg.includes(col) && msg.includes('does not exist'));
        };

        let data: any[] | null = null;
        if (isTwoQueen) {
          const res = await supabase
            .from('inspections')
            .select('queen_color, queen_year, brood_condition, honey_stores, temperament, status, created_at, queen_side')
            .eq('hive_id', id)
            .eq('queen_side', queenSide)
            .order('created_at', { ascending: false })
            .limit(25);

          if (res.error && isMissingColumn(res.error, 'queen_side')) {
            setQueenSideDbSupported(false);
            const fallback = await supabase
              .from('inspections')
              .select('queen_color, queen_year, brood_condition, honey_stores, temperament, status, created_at')
              .eq('hive_id', id)
              .order('created_at', { ascending: false })
              .limit(25);
            data = fallback.data as any;
          } else {
            if (!res.error) setQueenSideDbSupported(true);
            data = res.data as any;
          }
        } else {
          const res = await supabase
            .from('inspections')
            .select('queen_color, queen_year, brood_condition, honey_stores, temperament, status, created_at')
            .eq('hive_id', id)
            .order('created_at', { ascending: false })
            .limit(25);
          data = res.data as any;
        }

        if (!data || data.length === 0) return;
        const latest: any = data[0] || {};

        const firstNonEmptyQueenColor = (data as any[]).find((r) => {
          const v = r?.queen_color;
          return typeof v === 'string' && v.trim().length > 0;
        })?.queen_color as string | undefined;

        const firstNonEmptyQueenYear = (data as any[]).find((r) => {
          const v = r?.queen_year;
          return typeof v === 'number' && Number.isFinite(v);
        })?.queen_year as number | undefined;

        if (!touchedRef.current.status && typeof latest?.status === 'string' && latest.status) {
          const raw = String(latest.status || '').trim();
          const up = raw.toUpperCase();
          const mapped =
            up === 'SVAK' ? 'Svak' :
            up === 'DØD' ? 'Død' :
            up === 'SYKDOM' ? 'Sykdom' :
            up === 'SVERMING' ? 'Sverming' :
            up === 'VARROA_MISTANKE' ? 'Varroa mistanke' :
            up === 'STERK' ? 'Sterk' :
            up === 'AKTIV' || up === 'OK' ? 'OK' :
            // Gamle handlings-statuser (byttet voks, mottatt fôr osv.) er ikke
            // lenger gyldige statuser — mapper til OK.
            'OK';
          setStatus(mapped);
        }
        const rawBrood = typeof latest?.brood_condition === 'string' ? String(latest.brood_condition) : '';
        if (rawBrood) {
          const low = rawBrood.toLowerCase();
          const readKV = (key: string) => {
            const m = low.match(new RegExp(`\\b${key}\\s*[:=]\\s*(lite|normal|mye)\\b`));
            return m ? (m[1] as BroodAmount) : null;
          };
          const legacy = low === 'darlig' ? ('lite' as BroodAmount) : low === 'bra' ? ('mye' as BroodAmount) : low === 'normal' ? ('normal' as BroodAmount) : null;

          const egg = readKV('egg') || legacy;
          const larver = readKV('larver') || readKV('larve') || legacy;
          const yngel = readKV('yngel') || legacy;
          const droner = readKV('droner') || readKV('drone') || legacy;
          const framesMatch = low.match(/\b(frames|rammer|bistyrke)\s*[:=]\s*(\d+(?:[.,]5)?)\b/);
          const frames = framesMatch ? String(framesMatch[2]).replace(',', '.') : '';

          if (egg && !touchedRef.current.broodEgg) setBroodEgg(egg);
          if (larver && !touchedRef.current.broodLarvae) setBroodLarvae(larver);
          if (yngel && !touchedRef.current.broodYngel) setBroodYngel(yngel);
          if (droner && !touchedRef.current.broodDrones) setBroodDrones(droner);
          if (frames && !touchedRef.current.broodFrames) setBroodFrames(frames);
        }
        if (!touchedRef.current.honeyStores && typeof latest?.honey_stores === 'string' && latest.honey_stores) {
          setHoneyStores(latest.honey_stores);
        }
        if (!touchedRef.current.temperament && typeof latest?.temperament === 'string' && latest.temperament) {
          setTemperament(latest.temperament);
        }
        if (!touchedRef.current.queenColor && typeof firstNonEmptyQueenColor === 'string' && firstNonEmptyQueenColor) {
          setQueenColor(firstNonEmptyQueenColor);
        }
        if (!touchedRef.current.queenYear && typeof firstNonEmptyQueenYear === 'number') {
          setQueenYear(String(firstNonEmptyQueenYear));
        }

        // Forhåndsutfyll fra split-kontekst (første inspeksjon på en ny avlegger)
        try {
          const splitRaw = window.localStorage.getItem(`lek_split_${id}`);
          if (splitRaw) {
            const split = JSON.parse(splitRaw);
            if (split.queenChoice === 'PARRET_DRONNING') {
              setQueenSeen('ja');
            }
            // Fjern konteksten slik at den bare brukes én gang
            window.localStorage.removeItem(`lek_split_${id}`);
          }
        } catch {}
      } catch {}
    };

    void run();
  }, [hive, isOffline, isDemoActive, id, supabase, queenSide]);


  const fetchHiveAndWeather = async () => {
    const withTimeout = async <T,>(p: PromiseLike<T>, ms: number): Promise<T> => {
      return await new Promise<T>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('timeout')), ms);
        Promise.resolve(p).then((v) => {
          clearTimeout(t);
          resolve(v);
        }).catch((e) => {
          clearTimeout(t);
          reject(e);
        });
      });
    };

    try {
      let offlineParsed: any = null;
      let loadedHive: any = null;
      if (typeof window !== 'undefined') {
        const offlineData = localStorage.getItem('offline_data');
        if (offlineData) {
          offlineParsed = JSON.parse(offlineData);
          const foundHive = offlineParsed.hives?.find((h: any) => h.id === id);
          if (foundHive) {
            loadedHive = foundHive;
            setHive(foundHive);
          }
          if (isOffline && !foundHive) {
            setLoadError('Kuben finnes ikke i offline-cache. Koble til nett eller last ned data for offline først.');
            return;
          }
        } else if (isOffline) {
          setLoadError('Ingen offline-data funnet. Koble til nett eller last ned data for offline først.');
          return;
        }
      }

      if (!isOffline) {
        const isMissingColumn = (err: any, col: string) => {
          const code = String(err?.code || '');
          const msg = String(err?.message || err || '').toLowerCase();
          return code === '42703' || msg.includes(`column \"${col}\"`) || (msg.includes(col) && msg.includes('does not exist'));
        };

        let hiveRes: any = await withTimeout(
          supabase
            .from('hives')
            .select('name, hive_number, apiary_id, user_id, two_queen_drift')
            .eq('id', id)
            .single() as any,
          9000
        );

        if (hiveRes?.error && isMissingColumn(hiveRes.error, 'two_queen_drift')) {
          hiveRes = await withTimeout(
            supabase
              .from('hives')
              .select('name, hive_number, apiary_id, user_id')
              .eq('id', id)
              .single() as any,
            9000
          );
        }

        if (hiveRes?.data) {
          loadedHive = hiveRes.data;
          setHive(hiveRes.data);
        }
      }

      const parseLatLng = (raw: any): { lat: number; lon: number } | null => {
        try {
          if (!raw) return null;
          if (typeof raw === 'string') {
            const parts = raw.split(',').map((p) => p.trim());
            if (parts.length < 2) return null;
            const lat = Number(parts[0]);
            const lon = Number(parts[1]);
            if (Number.isFinite(lat) && Number.isFinite(lon)) return { lat, lon };
            return null;
          }
          return null;
        } catch {
          return null;
        }
      };

      const fetchPlaceName = async (lat: number, lon: number) => {
        try {
          const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=jsonv2&accept-language=no`;
          const res = await withTimeout(fetch(url, { headers: { Accept: 'application/json' } }), 8000);
          if (!res.ok) return '';
          const data: any = await res.json();
          const addr = data?.address || {};
          const name =
            addr.city ||
            addr.town ||
            addr.village ||
            addr.hamlet ||
            addr.municipality ||
            addr.county ||
            data?.name ||
            '';
          return String(name || '').trim();
        } catch {
          return '';
        }
      };

      const fetchWeatherFor = async (lat: number, lon: number) => {
        setWeatherLoading(true);
        try {
          setCoordinates({ lat, lng: lon });
          const response = await withTimeout(
            fetch(
              `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&wind_speed_unit=ms`
            ),
            8000
          );
          const weatherData = await response.json();
          if (weatherData.current) {
            setTemperature(String(weatherData.current.temperature_2m ?? ''));
            setWeather(getWeatherDescription(Number(weatherData.current.weather_code)));
          }
          const place = await fetchPlaceName(lat, lon);
          if (place) setWeatherPlace((prev) => prev || place);
        } catch {
        } finally {
          setWeatherLoading(false);
        }
      };

      if (!isOffline) {
        const apiaryId = loadedHive?.apiary_id;
        if (apiaryId) {
          try {
            const apiaryRes: any = await withTimeout(
              supabase
                .from('apiaries')
                .select('id, name, location, coordinates, latitude, longitude')
                .eq('id', apiaryId)
                .single() as any,
              9000
            );
            const a = apiaryRes?.data;
            const lat = Number(a?.latitude);
            const lon = Number(a?.longitude);
            const coords =
              Number.isFinite(lat) && Number.isFinite(lon)
                ? { lat, lon }
                : parseLatLng(a?.coordinates);
            if (coords) {
              if (a?.name) setWeatherPlace((prev) => prev || String(a.name));
              await fetchWeatherFor(coords.lat, coords.lon);
            }
          } catch {}
        }
      } else {
        const apiaryId = loadedHive?.apiary_id;
        if (apiaryId && offlineParsed?.apiaries) {
          try {
            const a = offlineParsed.apiaries.find((x: any) => x?.id === apiaryId);
            const lat = Number(a?.latitude);
            const lon = Number(a?.longitude);
            const coords =
              Number.isFinite(lat) && Number.isFinite(lon)
                ? { lat, lon }
                : parseLatLng(a?.coordinates);
            if (coords) {
              if (a?.name) setWeatherPlace((prev) => prev || String(a.name));
              await fetchWeatherFor(coords.lat, coords.lon);
            }
          } catch {}
        }
      }

      // Weather uses the apiary's saved coordinates; opening an inspection never requests device GPS.
    } catch {
      setLoadError('Kunne ikke hente kubedata akkurat nå. Sjekk nett og prøv igjen.');
    } finally {
      setLoading(false);
    }
  };

  const getWeatherDescription = (code: number) => {
    if (code === 0) return 'Klart';
    if (code >= 1 && code <= 3) return 'Lettskyet/Overskyet';
    if (code >= 45 && code <= 48) return 'Tåke';
    if (code >= 51 && code <= 67) return 'Regn';
    if (code >= 71 && code <= 77) return 'Snø';
    if (code >= 80 && code <= 82) return 'Regnbyger';
    if (code >= 95) return 'Torden';
    return 'Ukjent';
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    e.target.value = '';

    // Normaliser hvert bilde (HEIC → JPEG, evt. nedskalert) slik at det alltid kan vises.
    const { normalizeImage } = await import('@/utils/image');
    const normalized = await Promise.all(files.map((f) => normalizeImage(f)));

    setSelectedImage((prevSelected) => {
      if (!prevSelected) {
        const first = normalized[0];
        setImagePreview(getPreviewUrl(first));
        if (normalized.length > 1) {
          setExtraImages((prev) => (prev ? [...prev, ...normalized.slice(1)] : normalized.slice(1)));
        }
        setPhotoCount((n) => n + normalized.length);
        return first;
      }

      setExtraImages((prev) => (prev ? [...prev, ...normalized] : normalized));
      setPhotoCount((n) => n + normalized.length);
      return prevSelected;
    });
  };

  // --- LEK-VarroaScan™ (pilot) ---------------------------------------------

  const handleVarroaFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await runVarroaScan(file);
  };

  const runVarroaScan = async (file: File) => {
    // Beskyttelse mot dobbeltskanning: minimum 30s mellom skanninger
    const now = Date.now();
    if (now - lastVarroaScanAt.current < MIN_SCAN_INTERVAL_MS) {
      const secsLeft = Math.ceil((MIN_SCAN_INTERVAL_MS - (now - lastVarroaScanAt.current)) / 1000);
      setVarroaError(`Vennligst vent ${secsLeft}s før du skanner igjen (for å unngå dobbeltskanning av samme brett).`);
      return;
    }
    lastVarroaScanAt.current = now;

    if (isOffline) {
      setVarroaError('LEK-VarroaScan™ krever nettforbindelse. Koble til og prøv igjen.');
      return;
    }
    setVarroaLoading(true);
    setVarroaError(null);
    setVarroaQuality(null);
    try {
      // Lazy-load varroa-modulen (kun nødvendig ved skanning)
      const { compressVarroaImage, validateVarroaImage, scanVarroaImage, annotateVarroaImage } = await import('@/lib/varroa');

      // 1) Komprimer bildet i nettleseren før noe forlater telefonen.
      //    8 MB → ~400 KB, slik at opplasting + Roboflow-nedlasting går raskt.
      const compressed = await compressVarroaImage(file);
      setVarroaImage(compressed);

      // 2) Kvalitetssjekk — ikke kast bort tid/penger på dårlige bilder.
      const quality = await validateVarroaImage(compressed);
      setVarroaQuality(quality);
      if (!quality.pass) {
        setVarroaError(quality.message);
        setVarroaImage(null);
        setVarroaLoading(false);
        return;
      }

      // 3) Last opp DIREKTE til Supabase Storage (unngår Vercel-hoppet).
      const ext = (compressed.name.split('.').pop() || 'jpg').toLowerCase();
      const varroaPath = `vision/${id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('inspection-images')
        .upload(varroaPath, compressed, { contentType: compressed.type || 'image/jpeg', upsert: true });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('inspection-images').getPublicUrl(varroaPath);
      const imageUrl = pub.publicUrl;
      setVarroaImageUrl(imageUrl);
      varroaImageUrlRef.current = imageUrl;

      // 4) Kall AI-motoren — vi sender kun URL-en (lite JSON-forespørsel).
      //    Sender også imagePath slik at analysen blir lagret i
      //    varroa_submissions og dukker opp i admin.
      //    Sender broodFrames (eksisterende felt) og exposureDuration fra
      //    aktiv bunnbrett-sak for riktig risikonormalisering.
      const broodFramesNum = parseFloat(broodFrames || '0') || null;
      const exposureH = boardCase
        ? Math.max(0, (Date.now() - new Date(boardCase.board_inserted_at).getTime()) / 3_600_000)
        : null;
      const result = await scanVarroaImage(imageUrl, varroaPath, broodFramesNum, exposureH);
      setVarroaScan(result);
      varroaScanRef.current = result; // Sett ref UMIDDELBART slik at persistInspection ser den
      setCaseObservationSaved(false);

      // 4b) Hvis en bunnbrett-sak er aktiv, lagre observasjonen UMIDDELBART
      //     slik at daglige tellinger samles i saken. Brukeren kan deretter
      //     ta nytt bilde neste dag.
      if (boardCase) {
        try {
          const currentUser = await getUserWithSessionFallback(supabase);
          const { recordVarroaObservation } = await import('@/lib/varroa');
          const broodConditionLocal =
            `egg:${broodEgg};larver:${broodLarvae};yngel:${broodYngel};droner:${broodDrones}` +
            (String(broodFrames || '').trim() ? `;frames:${String(broodFrames).trim().replace(',', '.')}` : '');
          const obsInput = {
            hiveId: id,
            apiaryId: String((hive as any)?.apiary_id || ''),
            ownerId: String((hive as any)?.user_id || currentUser?.id || ''),
            observedBy: currentUser?.id || '',
            method: 'bunnbrett' as const,
            miteCount: result.count,
            confidence: result.confidence ?? null,
            beesEstimate: null,
            broodFrames: broodFramesNum,
            hiveStateSnapshot: {
              status,
              queen_seen: queenSeen,
              eggs_seen: eggsSeen,
              brood_condition: broodConditionLocal,
              honey_stores: honeyStores,
              temperament,
              temperature: temperature ? parseFloat(temperature) : null,
              weather,
              brood_egg: broodEgg,
              brood_larvae: broodLarvae,
              brood_yngel: broodYngel,
              brood_drones: broodDrones,
              brood_frames: broodFrames || null,
            },
            treatmentContext: { performed_actions: performedActions },
            observedAt: result.scannedAt,
            images: [
              ...(imageUrl ? [imageUrl] : []),
              ...(varroaAnnotatedUrl ? [varroaAnnotatedUrl] : []),
            ],
            boardInsertedAt: boardCase.board_inserted_at,
            exposureDurationHours: exposureH,
            caseId: boardCase.id,
          };
          const { observationId } = await recordVarroaObservation(supabase, obsInput);
          setCaseObservationSaved(true);
          setCaseObservations((prev) => [
            ...prev,
            {
              id: observationId,
              observed_at: result.scannedAt,
              mite_count: result.count,
              exposure_duration_h: exposureH,
              brood_frames: broodFramesNum,
              risk_level: result.risk.level,
            },
          ]);
          announce(`${result.count} midd registrert i bunnbrett-saken.`);
        } catch (obsErr: any) {
          console.error('[varroa] case observation save failed:', obsErr);
          setVarroaError(`Tellingen er gjort, men kunne ikke lagres i saken: ${obsErr?.message || 'ukjent feil'}. Prøv igjen eller lagre inspeksjonen manuelt.`);
        }
      }

      // 5) Annoter bildet (tegn bokser) og last opp det annoterte bildet.
      //    Dette gir birøkteren dokumentasjon av hva modellen fant.
      try {
        const annotated = await annotateVarroaImage(compressed, result.boxes);
        const annPath = `vision/${id}/${crypto.randomUUID()}_annotated.jpg`;
        const annBlob = new Blob([annotated.blob], { type: 'image/jpeg' });
        const annFile = new File([annBlob], 'annotated.jpg', { type: 'image/jpeg' });
        const { error: annUpErr } = await supabase.storage
          .from('inspection-images')
          .upload(annPath, annFile, { contentType: 'image/jpeg', upsert: true });
        if (!annUpErr) {
          const { data: annPub } = supabase.storage.from('inspection-images').getPublicUrl(annPath);
          setVarroaAnnotatedUrl(annPub.publicUrl);
          varroaAnnotatedUrlRef.current = annPub.publicUrl;
        }
      } catch (annErr) {
        console.warn('[varroa] annotering/opplasting feilet (resultatet er fortsatt gyldig):', annErr);
      }

      // 6) Lagre inspeksjonen UMIDDELBART slik at varroa-resultatet ikke går tapt.
      //    Refene er nå satt direkte (varroaScanRef.current = result), så vi kan kalle
      //    persistInspection umiddelbart uten å vente på re-render.
      persistInspectionRef.current?.();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Ukjent feil';
      console.error('[varroa] scan failed:', e);
      setVarroaError(msg.includes('not_configured') || msg.includes('mangler')
        ? 'AI-motoren er ikke konfigurert ennå (mangler API-nøkkel).'
        : `Skanning feilet: ${msg}`);
      setVarroaScan(null);
      setVarroaImage(null);
      setVarroaImageUrl(null);
      setVarroaAnnotatedUrl(null);
      varroaScanRef.current = null;
      varroaImageUrlRef.current = null;
      varroaAnnotatedUrlRef.current = null;
    } finally {
      setVarroaLoading(false);
    }
  };

  const clearVarroaScan = () => {
    setVarroaScan(null);
    setVarroaImage(null);
    setVarroaImageUrl(null);
    setVarroaAnnotatedUrl(null);
    setVarroaError(null);
    setVarroaQuality(null);
    varroaScanRef.current = null;
    varroaImageUrlRef.current = null;
    varroaAnnotatedUrlRef.current = null;
  };

  /**
   * "Ny telling (ta nytt bilde)":
   * 1) Lagre gjeldende inspeksjon (med nåværende varroa-resultat) slik at denne
   *    dagen/gjennomføringen blir en egen inspeksjon i historikken.
   * 2) Starte en NY inspeksjon (ny ID) slik at neste skanning blir en egen rad.
   * 3) Tømme skann/bilde/notater, men BEHOLDE form-feltene (status, yngel, osv.)
   *    slik at birøkteren ikke må skrive alt på nytt ("arvede opplysninger").
   */
  const handleNewScan = async () => {
    if (boardCase?.id) lastBoardCaseIdRef.current = boardCase.id;
    try {
      // Vent på at en eventuell pågående lagring blir ferdig
      let waited = 0;
      while (savingRef.current && waited < 15000) {
        await new Promise((r) => setTimeout(r, 50));
        waited += 50;
      }
      pendingSaveRef.current = false;
      // Lagre nåværende inspeksjon (med varroa-resultat)
      await persistInspectionRef.current?.();
      // Vent til lagringen er ferdig
      waited = 0;
      while (savingRef.current && waited < 15000) {
        await new Promise((r) => setTimeout(r, 50));
        waited += 50;
      }

      // NÅ suppresserer vi auto-save — lagringen er ferdig, og vi skal
      // tømme state for å starte en ny inspeksjon.
      isStartingNewInspectionRef.current = true;

      // Start NY inspeksjon
      const newOpId = crypto.randomUUID();
      opIdRef.current = newOpId;
      inspectionIdRef.current = null;
      setInspectionId(null);
      uploadedImageRef.current = null;

      // Tøm skann-tilstand (state + refs)
      setVarroaScan(null);
      setVarroaImage(null);
      setVarroaImageUrl(null);
      setVarroaAnnotatedUrl(null);
      setVarroaError(null);
      setVarroaQuality(null);
      varroaScanRef.current = null;
      varroaImageUrlRef.current = null;
      varroaAnnotatedUrlRef.current = null;

      // Tøm bilder + notater
      setSelectedImage(null);
      setExtraImages(null);
      setNotes('');
      setCaseObservationSaved(false);

      // Oppdater status for ny inspeksjon
      setSaveStatus('idle');
      announce('Ny inspeksjon klar. Du kan nå ta nytt bilde.');
    } catch (e: any) {
      console.error('[varroa] handleNewScan failed:', e);
      setVarroaError(`Kunne ikke starte ny telling: ${e?.message || 'ukjent feil'}`);
    } finally {
      // Hold suppress aktivert litt lenger enn debounce-delayen (1,5s) slik at
      // auto-save ikke lager en tom inspeksjon av tømt tilstand.
      setTimeout(() => {
        isStartingNewInspectionRef.current = false;
      }, 2200);
    }
  };

  // --- Bunnbrett-sak: sett inn / avslutt -----------------------------------
  const handleInsertBoard = async () => {
    setBoardInserting(true);
    setVarroaError(null);
    try {
      const currentUser = await getUserWithSessionFallback(supabase);
      const broodFramesRaw = parseFloat(String(broodFrames || '0'));
      const broodFramesNum = Number.isFinite(broodFramesRaw) && broodFramesRaw > 0 ? broodFramesRaw : null;
      const { data: caseId, error } = await supabase.rpc('start_varroa_board_case', {
        p_hive_id: id,
        p_apiary_id: String((hive as any)?.apiary_id || null),
        p_owner_id: String((hive as any)?.user_id || currentUser?.id || null),
        p_bees_estimate: null,
        p_brood_frames: broodFramesNum,
        p_notes: null,
      });
      if (error) throw error;
      const { data: caseData } = await supabase
        .from('varroa_board_cases')
        .select('id, board_inserted_at, brood_frames')
        .eq('id', caseId as string)
        .single();
      setBoardCase(caseData as any);
      announce('Bunnbrett registrert.');
    } catch (e: any) {
      console.error('[varroa] insert board failed:', e);
      setVarroaError(`Kunne ikke registrere bunnbrett: ${e?.message || 'ukjent feil'}`);
    } finally {
      setBoardInserting(false);
    }
  };

  const handleCompleteBoardCase = async () => {
    if (!boardCase) return;
    try {
      // 1) Vent på at en eventuell pågående lagring blir ferdig.
      //    (persistInspection returnerer umiddelbart hvis savingRef=true,
      //    slik at vi må vente på at låsen slippes.)
      let waited = 0;
      while (savingRef.current && waited < 15000) {
        await new Promise((r) => setTimeout(r, 50));
        waited += 50;
      }
      // 2) Avbryt eventuell køet lagring — vi skal lagre nå, med varroa-resultatet.
      pendingSaveRef.current = false;
      // 3) Lagre inspeksjonen nå (med varroa-resultat i notes).
      await persistInspectionRef.current?.();
      // 4) Vent på at denne lagringen faktisk blir ferdig før vi nuller refene.
      waited = 0;
      while (savingRef.current && waited < 15000) {
        await new Promise((r) => setTimeout(r, 50));
        waited += 50;
      }

      await supabase.rpc('complete_varroa_board_case', { p_case_id: boardCase.id });
      const totalMites = caseObservations.reduce((s, o) => s + Number(o.mite_count ?? 0), 0);
      const totalHours = boardHoursInserted;
      const avgPerDay = totalHours > 0 ? (totalMites / (totalHours / 24)) : 0;
      setBoardCase(null);
      setCaseObservations([]);
      // Tøm UI-state for skanningen, men BEHOLD refene (varroaScanRef,
      // varroaImageUrlRef, varroaAnnotatedUrlRef). Dette sikrer at den
      // debouncede auto-saven (som trigges av setBoardCase(null) osv.)
      // fortsatt skriver varroa-resultatet inn i inspections.notes.
      // (clearVarroaScan() ville nullt refene og ført til at resultatet
      // forsvant fra notatene.)
      setVarroaScan(null);
      setVarroaImage(null);
      setVarroaImageUrl(null);
      setVarroaAnnotatedUrl(null);
      setVarroaError(null);
      setVarroaQuality(null);
      setCaseObservationSaved(false);
      announce(`Bunnbrett-sak avsluttet. Totalt ${totalMites} midd (${totalHours > 0 ? `, gjennomsnitt ${avgPerDay.toFixed(1)} per døgn` : ''}).`);
    } catch (e: any) {
      console.error('[varroa] complete board case failed:', e);
      setVarroaError(`Kunne ikke avslutte sak: ${e?.message || 'ukjent feil'}`);
    }
  };

  const boardHoursInserted = boardCase
    ? Math.max(0, (Date.now() - new Date(boardCase.board_inserted_at).getTime()) / 3_600_000)
    : 0;

  const uploadImage = async (file: File, opId: string, index: number): Promise<string> => {
    let demoSessionId: string | null = null;
    if (isDemoActive) {
      try {
        demoSessionId = localStorage.getItem('lek_demo_session_id');
      } catch {}
    }
    const fileExt = file.name.split('.').pop() || 'jpg';
    const filePath = demoSessionId
      ? `demo/${demoSessionId}/${id}/${opId}/${index}.${fileExt}`
      : `${id}/${opId}/${index}.${fileExt}`;

    const { error: uploadError } = await supabase.storage
      .from('inspection-images')
      .upload(filePath, file, { upsert: true });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from('inspection-images').getPublicUrl(filePath);
    return data.publicUrl;
  };

  const isBucketNotFoundError = (error: any) => {
    const msg = String(error?.message || error?.error_description || error || '').toLowerCase();
    return msg.includes('bucket not found') || msg.includes('bucket') && msg.includes('not found');
  };

  // Auto-save: persistent opId + image upload tracking
  const opIdRef = useRef<string>(crypto.randomUUID());
  const uploadedImageRef = useRef<{ file: File; url: string } | null>(null);
  // Ref som alltid peker til den nyeste persistInspection (unngår stale closure i pendingSave-flyten)
  const persistInspectionRef = useRef<() => Promise<void>>(async () => {});

  const persistInspection = async () => {
    if (isStartingNewInspectionRef.current) return;
    if (savingRef.current) {
      // En lagring pågår allerede; merk at vi trenger en ny lagring når denne er ferdig.
      pendingSaveRef.current = true;
      return;
    }
    if (!hive) return;
    if (isDemoActive) return;
    const isTwoQueen = Boolean((hive as any)?.two_queen_drift);

    // Hent bruker (trengs for user_id)
    const currentUser = await getUserWithSessionFallback(supabase);

    // Offline: queue once
    if (isOffline) {
      if (offlineQueuedRef.current) return;
      offlineQueuedRef.current = true;
      try {
        const queenSeenValue = queenSeen === 'ja' ? true : queenSeen === 'nei' ? false : null;
        const eggsSeenValue = eggsSeen === 'ja' ? true : eggsSeen === 'nei' ? false : null;
        const broodConditionToSave =
          `egg:${broodEgg};larver:${broodLarvae};yngel:${broodYngel};droner:${broodDrones}` +
          (String(broodFrames || '').trim() ? `;frames:${String(broodFrames).trim().replace(',', '.')}` : '');
        const allFiles: File[] = [...(selectedImage ? [selectedImage] : []), ...(extraImages && extraImages.length > 0 ? extraImages : [])];
        await saveInspection({
          id: opIdRef.current,
          hiveId: id,
          action: 'FULL_INSPECTION',
          details: `Inspeksjon utført (Offline).${isTwoQueen ? ` Dronning ${queenSide}.` : ''} Status: ${status}.`,
          sharedWithMattilsynet: false,
          images: allFiles.length > 0 ? allFiles.map((f) => ({ name: f.name, type: f.type, blob: f })) : undefined,
          data: {
            inspection: {
              id: opIdRef.current,
              hive_id: id,
              user_id: String((hive as any)?.user_id || currentUser?.id || ''),
              inspection_date: date,
              time: time,
              ...(isTwoQueen ? { queen_side: queenSide } : {}),
              queen_seen: queenSeenValue,
              queen_color: queenColor || null,
              queen_year: queenYear ? parseInt(queenYear, 10) : null,
              eggs_seen: eggsSeenValue,
              brood_condition: broodConditionToSave,
              honey_stores: honeyStores,
              temperament: temperament,
              performed_actions: performedActions,
              notes: appendVarroaToNotes(notes),
              status: status,
              temperature: temperature ? parseFloat(temperature) : null,
              weather: weather,
              weather_place: weatherPlace || null,
            },
            hiveUpdate: { status: String(status || '').trim().toLowerCase() === 'død' ? 'Død' : status, last_inspection_date: date },
          },
        });
        setSaveStatus('saved');
        setLastCommand('Inspeksjon lagret offline');
      } catch {
        offlineQueuedRef.current = false;
        setSaveStatus('error');
      }
      return;
    }

    savingRef.current = true;
    setSaveStatus('saving');
    try {
      const queenSeenValue = queenSeen === 'ja' ? true : queenSeen === 'nei' ? false : null;
      const eggsSeenValue = eggsSeen === 'ja' ? true : eggsSeen === 'nei' ? false : null;
      const broodConditionToSave =
        `egg:${broodEgg};larver:${broodLarvae};yngel:${broodYngel};droner:${broodDrones}` +
        (String(broodFrames || '').trim() ? `;frames:${String(broodFrames).trim().replace(',', '.')}` : '');

      // Upload image if present and changed
      let imageUrl: string | null = null;
      if (selectedImage) {
        if (uploadedImageRef.current?.file === selectedImage) {
          imageUrl = uploadedImageRef.current.url;
        } else {
          try {
            imageUrl = await uploadImage(selectedImage, opIdRef.current, 1);
            uploadedImageRef.current = { file: selectedImage, url: imageUrl };
          } catch (e: any) {
            if (!isBucketNotFoundError(e)) console.error('Bildeopplasting feilet:', e);
          }
        }
      }

      // Hvis vanlig inspeksjonsbilde mangler men en LEK-VarroaScan™ er gjort,
      // bruk det markerte varroa-bildet som miniatyrbilde slik at det vises i historikken.
      const scan = varroaScanRef.current;
      const annUrl = varroaAnnotatedUrlRef.current;
      const imgUrl = varroaImageUrlRef.current;
      if (!imageUrl && scan) {
        imageUrl = annUrl || imgUrl || null;
      }

      const isDeadStatus = String(status || '').trim().toLowerCase() === 'død';
      const hiveStatusToSave = isDeadStatus ? 'Død' : status;

      const userId = String((hive as any)?.user_id || currentUser?.id || '');

      // Bygg notater med varroa-notat + eventuelle varroa-bilder (samme logikk som submitInspection)
      const notesWithVarroa = appendVarroaToNotes(notes);
      const noteImageUrls: string[] = [];
      if (scan) {
        if (imgUrl) noteImageUrls.push(imgUrl);
        if (annUrl) noteImageUrls.push(annUrl);
      }
      const notesWithImages = noteImageUrls.length > 0
        ? `${notesWithVarroa}${notesWithVarroa ? '\n' : ''}${noteImageUrls.map((u, i) => `Bilde ${i + 1}: ${u}`).join('\n')}`
        : notesWithVarroa;

      const payload: any = {
        hive_id: id,
        user_id: userId,
        inspection_date: date,
        time: time,
        ...(isTwoQueen && queenSideDbSupported !== false ? { queen_side: queenSide } : {}),
        queen_seen: queenSeenValue,
        queen_color: queenColor || null,
        queen_year: queenYear ? parseInt(queenYear, 10) : null,
        eggs_seen: eggsSeenValue,
        brood_condition: broodConditionToSave,
        honey_stores: honeyStores,
        temperament: temperament,
        performed_actions: performedActions,
        notes: notesWithImages,
        status: status,
        temperature: temperature ? parseFloat(temperature) : null,
        weather: weather,
        weather_place: weatherPlace || null,
        image_url: imageUrl,
      };

      const currentId = inspectionIdRef.current;
      if (currentId) {
        // Update: prøv opp til 3 ganger ved midlertidige feil
        let updateError: any = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          const { error } = await supabase.from('inspections').update(payload).eq('id', currentId);
          if (!error) { updateError = null; break; }
          updateError = error;
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        }
        if (updateError) throw updateError;
      } else {
        // Insert: prøv opp til 4 ganger (som original submitInspection)
        let insertError: any = null;
        let insertedId: string | null = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          const { data, error } = await supabase
            .from('inspections')
            .insert({ id: opIdRef.current, ...payload })
            .select('id')
            .single();
          if (!error) { insertError = null; insertedId = data?.id || null; break; }
          insertError = error;
          // Hvis id allerede finnes (race), bruk den og gjør UPDATE i stedet
          if (String(error?.message || '').includes('duplicate') || String(error?.code || '') === '23505') {
            insertedId = opIdRef.current;
            insertError = null;
            const { error: updErr } = await supabase.from('inspections').update(payload).eq('id', insertedId);
            if (updErr) insertError = updErr;
            break;
          }
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
        }
        if (insertError) throw insertError;
        if (insertedId) {
          inspectionIdRef.current = insertedId;
          setInspectionId(insertedId);
        }
      }
      // Oppdater kube-status (kun ved første lagring + når status endres)
      await supabase.from('hives').update({ status: hiveStatusToSave, last_inspection_date: date }).eq('id', id);

      setSaveStatus('saved');
      setLastCommand('Lagret');
    } catch (error: any) {
      setSaveStatus('error');
      setLastCommand('Feil ved lagring');
      console.error('Auto-save feil:', error);
    } finally {
      savingRef.current = false;
      // Hvis det venter en lagring (fordi en tidligere ble hoppet over), gjør den nå.
      // Bruk ref for å sikre at vi kaller den NYESTE persistInspection (unngår stale closure).
      if (pendingSaveRef.current) {
        pendingSaveRef.current = false;
        void persistInspectionRef.current();
      }
    }
  };

  // Hold refen oppdatert slik at pendingSave alltid kaller den nyeste versjonen
  persistInspectionRef.current = persistInspection;

  // Debounced auto-save: lagrer 1,5s etter siste endring
  useEffect(() => {
    if (loading || isDemoActive || !hive) return;
    // Todronning drift bruker manuell lagring (side 1 → side 2)
    if (Boolean((hive as any)?.two_queen_drift)) return;
    const t = setTimeout(() => {
      void persistInspection();
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    status, queenSeen, queenColor, queenYear, eggsSeen, broodEgg, broodLarvae,
    broodYngel, broodDrones, broodFrames, honeyStores, temperament, notes,
    performedActions, date, time, temperature, weather, weatherPlace,
    selectedImage, queenSide,
    varroaScan, varroaAnnotatedUrl, varroaImageUrl,
  ]);

  // Lagre før av navigasjon (flush siste endringer)
  useEffect(() => {
    const flush = () => {
      if (savingRef.current) return;
      // Gjør et siste synkront forsøk (best-effort)
      void persistInspection();
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  const submitInspection = async () => {
    const opId = crypto.randomUUID();
    setSubmitting(true);
    const isTwoQueen = Boolean((hive as any)?.two_queen_drift);
    let shouldUseQueenSide = isTwoQueen && queenSideDbSupported !== false;
    let shouldSplit = shouldUseQueenSide;
    const queenSeenValue = queenSeen === 'ja' ? true : queenSeen === 'nei' ? false : null;
    const eggsSeenValue = eggsSeen === 'ja' ? true : eggsSeen === 'nei' ? false : null;
    const broodConditionToSave =
      `egg:${broodEgg};larver:${broodLarvae};yngel:${broodYngel};droner:${broodDrones}` +
      (String(broodFrames || '').trim() ? `;frames:${String(broodFrames).trim().replace(',', '.')}` : '');
    const isDeadStatus =
      String(status || '').trim().toLowerCase() === 'død' ||
      String(status || '').trim().toUpperCase() === 'DØD';
    const hiveStatusToSave = isDeadStatus ? 'Død' : status;
    const voiceLogTag = buildVoiceLogTag(speechLogRef.current || []);
    const notesWithVoiceLog = [String(notes || '').trimEnd(), voiceLogTag].filter(Boolean).join('\n');

    try {
      const isMissingColumn = (err: any, col: string) => {
        const code = String(err?.code || '');
        const msg = String(err?.message || err || '').toLowerCase();
        return code === '42703' || msg.includes(`column \"${col}\"`) || (msg.includes(col) && msg.includes('does not exist'));
      };

      const allFiles: File[] = [
        ...(selectedImage ? [selectedImage] : []),
        ...(extraImages && extraImages.length > 0 ? extraImages : []),
      ];

      // 1. Check Offline Mode
      if (isOffline) {
        if (isDemoActive) {
          alert('Demo-modus krever nett for å kunne lagre inspeksjoner.');
          return;
        }
        await saveInspection({
          id: opId,
          hiveId: id,
          action: 'FULL_INSPECTION',
          details: `Inspeksjon utført (Offline).${isTwoQueen ? ` Dronning ${queenSide}.` : ''} Status: ${status}.`,
          sharedWithMattilsynet: false, // Page doesn't have this field?
          images: allFiles.length > 0 ? allFiles.map((f) => ({ name: f.name, type: f.type, blob: f })) : undefined,
          data: {
            inspection: {
              id: opId,
              hive_id: id,
              inspection_date: date,
              time: time,
              ...(isTwoQueen ? { queen_side: queenSide } : {}),
              queen_seen: queenSeenValue,
              queen_color: queenColor || null,
              queen_year: queenYear ? parseInt(queenYear, 10) : null,
              eggs_seen: eggsSeenValue,
              brood_condition: broodConditionToSave,
              honey_stores: honeyStores,
              temperament: temperament,
              notes: appendVarroaToNotes(notesWithVoiceLog),
              status: status, 
              temperature: temperature ? parseFloat(temperature) : null,
              weather: weather,
              weather_place: weatherPlace || null,
            },
            hiveUpdate: {
              status: hiveStatusToSave,
              last_inspection_date: date 
            }
          }
        });
        savedSidesRef.current[queenSide] = true;
        if (shouldSplit && !(savedSidesRef.current[1] && savedSidesRef.current[2])) {
          const nextSide: 1 | 2 = queenSide === 1 ? 2 : 1;
          setLastCommand(`Dronning ${queenSide} lagret offline`);
          announce(`Lagret. Dronning ${nextSide}.`);
          setQueenSide(nextSide);
          return;
        }
        setLastCommand('Inspeksjon lagret offline');
        announce('Lagret.');
        if (!handsfreeReady) {
          alert('Inspeksjon lagret offline! Den blir sendt når du får nettdekning igjen.');
        }
        setTimeout(() => {
          try {
            const list = apiaryHivesRef.current || [];
            const currentId = String(id || '').trim();
            const idx = list.findIndex((x) => String((x as any)?.id || '').trim() === currentId);
            const next = idx >= 0 ? list[idx + 1] : null;
            const nextId = String((next as any)?.id || '').trim();
            if ((autoVoice === '1' || handsfreeReady) && nextId) {
              router.push(`/hives/${nextId}/new-inspection?${isDemoActive ? 'demo=1&' : ''}autoVoice=1`);
            } else {
              router.push(isDemoActive ? '/hives?demo=1' : '/hives');
            }
          } catch {
            router.push(isDemoActive ? '/hives?demo=1' : '/hives');
          }
        }, 650);
        return;
      }

      const user = await getUserWithSessionFallback(supabase);
      if (!user) {
        if (isDemoActive) {
          alert('Demo-modus krever at du er logget inn.');
          return;
        }
        await saveInspection({
          id: opId,
          hiveId: id,
          action: 'FULL_INSPECTION',
          details: `Inspeksjon utført (Offline).${isTwoQueen ? ` Dronning ${queenSide}.` : ''} Status: ${status}.${performedActions.length ? ` Tiltak: ${performedActions.map(performedActionLabel).join(', ')}.` : ''}`,
          sharedWithMattilsynet: false,
          images: allFiles.length > 0 ? allFiles.map((f) => ({ name: f.name, type: f.type, blob: f })) : undefined,
          data: {
            inspection: {
              id: opId,
              hive_id: id,
              inspection_date: date,
              time: time,
              ...(isTwoQueen ? { queen_side: queenSide } : {}),
              queen_seen: queenSeenValue,
              queen_color: queenColor || null,
              queen_year: queenYear ? parseInt(queenYear, 10) : null,
              eggs_seen: eggsSeenValue,
              brood_condition: broodConditionToSave,
              honey_stores: honeyStores,
              temperament: temperament,
              performed_actions: performedActions,
              notes: appendVarroaToNotes(notesWithVoiceLog),
              status: status,
              temperature: temperature ? parseFloat(temperature) : null,
              weather: weather,
              weather_place: weatherPlace || null,
            },
            hiveUpdate: {
              status: hiveStatusToSave,
              last_inspection_date: date,
            },
          },
        });
        savedSidesRef.current[queenSide] = true;
        if (shouldSplit && !(savedSidesRef.current[1] && savedSidesRef.current[2])) {
          const nextSide: 1 | 2 = queenSide === 1 ? 2 : 1;
          setLastCommand(`Dronning ${queenSide} lagret offline`);
          announce(`Lagret. Dronning ${nextSide}.`);
          setQueenSide(nextSide);
          return;
        }
        setLastCommand('Inspeksjon lagret offline');
        announce('Lagret.');
        if (!handsfreeReady) {
          alert('Inspeksjon lagret offline! Den blir sendt når du får nettdekning igjen.');
        }
        setTimeout(() => {
          try {
            const list = apiaryHivesRef.current || [];
            const currentId = String(id || '').trim();
            const idx = list.findIndex((x) => String((x as any)?.id || '').trim() === currentId);
            const next = idx >= 0 ? list[idx + 1] : null;
            const nextId = String((next as any)?.id || '').trim();
            if ((autoVoice === '1' || handsfreeReady) && nextId) {
              router.push(`/hives/${nextId}/new-inspection?${isDemoActive ? 'demo=1&' : ''}autoVoice=1`);
            } else {
              router.push(isDemoActive ? '/hives?demo=1' : '/hives');
            }
          } catch {
            router.push(isDemoActive ? '/hives?demo=1' : '/hives');
          }
        }, 650);
        return;
      }

      if (isDemoActive) {
        let imageUrl: string | null = null;
        const allPhotos: string[] = [];
        if (allFiles.length > 0) {
          setUploadingImage(true);
          try {
            for (let i = 0; i < allFiles.length; i++) {
              let u = '';
              try {
                u = await uploadImage(allFiles[i], opId, i + 1);
              } catch (e: any) {
                if (isBucketNotFoundError(e)) {
                  alert('Bilde-lagring er ikke satt opp (bucket mangler). Inspeksjonen lagres uten bilde.');
                  break;
                }
                throw e;
              }
              if (i === 0) imageUrl = u;
              if (u) allPhotos.push(u);
            }
          } finally {
            setUploadingImage(false);
          }
        }

        const notesWithImages =
          allPhotos.length > 1
            ? `${appendVarroaToNotes(notesWithVoiceLog)}${appendVarroaToNotes(notesWithVoiceLog) ? '\n' : ''}${allPhotos
                .slice(1)
                .map((u, i) => `Bilde ${i + 2}: ${u}`)
                .join('\n')}`
            : appendVarroaToNotes(notesWithVoiceLog);
        const details = `Inspeksjon utført. Status: ${status}. Temp: ${temperature}°C. ${notes ? 'Notater lagt til.' : ''}`;
        const res = await fetch('/api/demo/write/inspection', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-lek-demo-source': 'demo-ui' },
          body: JSON.stringify({
            hiveId: id,
            operationId: opId,
            details,
            inspection: {
              inspection_date: date,
              time: time,
              ...(shouldUseQueenSide ? { queen_side: queenSide } : {}),
              queen_seen: queenSeenValue,
              queen_color: queenColor || null,
              queen_year: queenYear ? parseInt(queenYear, 10) : null,
              eggs_seen: eggsSeenValue,
              brood_condition: broodConditionToSave,
              honey_stores: honeyStores,
              temperament: temperament,
              performed_actions: performedActions,
              notes: notesWithImages,
              status: status,
              temperature: temperature ? parseFloat(temperature) : null,
              weather: weather,
              weather_place: weatherPlace || null,
              image_url: imageUrl,
            },
          }),
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.success) {
          throw new Error(payload?.error || 'Kunne ikke lagre inspeksjon i demo');
        }
        savedSidesRef.current[queenSide] = true;
        if (shouldSplit && !(savedSidesRef.current[1] && savedSidesRef.current[2])) {
          const nextSide: 1 | 2 = queenSide === 1 ? 2 : 1;
          setLastCommand(`Dronning ${queenSide} lagret`);
        announce(`Lagret. Dronning ${nextSide}.`);
          setQueenSide(nextSide);
          return;
        }
        setLastCommand('Inspeksjon lagret');
      announce('Lagret.');
        setTimeout(() => {
          router.push('/hives?demo=1');
        }, 650);
        return;
      }

      // Update Apiary Location if we have coordinates
      if (coordinates && hive?.apiary_id) {
          const { error: apiaryError } = await supabase
              .from('apiaries')
              .update({
                  latitude: coordinates.lat,
                  longitude: coordinates.lng
              })
              .eq('id', hive.apiary_id);
              
          if (apiaryError) {
              console.error('Kunne ikke oppdatere bigårdens posisjon:', apiaryError);
              // Don't stop inspection submission just because of this
          }
      }

      let imageUrl = null;
      const allPhotos: string[] = [];
      if (allFiles.length > 0) {
        setUploadingImage(true);
        try {
          for (let i = 0; i < allFiles.length; i++) {
            let u = '';
            try {
              u = await uploadImage(allFiles[i], opId, i + 1);
            } catch (e: any) {
              if (isBucketNotFoundError(e)) {
                alert('Bilde-lagring er ikke satt opp (bucket mangler). Inspeksjonen lagres uten bilde.');
                break;
              }
              throw e;
            }
            if (i === 0) imageUrl = u;
            if (u) allPhotos.push(u);
          }
        } finally {
          setUploadingImage(false);
        }
      }

      // 1. Insert Inspection
      const baseNotes = notesWithVoiceLog;
      // Bygg varroa-notater (manuell telling + LEK-VarroaScan™) og legg til i inspeksjonsnotatene.
      const notesWithVarroa = appendVarroaToNotes(baseNotes);

      // Collect image URLs to embed in notes (everything except the thumbnail image_url).
      // Includes: extra regular photos + varroa scan images (original + annotated).
      const noteImageUrls: string[] = [];
      if (allPhotos.length > 1) noteImageUrls.push(...allPhotos.slice(1));
      const scanRef = varroaScanRef.current;
      const scanImgUrl = varroaImageUrlRef.current;
      const scanAnnUrl = varroaAnnotatedUrlRef.current;
      if (scanRef) {
        if (scanImgUrl) noteImageUrls.push(scanImgUrl);
        if (scanAnnUrl) noteImageUrls.push(scanAnnUrl);
      }

      // If no regular inspection photo but a varroa scan was run, use the
      // annotated varroa image as the inspection thumbnail so it shows in history.
      if (!imageUrl && scanRef) {
        imageUrl = scanAnnUrl || scanImgUrl || null;
      }

      const notesWithImages =
        noteImageUrls.length > 0
          ? `${notesWithVarroa}${notesWithVarroa ? '\n' : ''}${noteImageUrls
              .map((u, i) => `Bilde ${i + 2}: ${u}`)
              .join('\n')}`
          : notesWithVarroa;
      const insertPayload: any = {
          id: opId,
          hive_id: id,
          user_id: String((hive as any)?.user_id || user.id),
          inspection_date: date,
          time: time,
          ...(shouldUseQueenSide ? { queen_side: queenSide } : {}),
          queen_seen: queenSeenValue,
          queen_color: queenColor || null,
          queen_year: queenYear ? parseInt(queenYear, 10) : null,
          eggs_seen: eggsSeenValue,
          brood_condition: broodConditionToSave,
          honey_stores: honeyStores,
          temperament: temperament,
          performed_actions: performedActions,
          notes: notesWithImages,
          status: status, 
          temperature: temperature ? parseFloat(temperature) : null,
          weather: weather,
          weather_place: weatherPlace || null,
          image_url: imageUrl
        };

      let inspectionError: any = null;
      const payloadToInsert: any = { ...insertPayload };
      for (let i = 0; i < 4; i++) {
        const res = await supabase.from('inspections').insert(payloadToInsert);
        inspectionError = res.error;
        if (!inspectionError) break;
        if (isMissingColumn(inspectionError, 'queen_side') && 'queen_side' in payloadToInsert) {
          setQueenSideDbSupported(false);
          shouldUseQueenSide = false;
          shouldSplit = false;
          try { delete payloadToInsert.queen_side; } catch {}
          continue;
        }
        if (isMissingColumn(inspectionError, 'performed_actions') && 'performed_actions' in payloadToInsert) {
          try { delete payloadToInsert.performed_actions; } catch {}
          continue;
        }
        break;
      }
      if (inspectionError) throw inspectionError;

      // 1b. LEK-VarroaScan™ — skriv observasjon til hoveddatabasen (med full kube-kontekst)
      //     Hopp over hvis observasjonen allerede er lagret umiddelbart i bunnbrett-saken.
      if (scanRef && !caseObservationSaved) {
        const { buildLocalDateTime } = await import('@/lib/task-dates');
        const observedAt = date && time ? buildLocalDateTime(date, time) : undefined;
        const broodFramesRaw = parseFloat(String(broodFrames || '0'));
        // D4: broodFrames=0 betyr "ukjent" → null, ikke 0 (som ville skalert terskler feil)
        const broodFramesNum = Number.isFinite(broodFramesRaw) && broodFramesRaw > 0 ? broodFramesRaw : null;
        const exposureH = boardCase
          ? Math.max(0, (Date.now() - new Date(boardCase.board_inserted_at).getTime()) / 3_600_000)
          : null;
        const observationInput = {
          hiveId: id,
          apiaryId: String((hive as any)?.apiary_id || ''),
          ownerId: String((hive as any)?.user_id || user.id),
          observedBy: user.id,
          method: 'bunnbrett' as const,
          miteCount: scanRef.count,
          confidence: scanRef.confidence,
          beesEstimate: null,
          broodFrames: Number.isFinite(broodFramesNum as number) ? (broodFramesNum as number) : null,
          hiveStateSnapshot: {
            status,
            queen_seen: queenSeenValue,
            eggs_seen: eggsSeenValue,
            brood_condition: broodConditionToSave,
            honey_stores: honeyStores,
            temperament,
            temperature: temperature ? parseFloat(temperature) : null,
            weather,
            brood_egg: broodEgg,
            brood_larvae: broodLarvae,
            brood_yngel: broodYngel,
            brood_drones: broodDrones,
            brood_frames: broodFrames || null,
          },
          treatmentContext: {
            performed_actions: performedActions,
          },
          observedAt: observedAt || scanRef.scannedAt,
          images: [
            ...(scanImgUrl ? [scanImgUrl] : []),
            ...(scanAnnUrl ? [scanAnnUrl] : []),
            ...(allPhotos.length > 0 ? allPhotos : []),
          ],
          boardInsertedAt: boardCase?.board_inserted_at || null,
          exposureDurationHours: exposureH,
          caseId: boardCase?.id || null,
        };
        try {
          const { recordVarroaObservation } = await import('@/lib/varroa');
          await recordVarroaObservation(supabase, observationInput);
        } catch (e) {
          console.error('[varroa] record observation failed:', e);
          const {
            VarroaRpcNotFoundError,
            VarroaNetworkError,
            queuePendingObservation,
          } = await import('@/lib/varroa');
          if (e instanceof VarroaRpcNotFoundError) {
            queuePendingObservation(observationInput, 'rpc_not_found');
            setLastCommand('Varroa-observasjon ikke lagret – venter på oppdatering');
            announce('Varroa-observasjonen vil bli synkronisert automatisk senere.');
          } else if (e instanceof VarroaNetworkError) {
            queuePendingObservation(observationInput, 'network');
            setLastCommand('Ingen nettverk – varroa-observasjon lagret lokalt');
            announce('Ingen nettverk. Observasjonen synkroniseres automatisk.');
          } else {
            queuePendingObservation(observationInput, 'error');
            setLastCommand('Varroa-observasjon kunne ikke lagres – prøv igjen senere');
            announce('Varroa-observasjonen ble ikke lagret, men er sikkerhetstyrt lokalt.');
          }
        }
      }

      // 2. Update Hive Status and Last Inspection Date
      await supabase
        .from('hives')
        .update({ 
          status: hiveStatusToSave,
          last_inspection_date: date 
        }) 
        .eq('id', id);

      // 3. Log Activity
      // Bruk kube-eierens user_id (ikke den innloggede) slik at loggen tilhører riktig konto
      const hiveOwnerId = String((hive as any)?.user_id || user.id);
      const { error: logError } = await supabase
        .from('hive_logs')
        .insert({
          id: opId,
          hive_id: id,
          user_id: hiveOwnerId,
          action: 'INSPEKSJON',
          details: `Inspeksjon utført.${isTwoQueen ? ` Dronning ${queenSide}.` : ''} Status: ${status}. Temp: ${temperature}°C.${performedActions.length ? ` Tiltak: ${performedActions.map(performedActionLabel).join(', ')}.` : ''} ${notes ? 'Notater lagt til.' : ''}`
        });

      if (logError) throw logError;
      savedSidesRef.current[queenSide] = true;
      if (shouldSplit && !(savedSidesRef.current[1] && savedSidesRef.current[2])) {
        const nextSide: 1 | 2 = queenSide === 1 ? 2 : 1;
        setLastCommand(`Dronning ${queenSide} lagret`);
        announce(`Lagret. Dronning ${nextSide}.`);
        setQueenSide(nextSide);
        return;
      }
      setLastCommand('Inspeksjon lagret');
      announce('Lagret.');
      setTimeout(() => {
        try {
          const list = apiaryHivesRef.current || [];
          const currentId = String(id || '').trim();
          const idx = list.findIndex((x) => String((x as any)?.id || '').trim() === currentId);
          const next = idx >= 0 ? list[idx + 1] : null;
          const nextId = String((next as any)?.id || '').trim();
          if ((autoVoice === '1' || handsfreeReady) && nextId) {
            router.push(`/hives/${nextId}/new-inspection?autoVoice=1`);
          } else {
            router.push('/hives');
          }
        } catch {
          router.push('/hives');
        }
      }, 650);
    } catch (error: any) {
      try {
        const msg = String(error?.message || '');
        const looksLikeNetwork =
          !navigator.onLine ||
          msg.toLowerCase().includes('failed to fetch') ||
          msg.toLowerCase().includes('network') ||
          msg.toLowerCase().includes('timeout');

        if (looksLikeNetwork) {
          const allFiles: File[] = [
            ...(selectedImage ? [selectedImage] : []),
            ...(extraImages && extraImages.length > 0 ? extraImages : []),
          ];

          await saveInspection({
            id: opId,
            hiveId: id,
            action: 'FULL_INSPECTION',
            details: `Inspeksjon utført (Offline).${isTwoQueen ? ` Dronning ${queenSide}.` : ''} Status: ${status}.${performedActions.length ? ` Tiltak: ${performedActions.map(performedActionLabel).join(', ')}.` : ''}`,
            sharedWithMattilsynet: false,
            images: allFiles.length > 0 ? allFiles.map((f) => ({ name: f.name, type: f.type, blob: f })) : undefined,
            data: {
              inspection: {
                id: opId,
                hive_id: id,
                inspection_date: date,
                time: time,
                ...(isTwoQueen ? { queen_side: queenSide } : {}),
                queen_seen: queenSeenValue,
                queen_color: queenColor || null,
                queen_year: queenYear ? parseInt(queenYear, 10) : null,
                eggs_seen: eggsSeenValue,
                brood_condition: broodConditionToSave,
                honey_stores: honeyStores,
                temperament: temperament,
                performed_actions: performedActions,
                notes: appendVarroaToNotes(notesWithVoiceLog),
                status: status,
                temperature: temperature ? parseFloat(temperature) : null,
                weather: weather,
                weather_place: weatherPlace || null,
              },
              hiveUpdate: {
                status: hiveStatusToSave,
                last_inspection_date: date,
              },
            },
          });
          savedSidesRef.current[queenSide] = true;
          if (shouldSplit && !(savedSidesRef.current[1] && savedSidesRef.current[2])) {
            const nextSide: 1 | 2 = queenSide === 1 ? 2 : 1;
            setLastCommand(`Dronning ${queenSide} lagret offline`);
            announce(`Lagret. Dronning ${nextSide}.`);
            setQueenSide(nextSide);
            return;
          }
          setLastCommand('Inspeksjon lagret offline');
          announce('Lagret.');
          if (!handsfreeReady) {
            alert('Inspeksjon lagret offline! Den blir sendt når du får nettdekning igjen.');
          }
          setTimeout(() => {
            try {
              const list = apiaryHivesRef.current || [];
              const currentId = String(id || '').trim();
              const idx = list.findIndex((x) => String((x as any)?.id || '').trim() === currentId);
              const next = idx >= 0 ? list[idx + 1] : null;
              const nextId = String((next as any)?.id || '').trim();
              if ((autoVoice === '1' || handsfreeReady) && nextId) {
                router.push(`/hives/${nextId}/new-inspection?autoVoice=1`);
              } else {
                router.push('/hives');
              }
            } catch {
              router.push('/hives');
            }
          }, 650);
          return;
        }
      } catch {}
      setLastCommand('Feil ved lagring');
      announce('Feil ved lagring');
      if (!handsfreeReady) {
        alert('Feil ved lagring: ' + (error?.message || 'Ukjent feil'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    submitInspectionRef.current = () => {
      void submitInspection();
    };
  }, [submitInspection]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Todronning: bruk full lagringsflyt (side 1 → side 2)
    if (Boolean((hive as any)?.two_queen_drift)) {
      await submitInspection();
    } else {
      // Vanlig inspeksjon: flush auto-save
      await persistInspection();
    }
  };

  if (loading) return <div className="p-8 text-center">Laster...</div>;
  if (loadError) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <div className="max-w-lg mx-auto bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h1 className="text-lg font-bold text-gray-900 mb-2">Kunne ikke åpne inspeksjon</h1>
          <p className="text-gray-700">{loadError}</p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => router.back()}
              className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-900 font-semibold"
            >
              Tilbake
            </button>
            <button
              onClick={() => {
                setLoading(true);
                void fetchHiveAndWeather();
              }}
              className="px-4 py-2 rounded-lg bg-honey-500 hover:bg-honey-600 text-white font-semibold"
            >
              Prøv igjen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-20">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-4 py-4 sticky top-0 z-10 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => router.back()} className="p-2 -ml-2 hover:bg-gray-100 rounded-full">
            <ArrowLeft className="w-6 h-6 text-gray-600" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              Ny Inspeksjon {hive?.hive_number ? <span className="text-honey-600"> {hive.hive_number}</span> : ''}
            </h1>
            <p className="text-sm text-gray-500">
              {hive?.name || hive?.hive_number || 'Kube'}
              {saveStatus === 'saving' && <span className="ml-2 text-gray-400">· Lagrer...</span>}
              {saveStatus === 'saved' && <span className="ml-2 text-green-600">· Lagret</span>}
              {saveStatus === 'error' && (
                <button
                  type="button"
                  onClick={() => void persistInspection()}
                  className="ml-2 text-red-600 underline"
                >
                  · Feil — prøv igjen
                </button>
              )}
            </p>
          </div>
        </div>
        
        {/* Voice & Camera Controls */}
        <div className="flex gap-2">
            <button
                onClick={() => {
                  if (!isDeviceFeatureEnabled('camera')) {
                    setLastCommand('Kamera er slått av i Innstillinger.');
                    return;
                  }
                  camera.setCameraActive(!camera.cameraActive);
                }}
                className={`p-3 rounded-full transition-all ${
                    camera.cameraActive 
                    ? 'bg-blue-600 text-white shadow-lg ring-2 ring-blue-300' 
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
                title="Start/Stopp Bodycam"
            >
                <Camera className="w-6 h-6" />
            </button>

            <PilotGate feature="voice_inspection_beta" fallback={null}>
              <button
                  disabled={!voice2Supported}
                  onClick={() => {
                    const engine = voice2Ref.current;
                    if (!engine || !voice2Supported) {
                      setLastCommand('Handsfree-stemme er ikke tilgjengelig.');
                      return;
                    }
                    if (voice2Enabled) {
                      try {
                        engine.stop();
                      } catch {}
                      setVoice2Enabled(false);
                      setHandsfreeReady(false);
                      setVoice2State('idle');
                      return;
                    }
                    setHandsfreeReady(true);
                    setVoice2Enabled(true);
                    try {
                      engine.unlockFromGesture();
                    } catch {}
                    try {
                      engine.start();
                    } catch {}
                    void engine.speak('Klar.');
                  }}
                  className={`px-3 py-3 rounded-full transition-all font-bold text-xs tracking-wide ${
                    !voice2Supported
                      ? 'bg-gray-100 text-gray-300'
                      : voice2Enabled
                        ? voice2State === 'error'
                          ? 'bg-red-600 text-white shadow-lg ring-2 ring-red-300'
                          : voice2State === 'speaking'
                            ? 'bg-honey-600 text-white shadow-lg ring-2 ring-honey-300'
                            : 'bg-green-600 text-white shadow-lg ring-2 ring-green-300'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                  title={voice2Enabled ? 'Handsfree (ny) av' : 'Handsfree (ny) på'}
              >
                V2
              </button>
            </PilotGate>
        </div>
      </header>

      <main className="p-4">
        {pendingVoiceLabel ? (
          <div className="mb-4 rounded-xl border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-gray-900">
            <div className="font-extrabold">Venter på bekreftelse</div>
            <div className="mt-1">{pendingVoiceLabel}</div>
            <div className="mt-1 text-xs text-gray-600">Si «Bekreft» eller «Avbryt»</div>
          </div>
        ) : null}
        {/* Camera Preview (Bodycam Mode) */}
        {camera.cameraActive && (
            <div id="field-camera" className="mb-4 relative rounded-xl overflow-hidden shadow-lg bg-black aspect-video mx-auto max-w-lg border-2 border-blue-500">
                <video 
                    ref={camera.videoRef} 
                    autoPlay 
                    playsInline 
                    muted 
                    className="w-full h-full object-cover"
                />
                <div className="absolute top-3 right-3 bg-red-600 text-white text-xs font-bold px-3 py-1 rounded-full animate-pulse shadow-md flex items-center gap-1">
                    <div className="w-2 h-2 bg-white rounded-full"></div>
                    BODYCAM
                </div>
                <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/70 to-transparent p-3 text-white text-xs flex items-center justify-between gap-3">
                    <div>Si «Ta bilde» for å knipse</div>
                    <button
                      type="button"
                      onClick={camera.handleManualCapture}
                      className="shrink-0 px-3 py-2 rounded-lg bg-white/15 hover:bg-white/20 text-white font-semibold text-xs flex items-center gap-2 border border-white/20"
                    >
                      <ImageIcon className="w-4 h-4" />
                      Ta bilde
                    </button>
                </div>
            </div>
        )}
        <canvas ref={camera.canvasRef} className="hidden" />

        <div className="sr-only" aria-live="polite">
          {lastCorrection ? `Tolkning brukt: ${lastCorrection.phrase} (${Math.round((lastCorrection.similarity || 0) * 100)}%)` : ''}
          {lastCommand ? `Oppfattet: ${lastCommand}` : ''}
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 max-w-lg mx-auto">
          
          {/* Date & Weather */}
          <div id="field-weather" className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <button
              type="button"
              onClick={() => setWeatherExpanded((v) => !v)}
              className="w-full flex items-center justify-between text-left"
            >
              <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                <Calendar className="w-4 h-4" /> Tid og Vær
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">
                  {date && new Date(date).toLocaleDateString('nb-NO', { day: '2-digit', month: '2-digit' })}
                  {time ? ` · ${time}` : ''}
                  {temperature ? ` · ${temperature}°C` : ''}
                  {weather ? ` · ${weather}` : ''}
                </span>
                {weatherExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
              </div>
            </button>

            {weatherExpanded && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Dato</label>
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Klokkeslett</label>
                    <input
                      type="time"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg text-sm"
                    />
                  </div>
                </div>

                <div className="bg-blue-50 p-3 rounded-lg flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Thermometer className="w-5 h-5 text-blue-500" />
                    <div className="flex flex-col">
                      <label className="text-xs font-bold text-blue-700 uppercase">Temperatur</label>
                      {weatherLoading ? (
                        <span className="text-xs text-blue-400">Henter...</span>
                      ) : (
                        <input
                          type="number"
                          value={temperature}
                          onChange={(e) => setTemperature(e.target.value)}
                          placeholder="0"
                          className="bg-transparent border-none p-0 text-blue-900 font-bold w-24 focus:ring-0"
                        />
                      )}
                    </div>
                    <span className="text-blue-900 font-bold">°C</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Cloud className="w-5 h-5 text-blue-500" />
                     <div className="flex flex-col">
                      <label className="text-xs font-bold text-blue-700 uppercase">Vær</label>
                      {weatherPlace && (
                        <span className="text-[10px] text-blue-600 leading-tight">{weatherPlace}</span>
                      )}
                      {weatherLoading ? (
                        <span className="text-xs text-blue-400">Henter...</span>
                      ) : (
                        <input
                          type="text"
                          value={weather}
                          onChange={(e) => setWeather(e.target.value)}
                          placeholder="Sol"
                          className="bg-transparent border-none p-0 text-blue-900 font-bold w-20 text-right focus:ring-0"
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Queen & Eggs */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <h3 className="font-semibold text-gray-900">Dronning og Yngel</h3>

            {Boolean((hive as any)?.two_queen_drift) && (
              <div className="space-y-2">
                <div className="flex items-center justify-between p-2 rounded-lg bg-honey-50 border border-honey-100">
                  <span className="text-sm font-semibold text-honey-800">Todronning drift</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { if (queenSide !== 1) void submitInspection(); }}
                      disabled={submitting}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        queenSide === 1 ? 'bg-honey-500 text-white' : 'bg-white text-gray-800 border border-gray-200'
                      } disabled:opacity-50`}
                    >
                      Dronning 1
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (queenSide !== 2) void submitInspection(); }}
                      disabled={submitting}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                        queenSide === 2 ? 'bg-honey-500 text-white' : 'bg-white text-gray-800 border border-gray-200'
                      } disabled:opacity-50`}
                    >
                      Dronning 2
                    </button>
                  </div>
                </div>
                {queenSideDbSupported === false && (
                  <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    Databasen mangler kolonnen queen_side for todronning drift. Inspeksjonen lagres uten side 1/2 til du kjører SQL-migrasjonen i Supabase.
                  </div>
                )}
                <p className="text-[11px] text-gray-500">Klikk den andre dronningen for å lagre denne og bytte.</p>
              </div>
            )}

            {/* Dronning — dobbelknapp: Sett / Ikke sett, default = Ikke kontrollert */}
            <div id="field-queenSeen" className="p-2 rounded-lg">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium text-gray-700">Dronning</span>
                {queenSeen === '' && (
                  <span className="text-xs text-gray-400">Ikke kontrollert</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setQueenSeen(queenSeen === 'ja' ? '' : 'ja')}
                  className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                    queenSeen === 'ja'
                      ? 'bg-green-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Sett
                </button>
                <button
                  type="button"
                  onClick={() => setQueenSeen(queenSeen === 'nei' ? '' : 'nei')}
                  className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                    queenSeen === 'nei'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Ikke sett
                </button>
              </div>
            </div>

            {/* Egg — dobbelknapp */}
            <div id="field-eggsSeen" className="p-2 rounded-lg">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-sm font-medium text-gray-700">Egg</span>
                {eggsSeen === '' && (
                  <span className="text-xs text-gray-400">Ikke kontrollert</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEggsSeen(eggsSeen === 'ja' ? '' : 'ja')}
                  className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                    eggsSeen === 'ja'
                      ? 'bg-green-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Sett
                </button>
                <button
                  type="button"
                  onClick={() => setEggsSeen(eggsSeen === 'nei' ? '' : 'nei')}
                  className={`py-2 rounded-lg text-sm font-semibold transition-colors ${
                    eggsSeen === 'nei'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  Ikke sett
                </button>
              </div>
            </div>

            {/* Utledet: egg = ja → dronning finnes (selv om ikke sett) */}
            {eggsSeen === 'ja' && queenSeen === '' && (
              <div className="flex items-start gap-2 text-xs text-honey-800 bg-honey-50 border border-honey-200 rounded-lg px-3 py-2">
                <Info className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                <span>Dronning tilstedeværende (utledet fra egg). Lagres som «ikke sett».</span>
              </div>
            )}

            {/* Dronningdetaljer — kollapserbart */}
            <div>
              <button
                type="button"
                onClick={() => setQueenDetailsExpanded((v) => !v)}
                className="w-full flex items-center justify-between text-left"
              >
                <span className="text-xs font-bold text-gray-500 uppercase">Dronningdetaljer</span>
                <div className="flex items-center gap-2">
                  {(queenColor || queenYear) && !queenDetailsExpanded && (
                    <span className="text-xs text-gray-500">
                      {queenColor || 'Ukjent farge'}{queenYear ? ` · ${queenYear}` : ''}
                    </span>
                  )}
                  {queenDetailsExpanded ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                </div>
              </button>

              {queenDetailsExpanded && (
                <div className="mt-3 space-y-4">
                  {/* Byttet dronning — nullstiller dronningfelt */}
                  <label className="flex items-center gap-2 cursor-pointer p-2 bg-gray-50 rounded-lg">
                    <input
                      type="checkbox"
                      checked={isPerformed('QUEEN_REPLACED')}
                      onChange={(e) => {
                        if (e.target.checked) {
                          // Ny dronning = alle gamle dronningfelt er ugyldige
                          setPerformedActions((prev) => [...prev.filter((a) => a.id !== 'QUEEN_REPLACED'), { id: 'QUEEN_REPLACED' }]);
                          markTouched('queenColor'); setQueenColor('');
                          markTouched('queenYear'); setQueenYear('');
                          setQueenSeen('');
                        } else {
                          setPerformedActions((prev) => prev.filter((a) => a.id !== 'QUEEN_REPLACED'));
                        }
                      }}
                      className="text-honey-600 focus:ring-honey-500"
                    />
                    <span className="text-sm font-medium text-gray-700">Byttet dronning</span>
                    <span className="text-xs text-gray-400">(nullstiller farge/årgang)</span>
                  </label>

                  <div className="grid grid-cols-2 gap-4">
                    <div id="field-queenColor">
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Dronningfarge</label>
                      <select
                        value={queenColor}
                        onChange={(e) => {
                          markTouched('queenColor');
                          setQueenColor(e.target.value);
                        }}
                        className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      >
                        <option value="">Ukjent</option>
                        <option value="Hvit">Hvit</option>
                        <option value="Gul">Gul</option>
                        <option value="Rød">Rød</option>
                        <option value="Grønn">Grønn</option>
                        <option value="Blå">Blå</option>
                      </select>
                    </div>
                    <div id="field-queenYear">
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Årgang</label>
                      <input
                        type="number"
                        inputMode="numeric"
                        value={queenYear}
                        onChange={(e) => {
                          markTouched('queenYear');
                          setQueenYear(e.target.value);
                        }}
                        placeholder="f.eks. 2025"
                        className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Conditions */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <h3 className="font-semibold text-gray-900">Tilstand & Status</h3>
            
            <div id="field-status" className="sticky top-16 z-20 -mx-4 px-4 py-3 bg-gray-50 border-b border-gray-200">
              <label className="block text-sm font-medium text-gray-700 mb-2">Kubestatus</label>
              <select
                value={status}
                disabled={sicknessLockedFields.has('status')}
                onChange={e => {
                  if (sicknessLockedFields.has('status')) {
                    alert('KAN IKKE ENDRES — Status er satt i sykemeldingen.');
                    return;
                  }
                  markTouched('status');
                  setStatus(e.target.value);
                  if (e.target.value === 'Sykdom' || e.target.value === 'Varroa mistanke') {
                    setShowSicknessChoice(true);
                  }
                }}
                className={`w-full p-3 border border-gray-200 rounded-lg font-medium ${
                  sicknessLockedFields.has('status')
                    ? 'bg-gray-100 text-gray-500 cursor-not-allowed'
                    : 'bg-white text-gray-900'
                }`}
              >
                <option value="OK">OK</option>
                <option value="Sterk">Sterk</option>
                <option value="Svak">Svak</option>
                <option value="Sverming">Sverming</option>
                <option value="Varroa mistanke">Varroa mistanke</option>
                <option value="Sykdom">Sykdom</option>
                <option value="Død">Død</option>
              </select>
              {sicknessLockedFields.has('status') && (
                <p className="text-[11px] text-amber-700 mt-1">🔒 Satt i sykemeldingen — kan ikke endres her</p>
              )}
            </div>

            <div className="space-y-4">
              <div id="field-brood">
                <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Yngelleie</label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Egg</label>
                    <select
                      value={broodEgg}
                      onChange={(e) => {
                        markTouched('broodEgg');
                        setBroodEgg(e.target.value as any);
                      }}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    >
                      <option value="normal">Normal</option>
                      <option value="mye">Mye</option>
                      <option value="lite">Lite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Larver</label>
                    <select
                      value={broodLarvae}
                      onChange={(e) => {
                        markTouched('broodLarvae');
                        setBroodLarvae(e.target.value as any);
                      }}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    >
                      <option value="normal">Normal</option>
                      <option value="mye">Mye</option>
                      <option value="lite">Lite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Yngel</label>
                    <select
                      value={broodYngel}
                      onChange={(e) => {
                        markTouched('broodYngel');
                        setBroodYngel(e.target.value as any);
                      }}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    >
                      <option value="normal">Normal</option>
                      <option value="mye">Mye</option>
                      <option value="lite">Lite</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">Droner</label>
                    <select
                      value={broodDrones}
                      onChange={(e) => {
                        markTouched('broodDrones');
                        setBroodDrones(e.target.value as any);
                      }}
                      className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                    >
                      <option value="normal">Normal</option>
                      <option value="mye">Mye</option>
                      <option value="lite">Lite</option>
                    </select>
                  </div>
                </div>
              </div>

              <div id="field-broodFrames">
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Bistyrke (rammer med yngel)</label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      markTouched('broodFrames');
                      const cur = parseFloat(broodFrames || '0') || 0;
                      const next = Math.max(0, Math.round((cur - 0.5) * 10) / 10);
                      setBroodFrames(next === 0 && !broodFrames ? '0' : String(next).replace('.0', ''));
                    }}
                    className="w-10 h-10 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xl font-bold flex items-center justify-center"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.5"
                    value={broodFrames}
                    onChange={(e) => {
                      markTouched('broodFrames');
                      setBroodFrames(e.target.value);
                    }}
                    placeholder="0"
                    className="flex-1 p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-center"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      markTouched('broodFrames');
                      const cur = parseFloat(broodFrames || '0') || 0;
                      const next = Math.round((cur + 0.5) * 10) / 10;
                      setBroodFrames(String(next).replace('.0', ''));
                    }}
                    className="w-10 h-10 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xl font-bold flex items-center justify-center"
                  >
                    +
                  </button>
                </div>
              </div>

              <div id="field-honeyStores">
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Fôr</label>
                <select 
                    value={honeyStores} 
                    onChange={e => {
                      markTouched('honeyStores');
                      setHoneyStores(e.target.value);
                    }}
                    className="w-full p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm"
                >
                    <option value="lite">Lite</option>
                    <option value="middels">Middels</option>
                    <option value="mye">Mye</option>
                </select>
              </div>
            </div>

            <div id="field-temperament">
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Gemytt</label>
              <select
                value={temperament}
                disabled={sicknessLockedFields.has('temperament')}
                onChange={e => {
                  if (sicknessLockedFields.has('temperament')) {
                    alert('KAN IKKE ENDRES — Gemytt er satt i sykemeldingen.');
                    return;
                  }
                  markTouched('temperament');
                  setTemperament(e.target.value);
                }}
                className={`w-full p-2 border border-gray-200 rounded-lg text-sm ${
                  sicknessLockedFields.has('temperament')
                    ? 'bg-gray-100 text-gray-500 cursor-not-allowed'
                    : 'bg-gray-50'
                }`}
              >
                <option value="rolig">Rolig</option>
                <option value="urolig">Urolig</option>
                <option value="aggressiv">Aggressiv</option>
              </select>
              {sicknessLockedFields.has('temperament') && (
                <p className="text-[11px] text-amber-700 mt-1">🔒 Satt i sykemeldingen — kan ikke endres her</p>
              )}
            </div>
          </div>

          {/* Notes & Image */}
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-4">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <Info className="w-4 h-4" /> Notater & Bilde
            </h3>
            
            {/* Image Upload */}
            <div className="space-y-2">
                <label className="block text-xs font-bold text-gray-500 uppercase">Bilder (valgfritt)</label>
                <div className="flex items-center gap-3 flex-wrap">
                    <label className="cursor-pointer flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                        <ImageIcon className="w-5 h-5 text-gray-500" />
                        <span className="text-sm text-gray-700">Legg til bilde</span>
                        <input 
                            type="file" 
                            accept="image/*"
                            multiple
                            onChange={handleImageChange}
                            className="hidden"
                        />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        camera.setPendingCapture(true);
                        camera.setCameraActive(true);
                      }}
                      className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                    >
                      <Camera className="w-5 h-5 text-gray-500" />
                      <span className="text-sm text-gray-700">Ta bilde</span>
                    </button>
                </div>
                {(() => {
                  const files: Array<{ key: string; file: File; isPrimary: boolean }> = [];
                  if (selectedImage) files.push({ key: `primary:${selectedImage.name}:${selectedImage.size}:${selectedImage.lastModified}`, file: selectedImage, isPrimary: true });
                  (extraImages || []).forEach((f) => files.push({ key: `extra:${f.name}:${f.size}:${f.lastModified}`, file: f, isPrimary: false }));
                  if (files.length === 0) return null;
                  return (
                    <div className="grid grid-cols-4 gap-2">
                      {files.map(({ key, file, isPrimary }) => {
                        const src = getPreviewUrl(file);
                        return (
                          <div key={key} className="relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-50">
                            <img
                              src={src}
                              alt="Bilde"
                              className="w-full h-full object-cover cursor-zoom-in"
                              onClick={() => {
                                setZoomImageSrc(src);
                                setZoomScale(1);
                              }}
                              onTouchEnd={() => {
                                setZoomImageSrc(src);
                                setZoomScale(1);
                              }}
                              onPointerUp={() => {
                                setZoomImageSrc(src);
                                setZoomScale(1);
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (isPrimary) {
                                  if ((extraImages || []).length > 0) {
                                    const nextPrimary = (extraImages || [])[0];
                                    setSelectedImage(nextPrimary);
                                    setImagePreview(URL.createObjectURL(nextPrimary));
                                    setExtraImages((prev) => (prev ? prev.slice(1) : null));
                                  } else {
                                    setSelectedImage(null);
                                    setImagePreview(null);
                                  }
                                  setPhotoCount((n) => Math.max(0, n - 1));
                                  return;
                                }
                                setExtraImages((prev) => {
                                  const list = prev || [];
                                  const idx = list.findIndex((x) => x === file);
                                  if (idx === -1) return prev;
                                  const next = [...list.slice(0, idx), ...list.slice(idx + 1)];
                                  setPhotoCount((n) => Math.max(0, n - 1));
                                  return next.length > 0 ? next : null;
                                });
                              }}
                              className="absolute top-1 right-1 bg-red-500 text-white p-1 rounded"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            {isPrimary && (
                              <div className="absolute bottom-1 left-1 bg-black/70 text-white text-[10px] px-1.5 py-0.5 rounded">
                                Hoved
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
            </div>

            {/* LEK-VarroaScan™ — pilot: telle midd på bunnbrett */}
            <PilotGate feature="varroa_inspection">
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bug className="w-4 h-4 text-amber-700" />
                    <h4 className="font-semibold text-sm text-amber-900">LEK-VarroaScan™</h4>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-medium text-amber-900">
                      <Sparkles className="w-3 h-3" /> PILOT
                    </span>
                  </div>
                  {varroaScan && (
                    <button
                      type="button"
                      onClick={clearVarroaScan}
                      className="text-xs text-amber-700 hover:text-amber-900"
                    >
                      Fjern
                    </button>
                  )}
                </div>

                {/* Hurtigtelling: ta bilde av bunnbrett uten å registrere innsetting */}
                {!varroaScan && !varroaLoading && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="cursor-pointer flex items-center gap-2 px-3 py-2 border border-amber-300 bg-white rounded-lg hover:bg-amber-50 transition-colors">
                      <ImageIcon className="w-4 h-4 text-amber-700" />
                      <span className="text-sm font-medium text-amber-900">Telle midd på bunnbrett</span>
                      <input
                        ref={varroaFileInputRef}
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleVarroaFileChange}
                        className="hidden"
                      />
                    </label>
                    {varroaImage && (
                      <button
                        type="button"
                        onClick={() => varroaImage && runVarroaScan(varroaImage)}
                        className="text-xs text-amber-700 underline"
                      >
                        Skann på nytt
                      </button>
                    )}
                  </div>
                )}

                {/* Bunnbrett-sak (behandlingskontekst): kun når det ikke er en aktiv skanning */}
                {!varroaScan && !varroaLoading && !boardCase && (
                  <button
                    type="button"
                    onClick={handleInsertBoard}
                    disabled={boardInserting}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2.5 border border-emerald-400 bg-emerald-50 hover:bg-emerald-100 rounded-lg text-sm font-semibold text-emerald-800 transition-colors disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {boardInserting ? 'Registrerer…' : 'Sett inn bunnbrett'}
                  </button>
                )}

                {/* Aktiv bunnbrett-sak → grønn boks med eksponeringstid, bildeknapp og daglige tellinger */}
                {boardCase && !varroaScan && !varroaLoading && (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-emerald-800">
                        <CheckCircle2 className="w-4 h-4" />
                        <span className="text-sm font-semibold">Bunnbrett pågår</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleCompleteBoardCase}
                        className="text-[11px] text-emerald-700 hover:text-emerald-900 underline"
                      >
                        Avslutt sak
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-emerald-700">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        Innlagt {new Date(boardCase.board_inserted_at).toLocaleString('nb-NO')}
                        {' · '}har ligget i {boardHoursInserted.toFixed(1)}t
                      </span>
                      {boardHoursInserted < 24 && (
                        <span className="text-amber-700">
                          ({Math.ceil(24 - boardHoursInserted)}t til anbefalt skanning)
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-emerald-700">
                      Bistyrke hentet fra feltet over:{' '}
                      <strong>
                        {parseFloat(broodFrames || '0') > 0 ? `${broodFrames} rammer yngel` : 'ikke oppgitt'}
                      </strong>
                    </p>
                    {/* Bildeknapp for å telle midd på bunnbrettet (innenfor saken) */}
                    <div className="flex items-center gap-2 flex-wrap pt-1">
                      <label className="cursor-pointer flex items-center gap-2 px-3 py-2 border border-emerald-400 bg-white rounded-lg hover:bg-emerald-100 transition-colors">
                        <ImageIcon className="w-4 h-4 text-emerald-700" />
                        <span className="text-sm font-medium text-emerald-900">Ta bilde av bunnbrett</span>
                        <input
                          ref={varroaFileInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleVarroaFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                    {/* Daglige tellinger i denne saken */}
                    {caseObservations.length > 0 && (
                      <div className="border-t border-emerald-200 pt-2 mt-1">
                        <div className="text-[11px] font-semibold text-emerald-800 mb-1">
                          Tellinger ({caseObservations.length} stk)
                        </div>
                        <div className="space-y-1">
                          {caseObservations.map((obs, idx) => {
                            const dayNum = Math.floor(
                              (new Date(obs.observed_at).getTime() - new Date(boardCase.board_inserted_at).getTime())
                                / (1000 * 60 * 60 * 24)
                            ) + 1;
                            const expH = Number(obs.exposure_duration_h ?? 0);
                            return (
                              <div key={obs.id} className="flex items-center justify-between text-xs text-emerald-800">
                                <span>
                                  Dag {dayNum > 0 ? dayNum : idx + 1}:{' '}
                                  <strong>{obs.mite_count} midd</strong>
                                  {expH > 0 ? ` (${expH.toFixed(1)}t)` : ''}
                                </span>
                                <span className="text-emerald-600">
                                  {new Date(obs.observed_at).toLocaleDateString('nb-NO')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-900 mt-1 pt-1 border-t border-emerald-200">
                          Totalt: {caseObservations.reduce((s, o) => s + Number(o.mite_count ?? 0), 0)} midd
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Etter skanning i sak: vis resultat + mulighet til ny telling ELLER avslutt sak */}
                {boardCase && varroaScan && !varroaLoading && (
                  <div className="bg-emerald-50 border border-emerald-300 rounded-lg p-3 space-y-2">
                    <div className="flex items-baseline gap-3">
                      <div className="text-3xl font-extrabold text-emerald-900">
                        {varroaScan.count}
                      </div>
                      <div className="text-xs text-emerald-700">
                        midd (est. lav: {varroaScan.countLow} · høy: {varroaScan.countHigh})
                      </div>
                      <span className={`ml-auto inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${varroaScan.risk.color}`}>
                        Risiko: {varroaScan.risk.label}
                      </span>
                    </div>
                    <p className="text-xs text-emerald-800">{varroaScan.risk.advice}</p>
                    {caseObservationSaved && (
                      <p className="text-[11px] text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Tellingen er lagret i bunnbrett-saken.
                      </p>
                    )}
                    {/* Dele knappene: "Ny telling" lagrer nåværende + starter ny inspeksjon, "Avslutt sak" lukker saken direkte herfra. */}
                    <div className="space-y-2 pt-1">
                      <button
                        type="button"
                        onClick={handleNewScan}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-emerald-400 bg-white hover:bg-emerald-100 rounded-lg text-sm font-semibold text-emerald-800 transition-colors"
                      >
                        <ImageIcon className="w-4 h-4" />
                        Ny telling (ta nytt bilde)
                      </button>
                      <button
                        type="button"
                        onClick={handleCompleteBoardCase}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-red-400 bg-red-50 hover:bg-red-100 rounded-lg text-sm font-semibold text-red-800 transition-colors"
                      >
                        <XCircle className="w-4 h-4" />
                        Avslutt sak
                      </button>
                    </div>
                  </div>
                )}

                {varroaLoading && (
                  <div className="text-sm text-amber-800 flex items-center gap-2">
                    <span className="animate-pulse">Analyserer bunnbrettet…</span>
                  </div>
                )}

                {varroaError && (
                  <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                    {varroaError}
                  </div>
                )}

                {varroaScan && !varroaLoading && (
                  <div className="space-y-2">
                    <div className="flex items-baseline gap-3">
                      <div className="text-3xl font-extrabold text-amber-900">
                        {varroaScan.count}
                      </div>
                      <div className="text-xs text-amber-700">
                        midd (est. lav: {varroaScan.countLow} · høy: {varroaScan.countHigh})
                      </div>
                      <span className={`ml-auto inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${varroaScan.risk.color}`}>
                        Risiko: {varroaScan.risk.label}
                      </span>
                    </div>
                    <p className="text-xs text-amber-800">{varroaScan.risk.advice}</p>
                    <p className="text-[10px] text-amber-600">
                      Modell: {varroaScan.modelVersion}
                      {varroaScan.confidence != null ? ` · konfidens: ${Math.round(varroaScan.confidence * 100)}%` : ''}
                    </p>

                    {/* Annotert bilde — hva AI-en fant */}
                    {varroaAnnotatedUrl && (
                      <div className="space-y-1">
                        <img
                          src={varroaAnnotatedUrl}
                          alt="Bunnbrett med midd markert av AI"
                          className="w-full rounded-lg border border-amber-200"
                        />
                        <div className="flex items-center gap-3 text-[10px] text-amber-700 flex-wrap">
                          <span className="inline-flex items-center gap-1">
                            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: '#22c55e' }} />
                            Sikker (&gt;85%)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: '#f59e0b' }} />
                            Sannsynlig (60–85%)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: '#ef4444' }} />
                            Usikker (&lt;60%)
                          </span>
                        </div>
                        <p className="text-[10px] text-amber-600 italic">
                          Merkingene er AI-forslag. Bildet lagres sammen med inspeksjonen.
                        </p>
                      </div>
                    )}

                    {/* Faglig informasjon fra LEK-Knowledge Core */}
                    <div className="pt-2">
                      <VarroaKnowledgePanel count={varroaScan.count} riskLevel={varroaScan.risk.level} />
                    </div>
                  </div>
                )}
              </div>
            </PilotGate>

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Notater</label>
              <textarea 
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2 border border-gray-300 rounded-lg text-sm h-24"
                placeholder="Skriv dine observasjoner..."
              />
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm space-y-3">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <ClipboardList className="w-4 h-4" />
              Hva er utført i dag?
            </h3>
            <div className="text-xs text-gray-500">
              Valgt: {performedActions.length || 0}
            </div>

            <div className="grid grid-cols-2 gap-2">
              {performedActionDefs
                .filter((d) => d.quick)
                .map((d) => {
                  const selected = isPerformed(d.id);
                  const recommend = d.id === 'FEED_GIVEN' && honeyStores === 'lite';
                  return (
                    <div key={d.id} className="contents">
                      <button
                        type="button"
                        onClick={() => togglePerformedAction(d.id)}
                        className={`w-full text-left px-3 py-2.5 rounded-lg border font-semibold text-sm transition-colors active:scale-[0.99] ${
                          selected
                            ? 'bg-gray-900 text-white border-gray-900'
                            : recommend
                              ? 'bg-yellow-50 text-gray-900 border-yellow-300'
                              : 'bg-white text-gray-900 border-gray-300 hover:bg-gray-50'
                        }`}
                      >
                        {d.label}
                      </button>
                      {d.id === 'FEED_GIVEN' && isPerformed('FEED_GIVEN') && (
                        <div className="col-span-2 border border-gray-200 rounded-lg p-3 bg-gray-50 space-y-2">
                          <div className="text-xs font-bold text-gray-700 uppercase">Type fôr</div>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'nodfor' as const, label: 'Nødfôr' },
                              { id: 'sukkerlake' as const, label: 'Sukkerlake' },
                              { id: 'annet' as const, label: 'Annet' },
                            ].map((opt) => {
                              const current = performedActions.find((a) => a.id === 'FEED_GIVEN')?.meta?.feedType;
                              const sel = current === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setPerformedMeta('FEED_GIVEN', { feedType: opt.id })}
                                  className={`px-3 py-2 rounded-lg border text-sm font-semibold ${
                                    sel
                                      ? 'bg-gray-900 text-white border-gray-900'
                                      : 'bg-white text-gray-900 border-gray-300 hover:bg-gray-50'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {renderActionSubInfo(d.id)}
                    </div>
                  );
                })}
            </div>

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowAllPerformedActions((v) => !v)}
                className="text-sm font-semibold text-gray-900 underline underline-offset-2"
              >
                {showAllPerformedActions ? 'Skjul flere handlinger' : 'Vis flere handlinger'}
              </button>
              <button
                type="button"
                disabled={performedActions.length === 0}
                onClick={() => setPerformedActions([])}
                className={`text-sm font-semibold underline underline-offset-2 ${
                  performedActions.length === 0 ? 'text-gray-300' : 'text-gray-600'
                }`}
              >
                Nullstill
              </button>
            </div>

            {showAllPerformedActions && (
              <div className="space-y-3">
                {Array.from(new Set(performedActionDefs.map((d) => d.group))).map((group) => {
                  const items = performedActionDefs.filter((d) => d.group === group && !d.quick);
                  if (items.length === 0) return null;
                  return (
                    <div key={group} className="space-y-2">
                      <div className="text-xs font-bold text-gray-500 uppercase">{group}</div>
                      <div className="grid grid-cols-2 gap-2">
                        {items.map((d) => {
                          const selected = isPerformed(d.id);
                          return (
                            <div key={d.id} className="contents">
                              <button
                                type="button"
                                onClick={() => togglePerformedAction(d.id)}
                                className={`w-full text-left px-3 py-2.5 rounded-lg border font-semibold text-sm transition-colors active:scale-[0.99] ${
                                  selected
                                    ? 'bg-gray-900 text-white border-gray-900'
                                    : 'bg-white text-gray-900 border-gray-300 hover:bg-gray-50'
                                }`}
                              >
                                {d.label}
                              </button>
                              {renderActionSubInfo(d.id)}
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

        </form>

        {zoomImageSrc && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4">
            <button
              type="button"
              onClick={() => setZoomImageSrc(null)}
              className="absolute inset-0 bg-black/70"
              aria-label="Lukk bilde"
            />
            <div className="relative z-10 w-full max-w-3xl bg-white rounded-xl shadow-xl overflow-hidden">
              <div className="flex items-center justify-between p-3 border-b border-gray-200">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.5).toFixed(1))))}
                    className="px-3 py-1 rounded-lg border border-gray-200 bg-gray-50 text-gray-900 font-semibold"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomScale((z) => Math.min(4, Number((z + 0.5).toFixed(1))))}
                    className="px-3 py-1 rounded-lg border border-gray-200 bg-gray-50 text-gray-900 font-semibold"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoomScale(1)}
                    className="px-3 py-1 rounded-lg border border-gray-200 bg-gray-50 text-gray-900 font-semibold"
                  >
                    1x
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setZoomImageSrc(null)}
                  className="p-2 rounded-lg hover:bg-gray-100"
                  aria-label="Lukk"
                >
                  <X className="w-5 h-5 text-gray-700" />
                </button>
              </div>
              <div className="max-h-[80vh] overflow-auto bg-black">
                <img
                  src={zoomImageSrc}
                  alt="Bilde"
                  className="block max-w-none"
                  style={{ transform: `scale(${zoomScale})`, transformOrigin: 'top left' }}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Sykdomsvalg: 3 alternativer */}
      {showSicknessChoice && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[80]">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-gray-900 mb-1">Sykdom registrert</h3>
            <p className="text-sm text-gray-600 mb-4">
              Statusen er lagret. Vil du også opprette en sykdomsmelding?
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => { setSicknessMode('mattilsyn'); setShowSicknessChoice(false); setShowSicknessModal(true); }}
                className="w-full flex items-center justify-between px-4 py-3 bg-red-50 border border-red-200 rounded-xl hover:bg-red-100 text-left"
              >
                <div>
                  <div className="font-semibold text-red-800">Meld til Mattilsynet</div>
                  <div className="text-xs text-red-600">Offisiell melding + nabovarsel</div>
                </div>
                <span className="text-red-500">→</span>
              </button>
              <button
                type="button"
                onClick={() => { setSicknessMode('internal'); setShowSicknessChoice(false); setShowSicknessModal(true); }}
                className="w-full flex items-center justify-between px-4 py-3 bg-blue-50 border border-blue-200 rounded-xl hover:bg-blue-100 text-left"
              >
                <div>
                  <div className="font-semibold text-blue-800">Lag intern sykemelding</div>
                  <div className="text-xs text-blue-600">Kun i inspeksjonshistorikken</div>
                </div>
                <span className="text-blue-500">→</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSicknessChoice(false)}
                className="w-full flex items-center justify-between px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl hover:bg-gray-100 text-left"
              >
                <div>
                  <div className="font-semibold text-gray-800">Bare behold som status</div>
                  <div className="text-xs text-gray-500">Ingen sykdomsmelding</div>
                </div>
                <span className="text-gray-400">→</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sykdomsmelding — åpnes når brukeren velger Sykdom/Varroa mistanke */}
      <SicknessRegistrationModal
        isOpen={showSicknessModal}
        onClose={() => setShowSicknessModal(false)}
        mode={sicknessMode}
        allHives={hive ? [hive] : []}
        profile={null}
        initialHiveId={id}
        inspectionContext={{
          temperament,
          status,
          notes,
          varroaCount: varroaScan ? String(varroaScan.count) : undefined,
        }}
        onSyncInspection={({ temperament: syncedTemperament, status: syncedStatus, notesAppend }) => {
          // Én kilde til sannhet: synkroniser delte felt tilbake til inspeksjonen
          // og lås dem slik at de ikke kan endres i inspeksjonen etterpå.
          setTemperament(syncedTemperament);
          markTouched('temperament');
          if (syncedStatus) {
            setStatus(syncedStatus);
            markTouched('status');
          }
          if (notesAppend) {
            setNotes((prev) => (prev ? `${prev}\n\n${notesAppend}` : notesAppend));
          }
          // Lås felt som er satt av sykemeldingen
          setSicknessLockedFields((prev) => {
            const next = new Set(prev);
            next.add('temperament');
            if (syncedStatus) next.add('status');
            return next;
          });
        }}
        onSuccess={() => setShowSicknessModal(false)}
      />
    </div>
  );
}
