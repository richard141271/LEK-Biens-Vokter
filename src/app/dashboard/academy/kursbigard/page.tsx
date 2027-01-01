'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import {
  getMyEnrollments,
  listPublishedCourses,
  getMyCourseFarms,
  getCourseFarmHives,
  startCourseFarm,
  resetCourseFarm,
  createRealApiaryFromFarm,
  type BkCourse,
  type BkEnrollment,
  type BkCourseFarm,
} from '@/lib/academy';
import {
  School, Loader2, PlayCircle, RotateCcw, ArrowRightLeft, CheckCircle2, AlertTriangle,
} from 'lucide-react';

type FarmView = BkCourseFarm & {
  courseTitle: string;
  hives: Awaited<ReturnType<typeof getCourseFarmHives>>;
};

export default function CourseFarmPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [courses, setCourses] = useState<BkCourse[]>([]);
  const [enrollments, setEnrollments] = useState<BkEnrollment[]>([]);
  const [farms, setFarms] = useState<FarmView[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    setUserId(user.id);

    const [cs, enr] = await Promise.all([
      listPublishedCourses(supabase),
      getMyEnrollments(supabase, user.id),
    ]);
    setCourses(cs);
    setEnrollments(enr);

    const courseTitle = (id: string) => cs.find((c) => c.id === id)?.title || 'Kurs';
    const raw = await getMyCourseFarms(supabase, user.id);
    const views: FarmView[] = [];
    for (const f of raw) {
      const hives = f.demo_session_id ? await getCourseFarmHives(supabase, f.demo_session_id) : [];
      views.push({ ...f, courseTitle: courseTitle(f.course_id), hives });
    }
    setFarms(views);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const enrolledCourses = enrollments
    .filter((e) => e.status !== 'withdrawn')
    .map((e) => ({ enrollment: e, course: courses.find((c) => c.id === e.course_id) }))
    .filter((x) => x.course);

  const handleStart = async (courseId: string) => {
    if (!userId) return;
    setBusy(courseId); setError(null); setNotice(null);
    try {
      await startCourseFarm(supabase, userId, courseId);
      setNotice('Kursbigården er startet.');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke starte kursbigården');
    }
    setBusy(null);
  };

  const handleReset = async (farm: FarmView) => {
    if (!farm.demo_session_id) return;
    if (!window.confirm('Nullstille kursbigården? Alle kuber og inspeksjoner i kursbigården slettes. Progresjonen din beholdes.')) return;
    setBusy(farm.id); setError(null); setNotice(null);
    try {
      await resetCourseFarm(supabase, farm.demo_session_id);
      setNotice('Kursbigården er nullstilt. Start den på nytt for å øve igjen.');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke nullstille');
    }
    setBusy(null);
  };

  const handleConvert = async (farm: FarmView) => {
    if (!farm.demo_session_id || !userId) return;
    const name = window.prompt('Navn på din nye, reelle bigård:', 'Min bigård');
    if (name === null) return;
    setBusy(farm.id); setError(null); setNotice(null);
    try {
      await createRealApiaryFromFarm(supabase, farm.demo_session_id, userId, name);
      setNotice('Bigården er opprettet som reell bigård. Kube-strukturen er kopiert, uten inspeksjoner.');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke opprette reell bigård');
    }
    setBusy(null);
  };

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border rounded-lg p-5">
        <h2 className="font-semibold flex items-center gap-2"><School size={18} className="text-amber-600" /> Kursbigård</h2>
        <p className="text-sm text-gray-600 mt-1">
          Øv deg i en trygg, isolert bigård. Øvingsdata holdes adskilt fra din reelle bigård, og du kan når som helst
          opprette en reell bigård med samme kubestruktur – uten øvingsdata.
        </p>
      </div>

      {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm flex items-center gap-2"><AlertTriangle size={16} /> {error}</div>}
      {notice && <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg p-3 text-sm flex items-center gap-2"><CheckCircle2 size={16} /> {notice}</div>}

      <section className="space-y-4">
        <h3 className="font-semibold">Mine kursbigårder</h3>
        {farms.length === 0 ? (
          <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">
            Du har ingen kursbigård ennå. Start en fra et kurs du er påmeldt.
          </div>
        ) : (
          farms.map((f) => (
            <div key={f.id} className="bg-white border rounded-lg p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="font-semibold">{f.courseTitle}</h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Status: {f.status === 'active' ? 'Aktiv' : f.status === 'converted' ? 'Overført til reell bigård' : 'Nullstilt'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleReset(f)}
                    disabled={busy === f.id || f.status === 'converted'}
                    className="inline-flex items-center gap-1.5 text-sm border px-3 py-1.5 rounded hover:bg-gray-50 disabled:opacity-40"
                  >
                    {busy === f.id ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Nullstill
                  </button>
                  <button
                    onClick={() => handleConvert(f)}
                    disabled={busy === f.id || f.status === 'converted'}
                    className="inline-flex items-center gap-1.5 text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700 disabled:opacity-40"
                  >
                    <ArrowRightLeft size={14} /> Lag reell bigård
                  </button>
                </div>
              </div>

              {f.hives.length > 0 ? (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-gray-500 border-b">
                        <th className="py-1.5 pr-4 font-medium">Kube</th>
                        <th className="py-1.5 pr-4 font-medium">Nummer</th>
                        <th className="py-1.5 pr-4 font-medium">Type</th>
                        <th className="py-1.5 pr-4 font-medium">Styrke</th>
                        <th className="py-1.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {f.hives.map((h) => (
                        <tr key={h.id} className="border-b last:border-0">
                          <td className="py-1.5 pr-4">{h.name || 'Kube'}</td>
                          <td className="py-1.5 pr-4 text-gray-500">{h.hive_number || '—'}</td>
                          <td className="py-1.5 pr-4">{h.type || '—'}</td>
                          <td className="py-1.5 pr-4">{h.strength || '—'}</td>
                          <td className="py-1.5">{h.status || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-gray-500 mt-3">Kursbigården er tom – nullstill og start på nytt for å øve.</p>
              )}
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h3 className="font-semibold">Start kursbigård</h3>
        {enrolledCourses.length === 0 ? (
          <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">
            Du er ikke påmeldt noe kurs ennå. <Link href="/dashboard/academy" className="text-amber-700 hover:underline">Se kurs</Link>.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {enrolledCourses.map(({ course }) => (
              <div key={course!.id} className="bg-white border rounded-lg p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-sm">{course!.title}</p>
                  <p className="text-xs text-gray-500">Oppretter 3 øvingskuber</p>
                </div>
                <button
                  onClick={() => handleStart(course!.id)}
                  disabled={busy === course!.id}
                  className="inline-flex items-center gap-1.5 text-sm bg-green-600 text-white px-3 py-1.5 rounded hover:bg-green-700 disabled:opacity-50"
                >
                  {busy === course!.id ? <Loader2 size={14} className="animate-spin" /> : <PlayCircle size={14} />} Start
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
