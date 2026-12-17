'use client';

import { useEffect, useState, useRef, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { isDeviceFeatureEnabled } from '@/utils/device-preferences';
import { getDeviceCapabilities } from '@/utils/device-capabilities';

export default function ScanPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isMassMode = (searchParams.get('mode') || '').toLowerCase() === 'mass';
  const returnToRaw = searchParams.get('returnTo') || '';
  const returnTo = returnToRaw.startsWith('/') && !returnToRaw.startsWith('//') ? returnToRaw : '/dashboard';
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const [massHiveIds, setMassHiveIds] = useState<string[]>([]);
  const [manualId, setManualId] = useState('');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const hasScannedRef = useRef(false);
  const massProcessingRef = useRef(false);
  const lastMassScanRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const cameraSupported = useMemo(() => {
    const caps = getDeviceCapabilities();
    return caps.getUserMedia && caps.cameraCapture;
  }, []);

  useEffect(() => {
    return () => {
      const scanner = scannerRef.current;
      if (!scanner) return;

      (async () => {
        try {
          if (scanner.isScanning) {
            await scanner.stop();
          }
        } catch {}

        try {
          scanner.clear();
        } catch {}
      })();
    };
  }, [router]);

  const startScanner = async () => {
    if (isStarting) return;
    if (!isDeviceFeatureEnabled('camera')) {
      setError('Kamera er slått av i Innstillinger.');
      return;
    }

    setError(null);
    setScanResult(null);
    hasScannedRef.current = false;
    massProcessingRef.current = false;
    lastMassScanRef.current = { text: '', at: 0 };
    setIsStarting(true);

    let scanner = scannerRef.current;
    if (!scanner) {
      scanner = new Html5Qrcode("reader");
      scannerRef.current = scanner;
    }

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch {}

    try {
      scanner.clear();
    } catch {}

    const qrboxSize = (() => {
      const size = Math.min(360, Math.max(240, Math.floor(window.innerWidth * 0.8)));
      return { width: size, height: size };
    })();

    const config = { 
      fps: 12, 
      qrbox: qrboxSize,
      aspectRatio: 1.0,
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      experimentalFeatures: { useBarCodeDetectorIfSupported: true }
    };

    const pickCameraId = (cameras: Array<{ id: string; label?: string }>) => {
      const normalized = cameras.map((c) => ({
        ...c,
        label: (c.label || '').toLowerCase(),
      }));

      const back = normalized.find((c) => c.label.includes('back') || c.label.includes('rear'));
      if (back) return back.id;

      const environment = normalized.find((c) => c.label.includes('environment'));
      if (environment) return environment.id;

      const wide = normalized.find((c) => c.label.includes('wide'));
      if (wide) return wide.id;

      return cameras[cameras.length - 1]?.id;
    };

    const applyPreferredZoom = () => {
      setTimeout(async () => {
        try {
          const video = document.querySelector<HTMLVideoElement>('#reader video');
          const stream = video?.srcObject as MediaStream | null;
          const track = stream?.getVideoTracks?.()[0];
          const capabilities = track?.getCapabilities?.() as any;
          if (!track || !capabilities?.zoom) return;

          const min = typeof capabilities.zoom.min === 'number' ? capabilities.zoom.min : 1;
          const max = typeof capabilities.zoom.max === 'number' ? capabilities.zoom.max : 1;
          const preferred = Math.min(Math.max(2, min), max);
          await track.applyConstraints({ advanced: [{ zoom: preferred }] } as any);
        } catch {}
      }, 300);
    };

    const onScanSuccess = async (decodedText: string) => {
      const now = Date.now();

      if (isMassMode) {
        const recent = lastMassScanRef.current;
        if (recent.text === decodedText && now - recent.at < 1200) return;
        if (massProcessingRef.current) return;
        lastMassScanRef.current = { text: decodedText, at: now };
        massProcessingRef.current = true;

        try {
          const res = await fetch('/api/scan/resolve', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ decodedText }),
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.success) {
            setError(String(data?.error || 'Ugyldig QR-kode'));
            return;
          }

          if (data?.kind !== 'hive' || !data?.id) {
            setError('Denne QR-koden er ikke en kube');
            return;
          }

          const hiveId = String(data.id);
          setMassHiveIds((prev) => (prev.includes(hiveId) ? prev : [...prev, hiveId]));
          setError(null);
          return;
        } finally {
          setTimeout(() => {
            massProcessingRef.current = false;
          }, 400);
        }
      }

      if (hasScannedRef.current) return;

      if (decodedText.includes('/apiaries/') || decodedText.includes('/hives/')) {
        hasScannedRef.current = true;
        setScanResult(decodedText);
        setIsRunning(false);
        if (scanner && scanner.isScanning) {
          scanner.stop().catch(() => {});
        }

        const res = await fetch('/api/scan/resolve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ decodedText }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || !data?.redirectTo) {
          setError(String(data?.error || 'Ingen tilgang'));
          return;
        }
        router.push(String(data.redirectTo));
        return;
      }

      if (decodedText.startsWith('BG-') || decodedText.startsWith('KUBE-')) {
        hasScannedRef.current = true;
        setScanResult(decodedText);
        setIsRunning(false);
        if (scanner && scanner.isScanning) {
          scanner.stop().catch(() => {});
        }
        setError('Fant ID: ' + decodedText + '. Søk etter denne ID-en i oversikten.');
      }
    };

    const onScanFailure = (err: any) => {
      void err;
    };

    try {
      const cameras = await Html5Qrcode.getCameras();
      const cameraId = cameras?.length ? pickCameraId(cameras as any) : null;
      if (cameraId) {
        await scanner.start(cameraId, config, onScanSuccess, onScanFailure);
        applyPreferredZoom();
        setIsRunning(true);
        setIsStarting(false);
        return;
      }
    } catch (err: any) {
      const name = typeof err?.name === 'string' ? err.name : 'Ukjent feil';
      const message = typeof err?.message === 'string' ? err.message : '';
      console.error("Error getting cameras / starting by camera id", err);
      setError(`Kunne ikke starte kamera. (${name}${message ? `: ${message}` : ''})`);
    }

    try {
      await scanner.start(
        { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        config,
        onScanSuccess,
        onScanFailure
      );
      applyPreferredZoom();
      setIsRunning(true);
      setIsStarting(false);
      return;
    } catch {}

    try {
      await scanner.start(
        { facingMode: "environment" },
        config,
        onScanSuccess,
        onScanFailure
      );
      applyPreferredZoom();
      setIsRunning(true);
    } catch (err: any) {
      const name = typeof err?.name === 'string' ? err.name : 'Ukjent feil';
      const message = typeof err?.message === 'string' ? err.message : '';
      console.error("Error starting scanner", err);
      setIsRunning(false);
      setError(`Kunne ikke starte kamera. (${name}${message ? `: ${message}` : ''})`);
    } finally {
      setIsStarting(false);
    }
  };

  const handleManualResolve = async () => {
    const id = manualId.trim();
    if (!id) return;
    setError(null);

    if (isMassMode) {
      // Løs ID-en til en UUID før vi lagrer den. KUBE-001 er ikke en
      // gyldig primærnøkkel — API-et må oppslage hive_number.
      try {
        const res = await fetch('/api/scan/resolve', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ decodedText: id }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok || !data?.success || data?.kind !== 'hive' || !data?.id) {
          setError(String(data?.error || 'Fant ikke kube med denne ID-en'));
          return;
        }
        const hiveId = String(data.id);
        setMassHiveIds((prev) => (prev.includes(hiveId) ? prev : [...prev, hiveId]));
        setManualId('');
      } catch {
        setError('Kunne ikke slå opp kube. Sjekk tilkoblingen.');
      }
      return;
    }

    hasScannedRef.current = true;
    setScanResult(id);
    setIsRunning(false);

    const res = await fetch('/api/scan/resolve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decodedText: id }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success || !data?.redirectTo) {
      setError(String(data?.error || 'Ingen tilgang'));
      return;
    }
    router.push(String(data.redirectTo));
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <header className="p-4 flex items-center gap-4 bg-black/50 backdrop-blur-sm fixed top-0 w-full z-10">
        <Link href={returnTo} className="p-2 -ml-2 hover:bg-white/10 rounded-full">
          <ArrowLeft className="w-6 h-6" />
        </Link>
        <h1 className="text-xl font-bold">{isMassMode ? 'Masse skann' : 'Skann QR-kode'}</h1>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-4 mt-16">
        <div id="reader" className="w-full max-w-sm overflow-hidden rounded-xl border-2 border-honey-500 shadow-2xl bg-black"></div>

        {!cameraSupported && (
          <div className="mt-6 w-full max-w-sm bg-white/10 rounded-xl p-4 border border-white/20">
            <p className="text-sm text-gray-200 mb-2">Kamera støttes ikke på denne enheten. Skriv inn ID manuelt:</p>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualId}
                onChange={(e) => setManualId(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleManualResolve(); }}
                placeholder="KUBE-001"
                className="flex-1 px-3 py-2 rounded-lg bg-black text-white placeholder-gray-500 border border-white/20 text-sm"
              />
              <button
                onClick={handleManualResolve}
                className="px-4 py-2 bg-honey-500 hover:bg-honey-600 text-black font-bold rounded-lg text-sm"
              >
                Søk
              </button>
            </div>
          </div>
        )}

        {cameraSupported && !isRunning && !scanResult && !error && (
          <button
            onClick={startScanner}
            disabled={isStarting}
            className="mt-6 w-full max-w-sm bg-honey-500 hover:bg-honey-600 disabled:bg-honey-700 text-black font-bold py-3 rounded-xl transition-colors"
          >
            {isStarting ? 'Starter kamera...' : 'Start scanning'}
          </button>
        )}
        
        {scanResult && (
          <div className="mt-8 p-4 bg-white text-black rounded-xl max-w-sm w-full text-center animate-in slide-in-from-bottom-4">
            <p className="text-sm text-gray-500 mb-1">Fant kode:</p>
            <p className="font-mono font-bold break-all">{scanResult}</p>
            <p className="text-xs text-gray-400 mt-2">Videresender...</p>
          </div>
        )}

        {error && (
          <div className="mt-8 p-4 bg-red-100 text-red-800 rounded-xl max-w-sm w-full text-center animate-in slide-in-from-bottom-4">
            <p className="font-bold mb-1">Feil</p>
            <p className="text-sm">{error}</p>
            <button 
              onClick={startScanner}
              disabled={isStarting}
              className="mt-4 px-4 py-2 bg-red-200 hover:bg-red-300 rounded-lg text-sm font-bold transition-colors"
            >
              {isStarting ? 'Starter kamera...' : 'Prøv igjen'}
            </button>
          </div>
        )}

        {isMassMode ? (
          <div className="mt-6 w-full max-w-sm">
            <div className="text-sm text-gray-300">Valgte kuber: <span className="font-bold text-white">{massHiveIds.length}</span></div>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  if (massHiveIds.length === 0 || isFinishing) return;
                  setIsFinishing(true);
                  try {
                    const res = await fetch('/api/scan/resolve', {
                      method: 'POST',
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify({ hiveIds: massHiveIds }),
                    });
                    const data = await res.json().catch(() => null);
                    if (!res.ok || !data?.success || !Array.isArray(data?.hives)) {
                      setError(String(data?.error || 'Kunne ikke starte massehandling'));
                      return;
                    }
                    const ids = data.hives.map((h: any) => String(h?.id || '').trim()).filter(Boolean);
                    try {
                      window.localStorage.setItem('lek_mass_scan_hive_ids', JSON.stringify(ids));
                    } catch {}
                    router.push('/hives?mass=1');
                  } finally {
                    setIsFinishing(false);
                  }
                }}
                disabled={massHiveIds.length === 0 || isFinishing}
                className="flex-1 bg-honey-500 hover:bg-honey-600 disabled:bg-honey-700 text-black font-bold py-3 rounded-xl transition-colors"
              >
                Ferdig
              </button>
              <button
                type="button"
                onClick={() => setMassHiveIds([])}
                disabled={massHiveIds.length === 0 || isFinishing}
                className="px-4 py-3 rounded-xl bg-white/10 text-white font-bold disabled:opacity-50"
              >
                Nullstill
              </button>
            </div>
          </div>
        ) : null}

        <div className="mt-8 text-center text-gray-400 text-sm max-w-xs">
          <p>Pek kameraet mot en QR-kode på en bikube eller bigård.</p>
          <p className="mt-2 text-xs opacity-60">Funker det ikke? Gå til Oversikt og søk på ID-en.</p>
        </div>
      </main>
    </div>
  );
}
