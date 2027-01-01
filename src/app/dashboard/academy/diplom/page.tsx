'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import {
  getMyEnrollments,
  listPublishedCourses,
  getDiplomaStatus,
  getMyDiplomas,
  progressPercent,
  enrollmentStatusLabel,
  type BkCourse,
  type BkEnrollment,
  type BkDiploma,
  type DiplomaStatus,
} from '@/lib/academy';
import {
  Award, Loader2, CheckCircle2, Circle, Download, QrCode, ExternalLink, GraduationCap,
} from 'lucide-react';

type Row = {
  enrollment: BkEnrollment;
  course: BkCourse | null;
  status: DiplomaStatus;
  diploma: BkDiploma | null;
};

export default function DiplomaPage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const [enrollments, courses, diplomas] = await Promise.all([
      getMyEnrollments(supabase, user.id),
      listPublishedCourses(supabase),
      getMyDiplomas(supabase, user.id),
    ]);
    const diplomaByEnrollment = new Map(diplomas.map((d) => [d.diploma.enrollment_id, d.diploma]));

    const built: Row[] = [];
    for (const e of enrollments) {
      let status: DiplomaStatus = {
        met: false, missing: [], attendance_percent: 0, practical_hours: 0, total_lessons: 0, completed_lessons: 0,
      };
      try {
        status = await getDiplomaStatus(supabase, e.id);
      } catch { /* ignorer */ }
      built.push({
        enrollment: e,
        course: courses.find((c) => c.id === e.course_id) || null,
        status,
        diploma: diplomaByEnrollment.get(e.id) || null,
      });
    }
    setRows(built);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;
  }

  const issued = rows.filter((r) => r.diploma);

  return (
    <div className="space-y-6">
      <div className="bg-white border rounded-lg p-5">
        <h2 className="font-semibold flex items-center gap-2"><Award size={18} className="text-amber-600" /> Diplom</h2>
        <p className="text-sm text-gray-600 mt-1">
          Når du oppfyller kursets krav, utsteder kursansvarlig et diplom med unikt nummer og verifiserbar QR-kode.
        </p>
      </div>

      {issued.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-semibold">Mine diplom</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {issued.map((r) => (
              <div key={r.diploma!.id} className="bg-white border-2 border-amber-200 rounded-lg p-5">
                <div className="flex items-start gap-3">
                  <GraduationCap size={28} className="text-amber-600 shrink-0" />
                  <div className="min-w-0">
                    <h4 className="font-bold">{r.diploma!.course_title}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {new Date(r.diploma!.issued_at).toLocaleDateString('nb-NO')} · {r.diploma!.diploma_number}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">
                      {r.diploma!.holder_name} · {r.diploma!.scope_hours ?? '—'} t · praksis {r.diploma!.practical_hours ?? 0} t
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 mt-4">
                  <a
                    href={`/api/academy/diplomas/${r.diploma!.id}/pdf`}
                    className="inline-flex items-center gap-1.5 text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700"
                  >
                    <Download size={14} /> Last ned PDF
                  </a>
                  <Link
                    href={`/verifiser/${r.diploma!.diploma_number}`}
                    className="inline-flex items-center gap-1.5 text-sm border px-3 py-1.5 rounded hover:bg-gray-50"
                  >
                    <QrCode size={14} /> Verifiser
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h3 className="font-semibold">Kurs og diplomkrav</h3>
        {rows.length === 0 ? (
          <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">
            Du er ikke meldt på noe kurs ennå.
          </div>
        ) : (
          rows.map((r) => {
            const pct = progressPercent(r.status.completed_lessons, r.status.total_lessons);
            return (
              <div key={r.enrollment.id} className="bg-white border rounded-lg p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h4 className="font-semibold">{r.course?.title || 'Kurs'}</h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {enrollmentStatusLabel(r.enrollment.status)} · {r.status.completed_lessons} av {r.status.total_lessons} leksjoner
                      {r.status.practical_hours ? ` · ${r.status.practical_hours} t praksis` : ''}
                    </p>
                  </div>
                  {r.diploma ? (
                    <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700 inline-flex items-center gap-1">
                      <CheckCircle2 size={12} /> Diplom utstedt
                    </span>
                  ) : r.status.met ? (
                    <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-700">Klar for diplom</span>
                  ) : (
                    <span className="text-xs px-2 py-0.5 rounded bg-gray-100 text-gray-600">Krav gjenstår</span>
                  )}
                </div>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span>Deltakelse</span>
                    <span>{pct}% (krav: {r.status.attendance_percent}%)</span>
                  </div>
                  <div className="w-full h-2 bg-gray-100 rounded overflow-hidden">
                    <div className="h-full bg-amber-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {!r.diploma && r.status.missing.length > 0 && (
                  <ul className="mt-3 space-y-1">
                    {r.status.missing.map((m, i) => (
                      <li key={i} className="text-sm text-gray-600 flex items-center gap-2"><Circle size={12} className="text-gray-300" /> {m}</li>
                    ))}
                  </ul>
                )}

                {r.course && (
                  <Link
                    href={`/dashboard/academy/courses/${r.course.slug}`}
                    className="inline-flex items-center gap-1 text-sm text-amber-700 hover:underline mt-3"
                  >
                    Gå til kurset <ExternalLink size={13} />
                  </Link>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
