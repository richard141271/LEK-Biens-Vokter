'use client';

import { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import {
  getCourseBySlug,
  getCourseStructure,
  getEnrollmentForCourse,
  getLessonProgress,
  progressPercent,
  lessonTypeLabel,
  lessonTypeColor,
  type BkEnrollment,
  type CourseStructure,
  type BkLessonProgress,
} from '@/lib/academy';
import { ArrowLeft, Lock, Loader2, CheckCircle2, Circle, Clock } from 'lucide-react';

export default function CourseDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [structure, setStructure] = useState<CourseStructure | null>(null);
  const [enrollment, setEnrollment] = useState<BkEnrollment | null>(null);
  const [progress, setProgress] = useState<Record<string, BkLessonProgress>>({});

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      const course = await getCourseBySlug(supabase, slug);
      if (!course) { setLoading(false); return; }

      const st = await getCourseStructure(supabase, course.id);
      setStructure(st);

      if (user) {
        const enr = await getEnrollmentForCourse(supabase, user.id, course.id);
        setEnrollment(enr);
        if (enr) setProgress(await getLessonProgress(supabase, enr.id));
      }
      setLoading(false);
    })();
  }, [slug]);

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;
  }
  if (!structure) {
    return <div className="p-8 text-center text-gray-500">Fant ikke kurset.</div>;
  }

  const { course, modules } = structure;
  const allLessons = modules.flatMap((m) => m.lessons);
  const completed = allLessons.filter((l) => progress[l.id]?.status === 'completed').length;
  const pct = progressPercent(completed, allLessons.length);
  const enrolled = Boolean(enrollment);

  return (
    <div className="space-y-6">
      <Link href="/dashboard/academy" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900">
        <ArrowLeft size={16} /> Mine kurs
      </Link>

      <header className="bg-white border rounded-lg p-5">
        <h2 className="text-xl font-bold">{course.title}</h2>
        <p className="text-sm text-gray-600 mt-1">{course.description}</p>
        <div className="flex flex-wrap gap-4 text-xs text-gray-500 mt-3">
          {course.total_hours ? <span className="inline-flex items-center gap-1"><Clock size={13} /> {course.total_hours} timer totalt</span> : null}
          {course.practical_hours_min ? <span>Min. {course.practical_hours_min} t praksis</span> : null}
          <span>{allLessons.length} leksjoner</span>
          <span>Versjon {course.version}</span>
        </div>

        {enrolled ? (
          <div className="mt-4">
            <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
              <span>{completed} av {allLessons.length} leksjoner fullført</span>
              <span>{pct}%</span>
            </div>
            <div className="w-full h-2 bg-gray-100 rounded overflow-hidden">
              <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
            </div>
          </div>
        ) : (
          <div className="mt-4 text-sm bg-amber-50 border border-amber-200 text-amber-800 rounded p-3">
            Du er ikke meldt på dette kurset. Under pilot gir kursansvarlig gratis tilgang.
          </div>
        )}
      </header>

      <div className="space-y-4">
        {modules.map((m, mi) => (
          <div key={m.id} className="bg-white border rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b flex items-center justify-between">
              <div>
                <h3 className="font-semibold">
                  <span className="text-gray-400 mr-2">Modul {mi + 1}</span>
                  {m.title}
                </h3>
                {m.description && <p className="text-xs text-gray-500 mt-0.5">{m.description}</p>}
              </div>
              {m.hours ? <span className="text-xs text-gray-400">{m.hours} t</span> : null}
            </div>
            <ul className="divide-y">
              {m.lessons.map((l) => {
                const p = progress[l.id];
                const done = p?.status === 'completed';
                const inner = (
                  <div className="flex items-center gap-3 px-4 py-3">
                    {done ? (
                      <CheckCircle2 size={18} className="text-green-600 shrink-0" />
                    ) : (
                      <Circle size={18} className="text-gray-300 shrink-0" />
                    )}
                    <span className="flex-1 text-sm">{l.title}</span>
                    <span className={`text-xs px-2 py-0.5 rounded ${lessonTypeColor(l.lesson_type)}`}>
                      {lessonTypeLabel(l.lesson_type)}
                    </span>
                    {l.hours ? <span className="text-xs text-gray-400 w-10 text-right">{l.hours} t</span> : null}
                    {!enrolled && <Lock size={14} className="text-gray-300" />}
                  </div>
                );
                return (
                  <li key={l.id}>
                    {enrolled ? (
                      <Link href={`/dashboard/academy/lessons/${l.id}`} className="block hover:bg-amber-50 transition-colors">
                        {inner}
                      </Link>
                    ) : (
                      inner
                    )}
                  </li>
                );
              })}
              {m.lessons.length === 0 && (
                <li className="px-4 py-3 text-sm text-gray-400">Ingen leksjoner i denne modulen ennå.</li>
              )}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
