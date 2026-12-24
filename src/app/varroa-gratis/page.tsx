'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  UploadCloud,
  AlertTriangle,
  CheckCircle,
  Bug,
  Loader2,
  Shield,
} from 'lucide-react';
import { normalizeImage } from '@/utils/image';
import {
  compressVarroaImage,
  validateVarroaImage,
  annotateVarroaImage,
} from '@/lib/varroa/imageProcessing';
import { computeRisk } from '@/lib/varroa/scanClient';
import VarroaKnowledgePanel from '@/components/VarroaKnowledgePanel';

type ScanBox = { x: number; y: number; width: number; height: number; confidence: number };

type ScanResult = {
  count: number;
  countLow: number;
  countHigh: number;
  boxes: ScanBox[];
  modelVersion: string;
  qualityScore: number;
  imageUrl: string;
};

export default function VarroaGratisPage() {
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [annotatedPreview, setAnnotatedPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [validationWarning, setValidationWarning] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (f: File) => {
    setLoading(true);
    setError(null);
    setResult(null);
    setAnnotatedPreview(null);
    setValidationWarning(null);

    try {
      // 1. Normaliser (HEIC → JPEG, begrens størrelse)
      const normalized = await normalizeImage(f);
      // 2. Komprimer for rask opplasting
      const compressed = await compressVarroaImage(normalized);
      // 3. Valider kvalitet (størrelse, skarphet, jevnhet)
      const validation = await validateVarroaImage(compressed);

      if (!validation.pass) {
        setError(validation.message);
        setImage(null);
        setPreview(null);
        setLoading(false);
        return;
      }

      if (validation.level === 'warning') {
        setValidationWarning(validation.message);
      }

      setImage(compressed);
      setPreview(URL.createObjectURL(compressed));
    } catch (e) {
      setError('Kunne ikke behandle bildet. Prøv et annet bilde.');
    } finally {
      setLoading(false);
    }
  };

  const run = async () => {
    if (!image) {
      setError('Last opp et bilde av bunnbrettet først.');
      return;
    }
    setLoading(true);
    setError(null);

    try {
      // Send bildet direkte til den offentlige skann-API-en (multipart).
      const formData = new FormData();
      formData.append('file', image);

      const res = await fetch('/api/varroa/public/scan', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data?.error || `Kunne ikke analysere bildet (${res.status}).`);
      }

      setResult(data as ScanResult);

      // Annoter bildet med AI-boksene for visning.
      try {
        const annotated = await annotateVarroaImage(image, data.boxes || []);
        setAnnotatedPreview(annotated.dataUrl);
      } catch {
        setAnnotatedPreview(null);
      }
    } catch (e: any) {
      setError(e?.message || 'Ukjent feil under analyse.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setImage(null);
    setPreview(null);
    setAnnotatedPreview(null);
    setResult(null);
    setError(null);
    setValidationWarning(null);
    fileInputRef.current?.click();
  };

  const risk = result ? computeRisk(result.count) : null;
  const lowQuality = result ? result.qualityScore < 0.4 : false;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-4 py-4 sticky top-0 z-10 flex items-center justify-between">
        <Link href="/" className="p-2 -ml-2 hover:bg-gray-100 rounded-full">
          <ArrowLeft className="w-6 h-6 text-gray-600" />
        </Link>
        <div className="flex items-center gap-2">
          <Bug className="w-6 h-6 text-amber-600" />
          <h1 className="text-lg font-bold text-gray-900">LEK-VarroaScan™ — Gratis</h1>
        </div>
        <div />
      </header>

      <main className="p-4 max-w-3xl mx-auto space-y-6">
        {/* Informasjonsboks */}
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
          <p className="text-sm text-amber-900">
            <strong>LEK-VarroaScan™</strong> analyserer bunnbrett-bildet ditt med kunstig intelligens
            — helt gratis og uten innlogging. Bildet ditt brukes også til å forbedre modellen.
            Takk for at du bidrar! 🐝
          </p>
          <label className="flex items-start gap-2 text-sm text-amber-900 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded"
            />
            <span>
              Jeg samtykker i at bildet mitt analyseres og lagres anonymt for å forbedre LEK-VarroaScan™.
              Ingen personlige data knyttes til bildet.
            </span>
          </label>
        </div>

        {/* Opplaster */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
              }}
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={!consent}
              className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg font-bold hover:bg-black transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <UploadCloud className="w-5 h-5" />
              Velg bilde
            </button>
            <button
              onClick={run}
              disabled={!image || loading}
              className="flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg font-bold hover:bg-amber-700 transition-colors disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Camera className="w-5 h-5" />
              )}
              {loading ? 'Analyserer...' : 'Analyser bunnbrett'}
            </button>
          </div>
          {validationWarning && (
            <p className="text-sm text-amber-700 mt-2">{validationWarning}</p>
          )}
          {error && <p className="text-sm text-red-600 mt-2">{error}</p>}
        </div>

        {/* Bilde + resultat */}
        {(preview || result) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
              <div className="text-xs font-bold text-gray-500 uppercase mb-2">Bilde</div>
              <div className="aspect-video bg-gray-50 border border-dashed border-gray-300 rounded-lg flex items-center justify-center overflow-hidden">
                {annotatedPreview ? (
                  <img
                    src={annotatedPreview}
                    alt="Varroa resultat med markeringer"
                    className="w-full h-full object-contain"
                  />
                ) : preview ? (
                  <img src={preview} alt="Varroa preview" className="w-full h-full object-contain" />
                ) : null}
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
                        Bildet kan være lite skarpt eller ha få deteksjoner. Vurder å ta et nytt
                        bilde hvis resultatet virker feil.
                      </div>
                    </div>
                  )}

                  <div className="text-xs text-gray-400">Modell: {result.modelVersion}</div>
                </div>
              ) : (
                <div className="text-gray-500 text-sm">
                  Trykk «Analyser bunnbrett» for å telle midd.
                </div>
              )}
            </div>

            {result && (
              <div className="mt-4">
                <VarroaKnowledgePanel count={result.count} riskLevel={risk?.level} />
              </div>
            )}
          </div>
        )}

        {/* CTA: registrer deg */}
        {result && (
          <div className="bg-gradient-to-r from-amber-500 to-orange-500 rounded-xl p-6 text-white shadow-lg">
            <div className="flex items-start gap-3">
              <Shield className="w-8 h-8 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xl font-bold mb-2">
                  Vil du scanne direkte fra din bikube?
                </h3>
                <p className="text-amber-50 text-sm mb-4">
                  Registrer deg gratis i Biens Vokter og få:
                </p>
                <ul className="text-sm text-amber-50 space-y-1 mb-4">
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Skann rett fra hver bikube
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Lagre tellinger og data per kube
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Totaloversikt over alle bigårdene dine
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" />
                    Ingen ventetid mellom skanninger
                  </li>
                </ul>
                <div className="flex gap-3">
                  <Link
                    href="/register"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-orange-600 rounded-lg font-bold hover:bg-amber-50 transition-colors"
                  >
                    Registrer deg gratis
                  </Link>
                  <Link
                    href="/signin"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-transparent border-2 border-white text-white rounded-lg font-bold hover:bg-white/10 transition-colors"
                  >
                    Logg inn
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Analyser nytt bilde */}
        {result && (
          <div className="flex justify-center">
            <button
              onClick={reset}
              className="px-5 py-2.5 bg-gray-900 text-white rounded-lg font-bold hover:bg-black transition-colors"
            >
              Analyser nytt bunnbrett
            </button>
          </div>
        )}

        {/* Info */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
          <div className="text-xs font-bold text-gray-500 uppercase mb-2">Om LEK-VarroaScan™</div>
          <p className="text-sm text-gray-600">
            LEK-VarroaScan™ bruker kunstig intelligens for å telle varroamidd på bunnbrett.
            Resultatet er et AI-estimat og ikke et medisinsk råd. Rådfør deg med kursvenn
            eller birøkterlaget ved tvil. Maks 1 skanning per minutt.
          </p>
        </div>
      </main>
    </div>
  );
}
