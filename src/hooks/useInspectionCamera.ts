'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizeImage } from '@/utils/image';
import { isDeviceFeatureEnabled } from '@/utils/device-preferences';

/**
 * useInspectionCamera — håndterer alt relatert til kamera og bildeopptak i
 * en inspeksjon. Tilstandsendringer som hører til resten av komponenten
 * (valgt bilde, ekstra bilder, forhåndsvisning, siste kommando, antall
 * bilder) sendes ut via callbacks, slik at kamera-logikken kan endres
 * eller skrotes uten å påvirke resten av inspeksjonen.
 *
 * `photoCount` leses fra komponenten (via ref) slik at hooken kan si
 * "Dette er bilde nummer N" uten å eie tilstanden selv.
 */

export interface UseInspectionCameraOptions {
  /** Kalles når et bilde er tatt og normalisert. Komponenten legger til
   *  bildet i selectedImage/extraImages, setter forhåndsvisning og
   *  øker photoCount. */
  onPhotoCaptured: (file: File) => void;
  /** Kalles for å vise en midlertidig kommandotekst (f.eks. "Bilde tatt!"). */
  onCommand: (text: string | null) => void;
  /** Tale-syntese som brukes for å si ifra når et bilde er tatt. */
  speak: (text: string, opts?: { resume?: boolean }) => void;
  /** Nåværende antall bilder (for å si riktig nummer når et nytt tas). */
  photoCount: number;
}

export interface UseInspectionCameraResult {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  cameraActive: boolean;
  setCameraActive: (v: boolean) => void;
  pendingCapture: boolean;
  setPendingCapture: (v: boolean) => void;
  capturePhoto: () => void;
  handleManualCapture: () => void;
  /** Sjekk om en stemme-triggert bildeopptak er en duplikat eller for raskt. */
  checkVoiceCapture: (text: string) => { ok: boolean; reason?: 'duplicate' | 'throttled' };
  /** Marker at et stemme-triggert bildeopptak er i gang (setter refs). */
  beginVoiceCapture: (text: string) => void;
}

export function useInspectionCamera(options: UseInspectionCameraOptions): UseInspectionCameraResult {
  const { onPhotoCaptured, onCommand, speak } = options;

  const photoCountRef = useRef(options.photoCount);
  photoCountRef.current = options.photoCount;

  const [cameraActive, setCameraActive] = useState(false);
  const [pendingCapture, setPendingCapture] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraReadyAtRef = useRef<number>(0);
  const lastManualCaptureAtRef = useRef<number>(0);
  const voicePhotoFlowRef = useRef(false);
  const lastVoiceCaptureAtRef = useRef<number>(0);
  const lastVoiceCaptureTextRef = useRef<string>('');

  const capturePhoto = useCallback(() => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;

    // Sikre at videoen faktisk har lastet dimensjoner. Hvis ikke, vent litt og prøv igjen.
    if (!video.videoWidth || !video.videoHeight) {
      setTimeout(() => capturePhoto(), 200);
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0);

      canvas.toBlob((blob) => {
        if (blob) {
          const raw = new File([blob], `voice_capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
          normalizeImage(raw).then((file) => {
            const next = photoCountRef.current + 1;
            if (voicePhotoFlowRef.current) {
              voicePhotoFlowRef.current = false;
              speak(`Bilde tatt. Dette er bilde nummer ${next}`, { resume: true });
            } else {
              speak(`Bilde tatt. Dette er bilde nummer ${next}`);
            }
            onPhotoCaptured(file);
            onCommand('Bilde tatt!');
            setTimeout(() => onCommand(null), 3000);
          });
        }
      }, 'image/jpeg', 0.8);
    }
  }, [onPhotoCaptured, onCommand, speak]);

  const handleManualCapture = useCallback(() => {
    const now = Date.now();
    if (now - lastManualCaptureAtRef.current < 800) return;
    lastManualCaptureAtRef.current = now;

    if (!cameraActive) {
      setPendingCapture(true);
      setCameraActive(true);
      return;
    }

    let tries = 0;
    const attempt = () => {
      tries += 1;
      const v = videoRef.current;
      const warmedUp = Date.now() - cameraReadyAtRef.current >= 800;
      if (v && v.readyState >= 2 && warmedUp) {
        capturePhoto();
        return;
      }
      if (tries >= 30) return;
      setTimeout(attempt, 150);
    };
    attempt();
  }, [cameraActive, capturePhoto]);

  // Initialize Camera Stream
  useEffect(() => {
    let stream: MediaStream | null = null;

    if (cameraActive) {
      if (!isDeviceFeatureEnabled('camera')) {
        onCommand('Kamera er slått av i Innstillinger.');
        setCameraActive(false);
        return;
      }
      navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment',
          width: { ideal: 4096 },
          height: { ideal: 3072 },
          advanced: [
            { exposureMode: 'continuous' },
            { whiteBalanceMode: 'continuous' },
            { focusMode: 'continuous' },
          ],
        } as any,
      })
        .then((s) => {
          stream = s;
          if (videoRef.current) {
            videoRef.current.srcObject = s;
            videoRef.current.play();
          }
          cameraReadyAtRef.current = Date.now();
          if (pendingCapture) {
            const attempt = () => {
              const v = videoRef.current;
              const warmedUp = Date.now() - cameraReadyAtRef.current >= 800;
              if (v && v.readyState >= 2 && warmedUp) {
                capturePhoto();
                setPendingCapture(false);
              } else {
                setTimeout(attempt, 150);
              }
            };
            setTimeout(attempt, 800);
          }
        })
        .catch((err) => {
          console.error('Camera error:', err);
          setCameraActive(false);
          onCommand('Kamera kunne ikke startes.');
        });
    }

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraActive, pendingCapture, capturePhoto, onCommand]);

  const checkVoiceCapture = useCallback((text: string) => {
    const now = Date.now();
    const rawKey = String(text || '').trim().toLowerCase();
    const isDuplicate =
      rawKey &&
      rawKey === lastVoiceCaptureTextRef.current &&
      now - lastVoiceCaptureAtRef.current < 6000;
    if (isDuplicate) return { ok: false, reason: 'duplicate' as const };
    if (now - lastVoiceCaptureAtRef.current < 3500) return { ok: false, reason: 'throttled' as const };
    return { ok: true };
  }, []);

  const beginVoiceCapture = useCallback((text: string) => {
    const now = Date.now();
    lastVoiceCaptureAtRef.current = now;
    lastVoiceCaptureTextRef.current = String(text || '').trim().toLowerCase();
    voicePhotoFlowRef.current = true;
  }, []);

  return {
    videoRef,
    canvasRef,
    cameraActive,
    setCameraActive,
    pendingCapture,
    setPendingCapture,
    capturePhoto,
    handleManualCapture,
    checkVoiceCapture,
    beginVoiceCapture,
  };
}
