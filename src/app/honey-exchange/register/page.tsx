'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mail, User, Phone, ArrowLeft, CheckCircle, AlertCircle } from 'lucide-react';

export default function HoneyMarketRegisterPage() {
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/honey-market/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, fullName, phone }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Noe gikk galt');
      }

      if (data.exists) {
        // Bruker finnes allerede - send til login
        router.push('/signin');
        return;
      }

      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'Noe gikk galt');
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="min-h-screen bg-honey-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center space-y-6">
          <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto text-green-600">
            <CheckCircle className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Velkommen til Honningbørsen!</h1>
          <p className="text-gray-600">
            Vi har opprettet en konto for deg. Sjekk e-posten din ({email}) for å sette ditt passord.
          </p>
          <p className="text-sm text-gray-500">
            Når du har satt passordet, kan du logge inn og begynne å handle på børsen.
          </p>
          <button
            onClick={() => router.push('/signin')}
            className="w-full bg-black text-white font-bold py-3 rounded-xl hover:bg-gray-800 transition-colors"
          >
            Gå til innlogging
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-honey-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 bg-honey-100 rounded-full flex items-center justify-center mx-auto text-honey-600">
            <span className="text-2xl">🍯</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Registrer deg på Honningbørsen</h1>
          <p className="text-gray-500 text-sm">
            Kjøp og selg honning direkte fra birøkter. Registrering er gratis.
          </p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-lg flex items-center gap-2 text-sm">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Navn</label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ditt navn"
                required
                className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-honey-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">E-post</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="din@email.no"
                required
                className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-honey-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1">Telefon</label>
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="999 99 999"
                required
                className="w-full pl-11 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-honey-500 outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-black text-white font-bold py-3 rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50"
          >
            {loading ? 'Oppretter konto...' : 'Registrer deg'}
          </button>
        </form>

        <div className="text-center text-sm text-gray-500">
          Har du allerede en konto?{' '}
          <button
            onClick={() => router.push('/signin')}
            className="text-honey-600 font-bold hover:underline"
          >
            Logg inn
          </button>
        </div>

        <button
          onClick={() => router.push('/honey-exchange')}
          className="w-full flex items-center justify-center gap-2 text-gray-500 hover:text-gray-700 text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Tilbake til børsen
        </button>
      </div>
    </div>
  );
}
