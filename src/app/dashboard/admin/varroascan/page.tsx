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
  Target,
  Eye,
  EyeOff,
  Sparkles,
  X,
  HelpCircle,
  Plus,
  Minus,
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
  draft: { label: 'Kladd', color: 'bg-orange-100 text-orange-800' },
  review: { label: 'Venter på kontroll', color: 'bg-blue-100 text-blue-800' },
  approved: { label: 'Godkjent', color: 'bg-green-100 text-green-800' },
  ready_for_training: { label: 'Klar for trening', color: 'bg-purple-100 text-purple-800' },
  sent_to_roboflow: { label: 'Sendt til Roboflow', color: 'bg-indigo-100 text-indigo-800' },
  archived: { label: 'Arkivert', color: 'bg-gray-100 text-gray-500' },
  ignored: { label: 'Ignorert', color: 'bg-gray-200 text-gray-500' },
};

// Bestemmer kilden til en innsending basert på image_path.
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

type Tool = 'auto' | 'draw' | 'combo';

export default function VarroaScanAdminPage() {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [filter, setFilter] = useState<string>('new');
  const [current, setCurrent] = useState<Submission | null>(null);
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [nextMsg, setNextMsg] = useState<string | null>(null);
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

  useEffect(() => {
    if (!isAdmin) return;
    const id = setInterval(() => { loadList(); }, 15000);
    return () => clearInterval(id);
  }, [isAdmin, loadList]);

  const openNext = async (excludeId?: string) => {
    const params = new URLSearchParams({ _t: String(Date.now()) });
    if (excludeId) params.set("exclude", excludeId);
    // Send med nåværende status-filter slik at "neste" henter fra samme
    // kategori i stedet for å hoppe til en tilfeldig "Ny".
    if (filter) params.set("status", filter);
    const res = await fetch(`/api/varroa/submissions/next?${params.toString()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.submission) {
      setCurrent(data.submission);
    } else {
      // Ingen flere i denne kategorien. Lukk arbeidsområdet og bytt til "Ny".
      // Hvis vi allerede er i "Ny", last bare listen på nytt.
      setCurrent(null);
      if (filter !== 'new') {
        setFilter('new');
      } else {
        await loadList();
      }
    }
  };

  const openSubmission = async (id: string) => {
    const res = await fetch(`/api/varroa/submissions/${id}?_t=${Date.now()}`, { cache: 'no-store' });
    const data = await res.json();
    if (data.submission) setCurrent(data.submission);
  };

  const exportToRoboflow = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportMsg(null);
    try {
      const res = await fetch('/api/varroa/submissions/export', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setExportMsg(`Feil: ${data.error || 'Ukjent feil'}`);
        return;
      }
      if (data.failed?.length) {
        setExportMsg(`Eksporterte ${data.exported ?? 0}, ${data.failed.length} feilet.`);
      } else {
        setExportMsg(`Eksporterte ${data.exported ?? 0} bilder til Roboflow (Annotate).`);
      }
      await loadList();
    } catch (e) {
      setExportMsg(`Feil ved eksport: ${e instanceof Error ? e.message : 'Ukjent feil'}`);
    } finally {
      setIsExporting(false);
    }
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
        key={current.id}
        submission={current}
        onBack={() => { setCurrent(null); loadList(); }}
        onUpdate={(s) => setCurrent(s)}
        onNext={openNext}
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
            onClick={() => openNext()}
            className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg font-bold hover:bg-purple-700"
          >
            <Target className="w-5 h-5" /> Neste sak
          </button>
          <button
            onClick={exportToRoboflow}
            disabled={isExporting || (counts.ready_for_training || 0) === 0}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700 disabled:opacity-50"
          >
            <UploadCloud className={`w-5 h-5 ${isExporting ? 'animate-spin' : ''}`} />
            {isExporting ? 'Eksporterer…' : `Eksporter til Roboflow (${counts.ready_for_training || 0})`}
          </button>
          {exportMsg && <span className="text-sm text-gray-600">{exportMsg}</span>}
          {nextMsg && <span className="text-sm text-amber-600 font-bold">{nextMsg}</span>}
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
                <th className="text-left px-4 py-3">Midd (deg)</th>
                <th className="text-left px-4 py-3">Kvalitet</th>
                <th className="text-left px-4 py-3">Opprettet</th>
                <th className="text-right px-4 py-3">Handling</th>
              </tr>
            </thead>
            <tbody>
              {submissions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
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
                    <td className="px-4 py-3 font-bold text-purple-700">
                      {s.manual_mite_count ?? '—'}
                    </td>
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
  onNext,
}: {
  submission: Submission;
  onBack: () => void;
  onUpdate: (s: Submission) => void;
  onNext: (excludeId?: string) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // Siste musepeker-posisjon (viewport-koordinater i canvas-containeren).
  // Brukes for å zoome mot musepekeren i stedet for fra øvre venstre hjørne.
  const mouseViewportRef = useRef<{ x: number; y: number } | null>(null);
  const [tool, setTool] = useState<Tool>('combo');
  const [zoom, setZoom] = useState(1);
  const [showAi, setShowAi] = useState(false);
  const [comment, setComment] = useState(submission.comment || '');
  const [qualityNote, setQualityNote] = useState(submission.quality_note || '');
  const [flagged, setFlagged] = useState(submission.flagged_for_training);
  const [saving, setSaving] = useState(false);
  const [reAnalyzing, setReAnalyzing] = useState(false);
  const [reAnalyzeResult, setReAnalyzeResult] = useState<any>(null);
  const [history, setHistory] = useState<Submission['manual_annotations'][]>([]);
  const [addingReference, setAddingReference] = useState(false);
  const [referenceMsg, setReferenceMsg] = useState<string | null>(null);

  // Nye tilstander for forbedringer
  const [showCrosshair, setShowCrosshair] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const [saveFlash, setSaveFlash] = useState<string | null>(null);
  const [deleteStep, setDeleteStep] = useState<0 | 1 | 2>(0); // 0=ingen, 1=første bekreftelse, 2=andre bekreftelse
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [drawing, setDrawing] = useState<{ x: number; y: number } | null>(null);
  // Kombi-modus: sporer om vi holder nede musen og om det har blitt en dra (vs klikk)
  const [comboDown, setComboDown] = useState<{ x: number; y: number; moved: boolean } | null>(null);
  const [confirmDraftOnApproved, setConfirmDraftOnApproved] = useState(false);

  // Egendefinert musepeker: liten prikk normalt, stor pil ved "risting".
  // cursorViewport = posisjon i containerens viewport-koordinater.
  // cursorBig = true når musa ristes (som Mac sin shake-to-find-cursor).
  const [cursorViewport, setCursorViewport] = useState<{ x: number; y: number } | null>(null);
  const [cursorBig, setCursorBig] = useState(false);
  // Refs for shake-deteksjon: siste posisjon og tidspunkt, plus retning-skapning.
  const shakeRef = useRef<{
    lastX: number; lastY: number; lastT: number;
    bigUntil: number; // timestamp når stor-peker skal sløyfes
  }>({ lastX: 0, lastY: 0, lastT: 0, bigUntil: 0 });

  // manual_annotations starter som en kopi av ai_annotations hvis tom.
  const [manual, setManual] = useState<Submission['manual_annotations']>(
    submission.manual_annotations?.length
      ? submission.manual_annotations
      : submission.ai_annotations.map((b) => ({ ...b, source: 'ai' as const })),
  );

  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgReady, setImgReady] = useState(false);

  // Kort "lagret"-tilbakemelding som forsvinner etter 1.5s
  const flash = (msg: string) => {
    setSaveFlash(msg);
    setTimeout(() => setSaveFlash((cur) => (cur === msg ? null : cur)), 1500);
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img || !img.complete || img.naturalWidth === 0) return;
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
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

    // Manuelle merkinger (grønne for AI-kopiert, blå for manuelt)
    for (const b of manual) {
      const isAi = b.source === 'ai';
      ctx.strokeStyle = isAi ? 'rgba(34, 197, 94, 0.9)' : 'rgba(59, 130, 246, 0.9)';
      ctx.lineWidth = Math.max(2, img.naturalWidth / 500);
      ctx.strokeRect(b.x, b.y, b.width, b.height);
    }

    // Krysshjelp: tynne linjer gjennom musepekerens posisjon
    if (showCrosshair && mousePos && (tool === 'auto' || tool === 'draw' || tool === 'combo')) {
      ctx.strokeStyle = 'rgba(255, 255, 0, 0.6)';
      ctx.lineWidth = Math.max(1, img.naturalWidth / 1000);
      ctx.beginPath();
      ctx.moveTo(mousePos.x, 0);
      ctx.lineTo(mousePos.x, img.naturalHeight);
      ctx.moveTo(0, mousePos.y);
      ctx.lineTo(img.naturalWidth, mousePos.y);
      ctx.stroke();
      // senterpunkt
      ctx.fillStyle = 'rgba(255, 255, 0, 0.9)';
      ctx.beginPath();
      ctx.arc(mousePos.x, mousePos.y, Math.max(2, img.naturalWidth / 500), 0, Math.PI * 2);
      ctx.fill();
    }

    // Stiplet forhåndsvisning mens man drar i Tegn- eller Kombi-modus
    // I Kombi-modus vises bare når brukeren faktisk drar (ikke klikk)
    const showDrawPreview = tool === 'draw'
      ? drawing && mousePos
      : tool === 'combo' && comboDown?.moved && drawing && mousePos;
    if (showDrawPreview) {
      const x = Math.min(drawing!.x, mousePos!.x);
      const y = Math.min(drawing!.y, mousePos!.y);
      const w = Math.abs(mousePos!.x - drawing!.x);
      const h = Math.abs(mousePos!.y - drawing!.y);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.9)';
      ctx.lineWidth = Math.max(2, img.naturalWidth / 500);
      ctx.setLineDash([Math.max(4, img.naturalWidth / 160), Math.max(4, img.naturalWidth / 160)]);
      ctx.strokeRect(x, y, w, h);
      ctx.setLineDash([]);
    }
  }, [manual, showAi, submission.ai_annotations, showCrosshair, mousePos, tool, drawing, comboDown]);

  const drawRef = useRef(draw);
  useEffect(() => { drawRef.current = draw; }, [draw]);

  // Bruk same-origin bilde-proxy slik at canvas ikke blir forurenset (CORS),
  // og getImageData kan brukes for auto-fit av bokser.
  const proxiedImageUrl = `/api/varroa/image-proxy?url=${encodeURIComponent(submission.image_url)}`;

  useEffect(() => {
    let cancelled = false;
    setImgReady(false);

    const img = new Image();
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
    img.src = proxiedImageUrl;
    if (img.complete && img.naturalWidth > 0) {
      imgRef.current = img;
      setImgReady(true);
    }

    return () => { cancelled = true; };
  }, [proxiedImageUrl, submission.image_url]);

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

  // Zoom til en ny verdi mens punktet under musepekeren holdes fast.
  // Uten dette vil zoom gå fra øvre venstre hjørne, og man må finne
  // frem punktet på nytt etter hver zoom (slitsomt på store bilder).
  const zoomTo = (nextZoom: number) => {
    const container = containerRef.current;
    const mouse = mouseViewportRef.current;
    const clamped = Math.max(0.5, Math.min(4, nextZoom));

    if (container && mouse) {
      const oldZoom = zoom;
      // Canvas-punktet (i naturlige koordinater) som er under musepekeren.
      const canvasX = (container.scrollLeft + mouse.x) / oldZoom;
      const canvasY = (container.scrollTop + mouse.y) / oldZoom;
      // Etter zoom, hold samme canvas-punkt under musepekeren.
      const newScrollLeft = canvasX * clamped - mouse.x;
      const newScrollTop = canvasY * clamped - mouse.y;

      setZoom(clamped);
      // Juster scroll etter at zoom er oppdatert (i neste animasjonsramme).
      requestAnimationFrame(() => {
        if (!containerRef.current) return;
        containerRef.current.scrollLeft = newScrollLeft;
        containerRef.current.scrollTop = newScrollTop;
      });
    } else {
      setZoom(clamped);
    }
  };

  // Konverter museposisjon til canvas-koordinater (i naturlig oppløsning)
  const toCanvasCoords = (e: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  // Finn boks som musen er over (for høyreklikk-sletting)
  const findBoxAt = (x: number, y: number) => {
    for (let i = manual.length - 1; i >= 0; i--) {
      const b = manual[i];
      if (x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height) {
        return i;
      }
    }
    return -1;
  };

  // Auto-tilpass boks til midd: analyserer pikselfarger og vokser boksen
  // til den ikke lenger treffer midd-fargede piksler, med margin for bein/følehorn.
  const autoFitBox = (cx: number, cy: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const W = canvas.width;
    const H = canvas.height;

    // Bruk visningsbildet (same-origin via proxy) på en midlertidig canvas
    // slik at getImageData kan lese pikselfarger for auto-fit.
    const sourceImg = imgRef.current;
    if (!sourceImg || !sourceImg.complete || sourceImg.naturalWidth === 0) {
      const s = Math.max(12, W / 80);
      return { x: cx - s / 2, y: cy - s / 2, width: s, height: s };
    }
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = sourceImg.naturalWidth;
    tmpCanvas.height = sourceImg.naturalHeight;
    const tmpCtx = tmpCanvas.getContext('2d');
    if (!tmpCtx) {
      const s = Math.max(12, W / 80);
      return { x: cx - s / 2, y: cy - s / 2, width: s, height: s };
    }
    tmpCtx.drawImage(sourceImg, 0, 0);

    let imgData: Uint8ClampedArray;
    try {
      imgData = tmpCtx.getImageData(0, 0, tmpCanvas.width, tmpCanvas.height).data;
    } catch {
      const s = Math.max(12, W / 80);
      return { x: cx - s / 2, y: cy - s / 2, width: s, height: s };
    }

    // En piksel er "midd-farget" (strengt): mørk, klart rød-brun.
    // Brukes for å finne senter og kjerne av miden.
    //   r - g > 20  (skiller ut gult smuss som har høy grønn-kanal)
    //   r - b > 25  (skiller ut blågrå bakgrunn)
    //   lum < 110   (skiller ut lyse partikler)
    const isMite = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const i = (y * W + x) * 4;
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      return lum < 110 && r - g > 20 && r - b > 25;
    };

    // Løst midd-kriterium: brukes kun for kant-sjekk under boks-vekst.
    // Midens kanter er ofte lysere (anti-aliasing, refleksjon) og har
    // svakere rød-tone enn kjernen. Et løst kriterium sikrer at boksen
    // vokser helt ut til midens visuelle kant, ikke bare den mørke kjernen.
    const isMiteLoose = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const i = (y * W + x) * 4;
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // Strammere enn før: BEGGE fargetone-betingelsene må være oppfylt
      // (ikke OR), slik at bare rød-brun kant-piksler passerer — ikke
      // tilfeldige mørke piksler i støy/bøss.
      return lum < 130 && r - g > 15 && r - b > 20;
    };

    // Maks-størrelse: en enkelt midd tar sjelden mer enn ~6% av bildet,
    // men nærbilder kan ha store midd, så vi lar den gå litt høyere.
    const maxDim = Math.max(40, Math.min(W, H) * 0.06);

    // Søk i en liten radius rundt (px,py) etter nærmeste midd-piksel.
    // Dette løser problemet med små midd der klikke-pikslene av og til
    // havner mellom to midd-piksler eller på en lys refleksjon.
    const findMiteNear = (px: number, py: number, radius: number) => {
      const ix = Math.floor(px);
      const iy = Math.floor(py);
      if (isMite(ix, iy)) return { x: ix, y: iy };
      for (let r = 1; r <= radius; r++) {
        for (let dx = -r; dx <= r; dx++) {
          for (let dy = -r; dy <= r; dy++) {
            if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
            if (isMite(ix + dx, iy + dy)) {
              return { x: ix + dx, y: iy + dy };
            }
          }
        }
      }
      return null;
    };

    // Sjekker om en kant (rad/kolonne) har tilstrekkelig med midd-farget.
    // Bruker det løse kriteriet (isMiteLoose) slik at boksen vokser helt
    // ut til midens visuelle kant, ikke bare den mørke kjernen.
    const borderIsMite = (
      x1: number, y1: number, x2: number, y2: number,
    ) => {
      let hits = 0;
      let total = 0;
      if (y1 === y2) {
        for (let x = x1; x <= x2; x++) {
          total++;
          if (isMiteLoose(x, y1)) hits++;
        }
      } else {
        for (let y = y1; y <= y2; y++) {
          total++;
          if (isMiteLoose(x1, y)) hits++;
        }
      }
      // Med strammere løst kriterium trenger vi 20% på kanten — holder
      // boksen tett på miden uten å ta med nabo-midd eller støypartikler.
      return total > 0 && hits / total >= 0.20;
    };

    // Voks en boks fra et startpunkt ved å sjekke om nye kanter har
    // tilstrekkelig med midd-fargede piksler.
    const growFromPoint = (sx: number, sy: number) => {
      let minX = Math.floor(sx);
      let maxX = Math.floor(sx);
      let minY = Math.floor(sy);
      let maxY = Math.floor(sy);

      let grew = true;
      while (grew) {
        grew = false;
        const curW = maxX - minX;
        const curH = maxY - minY;
        if (curW >= maxDim && curH >= maxDim) break;

        if (curW < maxDim && minX > 0 && borderIsMite(minX - 1, minY, minX - 1, maxY)) {
          minX--;
          grew = true;
        }
        if (curW < maxDim && maxX < W - 1 && borderIsMite(maxX + 1, minY, maxX + 1, maxY)) {
          maxX++;
          grew = true;
        }
        if (curH < maxDim && minY > 0 && borderIsMite(minX, minY - 1, maxX, minY - 1)) {
          minY--;
          grew = true;
        }
        if (curH < maxDim && maxY < H - 1 && borderIsMite(minX, maxY + 1, maxX, maxY + 1)) {
          maxY++;
          grew = true;
        }
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    };

    // Finn utstrekningen (bounding box) av alle løse midd-piksler i et område.
    // Dette er mer robust enn å vokse symmetrisk fra et punkt, spesielt for
    // små midd: vi finner direkte hvor miden slutter og starter, og boksen
    // sentrerer seg automatisk.
    const findMiteBounds = (area: { x: number; y: number; width: number; height: number }) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      let count = 0;
      for (let y = Math.max(0, area.y); y <= Math.min(H - 1, area.y + area.height); y++) {
        for (let x = Math.max(0, area.x); x <= Math.min(W - 1, area.x + area.width); x++) {
          if (isMiteLoose(x, y)) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
            count++;
          }
        }
      }
      if (count === 0) return null;
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, count };
    };

    // Steg 1: finn et midd-piksel nær klikkpunktet (strengt kriterium).
    const start = findMiteNear(cx, cy, 5);
    if (!start) {
      // Ingen midd nærme — bruk en liten standardboks.
      const s = Math.max(12, W / 80);
      return { x: cx - s / 2, y: cy - s / 2, width: s, height: s };
    }

    // Steg 2: forhåndsvoks for å finne det generelle området.
    const box1 = growFromPoint(start.x, start.y);

    // Steg 3: utvid området med 50% og finn bounding box av ALLE løse
    // midd-piksler der. Dette sentrerer boksen på miden uavhengig av hvor
    // brukeren kliket, og fungerer like bra for små og store midd.
    const expandX = Math.max(5, box1.width * 0.5);
    const expandY = Math.max(5, box1.height * 0.5);
    const searchArea = {
      x: Math.max(0, box1.x - expandX),
      y: Math.max(0, box1.y - expandY),
      width: Math.min(W - 1, box1.x + box1.width + expandX) - Math.max(0, box1.x - expandX),
      height: Math.min(H - 1, box1.y + box1.height + expandY) - Math.max(0, box1.y - expandY),
    };
    const bounds = findMiteBounds(searchArea);

    // Hvis vi ikke fant løse piksler (skjer sjelden), bruk box1 som fallback.
    const base = bounds || box1;

    // Legg til margin (15%) for bein, følehorn, kanten av kroppen og
    // eventuell bøss/miljø rundt midd (modellen trenger denne konteksten).
    const padX = Math.max(3, base.width * 0.15);
    const padY = Math.max(3, base.height * 0.15);
    const fx = Math.max(0, Math.floor(base.x - padX));
    const fy = Math.max(0, Math.floor(base.y - padY));
    const fw = Math.min(W - 1, Math.ceil(base.x + base.width + padX)) - fx;
    const fh = Math.min(H - 1, Math.ceil(base.y + base.height + padY)) - fy;

    return { x: fx, y: fy, width: fw, height: fh };
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool !== 'auto') return;
    const { x, y } = toCanvasCoords(e);
    const box = autoFitBox(x, y);
    if (!box) return;
    pushHistory();
    setManual((m) => [...m, { ...box, source: 'manual' as const }]);
  };

  // Høyreklikk: slett boks som musen er over (fjerne falske positive)
  const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x, y } = toCanvasCoords(e);
    const idx = findBoxAt(x, y);
    if (idx >= 0) {
      pushHistory();
      setManual((m) => m.filter((_, i) => i !== idx));
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return; // høyreklikk håndteres av contextmenu
    if (tool === 'draw') {
      const { x, y } = toCanvasCoords(e);
      setDrawing({ x, y });
      return;
    }
    if (tool === 'combo') {
      const { x, y } = toCanvasCoords(e);
      setComboDown({ x, y, moved: false });
      setDrawing({ x, y });
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    // Oppdater musepekerposisjon for krysshjelp
    const { x, y } = toCanvasCoords(e);
    setMousePos({ x, y });

    // Spor viewport-posisjon (relativ til container) for zoom-mot-mus.
    // cursorViewport bruker absolute viewport-koordinater (clientX/Y) slik at
    // egendefinert musepeker holdes fast uavhengig av scroll i containeren.
    const container = containerRef.current;
    if (container) {
      const rect = container.getBoundingClientRect();
      const vx = e.clientX - rect.left;
      const vy = e.clientY - rect.top;
      mouseViewportRef.current = { x: vx, y: vy };
      setCursorViewport({ x: e.clientX, y: e.clientY });

      // Shake-deteksjon: regn ut hastighet (px/s).
      const now = performance.now();
      const s = shakeRef.current;
      const dt = now - s.lastT;
      if (dt > 0) {
        const dx = vx - s.lastX;
        const dy = vy - s.lastY;
        const dist = Math.hypot(dx, dy);
        const velocity = (dist / dt) * 1000; // px per sekund

        // Mac-lignende shake: høy hastighet (rast来回-bevegelse) trigger
        // stor-peker. Terskel ~2500 px/s.
        if (velocity > 2500) {
          // Hold stor-peker i ~600 ms etter siste risting.
          s.bigUntil = now + 600;
          if (!cursorBig) setCursorBig(true);
        } else if (now > s.bigUntil && cursorBig) {
          setCursorBig(false);
        }
      }
      s.lastX = vx;
      s.lastY = vy;
      s.lastT = now;
    }

    if (tool === 'combo' && comboDown) {
      const dx = x - comboDown.x;
      const dy = y - comboDown.y;
      // Hvis musa har flyttet seg > 5px, er det en dra (tegn), ikke et klikk
      if (!comboDown.moved && Math.hypot(dx, dy) > 5) {
        setComboDown((c) => (c ? { ...c, moved: true } : c));
      }
    }
  };

  const handleCanvasMouseUp = (e: { clientX: number; clientY: number }) => {
    if (tool === 'draw' && drawing) {
      const { x: x2, y: y2 } = toCanvasCoords(e);
      const x = Math.min(drawing.x, x2);
      const y = Math.min(drawing.y, y2);
      const w = Math.abs(x2 - drawing.x);
      const h = Math.abs(y2 - drawing.y);
      if (w > 5 && h > 5) {
        pushHistory();
        setManual((m) => [...m, { x, y, width: w, height: h, source: 'manual' }]);
      }
      setDrawing(null);
      return;
    }
    if (tool === 'combo' && comboDown && drawing) {
      const { x: x2, y: y2 } = toCanvasCoords(e);
      if (comboDown.moved) {
        // Dra -> tegn boks
        const x = Math.min(drawing.x, x2);
        const y = Math.min(drawing.y, y2);
        const w = Math.abs(x2 - drawing.x);
        const h = Math.abs(y2 - drawing.y);
        if (w > 5 && h > 5) {
          pushHistory();
          setManual((m) => [...m, { x, y, width: w, height: h, source: 'manual' }]);
        }
      } else {
        // Riktig klikk -> auto-fit boks
        const box = autoFitBox(comboDown.x, comboDown.y);
        if (box) {
          pushHistory();
          setManual((m) => [...m, { ...box, source: 'manual' as const }]);
        }
      }
      setDrawing(null);
      setComboDown(null);
    }
  };

  const handleCanvasMouseLeave = () => {
    setMousePos(null);
    mouseViewportRef.current = null;
    setCursorViewport(null);
    setCursorBig(false);
    // Ikke tøm comboDown/drawing: hvis brukeren drar utenfor canvas, skal
    // tegningen fullføres når musen slippes (fanges av document-mouseup).
  };

  // Document-level mouseup: fanger opp når brukeren slipper musen utenfor
  // canvas (f.eks. under en dra). Bruker ref slik at alltid nyeste handler brukes.
  const handleMouseUpRef = useRef(handleCanvasMouseUp);
  useEffect(() => { handleMouseUpRef.current = handleCanvasMouseUp; });
  useEffect(() => {
    if (!drawing && !comboDown) return;
    const onDocMouseUp = (e: MouseEvent) =>
      handleMouseUpRef.current({ clientX: e.clientX, clientY: e.clientY });
    document.addEventListener('mouseup', onDocMouseUp);
    return () => document.removeEventListener('mouseup', onDocMouseUp);
  }, [drawing, comboDown]);

  const save = async (updates: Partial<Submission>) => {
    setSaving(true);
    try {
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
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || `Lagring feilet (${res.status})`, data };
      }
      if (data.submission) onUpdate(data.submission);
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Nettverksfeil', data: null };
    } finally {
      setSaving(false);
    }
  };

  // Lagre kladd: lagre + last neste bilde (automatisk flyt)
  // Hvis bildet allerede er godkjent, be om bekreftelse først.
  const saveDraft = async () => {
    if (submission.status === 'approved') {
      setConfirmDraftOnApproved(true);
      return;
    }
    const result = await save({ status: 'draft' });
    if (!result.ok) {
      flash(result.error || 'Kunne ikke lagre');
      return;
    }
    flash('Lagret!');
    onNext(submission.id);
  };

  // Brukeren bekreftet å lagre godkjent bilde som kladd
  const confirmSaveDraft = async () => {
    setConfirmDraftOnApproved(false);
    const result = await save({ status: 'draft' });
    if (!result.ok) {
      flash(result.error || 'Kunne ikke lagre');
      return;
    }
    flash('Lagret som kladd!');
    onNext(submission.id);
  };

  // Klar for kontroll: merk at merkingen er ferdig og send videre til
  // kvalitetskontroll (status 'review'). Dette er et eget steg — atskilt
  // fra AI-sjekk, som kun er et hjelpemiddel under merking.
  const sendToReview = async () => {
    const result = await save({ status: 'review' });
    if (!result.ok) {
      flash(result.error || 'Kunne ikke lagre');
      return;
    }
    flash('Klar for kontroll!');
    onNext(submission.id);
  };

  // Godkjenn: lagre status + last neste bilde (ikke tilbake til liste)
  const confirmApprove = async () => {
    const result = await save({ status: flagged ? 'ready_for_training' : 'approved' });
    if (!result.ok) {
      flash(result.error || 'Kunne ikke lagre');
      return;
    }
    flash('Godkjent!');
    onNext(submission.id);
  };

  // Arkiver (dårlig bilde): sett status archived + last neste
  const archiveSubmission = async () => {
    const result = await save({ status: 'archived' });
    if (!result.ok) {
      flash(result.error || 'Kunne ikke arkivere');
      return;
    }
    flash('Arkivert — hentet neste bilde');
    onNext(submission.id);
  };

  // Marker bildet direkte som klart for trening (utenom review/godkjenn-flyten).
  const markReadyForTraining = async () => {
    const result = await save({ status: 'ready_for_training', flagged_for_training: true });
    if (!result.ok) {
      flash(result.error || 'Kunne ikke markere');
      return;
    }
    flash('Markert klar for trening!');
    onNext(submission.id);
  };

  // Slett permanent (med dobbel bekreftelse)
  const deleteSubmission = async () => {
    const res = await fetch(`/api/varroa/submissions/${submission.id}`, { method: 'DELETE' });
    if (res.ok) {
      setDeleteStep(0);
      flash('Slettet permanent');
      onNext();
    } else {
      flash('Kunne ikke slette');
    }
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

  // Kjør AI-sjekk: lagre merkinger først, så sammenlign med ny AI-analyse
  const reAnalyze = async () => {
    setReAnalyzing(true);
    setReAnalyzeResult(null);
    const saveResult = await save({});
    if (!saveResult.ok) {
      setReAnalyzing(false);
      setReAnalyzeResult({ error: saveResult.error || 'Kunne ikke lagre før AI-sjekk' });
      return;
    }
    const res = await fetch(`/api/varroa/submissions/${submission.id}/re-analyze`, { method: 'POST' });
    const data = await res.json();
    setReAnalyzing(false);
    setReAnalyzeResult(data);
  };

  // Tastatursnarveier
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ikke bruk snarveier når man skriver i input-felt
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;

      switch (e.key) {
        case '1':
          zoomTo(zoom - 0.25);
          break;
        case '2':
          zoomTo(zoom + 0.25);
          break;
        case 'c':
        case 'C':
          undo();
          break;
        case 'h':
        case 'H':
        case '?':
          setShowHelp((s) => !s);
          break;
        case 'Escape':
          setShowHelp(false);
          setDeleteStep(0);
          break;
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [zoom]);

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
          <button
            onClick={() => setShowHelp(true)}
            className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white"
            title="Tastatursnarveier (h)"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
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
                onClick={() => setTool('combo')}
                className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${tool === 'combo' ? 'bg-amber-500 text-black' : 'text-gray-300'}`}
                title="Klikk = auto-fit boks, hold + dra = tegn boks"
              >
                <Sparkles className="w-4 h-4" /> Kombi
              </button>
            </div>
            <button onClick={undo} className="px-3 py-1.5 bg-gray-800 rounded text-xs hover:bg-gray-700" title="Angre siste (c)">Angre siste</button>
            <button onClick={clearAll} className="px-3 py-1.5 bg-red-900/50 text-red-300 rounded text-xs hover:bg-red-900">Slett alle</button>

            {/* Krysshjelp checkbox */}
            <label className="flex items-center gap-1.5 px-2 py-1.5 bg-gray-800 rounded text-xs cursor-pointer hover:bg-gray-700">
              <input
                type="checkbox"
                checked={showCrosshair}
                onChange={(e) => setShowCrosshair(e.target.checked)}
                className="w-3.5 h-3.5 accent-yellow-500"
              />
              <span className="text-gray-300">Krysshjelp</span>
            </label>

            <div className="ml-auto flex items-center gap-1 bg-gray-800 rounded-lg p-1">
              <button onClick={() => setShowAi(!showAi)} className="px-2 py-1 rounded text-xs text-gray-300" title="Vis/skjul AI-merkinger">
                {showAi ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
              <button onClick={() => zoomTo(zoom - 0.25)} className="px-2 py-1 text-gray-300" title="Zoom ut (1)">
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs text-gray-400 px-2 w-12 text-center">{Math.round(zoom * 100)}%</span>
              <button onClick={() => zoomTo(zoom + 0.25)} className="px-2 py-1 text-gray-300" title="Zoom inn (2)">
                <ZoomIn className="w-4 h-4" />
              </button>
              <button onClick={() => zoomTo(1)} className="px-2 py-1 text-xs text-gray-300">Tilpass</button>
            </div>
          </div>

          {/* Teller */}
          <div className="flex items-center gap-4 mb-3 text-sm">
            <span className="bg-amber-500 text-black px-3 py-1 rounded-full font-bold">
              Antall midd markert: {manualCount}
            </span>
            <span className="text-gray-400">AI: {aiCount}</span>
            <span className="text-xs text-gray-500">Høyreklikk en boks for å fjerne den</span>
          </div>

          {/* Canvas-container: overflow-auto slik at man kan rulle når bildet er zoomet */}
          <div
            ref={containerRef}
            className="flex-1 min-h-0 overflow-auto bg-black/50 rounded-lg p-2 relative"
            style={{ cursor: 'none' }}
          >
            <canvas
              ref={canvasRef}
              onClick={handleCanvasClick}
              onContextMenu={handleCanvasContextMenu}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseLeave}
              style={{
                width: naturalSize.w * zoom,
                height: naturalSize.h * zoom,
                maxWidth: 'none',
                maxHeight: 'none',
                cursor: 'none',
              }}
            />
            {!imgReady && (
              <img
                src={submission.image_url}
                alt="Laster..."
                className="absolute inset-0 m-auto max-w-full max-h-full object-contain opacity-50"
              />
            )}

            {/* Egendefinert musepeker: liten prikk normalt, stor pil ved risting.
                Bruker position: fixed med clientX/Y slik at den holder seg på
                musepekeren selv når containeren scrolles. */}
            {cursorViewport && (
              <div
                className="pointer-events-none fixed z-50"
                style={{
                  left: cursorViewport.x,
                  top: cursorViewport.y,
                  transform: cursorBig ? 'none' : 'translate(-50%, -50%)',
                }}
              >
                {cursorBig ? (
                  // Stor pil (som Mac sin shake-to-find-cursor)
                  <svg
                    width="44"
                    height="44"
                    viewBox="0 0 24 24"
                    fill="white"
                    stroke="black"
                    strokeWidth="1.5"
                    style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.6))' }}
                  >
                    <path d="M5 3l14 9-7 2-4 7z" />
                  </svg>
                ) : (
                  // Liten prikk
                  <div
                    className="rounded-full bg-white"
                    style={{
                      width: 8,
                      height: 8,
                      border: '1.5px solid rgba(0,0,0,0.7)',
                      boxShadow: '0 0 0 1px rgba(255,255,255,0.5)',
                    }}
                  />
                )}
              </div>
            )}

            {/* Lagret-tilbakemelding */}
            {saveFlash && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-green-600 text-white px-4 py-2 rounded-lg font-bold text-sm shadow-lg animate-pulse">
                {saveFlash}
              </div>
            )}
          </div>

          {/* Digital kontroll result */}
          {reAnalyzeResult?.error ? (
            <div className="mt-3 p-3 bg-red-950/50 border border-red-800 rounded-lg text-sm text-red-300">
              {reAnalyzeResult.error}
            </div>
          ) : reAnalyzeResult && (
            <div className="mt-3 p-3 bg-blue-950/50 border border-blue-800 rounded-lg text-sm">
              <div className="font-bold text-blue-300 mb-2">Digital kontroll (AI-sjekk)</div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>Dine merkinger: <span className="font-bold">{reAnalyzeResult.manualCount}</span></div>
                <div>AI nå: <span className="font-bold">{reAnalyzeResult.count}</span></div>
                <div className="text-amber-300">Du merket, AI ikke: <span className="font-bold">{reAnalyzeResult.diff?.addedByAdmin || 0}</span></div>
                <div className="text-red-300">AI merket, du ikke: <span className="font-bold">{reAnalyzeResult.diff?.missedByAi || 0}</span></div>
              </div>
              <button
                onClick={() => setReAnalyzeResult(null)}
                className="mt-2 px-4 py-2 bg-gray-600 rounded font-bold text-sm hover:bg-gray-500"
              >
                Lukk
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
              onClick={saveDraft}
              disabled={saving}
              className="w-full px-4 py-2.5 bg-gray-700 rounded font-bold text-sm hover:bg-gray-600 disabled:opacity-50"
            >
              {saving ? 'Lagrer...' : 'Lagre kladd → neste'}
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
              onClick={sendToReview}
              disabled={saving}
              className="w-full px-4 py-2.5 bg-cyan-700 rounded font-bold text-sm hover:bg-cyan-600 disabled:opacity-50"
            >
              Klar for kontroll
            </button>
            <button
              onClick={confirmApprove}
              disabled={saving}
              className="w-full px-4 py-2.5 bg-green-600 rounded font-bold text-sm hover:bg-green-500 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <CheckCircle className="w-4 h-4" /> Godkjenn → neste
            </button>
            <button
              onClick={markReadyForTraining}
              disabled={saving}
              className="w-full px-4 py-2.5 bg-purple-700 rounded font-bold text-sm hover:bg-purple-600 disabled:opacity-50"
            >
              Marker klar for trening → neste
            </button>
            <button
              onClick={archiveSubmission}
              disabled={saving}
              className="w-full px-4 py-2.5 bg-gray-700 text-gray-300 rounded font-bold text-sm hover:bg-gray-600 flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Archive className="w-4 h-4" /> Arkiver (dårlig bilde) → neste
            </button>

            {/* Slett med dobbel bekreftelse */}
            {deleteStep === 0 && (
              <button
                onClick={() => setDeleteStep(1)}
                className="w-full px-4 py-2.5 bg-red-900/40 text-red-300 rounded font-bold text-sm hover:bg-red-900/60 flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" /> Slett permanent
              </button>
            )}
            {deleteStep === 1 && (
              <button
                onClick={() => setDeleteStep(2)}
                className="w-full px-4 py-2.5 bg-red-700 text-white rounded font-bold text-sm hover:bg-red-600 animate-pulse"
              >
                ⚠️ Er du sikker? Klikk igjen for å bekrefte
              </button>
            )}
            {deleteStep === 2 && (
              <div className="space-y-2">
                <p className="text-xs text-red-300 text-center bg-red-950/50 p-2 rounded">
                  Dette sletter bildet permanent fra både database og lagring.
                  <br />Det kan IKKE angres!
                </p>
                <button
                  onClick={deleteSubmission}
                  className="w-full px-4 py-2.5 bg-red-600 text-white rounded font-bold text-sm hover:bg-red-500"
                >
                  Ja, slett permanent
                </button>
                <button
                  onClick={() => setDeleteStep(0)}
                  className="w-full px-4 py-2 bg-gray-700 rounded font-bold text-sm hover:bg-gray-600"
                >
                  Avbryt
                </button>
              </div>
            )}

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

      {/* Hjelp-modal: tastatursnarveier */}
      {showHelp && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setShowHelp(false)}>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-400" /> Tastatursnarveier
              </h2>
              <button onClick={() => setShowHelp(false)} className="p-1 hover:bg-gray-800 rounded">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-300">Zoom inn</span>
                <kbd className="px-2 py-1 bg-gray-800 rounded font-mono text-xs text-amber-300">2</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-300">Zoom ut</span>
                <kbd className="px-2 py-1 bg-gray-800 rounded font-mono text-xs text-amber-300">1</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-300">Angre siste endring</span>
                <kbd className="px-2 py-1 bg-gray-800 rounded font-mono text-xs text-amber-300">c</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-300">Vis/skjul denne hjelpen</span>
                <kbd className="px-2 py-1 bg-gray-800 rounded font-mono text-xs text-amber-300">h</kbd>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-300">Lukk modal</span>
                <kbd className="px-2 py-1 bg-gray-800 rounded font-mono text-xs text-amber-300">Esc</kbd>
              </div>
              <div className="border-t border-gray-700 pt-3 mt-3 space-y-2 text-xs text-gray-400">
                <p><strong className="text-gray-300">Auto-verktøy:</strong> klikk for å plassere en ferdig størrelse boks.</p>
                <p><strong className="text-gray-300">Tegn-verktøy:</strong> dra for å tegne en tilpasset boks.</p>
                <p><strong className="text-gray-300">Kombi-verktøy:</strong> klikk = auto-fit boks, hold + dra = tegn boks. Ruller bildet med trackpad/musevisning.</p>
                <p><strong className="text-gray-300">Høyreklikk en boks:</strong> fjerner den enkeltboksen (falsk positiv).</p>
                <p><strong className="text-gray-300">Krysshjelp:</strong> viser guidelinjer gjennom musepekeren for nøyaktig plassering.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bekreftelse: lagre godkjent bilde som kladd */}
      {confirmDraftOnApproved && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setConfirmDraftOnApproved(false)}>
          <div className="bg-gray-900 border border-gray-700 rounded-xl p-6 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-amber-400 mb-3">Dette bildet er allerede godkjent</h2>
            <p className="text-sm text-gray-300 mb-5">
              Er du sikker på at du vil lagre dette bildet som kladd? Statusen endres fra
              <span className="font-bold text-green-400"> Godkjent </span>
              til <span className="font-bold text-amber-400">Kladd</span>.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setConfirmDraftOnApproved(false)}
                className="flex-1 px-4 py-2.5 bg-gray-700 rounded font-bold text-sm hover:bg-gray-600"
              >
                Avbryt
              </button>
              <button
                onClick={confirmSaveDraft}
                className="flex-1 px-4 py-2.5 bg-amber-600 rounded font-bold text-sm hover:bg-amber-500"
              >
                Ja, lagre som kladd
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
