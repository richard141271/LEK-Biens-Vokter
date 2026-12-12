'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { adminSignIn } from './actions';

export default function AdminLoginPage() {
  const [showPassword, setShowPassword] = useState(false);
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  const errorMessage: Record<string, string> = {
    'login-error': 'Kunne ikke logge inn. Sjekk e-post og passord.',
    'invalid-login': 'Ugyldig e-post eller passord.',
    'email-not-confirmed': 'E-posten er ikke bekreftet.',
    'gmail-address': 'Gmail bruker vanligvis @gmail.com (ikke @gmail.no).',
    'not-admin': 'Brukeren har ikke administrator-tilgang.',
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 px-4">
      <div className="max-w-md w-full bg-gray-800 rounded-xl shadow-2xl p-8 border border-gray-700">
        <div className="text-center mb-8">
          <Link href="/" className="text-gray-400 hover:text-white font-medium hover:underline text-sm mb-6 inline-block">
            ← Tilbake til forsiden
          </Link>
          <div className="flex justify-center mb-4">
            <div className="p-3 bg-red-900/30 rounded-full">
              <Lock className="w-8 h-8 text-red-500" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-white">
            Administrator
          </h1>
          <p className="text-gray-400 text-sm mt-2">
            Kun for autorisert personell
          </p>
        </div>

        <form action={adminSignIn} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">E-post</label>
            <input
              type="email"
              name="email"
              placeholder="admin@biensvokter.no"
              required
              className="w-full px-4 py-3 bg-gray-700 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition-all placeholder-gray-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-300 mb-1.5">Passord</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder="••••••••"
                required
                className="w-full px-4 py-3 pr-12 bg-gray-700 border border-gray-600 text-white rounded-lg focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition-all placeholder-gray-500"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-white"
                aria-label={showPassword ? 'Skjul passord' : 'Vis passord'}
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-3 bg-red-900/50 border border-red-800 rounded-lg text-red-200 text-sm">
              {errorMessage[error] || 'Kunne ikke logge inn.'}
            </div>
          )}

          <button
            type="submit"
            className="w-full bg-red-600 hover:bg-red-700 text-white font-bold py-3.5 px-4 rounded-lg transition-all transform hover:scale-[1.02] disabled:opacity-50 disabled:hover:scale-100 shadow-lg shadow-red-900/20"
          >
            Logg inn som Admin
          </button>

          <Link
            href={`/aksjer/forgot-password?back=${encodeURIComponent('/admin')}`}
            className="block text-center text-sm text-gray-300 hover:text-white hover:underline"
          >
            Glemt passord
          </Link>
          <Link
            href="/admin/breakglass"
            className="block text-center text-sm text-gray-500 hover:text-gray-300 hover:underline"
          >
            Breakglass
          </Link>
        </form>
      </div>
    </div>
  );
}
