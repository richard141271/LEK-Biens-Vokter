'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * useInspectionAudio — håndterer all lyd og tale-syntese (TTS) i en
 * inspeksjon. Alt fra AudioContext, TTS-kø, server-TTS og nettleser-
 * tale-syntese er samlet her.
 *
 * Hooken tar inn stemmegjenkjennings-tilstand (isListening, pauseListening,
 * resumeListening) og offline-status som alternativer, slik at den kan
 * pause/gjenoppta mikrofonen når det snakkes. Alle funksjoner er stabile
 * (lagret i refs) slik at de kan brukes i useCallback-avhengigheter uten
 * å forårsake unødvendige re-renders.
 */

export interface UseInspectionAudioOptions {
  isListening: boolean;
  isOffline: boolean;
  pauseListening: () => void;
  resumeListening: () => void;
}

export interface UseInspectionAudioResult {
  speak: (text: string, opts?: { resume?: boolean }) => void;
  beep: (freq?: number, ms?: number) => void;
  primeTts: (shouldSpeak: boolean) => void;
  unlockAudioSession: () => void;
  unlockTtsFromGesture: () => void;
}

export function useInspectionAudio(options: UseInspectionAudioOptions): UseInspectionAudioResult {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ttsPrimedRef = useRef(false);
  const ttsUnlockedRef = useRef(false);
  const audioUnlockedRef = useRef(false);
  const gestureUnlockedRef = useRef(false);
  const ttsQueueRef = useRef<Array<{ text: string; shouldPauseMic: boolean; onDone: () => void }>>([]);
  const ttsBusyRef = useRef(false);
  const ttsBufferCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());
  const ttsDecodedCacheRef = useRef<Map<string, AudioBuffer>>(new Map());

  const unlockAudioSession = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') void ctx.resume();
      } catch {}
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      g.gain.value = 0;
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + 0.05);
    } catch {}
  }, []);

  const unlockHtmlAudioFromGesture = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      if (audioUnlockedRef.current) return;
      const bytes = new Uint8Array(44 + 2);
      const writeStr = (offset: number, s: string) => {
        for (let i = 0; i < s.length; i += 1) bytes[offset + i] = s.charCodeAt(i);
      };
      const writeU32 = (offset: number, v: number) => {
        bytes[offset + 0] = v & 0xff;
        bytes[offset + 1] = (v >> 8) & 0xff;
        bytes[offset + 2] = (v >> 16) & 0xff;
        bytes[offset + 3] = (v >> 24) & 0xff;
      };
      const writeU16 = (offset: number, v: number) => {
        bytes[offset + 0] = v & 0xff;
        bytes[offset + 1] = (v >> 8) & 0xff;
      };

      writeStr(0, 'RIFF');
      writeU32(4, 36 + 2);
      writeStr(8, 'WAVE');
      writeStr(12, 'fmt ');
      writeU32(16, 16);
      writeU16(20, 1);
      writeU16(22, 1);
      writeU32(24, 8000);
      writeU32(28, 8000 * 2);
      writeU16(32, 2);
      writeU16(34, 16);
      writeStr(36, 'data');
      writeU32(40, 2);
      bytes[44] = 0;
      bytes[45] = 0;

      const blob = new Blob([bytes], { type: 'audio/wav' });
      const url = URL.createObjectURL(blob);
      const a = new Audio(url);
      a.volume = 0;
      (a as any).playsInline = true;
      try {
        a.setAttribute?.('playsinline', 'true');
      } catch {}
      const done = () => {
        try {
          a.pause();
        } catch {}
        try {
          URL.revokeObjectURL(url);
        } catch {}
      };
      a.onended = done;
      a.onerror = done;
      const p = a.play();
      if (p && typeof (p as any).then === 'function') {
        (p as any)
          .then(() => {
            audioUnlockedRef.current = true;
            done();
          })
          .catch(() => {
            done();
          });
      } else {
        audioUnlockedRef.current = true;
        done();
      }
    } catch {}
  }, []);

  const beep = useCallback((freq = 880, ms = 220) => {
    try {
      if (typeof window === 'undefined') return;
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') void ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.type = 'square';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.03);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + ms / 1000);
      o.stop(ctx.currentTime + ms / 1000 + 0.05);
    } catch {}
  }, []);

  const primeTts = useCallback((shouldSpeak: boolean) => {
    try {
      if (typeof window === 'undefined') return;
      if (ttsPrimedRef.current) return;
      const s = (window as any).speechSynthesis as SpeechSynthesis | undefined;
      if (!s) return;
      ttsPrimedRef.current = true;
      try {
        if (typeof s.getVoices === 'function') s.getVoices();
      } catch {}
      if (!shouldSpeak) return;
    } catch {}
  }, []);

  const unlockTtsFromGesture = useCallback(() => {
    try {
      if (typeof window === 'undefined') return;
      const s = (window as any).speechSynthesis as SpeechSynthesis | undefined;
      if (!s) return;
      const u = new SpeechSynthesisUtterance('.');
      u.lang = 'nb-NO';
      u.rate = 1.0;
      u.pitch = 1.0;
      u.volume = 0.0;
      u.onstart = () => {
        ttsUnlockedRef.current = true;
      };
      try {
        const voices = typeof s.getVoices === 'function' ? s.getVoices() : [];
        const nb = voices.find((v) => (v.lang || '').toLowerCase().startsWith('nb'));
        const no = voices.find((v) => (v.lang || '').toLowerCase().startsWith('no'));
        const nn = voices.find((v) => (v.lang || '').toLowerCase().includes('nor'));
        const picked = nb || no || nn;
        if (picked) u.voice = picked;
      } catch {}
      try {
        if (typeof s.resume === 'function') s.resume();
      } catch {}
      try {
        s.speak(u);
      } catch {}
    } catch {}
  }, []);

  // speakWithServer er definert via ref for å kunne kalle seg selv rekursivt
  // uten å være i useCallback-avhengigheter.
  const speakWithServerRef = useRef<
    (text: string, shouldPauseMic: boolean, onDone: () => void) => Promise<boolean>
  >(async () => false);

  speakWithServerRef.current = async (text: string, shouldPauseMic: boolean, onDone: () => void): Promise<boolean> => {
    try {
      if (typeof window === 'undefined') return false;
      const trimmed = String(text || '').trim();
      if (!trimmed) return false;
      const { pauseListening } = optionsRef.current;
      if (ttsBusyRef.current) {
        ttsQueueRef.current.push({ text: trimmed, shouldPauseMic, onDone });
        return true;
      }
      ttsBusyRef.current = true;

      unlockAudioSession();
      const finish = () => {
        ttsBusyRef.current = false;
        onDone();
        const next = ttsQueueRef.current.shift();
        if (next) void speakWithServerRef.current(next.text, next.shouldPauseMic, next.onDone);
      };
      let bytes = ttsBufferCacheRef.current.get(trimmed) || null;
      let startedPlayback = false;

      const ctx = audioCtxRef.current;

      let finished = false;
      const safeFinish = () => {
        if (finished) return;
        finished = true;
        finish();
      };
      const hardTimer = setTimeout(() => {
        try {
          safeFinish();
        } catch {}
      }, 12000);
      const safeFinishWithTimer = () => {
        try {
          clearTimeout(hardTimer);
        } catch {}
        safeFinish();
      };

      const playWithHtmlAudio = async () => {
        if (!bytes) {
          const res = await fetch('/api/voice/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: trimmed }),
          });
          if (!res.ok) throw new Error('tts_fetch_failed');
          bytes = await res.arrayBuffer();
          ttsBufferCacheRef.current.set(trimmed, bytes);
        }
        const blob = new Blob([bytes], { type: 'audio/wav' });
        const url = URL.createObjectURL(blob);
        const a = new Audio(url);
        a.preload = 'auto';
        (a as any).playsInline = true;
        try {
          a.setAttribute?.('playsinline', 'true');
        } catch {}
        const cleanup = () => {
          try {
            URL.revokeObjectURL(url);
          } catch {}
        };
        a.onended = () => {
          cleanup();
          safeFinishWithTimer();
        };
        a.onerror = () => {
          cleanup();
          safeFinishWithTimer();
        };
        if (shouldPauseMic) {
          try {
            pauseListening();
          } catch {}
        }
        try {
          a.currentTime = 0;
        } catch {}
        const p = a.play();
        if (p && typeof (p as any).catch === 'function') {
          await (p as any);
        }
        startedPlayback = true;
      };

      if (!ctx) {
        try {
          await playWithHtmlAudio();
        } catch {
          safeFinishWithTimer();
          return false;
        }
        return startedPlayback;
      }

      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') await ctx.resume();
      } catch {}

      const decode = (buf: ArrayBuffer): Promise<AudioBuffer> => {
        return new Promise((resolve, reject) => {
          try {
            const copy = buf.slice(0);
            const maybe = (ctx as any).decodeAudioData(copy, resolve, reject);
            if (maybe && typeof (maybe as any).then === 'function') {
              (maybe as any).then(resolve).catch(reject);
            }
          } catch (e) {
            reject(e);
          }
        });
      };

      const playWithWebAudio = async () => {
        let decoded = ttsDecodedCacheRef.current.get(trimmed) || null;
        if (!decoded) {
          if (!bytes) {
            const res = await fetch('/api/voice/tts', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ text: trimmed }),
            });
            if (!res.ok) throw new Error('tts_fetch_failed');
            bytes = await res.arrayBuffer();
            ttsBufferCacheRef.current.set(trimmed, bytes);
          }
          decoded = await decode(bytes);
          ttsDecodedCacheRef.current.set(trimmed, decoded);
        }

        const src = ctx.createBufferSource();
        src.buffer = decoded;
        src.connect(ctx.destination);
        src.onended = safeFinishWithTimer;
        if (shouldPauseMic) {
          try {
            pauseListening();
          } catch {}
        }
        src.start();
        startedPlayback = true;
      };

      try {
        await playWithWebAudio();
      } catch {
        try {
          await playWithHtmlAudio();
        } catch {
          safeFinishWithTimer();
          return false;
        }
      }
      return startedPlayback;
    } catch {
      try {
        ttsBusyRef.current = false;
        onDone();
      } catch {}
      return false;
    }
  };

  const speak = useCallback((text: string, opts?: { resume?: boolean }) => {
    try {
      if (typeof window === 'undefined') return;
      const trimmed = String(text || '').trim();
      if (!trimmed) return;

      const { isListening, isOffline, pauseListening, resumeListening } = optionsRef.current;
      const wasListening = isListening;
      const shouldResume = Boolean(opts?.resume ?? wasListening);

      const u = new SpeechSynthesisUtterance(trimmed);
      u.lang = 'nb-NO';
      u.rate = 0.92;
      u.pitch = 1.0;
      u.volume = 1.0;

      const resume = () => {
        if (!shouldResume) return;
        setTimeout(() => {
          try {
            resumeListening();
          } catch {}
        }, 250);
      };

      const s = (window as any).speechSynthesis as SpeechSynthesis | undefined;

      const speakBrowserVoice = (utterance: SpeechSynthesisUtterance) => {
        if (!s) {
          resume();
          return;
        }
        let done = false;
        let ka: ReturnType<typeof setInterval> | null = null;
        let to: ReturnType<typeof setTimeout> | null = null;
        const finishOnce = () => {
          if (done) return;
          done = true;
          if (ka) {
            try {
              clearInterval(ka);
            } catch {}
            ka = null;
          }
          if (to) {
            try {
              clearTimeout(to);
            } catch {}
            to = null;
          }
          resume();
        };
        utterance.onend = finishOnce;
        utterance.onerror = finishOnce;
        try {
          if (typeof s.resume === 'function') s.resume();
        } catch {}
        try {
          if (s.speaking || s.pending) s.cancel();
        } catch {}
        ka = setInterval(() => {
          try {
            if (s.speaking) s.resume();
          } catch {}
        }, 4000);
        to = setTimeout(finishOnce, Math.min(2600 + trimmed.length * 95, 20000));
        try {
          s.speak(utterance);
        } catch {
          finishOnce();
        }
      };

      if (!isOffline) {
        void (async () => {
          const ok = await speakWithServerRef.current(trimmed, shouldResume, resume);
          if (ok) return;
          if (!s) {
            resume();
            return;
          }
          const u2 = new SpeechSynthesisUtterance(trimmed);
          u2.lang = 'nb-NO';
          u2.rate = 0.92;
          u2.pitch = 1.0;
          u2.volume = 1.0;
          u2.onstart = () => {
            if (shouldResume) {
              try {
                pauseListening();
              } catch {}
            }
          };
          speakBrowserVoice(u2);
        })();
        return;
      }

      if (!s) return;
      u.onstart = () => {
        if (shouldResume) {
          try {
            pauseListening();
          } catch {}
        }
      };
      speakBrowserVoice(u);
    } catch {}
  }, []);

  // Lås opp lyd/TTS ved første bruker-gestus.
  useEffect(() => {
    const onFirst = () => {
      if (gestureUnlockedRef.current) return;
      gestureUnlockedRef.current = true;
      primeTts(false);
      unlockAudioSession();
      unlockHtmlAudioFromGesture();
      if (!ttsUnlockedRef.current) {
        unlockTtsFromGesture();
      }
    };
    try {
      window.addEventListener('pointerdown', onFirst, { once: true, passive: true } as any);
      window.addEventListener('touchstart', onFirst, { once: true, passive: true } as any);
      window.addEventListener('mousedown', onFirst, { once: true, passive: true } as any);
    } catch {}
    return () => {
      try {
        window.removeEventListener('pointerdown', onFirst as any);
        window.removeEventListener('touchstart', onFirst as any);
        window.removeEventListener('mousedown', onFirst as any);
      } catch {}
    };
  }, [primeTts, unlockAudioSession, unlockHtmlAudioFromGesture, unlockTtsFromGesture]);

  return {
    speak,
    beep,
    primeTts,
    unlockAudioSession,
    unlockTtsFromGesture,
  };
}
