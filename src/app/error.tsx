'use client';

import { useEffect } from 'react';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const isStaleServerAction = (msg: string) =>
    /server action/i.test(msg) && /not found/i.test(msg);

  // Ved "Server Action not found": klienten har gammel JS (cache av SW).
  // Tøm alle cacher og reload for å hente frisk kode.
  const hardReset = async () => {
    try {
      localStorage.clear();
      sessionStorage.clear();

      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }

      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch (e) {
      console.error('Could not clear caches', e);
    }
    reset();
    window.location.reload();
  };

  const message = error.message || 'Ukjent feil';
  const staleAction = isStaleServerAction(message);

  useEffect(() => {
    if (staleAction) {
      // Automatisk hard reset for stale server actions — brukeren trenger
      // ikke klikke. Dette skjer bare når cachen er utdatert.
      const t = setTimeout(hardReset, 800);
      return () => clearTimeout(t);
    }
  }, [staleAction]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-4 text-center bg-gray-50">
      <h2 className="text-2xl font-bold text-gray-900 mb-4">
        {staleAction ? 'Laster appen på nytt…' : 'Noe gikk galt!'}
      </h2>
      <p className="text-gray-600 mb-6">
        {staleAction
          ? 'En ny versjon er tilgjengelig. Vi oppdaterer siden automatisk.'
          : 'En uventet feil oppstod i applikasjonen.'}
      </p>
      {!staleAction && (
        <>
          <div className="bg-white p-4 rounded-lg shadow-sm border border-red-100 mb-6 max-w-sm w-full text-left overflow-auto">
            <p className="text-xs text-red-500 font-mono break-all">{message}</p>
          </div>
          <button
            onClick={hardReset}
            className="bg-honey-500 hover:bg-honey-600 text-white font-bold py-3 px-8 rounded-full transition-colors"
          >
            Prøv igjen
          </button>
        </>
      )}
    </div>
  );
}
