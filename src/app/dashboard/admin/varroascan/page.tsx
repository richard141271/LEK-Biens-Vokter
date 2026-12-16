'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase/client';
import { getUserRole } from '@/lib/access';
import {
  Bug,
  FolderOpen,
  Archive,
  ArrowLeft,
  CheckCircle,
  AlertTriangle,
  Trash2,
  UploadCloud,
  ChevronRight,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Square,
  Hand,
  Target,
  Eye,
  EyeOff,
  Sparkles,
} from 'lucide-react';

type Submission = {
  id: string;
  owner_id: string | null;
  image_url: string;
  image_path: string;
  status: string;
  assigned_to: string | null;
  ai_mite_count: number;
  manual_mite_count: number | null;
  ai_annotations: Array<{ x: number; y: number; width: number; height: number; confidence?: number }>;
  manual_annotations: Array<{ x: number; y: number; width: number; height: number; source?: string }>;
  model_version: string | null;
  quality_score: number | null;
  quality_note: string | null;
  comment: string | null;
  flagged_for_training: boolean;
  roboflow_image_id: string | null;
  created_at: string;
  updated_at: string;
};

const STATUS_META: Record<string, { label: string; color: string }> = {
  new: { label: 'Ny', color: 'bg-gray-100 text-gray-700' },
  in_progress: { label: 'Under arbeid', color: 'bg-amber-100 text-amber-800' },
  review: { label: 'Venter på kontroll', color: 'bg-blue-100 text-blue-800' },
  approved: { label: 'Godkjent', color: 'bg-green-100 text-green-800' },
  ready_for_training: { label: 'Klar for trening', color: 'bg-purple-100 text-purple-800' },
  sent_to_roboflow: { label: 'Sendt til Roboflow', color: 'bg-indigo-100 text-indigo-800' },
  archived: { label: 'Arkivert', color: 'bg-gray-100 text-gray-500' },
  ignored: { label: 'Ignorert', color: 'bg-gray-200 text-gray-500' },
};

// Bestemmer kilden til en innsending basert på image_path.
//   - public/...   → Offentlig skanning (uregistrert bruker, /varroa-gratis)
//   - vision/...   → Kube-inspeksjon (/hives/[id]/new-inspection)
//   - {uuid}/...   → Frittstående skanning (dashboard/smittevern/varroa)
type SourceKey = 'public' | 'hive' | 'standalone';
const SOURCE_META: Record<SourceKey, { label: string; color: string }> = {
  public: { label: 'Offentlig', color: 'bg-orange-100 text-orange-800' },
  hive: { label: 'Kube-inspeksjon', color: 'bg-blue-100 text-blue-800' },
  standalone: { label: 'Frittstående', color: 'bg-green-100 text-green-800' },
};

function getSource(imagePath: string): SourceKey {
  if (imagePath.startsWith('public/')) return 'public';
  if (imagePath.startsWith('vision/')) return 'hive';
  return 'standalone';
}

type Tool = 'auto' | 'draw' | 'pan';

