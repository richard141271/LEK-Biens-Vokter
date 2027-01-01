'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import {
  listPublishedCourses,
  getCourseStructure,
  getMyEnrollments,
  getLessonProgress,
  flattenLessons,
  nextIncompleteLesson,
  progressPercent,
  enrollmentStatusLabel,
  type BkCourse,
  type BkEnrollment,
} from '@/lib/academy';
import { BookOpen, Loader2, PlayCircle, CheckCircle2 } from 'lucide-react';

type Row = {
  course: BkCourse;
  enrollment: BkEnrollment | null;
  totalLessons: number;
  completedLessons: number;
  nextLessonId: string | null;
};

export default function AcademyOverviewPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);
  const [available, setAvailable] = useState<BkCourse[]>([]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }

      const courses = await listPublishedCourses(supabase);
      const enrollments = await getMyEnrollments(supabase, user.id);
      const byCourse = new Map(enrollments.map((e) => [e.course_id, e]));

      const built: Row[] = [];
      for (const course of courses) {
        const enrollment = byCourse.get(course.id) || null;
        if (!enrollment) continue;
        const structure = await getCourseStructure(supabase, course.id);
        const lessons = structure ? flattenLessons(structure) : [];
        const progress = await getLessonProgress(supabase, enrollment.id);
        const completedLessons = lessons.filter((l) => progress[l.id]?.status === 'completed').length;
        const next = structure ? nextIncompleteLesson(structure, progress) : null;
        built.push({
          course,
          enrollment,
          totalLessons: lessons.length,
          completedLessons,
          nextLessonId: next?.id || null,
        });
      }
      setRows(built);
      setAvailable(courses.filter((c) => !byCourse.has(c.id)));
      setLoading(false);
    })();
  }, []);

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;
  }

  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-semibold mb-3">Mine kurs</h2>
        {rows.length === 0 ? (
          <div className="bg-white border rounded-lg p-6 text-gray-500 text-sm">
            Du er ikke meldt på noe kurs ennå. Se tilgjengelige kurs nedenfor.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {rows.map((r) => {
              const pct = progressPercent(r.completedLessons, r.totalLessons);
              return (
                <div key={r.course.id} className="bg-white border rounded-lg p-4 flex flex-col">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <Link href={`/dashboard/academy/courses/${r.course.slug}`} className="font-semibold hover:text-amber-700">
                      {r.course.title}
                    </Link>
                    <span className={`text-xs px-2 py-0.5 rounded shrink-0 ${
                      r.enrollment!.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                    }`}>
                      {enrollmentStatusLabel(r.enrollment!.status)}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 line-clamp-2 mb-3">{r.course.description}</p>

                  <div className="mt-auto">
                    <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                      <span>{r.completedLessons} av {r.totalLessons} leksjoner</span>
                      <span>{pct}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-100 rounded overflow-hidden mb-3">
                      <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                    </div>
                    {r.nextLessonId ? (
                      <Link
                        href={`/dashboard/academy/lessons/${r.nextLessonId}`}
                        className="inline-flex items-center gap-1.5 text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700"
                      >
                        <PlayCircle size={15} /> Fortsett der du slapp
                      </Link>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-sm text-green-700">
                        <CheckCircle2 size={15} /> Alle leksjoner fullført
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {available.length > 0 && (
        <section>
          <h2 className="font-semibold mb-3">Tilgjengelige kurs</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {available.map((c) => (
              <div key={c.id} className="bg-white border rounded-lg p-4">
                <Link href={`/dashboard/academy/courses/${c.slug}`} className="font-semibold hover:text-amber-700 flex items-center gap-2">
                  <BookOpen size={16} className="text-amber-600" /> {c.title}
                </Link>
                <p className="text-sm text-gray-500 line-clamp-2 mt-1 mb-2">{c.description}</p>
                <p className="text-xs text-gray-400">
                  {c.total_hours ? `${c.total_hours} timer` : ''}
                  {c.practical_hours_min ? ` · min. ${c.practical_hours_min} t praksis` : ''}
                </p>
                <p className="text-xs text-gray-500 mt-2">
                  Krever påmelding. Under pilot gir kursansvarlig gratis tilgang.
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
