'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Camera, UploadCloud, AlertTriangle, CheckCircle, Bug, Loader2 } from 'lucide-react';
import { normalizeImage } from '@/utils/image';
import { createClient } from '@/utils/supabase/client';
import { computeRisk } from '@/lib/varroa/scanClient';
import VarroaKnowledgePanel from '@/components/VarroaKnowledgePanel';

type ScanBox = { x: number; y: number; width: number; height: number; confidence: number };

type ScanResult = {
  submissionId: string;
  count: number;
  countLow: number;
  countHigh: number;
  boxes: ScanBox[];
  modelVersion: string;
  qualityScore: number;
  status: string;
};

export default function VarroaScanPage() {
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [canvasReady, setCanvasReady] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleFile = async (f: File) => {
    const normalized = await normalizeImage(f);
    setImage(normalized);
    setPreview(URL.createObjectURL(normalized));
    setResult(null);
    setError(null);
    setSaved(false);
  };

  const drawBoxes = () => {
    if (!canvasRef.current || !preview || !result) return;
    const canvas = canvasRef.current;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      // Tegn bokser
      for (const b of result.boxes) {
        ctx.strokeStyle = b.confidence >= 0.7 ? '#ef4444' : b.confidence >= 0.5 ? '#f59e0b' : '#94a3b8';
        ctx.lineWidth = Math.max(2, img.naturalWidth / 600);
        ctx.strokeRect(b.x, b.y, b.width, b.height);
      }
      setCanvasReady(true);
    };
    img.onerror = () => {
      console.warn('Kunne ikke tegne bilde på canvas');
      setCanvasReady(false);
    };
    img.src = preview;
  };

  // Tegn bokser på canvas når resultat er klart (unngår stale closure).
  useEffect(() => {
    if (result && preview) {
      setCanvasReady(false);
      drawBoxes();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const run = async () => {
    if (!image) {
      setError('Last opp et bilde av bunnbrettet først.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError('Du må være logget inn.');
        return;
      }

      // Last opp bildet til Storage (under {user_id}/).
      const ext = (image.name.split('.').pop() || 'jpg').toLowerCase();
      const imagePath = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from('varroa-training-images')
        .upload(imagePath, image, { contentType: image.type || 'image/jpeg', upsert: false });

      if (upErr) throw upErr;

      const { data: pub } = supabase.storage
        .from('varroa-training-images')
        .getPublicUrl(imagePath);

      // Send til analyse + lagring.
      const res = await fetch('/api/varroa/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: pub.publicUrl, imagePath }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Kunne ikke analysere bildet (${res.status}).`);
      }

      const data: ScanResult = await res.json();
      setResult(data);
      setSaved(true);
    } catch (e: any) {
      setError(e?.message || 'Ukjent feil under analyse.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImage(null);
    setPreview(null);
    setResult(null);
    setError(null);
    setSaved(false);
    fileInputRef.current?.click();
  };

  const risk = result ? computeRisk(result.count) : null;
  const lowQuality = result ? result.qualityScore < 0.4 : false;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-4 py-4 sticky top-0 z-10 flex items-center justify-between">
        <Link href="/dashboard/smittevern" className="p-2 -ml-2 hover:bg-gray-100 rounded-full">
          <ArrowLeft className="w-6 h-6 text-gray-600" />
        </Link>
        <div className="flex items-center gap-2">
          <Bug className="w-6 h-6 text-amber-600" />
          <h1 className="text-lg font-bold text-gray-900">LEK-VarroaScan™</h1>
        </div>
        <div />
      </header>

      <main className="p-4 max-w-3xl mx-auto space-y-6">
        {/* Informasjonsboks */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <p className="text-sm text-amber-900">
            <strong>LEK-VarroaScan™</strong> analyserer bunnbrett-bildet ditt med kunstig intelligens.
            Bildet ditt brukes også til å forbedre modellen — takk for at du bidrar! 🐝
          </p>
        </div>

        {/* Opplaster */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
              }}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg font-bold hover:bg-black transition-colors"
            >
              <UploadCloud className="w-5 h-5" />
              Velg bilde
            </button>
            <button
              onClick={run}
              disabled={!image || loading}
              className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg font-bold hover:bg-amber-700 transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Camera className="w-5 h-5" />}
              {loading ? 'Analyserer...' : 'Analyser'}
            </button>
            {error && <span className="text-sm text-red-600">{error}</span>}
          </div>
        </div>

        {/* Bilde + resultat */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <div className="text-xs font-bold text-gray-500 uppercase mb-2">Bilde</div>
            <div className="aspect-video bg-gray-50 border border-dashed border-gray-300 rounded-lg flex items-center justify-center overflow-hidden relative">
              {result ? (
                <>
                  {/* Canvas rendres alltid slik at drawBoxes kan tegne på det */}
                  <canvas
                    ref={canvasRef}
                    className={`max-w-full max-h-full object-contain transition-opacity ${canvasReady ? 'opacity-100' : 'opacity-0'}`}
                  />
                  {/* Fallback: vis vanlig <img> inntil canvas er klar */}
                  {!canvasReady && (
                    <img src={preview ?? ''} alt="Varroa resultat" className="w-full h-full object-contain absolute inset-0" />
                  )}
                </>
              ) : preview ? (
                <img src={preview} alt="Varroa preview" className="w-full h-full object-contain" />
              ) : (
                <div className="text-gray-400 text-sm flex items-center gap-2">
                  <UploadCloud className="w-5 h-5" /> Ingen bilde valgt
                </div>
              )}
            </div>
          </div>

          <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
            <div className="text-xs font-bold text-gray-500 uppercase mb-2">Resultat</div>
            {result ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-sm text-gray-600">Antall midd (estimat)</div>
                  <div className="text-2xl font-extrabold text-gray-900">{result.count}</div>
                </div>
                <div className="text-xs text-gray-400">
                  Sikkerhetsintervall: {result.countLow}–{result.countHigh}
                </div>

                {risk && (
                  <div
                    className={`p-3 rounded-lg border flex items-start gap-2 ${
                      risk.level === 'low'
                        ? 'bg-green-50 border-green-200 text-green-800'
                        : risk.level === 'moderate'
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    {risk.level === 'low' ? (
                      <CheckCircle className="w-5 h-5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 shrink-0" />
                    )}
                    <div>
                      <div className="text-sm font-bold">Risiko: {risk.label}</div>
                      <div className="text-xs mt-0.5">{risk.advice}</div>
                    </div>
                  </div>
                )}

                {lowQuality && (
                  <div className="p-3 rounded-lg border bg-orange-50 border-orange-200 text-orange-800 flex items-start gap-2">
                    <AlertTriangle className="w-5 h-5 shrink-0" />
                    <div className="text-xs">
                      Bildet kan være lite skarpt eller ha få deteksjoner. Vurder å ta et nytt bilde
                      hvis resultatet virker feil. Bildet er likevel lagret for kvalitetsoppfølging.
                    </div>
                  </div>
                )}

                <div className="text-xs text-gray-400">
                  Modell: {result.modelVersion}
                </div>
              </div>
            ) : (
              <div className="text-gray-500 text-sm">
                Ingen analyse ennå. Last opp et bilde og trykk Analyser.
              </div>
            )}
          </div>

          {result && (
            <div className="mt-4">
              <VarroaKnowledgePanel count={result.count} riskLevel={risk?.level} />
            </div>
          )}
        </div>

        {/* Takk-melding */}
        {saved && (
          <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start gap-3">
            <CheckCircle className="w-6 h-6 text-green-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-green-900">Takk for bidraget ditt!</div>
              <div className="text-sm text-green-800 mt-1">
                Bildet ditt er lagret og vil bli brukt til å forbedre LEK-VarroaScan™.
                Du kan nå lukke denne siden eller analysere et nytt bilde.
              </div>
              <button
                onClick={reset}
                className="mt-3 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-bold hover:bg-green-700"
              >
                Analyser nytt bilde
              </button>
            </div>
          </div>
        )}

        {/* Info */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-xs font-bold text-gray-500 uppercase mb-2">Om LEK-VarroaScan™</div>
          <p className="text-sm text-gray-600">
            LEK-VarroaScan™ bruker kunstig intelligens for å telle varroamidd på bunnbrett.
            Resultatet er et AI-estimat og ikke et medisinsk råd. Rådfør deg med kursvenn
            eller birøkterlaget ved tvil.
          </p>
        </div>
      </main>
    </div>
  );
}