export default function VarroaScanAdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<string>('');
  const [current, setCurrent] = useState<Submission | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [references, setReferences] = useState<Array<{ id: string; image_url: string; image_path: string; created_at: string }>>([]);
  const [showReferences, setShowReferences] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push('/login'); return; }
      const role = await getUserRole(supabase, user.id);
      if (role !== 'admin') { await supabase.auth.signOut(); router.push('/admin'); return; }
      if (active) setIsAdmin(true);
      await Promise.all([loadList(), loadReferences()]);
      if (active) setLoading(false);
    })();
    return () => { active = false; };
  }, [router, supabase]);

  // Cache-busting: legg til timestamp i URL slik at Service Worker (og
  // eventuelle mellomliggende cacher) IKKE returnerer gamle svar. Dette
  // sikrer at admin alltid viser nyeste innsendinger, selv hvis en gammel
  // SW-versjon fortsatt er aktiv i brukerens nettleser.
  const loadList = useCallback(async () => {
    setRefreshing(true);
    try {
      const params = new URLSearchParams();
      if (filter) params.set('status', filter);
      params.set('_t', String(Date.now()));
      const res = await fetch(`/api/varroa/submissions?${params}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = await res.json();
      setSubmissions(data.submissions || []);
      setCounts(data.counts || {});
    } finally {
      setRefreshing(false);
    }
  }, [filter]);

  useEffect(() => { loadList(); }, [loadList]);

  // Auto-refresh: hent listen hvert 15. sekund slik at nye innsendinger
  // dukker opp automatisk uten at admin må trykke F5.
  useEffect(() => {
    if (!isAdmin) return;
    const id = setInterval(() => { loadList(); }, 15000);
    return () => clearInterval(id);
  }, [isAdmin, loadList]);

  const openNext = async () => {
    const res = await fetch(`/api/varroa/submissions/next?_t=${Date.now()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.submission) {
      setCurrent(data.submission);
    }
  };

  const openSubmission = async (id: string) => {
    const res = await fetch(`/api/varroa/submissions/${id}?_t=${Date.now()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.submission) setCurrent(data.submission);
  };

  const exportToRoboflow = async () => {
    setExportMsg(null);
    const res = await fetch('/api/varroa/submissions/export', { method: 'POST' });
    const data = await res.json();
    if (data.failed?.length) {
      setExportMsg(`Eksporterte ${data.exported}, ${data.failed.length} feilet.`);
    } else {
      setExportMsg(`Eksporterte ${data.exported} bilder til Roboflow.`);
    }
    await loadList();
  };

  const loadReferences = useCallback(async () => {
    const res = await fetch('/api/varroa/references', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setReferences(data.references || []);
    }
  }, []);

  const deleteReference = async (id: string) => {
    const res = await fetch(`/api/varroa/references/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setReferences((r) => r.filter((ref) => ref.id !== id));
    }
  };

  const toggleReferences = async () => {
    if (!showReferences) await loadReferences();
    setShowReferences((s) => !s);
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 text-gray-500">Laster...</div>;
  }

  if (!isAdmin) return null;

  if (current) {
    return (
      <Workplane
        submission={current}
        onBack={() => { setCurrent(null); loadList(); }}
        onUpdate={(s) => setCurrent(s)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-[#111827] text-white py-6 px-6 shadow-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-purple-600 p-2 rounded-lg">
              <Bug className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold">VarroaScan Admin</h1>
              <p className="text-gray-400 text-sm">Gjennomgå og kvalitetsikre innsendinger</p>
            </div>
          </div>
          <button
            onClick={loadList}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg text-sm font-bold transition-colors"
            title="Oppdater listen manuelt"
          >
            <RotateCcw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            Oppdater
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-6">
        {/* Statistikk */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
          {Object.entries(STATUS_META).map(([key, meta]) => (
            <button
              key={key}
              onClick={() => setFilter(filter === key ? '' : key)}
              className={`p-3 rounded-xl border text-left transition-all ${
                filter === key ? 'border-purple-500 bg-purple-50' : 'border-gray-200 bg-white hover:border-gray-300'
              }`}
            >
              <div className={`text-xs font-bold ${meta.color} rounded-full px-2 py-0.5 inline-block mb-1`}>
                {meta.label}
              </div>
              <div className="text-2xl font-extrabold text-gray-900">{counts[key] || 0}</div>
            </button>
          ))}
        </div>

        {/* Handlinger */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={openNext}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg font-bold hover:bg-purple-700"
          >
            <Target className="w-5 h-5" /> Neste sak
          </button>
          <button
            onClick={exportToRoboflow}
            disabled={(counts.ready_for_training || 0) === 0}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 disabled:opacity-50"
          >
            <UploadCloud className="w-5 h-5" /> Eksporter til Roboflow ({counts.ready_for_training || 0})
          </button>
          {exportMsg && <span className="text-sm text-gray-600">{exportMsg}</span>}
        </div>

        {/* Liste */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3">Bilde</th>
                <th className="text-left px-4 py-3">Kilde</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-left px-4 py-3">Midd (AI)</th>
                <th className="text-left px-4 py-3">Kvalitet</th>
                <th className="text-left px-4 py-3">Opprettet</th>
                <th className="text-right px-4 py-3">Handling</th>
              </tr>
            </thead>
            <tbody>
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                    Ingen innsendinger med dette filteret.
                  </td>
                </tr>
              ) : (
                submissions.map((s) => (
                  <tr key={s.id} className="border-t border-gray-100 hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <img src={s.image_url} alt="" className="w-16 h-16 object-cover rounded" />
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const src = getSource(s.image_path);
                        const meta = SOURCE_META[src];
                        return (
                          <span className={`text-xs font-bold px-2 py-1 rounded-full ${meta.color}`}>
                            {meta.label}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${STATUS_META[s.status]?.color}`}>
                        {STATUS_META[s.status]?.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-gray-900">{s.ai_mite_count}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <div className="w-16 h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-red-500 via-amber-500 to-green-500"
                            style={{ width: `${Math.round((s.quality_score || 0) * 100)}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-500">{Math.round((s.quality_score || 0) * 100)}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">
                      {new Date(s.created_at).toLocaleString('nb-NO')}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => openSubmission(s.id)}
                        className="text-purple-600 font-bold text-xs hover:underline"
                      >
                        Åpne →
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Bunnbrett-referanser */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
          <button
            onClick={toggleReferences}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50"
          >
            <span className="font-bold text-gray-800">
              ⭐ Bunnbrett-referanser ({references.length})
            </span>
            <ChevronRight className={`w-5 h-5 text-gray-400 transition-transform ${showReferences ? 'rotate-90' : ''}`} />
          </button>
          {showReferences && (
            <div className="p-4 border-t border-gray-100">
              <p className="text-xs text-gray-500 mb-3">
                Disse bildene brukes til å avgjøre om et nytt bilde er et bunnbrett.
                Jo flere referanser, desto mer nøyaktig. Legg til referanser fra
                arbeidsflaten (åpne en innsending → "Lagre som bunnbrett-referanse").
              </p>
              {references.length === 0 ? (
                <p className="text-sm text-gray-400 italic">Ingen referanser ennå.</p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                  {references.map((ref) => (
                    <div key={ref.id} className="relative group">
                      <img
                        src={ref.image_url}
                        alt=""
                        className="w-full h-24 object-cover rounded-lg border border-gray-200"
                      />
                      <button
                        onClick={() => deleteReference(ref.id)}
                        className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-xs"
                        title="Fjern referanse"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

// ============================================================
// Arbeidsflate — merking og kvalitetsikring
// ============================================================

function Workplane({
  submission,
  onBack,
  onUpdate,
}: {
  submission: Submission;
  onBack: () => void;
  onUpdate: (s: Submission) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>('auto');
  const [zoom, setZoom] = useState(1);
  const [showAi, setShowAi] = useState(true);
  const [comment, setComment] = useState(submission.comment || '');
  const [qualityNote, setQualityNote] = useState(submission.quality_note || '');
  const [flagged, setFlagged] = useState(submission.flagged_for_training);
  const [saving, setSaving] = useState(false);
  const [reAnalyzing, setReAnalyzing] = useState(false);
  const [reAnalyzeResult, setReAnalyzeResult] = useState<any>(null);
  const [history, setHistory] = useState<Submission['manual_annotations'][]>([]);
  const [addingReference, setAddingReference] = useState(false);
  const [referenceMsg, setReferenceMsg] = useState<string | null>(null);

  // manual_annotations starter som en kopi av ai_annotations hvis tom.
  const [manual, setManual] = useState<Submission['manual_annotations']>(
    submission.manual_annotations?.length
      ? submission.manual_annotations
      : submission.ai_annotations.map((b) => ({ ...b, source: 'ai' as const })),
  );

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgReady, setImgReady] = useState(false);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !img.complete || img.naturalWidth === 0) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);

    // AI-merkinger (røde, svake)
    if (showAi) {
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.5)';
      ctx.lineWidth = Math.max(1, img.naturalWidth / 800);
      for (const b of submission.ai_annotations) {
        ctx.strokeRect(b.x, b.y, b.width, b.height);
      }
    }

    // Manuelle merkinger (grønne, sterke)
    for (const b of manual) {
      const isAi = b.source === 'ai';
      ctx.strokeStyle = isAi ? 'rgba(34, 197, 94, 0.9)' : 'rgba(59, 130, 246, 0.9)';
      ctx.lineWidth = Math.max(2, img.naturalWidth / 500);
      ctx.strokeRect(b.x, b.y, b.width, b.height);
    }
  }, [manual, showAi, submission.ai_annotations]);

  // Hold en ref til siste draw slik at bildelastningseffekten ikke trenger
  // å avhenge av draw (som endrer identitet hver gang manual/showAi endres).
  const drawRef = useRef(draw);
  useEffect(() => { drawRef.current = draw; }, [draw]);

  // Last bildet NÅR submission.image_url endres (IKKE når draw endres).
  useEffect(() => {
    let cancelled = false;
    setImgReady(false);
    const img = new Image();
    // Ingen crossOrigin — vi eksporterer aldri canvas.
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImgReady(true);
      drawRef.current();
    };
    img.onerror = () => {
      if (cancelled) return;
      console.warn('VarroaScan: kunne ikke laste bilde', submission.image_url);
    };
    img.src = submission.image_url;
    // Håndter tilfellet der bildet allerede er cachet (onload kan ha fyrt før
    // vi registrerte handleren).
    if (img.complete && img.naturalWidth > 0) {
      imgRef.current = img;
      setImgReady(true);
    }
    return () => { cancelled = true; };
  }, [submission.image_url]);

  // Tegn på nytt når bildet, merkinger eller visningsinnstillinger endres.
  useEffect(() => {
    if (imgReady) draw();
  }, [imgReady, draw]);

  const pushHistory = () => {
    setHistory((h) => [...h, manual.map((b) => ({ ...b }))]);
  };

  const undo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setManual(prev);
      return h.slice(0, -1);
    });
  };

  const clearAll = () => {
    pushHistory();
    setManual([]);
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'auto') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const size = Math.max(20, canvas.width / 40);
    pushHistory();
    setManual((m) => [...m, { x: x - size / 2, y: y - size / 2, width: size, height: size, source: 'manual' }]);
  };

  const [drawing, setDrawing] = useState<{ x: number; y: number } | null>(null);

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'draw') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    setDrawing({ x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY });
  };

  const handleCanvasMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'draw' || !drawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x2 = (e.clientX - rect.left) * scaleX;
    const y2 = (e.clientY - rect.top) * scaleY;
    const x = Math.min(drawing.x, x2);
    const y = Math.min(drawing.y, y2);
    const w = Math.abs(x2 - drawing.x);
    const h = Math.abs(y2 - drawing.y);
    if (w > 5 && h > 5) {
      pushHistory();
      setManual((m) => [...m, { x, y, width: w, height: h, source: 'manual' }]);
    }
    setDrawing(null);
  };

  const save = async (updates: Partial<Submission>) => {
    setSaving(true);
    const res = await fetch(`/api/varroa/submissions/${submission.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        manual_annotations: manual,
        manual_mite_count: manual.length,
        comment,
        quality_note: qualityNote || null,
        flagged_for_training: flagged,
        ...updates,
      }),
    });
    const data = await res.json();
    if (data.submission) onUpdate(data.submission);
    setSaving(false);
  };

  const approve = async () => {
    // Digital kontroll: kjør AI på nytt før godkjenning.
    setReAnalyzing(true);
    setReAnalyzeResult(null);
    const res = await fetch(`/api/varroa/submissions/${submission.id}/re-analyze`, { method: 'POST' });
    const data = await res.json();
    setReAnalyzing(false);
    setReAnalyzeResult(data);
    // Merk forskjeller: vis hva AI merket som du ikke har, og vice versa.
    // Vi viser resultatet og lar admin bekrefte.
  };

  const confirmApprove = async () => {
    await save({ status: flagged ? 'ready_for_training' : 'approved' });
    onBack();
  };

  const setStatus = async (status: string) => {
    await save({ status });
  };

  const addAsReference = async () => {
    setAddingReference(true);
    setReferenceMsg(null);
    try {
      const res = await fetch('/api/varroa/references', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId: submission.id }),
      });
      const data = await res.json();
      if (res.ok) {
        setReferenceMsg('Lagt til som bunnbrett-referanse!');
      } else {
        setReferenceMsg(data.error || 'Kunne ikke legge til referanse');
      }
    } catch {
      setReferenceMsg('Nettverksfeil');
    }
    setAddingReference(false);
  };

  const reAnalyze = async () => {
    setReAnalyzing(true);
    setReAnalyzeResult(null);
    const res = await fetch(`/api/varroa/submissions/${submission.id}/re-analyze`, { method: 'POST' });
    const data = await res.json();
    setReAnalyzing(false);
    setReAnalyzeResult(data);
  };

  const manualCount = manual.length;
  const aiCount = submission.ai_mite_count;

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="bg-[#0f172a] px-6 py-4 flex items-center justify-between border-b border-gray-800">
        <div className="flex items-center gap-3">
          <button onClick={onBack} className="p-2 hover:bg-gray-800 rounded-lg">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-lg font-bold">Arbeidsflate</h1>
            <p className="text-xs text-gray-400">ID: {submission.id.slice(0, 8)}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold px-2 py-1 rounded-full ${STATUS_META[submission.status]?.color}`}>
            {STATUS_META[submission.status]?.label}
          </span>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 h-[calc(100vh-65px)]">
        {/* Bilde-område */}
        <div className="lg:col-span-2 bg-gray-950 p-4 flex flex-col overflow-hidden min-h-[50vh] lg:min-h-0">
          {/* Verktøylinje */}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <div className="flex items-center gap-1 bg-gray-800 rounded-lg p-1">
              <button
                onClick={() => setTool('auto')}
                className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${tool === 'auto' ? 'bg-amber-500 text-black' : 'text-gray-300'}`}
              >
                <Sparkles className="w-4 h-4" /> Auto
              </button>
              <button
                onClick={() => setTool('draw')}
                className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${tool === 'draw' ? 'bg-amber-500 text-black' : 'text-gray-300'}`}
              >
                <Square className="w-4 h-4" /> Tegn
              </button>
              <button
                onClick={() => setTool('pan')}
                className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${tool === 'pan' ? 'bg-amber-500 text-black' : 'text-gray-300'}`}
              >
                <Hand className="w-4 h-4" /> Pan
              </button>
            </div>
            <button onClick={undo} className="px-3 py-1.5 bg-gray-800 rounded text-xs hover:bg-gray-700">Angre siste</button>
            <button onClick={clearAll} className="px-3 py-1.5 bg-red-900/50 text-red-300 rounded text-xs hover:bg-red-900">Slett alle</button>
            <div className="ml-auto flex items-center gap-1 bg-gray-800 rounded-lg p-1">
              <button onClick={() => setShowAi(!showAi)} className="px-2 py-1 rounded text-xs text-gray-300">
                {showAi ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
              <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} className="px-2 py-1 text-gray-300"><ZoomOut className="w-4 h-4" /></button>
              <span className="text-xs text-gray-400 px-2">{Math.round(zoom * 100)}%</span>
              <button onClick={() => setZoom((z) => Math.min(4, z + 0.25))} className="px-2 py-1 text-gray-300"><ZoomIn className="w-4 h-4" /></button>
              <button onClick={() => setZoom(1)} className="px-2 py-1 text-xs text-gray-300">Tilpass</button>
            </div>
          </div>

          {/* Teller */}
          <div className="flex items-center gap-4 mb-3 text-sm">
            <span className="bg-amber-500 text-black px-3 py-1 rounded-full font-bold">
              Antall midd markert: {manualCount}
            </span>
            <span className="text-gray-400">AI: {aiCount}</span>
          </div>

          {/* Canvas */}
          <div ref={containerRef} className="flex-1 min-h-0 flex items-center justify-center overflow-auto bg-black/50 rounded-lg p-2 relative">
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              onMouseDown={handleCanvasMouseDown}
              onMouseUp={handleCanvasMouseUp}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                transform: `scale(${zoom})`,
                cursor: tool === 'pan' ? 'grab' : tool === 'draw' ? 'crosshair' : 'pointer',
              }}
            />
            {/* Fallback: hvis canvas ikke laster bildet, vis en vanlig <img> bak */}
            {!imgReady && (
              <img
                src={submission.image_url}
                alt="Laster..."
                className="absolute inset-0 m-auto max-w-full max-h-full object-contain opacity-50"
              />
            )}
          </div>

          {/* Digital kontroll result */}
          {reAnalyzeResult && (
            <div className="mt-3 p-3 bg-blue-950/50 border border-blue-800 rounded-lg text-sm">
              <div className="font-bold text-blue-300 mb-2">Digital kontroll (AI-sjekk)</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>Dine merkinger: <span className="font-bold">{reAnalyzeResult.manualCount}</span></div>
                <div>AI nå: <span className="font-bold">{reAnalyzeResult.count}</span></div>
                <div className="text-amber-300">Du merket, AI ikke: <span className="font-bold">{reAnalyzeResult.diff?.addedByAdmin || 0}</span></div>
                <div className="text-red-300">AI merket, du ikke: <span className="font-bold">{reAnalyzeResult.diff?.missedByAi || 0}</span></div>
              </div>
              <button onClick={confirmApprove} className="mt-2 px-4 py-2 bg-green-600 rounded font-bold text-sm">
                Bekreft og godkjenn
              </button>
            </div>
          )}
        </div>

        {/* Høyre panel */}
        <div className="bg-gray-900 border-l border-gray-800 p-4 overflow-y-auto space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Antall midd</label>
            <input
              type="number"
              value={manualCount}
              readOnly
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Bildekvalitet</label>
            <select
              value={qualityNote}
              onChange={(e) => setQualityNote(e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white text-sm"
            >
              <option value="">Auto ({submission.quality_score ? Math.round(submission.quality_score * 100) : 0}%)</option>
              <option value="good">Bra</option>
              <option value="medium">Middels</option>
              <option value="bad">Dårlig</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Kommentar</label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Observasjoner, usikkerhet, kvalitet..."
              className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white text-sm h-24 resize-none"
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={flagged}
              onChange={(e) => setFlagged(e.target.checked)}
              className="w-4 h-4 rounded"
            />
            <span>Dette bildet er klart for trening</span>
          </label>

          <div className="space-y-2 pt-2 border-t border-gray-800">
            <button
              onClick={() => save({})}
              disabled={saving}
              className="w-full px-4 py-2.5 bg-gray-700 rounded font-bold text-sm hover:bg-gray-600 disabled:opacity-50"
            >
              {saving ? 'Lagrer...' : 'Lagre kladd'}
            </button>
            <button
              onClick={reAnalyze}
              disabled={reAnalyzing}
              className="w-full px-4 py-2.5 bg-blue-700 rounded font-bold text-sm hover:bg-blue-600 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {reAnalyzing ? <RotateCcw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Kjør AI-sjekk
            </button>
            <button
              onClick={approve}
              className="w-full px-4 py-2.5 bg-cyan-700 rounded font-bold text-sm hover:bg-cyan-600"
            >
              Klar for kontroll
            </button>
            <button
              onClick={confirmApprove}
              className="w-full px-4 py-2.5 bg-green-600 rounded font-bold text-sm hover:bg-green-500 flex items-center justify-center gap-2"
            >
              <CheckCircle className="w-4 h-4" /> Godkjenn
            </button>
            <button
              onClick={() => setStatus('ignored')}
              className="w-full px-4 py-2.5 bg-gray-700 text-gray-400 rounded font-bold text-sm hover:bg-gray-600"
            >
              Merk som dårlig bilde
            </button>
            <button
              onClick={addAsReference}
              disabled={addingReference}
              className="w-full px-4 py-2.5 bg-emerald-700 rounded font-bold text-sm hover:bg-emerald-600 disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {addingReference ? (
                <><RotateCcw className="w-4 h-4 animate-spin" /> Legger til...</>
              ) : (
                <>⭐ Lagre som bunnbrett-referanse</>
              )}
            </button>
            {referenceMsg && (
              <div className={`text-xs text-center ${referenceMsg.includes('!') ? 'text-emerald-400' : 'text-red-400'}`}>
                {referenceMsg}
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-gray-800 text-xs text-gray-500 space-y-1">
            {(() => {
              const src = getSource(submission.image_path);
              const meta = SOURCE_META[src];
              return (
                <div className="flex items-center gap-2">
                  <span className="text-gray-400">Kilde:</span>
                  <span className={`font-bold px-1.5 py-0.5 rounded ${meta.color}`}>
                    {meta.label}
                  </span>
                </div>
              );
            })()}
            <div>
              Eier:{' '}
              {submission.owner_id ? (
                <span className="text-gray-300 font-mono">{submission.owner_id.slice(0, 8)}…</span>
              ) : (
                <span className="text-orange-400 font-bold">Uregistrert (offentlig)</span>
              )}
            </div>
            <div>AI midd: <span className="text-gray-300 font-bold">{submission.ai_mite_count}</span></div>
            <div>
              Kvalitet: <span className="text-gray-300">{Math.round((submission.quality_score || 0) * 100)}%</span>
            </div>
            <div>Opprettet: {new Date(submission.created_at).toLocaleString('nb-NO')}</div>
            <div>Modell: {submission.model_version}</div>
            <div className="break-all font-mono text-[10px] text-gray-600 pt-1">
              {submission.image_path}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
