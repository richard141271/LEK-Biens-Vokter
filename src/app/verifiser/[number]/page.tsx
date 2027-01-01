import { notFound } from 'next/navigation';
import Link from 'next/link';
import { createAdminClient } from '@/utils/supabase/admin';
import { CheckCircle2, GraduationCap, Award } from 'lucide-react';

export const dynamic = 'force-dynamic';

/**
 * Offentlig verifiseringsside for LEK-Bieakademiet™-diplom.
 * Ingen innlogging kreves — alle som har lenken/QR-koden kan bekrefte ekthet.
 * Viser kun minimal informasjon (navn, kurs, utstedelsesdato), ikke
 * personopplysninger. Returnerer 404 for ukjent diplomnummer.
 */

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('nb-NO', {
      day: '2-digit', month: 'long', year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export async function generateMetadata(ctx: { params: Promise<{ number: string }> }) {
  const { number } = await ctx.params;
  return {
    title: `Verifisering av diplom ${number} · LEK-Bieakademiet™`,
    robots: { index: false, follow: false },
  };
}

export default async function VerifyDiplomaPage(ctx: { params: Promise<{ number: string }> }) {
  const { number } = await ctx.params;
  const diplomaNumber = decodeURIComponent(number || '').trim();

  let diploma: any = null;
  try {
    const admin = createAdminClient();
    const { data } = await admin
      .from('bk_diplomas')
      .select('diploma_number, holder_name, course_title, course_version, scope_hours, practical_hours, issued_at, issued_place')
      .eq('diploma_number', diplomaNumber)
      .maybeSingle();
    diploma = data;
  } catch {
    diploma = null;
  }

  if (!diploma) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0f3d26] via-[#12503a] to-[#0f3d26] flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        <div className="flex items-center justify-center gap-2 text-amber-200 mb-4">
          <GraduationCap size={22} />
          <span className="font-semibold tracking-wide">LEK-Bieakademiet™</span>
        </div>

        <div className="bg-white rounded-xl shadow-xl overflow-hidden">
          <div className="bg-[#0f3d26] text-center py-6 border-b-4 border-amber-500">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-full border-2 border-amber-400 text-amber-300 mb-2">
              <CheckCircle2 size={30} />
            </div>
            <h1 className="text-white text-xl font-bold">Gyldig diplom</h1>
            <p className="text-amber-200/80 text-xs mt-1">Dette diplomet er registrert og ekte.</p>
          </div>

          <div className="p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Award size={22} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-wide text-gray-500">Innehaver</p>
                <p className="text-lg font-bold text-gray-900">{diploma.holder_name || 'Navn ikke registrert'}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500">Kurs</p>
                <p className="text-gray-900 font-medium">
                  {diploma.course_title || 'Kurs'}
                  {diploma.course_version ? ` (v${diploma.course_version})` : ''}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-gray-500">Utstedt</p>
                  <p className="text-gray-900 font-medium">{formatDate(diploma.issued_at)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-gray-500">Omfang</p>
                  <p className="text-gray-900 font-medium">{diploma.scope_hours != null ? `${diploma.scope_hours} timer` : '—'}</p>
                </div>
              </div>
              {diploma.practical_hours != null && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-gray-500">Praktiske timer</p>
                  <p className="text-gray-900 font-medium">{diploma.practical_hours} timer</p>
                </div>
              )}
            </div>

            <div className="pt-3 border-t">
              <p className="text-xs uppercase tracking-wide text-gray-500">Diplomnummer</p>
              <p className="font-mono text-gray-900">{diploma.diploma_number}</p>
            </div>
          </div>
        </div>

        <p className="text-center text-amber-200/70 text-xs mt-4">
          Verifiseringen er utført {new Date().toLocaleDateString('nb-NO')} ·
          <Link href="/" className="underline ml-1">lekbie.no</Link>
        </p>
      </div>
    </div>
  );
}
