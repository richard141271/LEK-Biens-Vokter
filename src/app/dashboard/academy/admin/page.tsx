'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { isAcademyStaff } from '@/lib/access';
import {
  listAllCourses,
  getCourseStructure,
  getCourseDiplomaRequirements,
  lessonTypeLabel,
  accessTypeLabel,
  practicalActionLabel,
  type BkCourse,
  type BkModule,
  type BkLesson,
  type BkLessonType,
  type BkPracticalActionType,
  type BkResourceType,
  type BkAssignmentType,
  type BkDiplomaRequirement,
  type CourseStructure,
} from '@/lib/academy';
import {
  Loader2, Plus, Save, Trash2, Settings, BookOpen, Users, ClipboardCheck,
  ChevronRight, ChevronDown, GraduationCap, Link2, Award, CheckCircle2, XCircle, Search,
} from 'lucide-react';

type Tab = 'courses' | 'content' | 'students' | 'assignments';

async function adminApi(action: string, payload: Record<string, unknown> = {}) {
  const res = await fetch('/api/academy/admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || 'Noe gikk galt');
  return json;
}

export default function AcademyAdminPage() {
  const supabase = createClient();
  const [checking, setChecking] = useState(true);
  const [isStaff, setIsStaff] = useState(false);
  const [tab, setTab] = useState<Tab>('courses');

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) setIsStaff(await isAcademyStaff(supabase, user.id));
      setChecking(false);
    })();
  }, []);

  if (checking) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;
  }
  if (!isStaff) {
    return <div className="p-8 text-center text-gray-500">Du har ikke tilgang til akademi-administrasjonen.</div>;
  }

  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: 'courses', label: 'Kurs', icon: <BookOpen size={15} /> },
    { key: 'content', label: 'Innhold', icon: <Settings size={15} /> },
    { key: 'students', label: 'Elever', icon: <Users size={15} /> },
    { key: 'assignments', label: 'Oppgaver', icon: <ClipboardCheck size={15} /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-1 border-b">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-t border-b-2 -mb-px ${
              tab === t.key ? 'border-amber-600 text-amber-700 font-semibold bg-amber-50' : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'courses' && <CoursesPanel />}
      {tab === 'content' && <ContentPanel />}
      {tab === 'students' && <StudentsPanel />}
      {tab === 'assignments' && <AssignmentsPanel />}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Kurs
// ─────────────────────────────────────────────────────────────

function CoursesPanel() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [courses, setCourses] = useState<BkCourse[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setCourses(await listAllCourses(supabase));
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const createCourse = async () => {
    const slug = window.prompt('Slug (unik, f.eks. nybegynnerkurs-birokt):');
    if (!slug) return;
    const title = window.prompt('Tittel:');
    if (!title) return;
    setSaving('new'); setError(null);
    try {
      const { error } = await supabase.from('bk_courses').insert({
        slug,
        title,
        description: '',
        version: 1,
        status: 'draft',
      });
      if (error) throw error;
      await load();
    } catch (e: any) { setError(e?.message || 'Kunne ikke opprette kurs'); }
    setSaving(null);
  };

  const patchCourse = async (id: string, patch: Record<string, unknown>) => {
    setSaving(id); setError(null);
    try {
      const { error } = await supabase.from('bk_courses').update(patch).eq('id', id);
      if (error) throw error;
      await load();
    } catch (e: any) { setError(e?.message || 'Kunne ikke lagre'); }
    setSaving(null);
  };

  const setStatus = async (id: string, status: string) => {
    setSaving(id); setError(null);
    try {
      await adminApi('set-course-status', { courseId: id, status });
      await load();
    } catch (e: any) { setError(e?.message || 'Kunne ikke endre status'); }
    setSaving(null);
  };

  if (loading) return <div className="p-6 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Kurs ({courses.length})</h2>
        <button onClick={createCourse} disabled={saving === 'new'} className="inline-flex items-center gap-1.5 text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700 disabled:opacity-50">
          {saving === 'new' ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />} Nytt kurs
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      {courses.map((c) => (
        <CourseRow
          key={c.id}
          course={c}
          saving={saving === c.id}
          onSave={(patch) => patchCourse(c.id, patch)}
          onStatus={(s) => setStatus(c.id, s)}
        />
      ))}
      {courses.length === 0 && <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">Ingen kurs ennå.</div>}
    </div>
  );
}

function CourseRow({
  course, saving, onSave, onStatus,
}: {
  course: BkCourse;
  saving: boolean;
  onSave: (patch: Record<string, unknown>) => void;
  onStatus: (status: string) => void;
}) {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(course.title);
  const [description, setDescription] = useState(course.description || '');
  const [totalHours, setTotalHours] = useState(String(course.total_hours ?? ''));
  const [practicalMin, setPracticalMin] = useState(String(course.practical_hours_min ?? ''));
  const [price, setPrice] = useState(String(course.price_nok ?? ''));
  const [requirements, setRequirements] = useState<BkDiplomaRequirement[]>([]);
  const [newReqType, setNewReqType] = useState('min_attendance');

  useEffect(() => {
    (async () => setRequirements(await getCourseDiplomaRequirements(supabase, course.id)))();
  }, [course.id]);

  const saveAll = () => {
    onSave({
      title,
      description,
      total_hours: totalHours === '' ? null : Number(totalHours),
      practical_hours_min: practicalMin === '' ? null : Number(practicalMin),
      price_nok: price === '' ? null : Number(price),
    });
  };

  const addRequirement = async () => {
    const type = newReqType;
    let threshold: Record<string, unknown> = {};
    if (type === 'min_attendance') {
      const v = window.prompt('Minimum deltakelse i prosent:', '80');
      if (v === null) return;
      threshold = { min_percent: Number(v) };
    } else if (type === 'min_practical_hours') {
      const v = window.prompt('Minimum praktiske timer:', '15');
      if (v === null) return;
      threshold = { hours: Number(v) };
    }
    await supabase.from('bk_diploma_requirements').insert({ course_id: course.id, requirement_type: type, threshold });
    setRequirements(await getCourseDiplomaRequirements(supabase, course.id));
  };

  const removeRequirement = async (id: string) => {
    await supabase.from('bk_diploma_requirements').delete().eq('id', id);
    setRequirements(await getCourseDiplomaRequirements(supabase, course.id));
  };

  return (
    <div className="bg-white border rounded-lg">
      <div className="flex items-center justify-between gap-3 p-4">
        <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 text-left">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="font-medium">{course.title}</span>
          <span className="text-xs text-gray-400">{course.slug}</span>
        </button>
        <div className="flex items-center gap-2">
          <span className={`text-xs px-2 py-0.5 rounded ${
            course.status === 'published' ? 'bg-green-100 text-green-700' : course.status === 'archived' ? 'bg-gray-100 text-gray-600' : 'bg-amber-100 text-amber-700'
          }`}>{course.status}</span>
          {course.status !== 'published' ? (
            <button onClick={() => onStatus('published')} disabled={saving} className="text-xs bg-green-600 text-white px-2.5 py-1 rounded hover:bg-green-700 disabled:opacity-50">Publiser</button>
          ) : (
            <button onClick={() => onStatus('draft')} disabled={saving} className="text-xs border px-2.5 py-1 rounded hover:bg-gray-50 disabled:opacity-50">Upubliser</button>
          )}
        </div>
      </div>

      {open && (
        <div className="border-t p-4 space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm">
              <span className="text-gray-600">Tittel</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full border rounded px-2 py-1.5 mt-1" />
            </label>
            <label className="text-sm">
              <span className="text-gray-600">Pris (NOK, tom = gratis under pilot)</span>
              <input value={price} onChange={(e) => setPrice(e.target.value)} className="w-full border rounded px-2 py-1.5 mt-1" />
            </label>
            <label className="text-sm">
              <span className="text-gray-600">Totalt timer</span>
              <input value={totalHours} onChange={(e) => setTotalHours(e.target.value)} className="w-full border rounded px-2 py-1.5 mt-1" />
            </label>
            <label className="text-sm">
              <span className="text-gray-600">Min. praktiske timer</span>
              <input value={practicalMin} onChange={(e) => setPracticalMin(e.target.value)} className="w-full border rounded px-2 py-1.5 mt-1" />
            </label>
          </div>
          <label className="text-sm block">
            <span className="text-gray-600">Beskrivelse</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full border rounded px-2 py-1.5 mt-1" />
          </label>

          <div>
            <h4 className="text-sm font-medium mb-2 flex items-center gap-2"><Award size={14} className="text-amber-600" /> Diplomkrav</h4>
            <ul className="space-y-1 mb-2">
              {requirements.map((r) => (
                <li key={r.id} className="text-sm flex items-center gap-2">
                  <span className="text-gray-700">
                    {r.requirement_type === 'min_attendance' ? `Deltakelse ≥ ${(r.threshold as any)?.min_percent}%`
                      : r.requirement_type === 'min_practical_hours' ? `Praksis ≥ ${(r.threshold as any)?.hours} t`
                      : 'Obligatoriske oppgaver/quiz fullført'}
                  </span>
                  <button onClick={() => removeRequirement(r.id)} className="text-red-500 hover:text-red-700"><Trash2 size={13} /></button>
                </li>
              ))}
              {requirements.length === 0 && <li className="text-sm text-gray-400">Ingen krav satt.</li>}
            </ul>
            <div className="flex items-center gap-2">
              <select value={newReqType} onChange={(e) => setNewReqType(e.target.value)} className="border rounded px-2 py-1 text-sm">
                <option value="min_attendance">Minimum deltakelse</option>
                <option value="min_practical_hours">Minimum praktiske timer</option>
                <option value="required_activities">Obligatoriske oppgaver/quiz</option>
              </select>
              <button onClick={addRequirement} className="text-sm border px-2 py-1 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Plus size={13} /> Legg til krav</button>
            </div>
          </div>

          <button onClick={saveAll} disabled={saving} className="inline-flex items-center gap-1.5 text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700 disabled:opacity-50">
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Lagre
          </button>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Innhold (moduler, leksjoner, fagartikler, ressurser, oppgaver, quiz)
// ─────────────────────────────────────────────────────────────

function ContentPanel() {
  const supabase = createClient();
  const [courses, setCourses] = useState<BkCourse[]>([]);
  const [courseId, setCourseId] = useState<string>('');
  const [structure, setStructure] = useState<CourseStructure | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedLesson, setSelectedLesson] = useState<BkLesson | null>(null);

  const loadStructure = useCallback(async (id: string) => {
    if (!id) { setStructure(null); return; }
    setStructure(await getCourseStructure(supabase, id));
  }, []);

  useEffect(() => {
    (async () => {
      const cs = await listAllCourses(supabase);
      setCourses(cs);
      if (cs[0]) setCourseId(cs[0].id);
      setLoading(false);
    })();
  }, []);

  useEffect(() => { loadStructure(courseId); setSelectedLesson(null); }, [courseId, loadStructure]);

  const addModule = async () => {
    const title = window.prompt('Modultittel:');
    if (!title) return;
    const order = (structure?.modules.length || 0) + 1;
    await supabase.from('bk_modules').insert({ course_id: courseId, title, sort_order: order });
    await loadStructure(courseId);
  };

  const addLesson = async (moduleId: string, count: number) => {
    const title = window.prompt('Leksjonstittel:');
    if (!title) return;
    await supabase.from('bk_lessons').insert({ module_id: moduleId, title, sort_order: count + 1, lesson_type: 'teori' });
    await loadStructure(courseId);
  };

  const setLessonType = async (lesson: BkLesson, type: BkLessonType) => {
    await supabase.from('bk_lessons').update({ lesson_type: type }).eq('id', lesson.id);
    await loadStructure(courseId);
    if (selectedLesson?.id === lesson.id) setSelectedLesson({ ...lesson, lesson_type: type });
  };

  const deleteLesson = async (lessonId: string) => {
    if (!window.confirm('Slette leksjonen?')) return;
    await supabase.from('bk_lessons').delete().eq('id', lessonId);
    if (selectedLesson?.id === lessonId) setSelectedLesson(null);
    await loadStructure(courseId);
  };

  if (loading) return <div className="p-6 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-600">Kurs:</label>
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="border rounded px-2 py-1.5 text-sm">
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        {courseId && <button onClick={addModule} className="text-sm border px-2.5 py-1.5 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Plus size={14} /> Modul</button>}
      </div>

      {!structure ? (
        <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">Velg et kurs.</div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3">
            {structure.modules.map((m, mi) => (
              <div key={m.id} className="bg-white border rounded-lg">
                <div className="px-4 py-2.5 bg-gray-50 border-b flex items-center justify-between">
                  <span className="font-medium text-sm"><span className="text-gray-400 mr-2">Modul {mi + 1}</span>{m.title}</span>
                  <button onClick={() => addLesson(m.id, m.lessons.length)} className="text-xs border px-2 py-1 rounded hover:bg-white inline-flex items-center gap-1"><Plus size={12} /> Leksjon</button>
                </div>
                <ul className="divide-y">
                  {m.lessons.map((l) => (
                    <li key={l.id} className="px-4 py-2 flex items-center gap-2">
                      <button onClick={() => setSelectedLesson(l)} className={`flex-1 text-left text-sm ${selectedLesson?.id === l.id ? 'font-semibold text-amber-700' : ''}`}>
                        {l.title}
                      </button>
                      <select value={l.lesson_type} onChange={(e) => setLessonType(l, e.target.value as BkLessonType)} className="text-xs border rounded px-1.5 py-1">
                        <option value="teori">Teori</option>
                        <option value="praksis">Praksis</option>
                        <option value="digital">Digital</option>
                      </select>
                      <button onClick={() => deleteLesson(l.id)} className="text-red-500 hover:text-red-700"><Trash2 size={13} /></button>
                    </li>
                  ))}
                  {m.lessons.length === 0 && <li className="px-4 py-2 text-xs text-gray-400">Ingen leksjoner.</li>}
                </ul>
              </div>
            ))}
            {structure.modules.length === 0 && <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">Ingen moduler ennå.</div>}
          </div>

          <div>
            {selectedLesson ? (
              <LessonEditor lesson={selectedLesson} onChange={() => loadStructure(courseId)} />
            ) : (
              <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">Velg en leksjon for å redigere innhold.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function LessonEditor({ lesson, onChange }: { lesson: BkLesson; onChange: () => void }) {
  const supabase = createClient();
  const [kbQuery, setKbQuery] = useState('');
  const [kbResults, setKbResults] = useState<{ id: string; title: string | null; statement: string | null }[]>([]);
  const [linked, setLinked] = useState<{ entry_id: string }[]>([]);
  const [objectives, setObjectives] = useState<{ id: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const { data: links } = await supabase.from('bk_lesson_entries').select('entry_id').eq('lesson_id', lesson.id);
    setLinked((links || []) as { entry_id: string }[]);
    const { data: objs } = await supabase.from('bk_learning_objectives').select('id, text').eq('lesson_id', lesson.id).order('sort_order');
    setObjectives((objs || []) as { id: string; text: string }[]);
  }, [lesson.id]);

  useEffect(() => { reload(); }, [reload]);

  const searchKb = async () => {
    if (kbQuery.trim().length < 2) return;
    const { data } = await supabase
      .from('kb_entries')
      .select('id, title, statement')
      .eq('status', 'godkjent')
      .ilike('title', `%${kbQuery.trim()}%`)
      .limit(10);
    setKbResults((data || []) as any[]);
  };

  const linkEntry = async (entryId: string) => {
    setBusy(true); setMsg(null);
    try {
      const { error } = await supabase.from('bk_lesson_entries').insert({ lesson_id: lesson.id, entry_id: entryId, sort_order: linked.length });
      if (error) throw error;
      await reload();
      onChange();
    } catch (e: any) { setMsg(e?.message || 'Kunne ikke lenke (kun godkjente artikler kan lenkes)'); }
    setBusy(false);
  };

  const addObjective = async () => {
    const text = window.prompt('Læringsmål:');
    if (!text) return;
    await supabase.from('bk_learning_objectives').insert({ lesson_id: lesson.id, text, sort_order: objectives.length });
    await reload();
  };

  const addResource = async () => {
    const title = window.prompt('Ressurstittel:'); if (!title) return;
    const type = (window.prompt('Type (bilde/video/illustrasjon/forklaring):', 'forklaring') || 'forklaring') as BkResourceType;
    const url = window.prompt('URL (valgfritt):') || null;
    await supabase.from('bk_resources').insert({ lesson_id: lesson.id, resource_type: type, title, url, body: '' });
    onChange();
  };

  return (
    <div className="bg-white border rounded-lg p-5 space-y-5">
      <h3 className="font-semibold">{lesson.title}</h3>
      {msg && <p className="text-sm text-red-600">{msg}</p>}

      <section>
        <h4 className="text-sm font-medium mb-2 flex items-center gap-2"><Link2 size={14} className="text-amber-600" /> Fagartikler (Knowledge Core)</h4>
        <div className="flex gap-2 mb-2">
          <input value={kbQuery} onChange={(e) => setKbQuery(e.target.value)} placeholder="Søk i godkjente artikler" className="flex-1 border rounded px-2 py-1.5 text-sm" />
          <button onClick={searchKb} className="text-sm border px-2.5 py-1.5 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Search size={13} /> Søk</button>
        </div>
        {kbResults.length > 0 && (
          <ul className="border rounded divide-y mb-2">
            {kbResults.map((e) => (
              <li key={e.id} className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-sm">{e.title || e.statement}</span>
                <button onClick={() => linkEntry(e.id)} disabled={busy} className="text-xs bg-amber-600 text-white px-2 py-1 rounded hover:bg-amber-700 disabled:opacity-50">Lenk</button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-500">{linked.length} artikkel(er) lenket.</p>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium">Læringsmål</h4>
          <button onClick={addObjective} className="text-xs border px-2 py-1 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Plus size={12} /> Mål</button>
        </div>
        <ul className="space-y-1">
          {objectives.map((o) => <li key={o.id} className="text-sm text-gray-700">• {o.text}</li>)}
          {objectives.length === 0 && <li className="text-sm text-gray-400">Ingen læringsmål.</li>}
        </ul>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium">Ressurser</h4>
          <button onClick={addResource} className="text-xs border px-2 py-1 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Plus size={12} /> Ressurs</button>
        </div>
      </section>

      <AssignmentQuizEditor lessonId={lesson.id} onChange={onChange} />
    </div>
  );
}

function AssignmentQuizEditor({ lessonId, onChange }: { lessonId: string; onChange: () => void }) {
  const supabase = createClient();
  const [assignments, setAssignments] = useState<{ id: string; title: string; assignment_type: string }[]>([]);
  const [quizzes, setQuizzes] = useState<{ id: string; title: string; passing_score: number }[]>([]);

  const reload = useCallback(async () => {
    const { data: a } = await supabase.from('bk_assignments').select('id, title, assignment_type').eq('lesson_id', lessonId).order('sort_order');
    setAssignments((a || []) as any[]);
    const { data: q } = await supabase.from('bk_quizzes').select('id, title, passing_score').eq('lesson_id', lessonId).order('sort_order');
    setQuizzes((q || []) as any[]);
  }, [lessonId]);

  useEffect(() => { reload(); }, [reload]);

  const addAssignment = async () => {
    const title = window.prompt('Oppgavetittel:'); if (!title) return;
    const type = (window.prompt('Type (teori/praksis/digital):', 'teori') || 'teori') as BkAssignmentType;
    const { data, error } = await supabase
      .from('bk_assignments')
      .insert({ lesson_id: lessonId, title, assignment_type: type, is_required: true, sort_order: assignments.length })
      .select('id')
      .maybeSingle();
    if (!error && type === 'praksis' && data?.id) {
      const action = (window.prompt(
        'Praktisk handling (opprett_bigaard/inspeksjon/varroa/dronning/yngle/styrke/helse/avlegger):',
        'inspeksjon'
      ) || 'inspeksjon') as BkPracticalActionType;
      await supabase.from('bk_practical_tasks').insert({ assignment_id: data.id, action_type: action });
    }
    await reload();
    onChange();
  };

  const addQuiz = async () => {
    const title = window.prompt('Quiztittel:'); if (!title) return;
    const pass = Number(window.prompt('Beståttgrense (%):', '80') || '80');
    const { data, error } = await supabase
      .from('bk_quizzes')
      .insert({ lesson_id: lessonId, title, passing_score: pass, is_required: true, sort_order: quizzes.length })
      .select('id')
      .maybeSingle();
    if (!error && data?.id) {
      const n = Number(window.prompt('Antall spørsmål:', '3') || '3');
      for (let i = 0; i < n; i++) {
        const qt = window.prompt(`Spørsmål ${i + 1}:`); if (!qt) break;
        const optionsRaw = window.prompt('Svaralternativer (kommaseparert, tom = fritekst):') || '';
        const options = optionsRaw ? optionsRaw.split(',').map((s) => s.trim()).filter(Boolean) : null;
        const correct = window.prompt('Riktig svar:') || null;
        await supabase.from('bk_quiz_questions').insert({
          quiz_id: data.id,
          question_text: qt,
          question_type: options ? 'flervalg' : 'tekst',
          options,
          correct_answer: correct,
          sort_order: i,
        });
      }
    }
    await reload();
    onChange();
  };

  return (
    <section className="space-y-4 border-t pt-4">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium flex items-center gap-2"><ClipboardCheck size={14} className="text-amber-600" /> Oppgaver</h4>
          <button onClick={addAssignment} className="text-xs border px-2 py-1 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Plus size={12} /> Oppgave</button>
        </div>
        <ul className="space-y-1">
          {assignments.map((a) => (
            <li key={a.id} className="text-sm text-gray-700 flex items-center justify-between">
              <span>{a.title}</span>
              <span className="text-xs text-gray-400">{a.assignment_type}</span>
            </li>
          ))}
          {assignments.length === 0 && <li className="text-sm text-gray-400">Ingen oppgaver.</li>}
        </ul>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-sm font-medium flex items-center gap-2"><GraduationCap size={14} className="text-amber-600" /> Quiz</h4>
          <button onClick={addQuiz} className="text-xs border px-2 py-1 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Plus size={12} /> Quiz</button>
        </div>
        <ul className="space-y-1">
          {quizzes.map((q) => (
            <li key={q.id} className="text-sm text-gray-700 flex items-center justify-between">
              <span>{q.title}</span>
              <span className="text-xs text-gray-400">bestått ≥ {q.passing_score}%</span>
            </li>
          ))}
          {quizzes.length === 0 && <li className="text-sm text-gray-400">Ingen quiz.</li>}
        </ul>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────
// Elever
// ─────────────────────────────────────────────────────────────

type EnrollmentRow = {
  id: string;
  user_id: string;
  status: string;
  access_type: string;
  student_name: string;
};

function StudentsPanel() {
  const [courses, setCourses] = useState<BkCourse[]>([]);
  const [courseId, setCourseId] = useState('');
  const [rows, setRows] = useState<EnrollmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<{ id: string; full_name: string }[]>([]);
  const [accessType, setAccessType] = useState('admin_grant');
  const [place, setPlace] = useState('');
  const [signedBy, setSignedBy] = useState('');

  const loadEnrollments = useCallback(async (id: string) => {
    if (!id) { setRows([]); return; }
    const json = await adminApi('list-enrollments', { courseId: id });
    setRows(json.enrollments || []);
  }, []);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const cs = await listAllCourses(supabase);
      setCourses(cs);
      if (cs[0]) setCourseId(cs[0].id);
      setLoading(false);
    })();
  }, []);

  useEffect(() => { loadEnrollments(courseId).catch((e) => setError(e.message)); }, [courseId, loadEnrollments]);

  const doSearch = async () => {
    setError(null);
    try {
      const json = await adminApi('search-users', { q: search });
      setResults(json.users || []);
    } catch (e: any) { setError(e.message); }
  };

  const enroll = async (userId: string) => {
    setError(null);
    try {
      await adminApi('enroll', { courseId, userId, accessType });
      setResults([]); setSearch('');
      await loadEnrollments(courseId);
    } catch (e: any) { setError(e.message); }
  };

  const setStatus = async (enrollmentId: string, status: string) => {
    setError(null);
    try {
      await adminApi('set-enrollment-status', { enrollmentId, status });
      await loadEnrollments(courseId);
    } catch (e: any) { setError(e.message); }
  };

  const issueDiploma = async (enrollmentId: string) => {
    setError(null);
    try {
      await adminApi('issue-diploma', { enrollmentId, place, signedBy });
      await loadEnrollments(courseId);
    } catch (e: any) { setError(e.message || 'Diplomkrav ikke oppfylt'); }
  };

  if (loading) return <div className="p-6 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-600">Kurs:</label>
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="border rounded px-2 py-1.5 text-sm">
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="bg-white border rounded-lg p-4">
        <h3 className="text-sm font-medium mb-2">Meld på elev (gratis tilgang under pilot)</h3>
        <div className="flex flex-wrap items-center gap-2">
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Søk på navn" className="border rounded px-2 py-1.5 text-sm" />
          <button onClick={doSearch} className="text-sm border px-2.5 py-1.5 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Search size={13} /> Søk</button>
          <select value={accessType} onChange={(e) => setAccessType(e.target.value)} className="border rounded px-2 py-1.5 text-sm">
            <option value="admin_grant">Gitt av kursansvarlig</option>
            <option value="pilot">Pilot</option>
            <option value="paid">Betalt</option>
          </select>
        </div>
        {results.length > 0 && (
          <ul className="border rounded divide-y mt-2">
            {results.map((u) => (
              <li key={u.id} className="px-3 py-2 flex items-center justify-between gap-2">
                <span className="text-sm">{u.full_name || u.id}</span>
                <button onClick={() => enroll(u.id)} className="text-xs bg-amber-600 text-white px-2 py-1 rounded hover:bg-amber-700">Meld på</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="bg-white border rounded-lg p-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <label className="text-sm text-gray-600">Sted på diplom:</label>
          <input value={place} onChange={(e) => setPlace(e.target.value)} className="border rounded px-2 py-1.5 text-sm" placeholder="f.eks. Oslo" />
          <label className="text-sm text-gray-600">Signert av:</label>
          <input value={signedBy} onChange={(e) => setSignedBy(e.target.value)} className="border rounded px-2 py-1.5 text-sm" placeholder="Navn" />
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500 border-b">
              <th className="py-1.5 pr-3 font-medium">Elev</th>
              <th className="py-1.5 pr-3 font-medium">Tilgang</th>
              <th className="py-1.5 pr-3 font-medium">Status</th>
              <th className="py-1.5 font-medium text-right">Handlinger</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0">
                <td className="py-2 pr-3">{r.student_name}</td>
                <td className="py-2 pr-3 text-gray-500">{accessTypeLabel(r.access_type)}</td>
                <td className="py-2 pr-3">
                  <select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)} className="text-xs border rounded px-1.5 py-1">
                    <option value="active">Pågår</option>
                    <option value="completed">Fullført</option>
                    <option value="withdrawn">Trukket</option>
                  </select>
                </td>
                <td className="py-2 text-right">
                  <button onClick={() => issueDiploma(r.id)} className="text-xs border px-2 py-1 rounded hover:bg-gray-50 inline-flex items-center gap-1"><Award size={12} /> Utsted diplom</button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={4} className="py-3 text-gray-400">Ingen påmeldte.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────
// Oppgaver (godkjenning)
// ─────────────────────────────────────────────────────────────

type SubmissionRow = {
  id: string;
  enrollment_id: string;
  assignment_id: string;
  submission_text: string | null;
  status: string;
  feedback: string | null;
  submitted_at: string;
  assignment_title: string;
  student_name: string;
};

function AssignmentsPanel() {
  const [courses, setCourses] = useState<BkCourse[]>([]);
  const [courseId, setCourseId] = useState('');
  const [rows, setRows] = useState<SubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  const loadSubmissions = useCallback(async (id: string) => {
    if (!id) { setRows([]); return; }
    const json = await adminApi('list-submissions', { courseId: id });
    setRows(json.submissions || []);
  }, []);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const cs = await listAllCourses(supabase);
      setCourses(cs);
      if (cs[0]) setCourseId(cs[0].id);
      setLoading(false);
    })();
  }, []);

  useEffect(() => { loadSubmissions(courseId).catch((e) => setError(e.message)); }, [courseId, loadSubmissions]);

  const review = async (submissionId: string, status: 'approved' | 'rejected') => {
    setError(null);
    try {
      await adminApi('review', { submissionId, status, feedback: feedback[submissionId] || null });
      await loadSubmissions(courseId);
    } catch (e: any) { setError(e.message); }
  };

  if (loading) return <div className="p-6 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;

  const pending = rows.filter((r) => r.status === 'pending');
  const done = rows.filter((r) => r.status !== 'pending');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-600">Kurs:</label>
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="border rounded px-2 py-1.5 text-sm">
          {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <section>
        <h3 className="font-semibold mb-2">Til behandling ({pending.length})</h3>
        <div className="space-y-3">
          {pending.map((s) => (
            <div key={s.id} className="bg-white border rounded-lg p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-sm">{s.assignment_title}</p>
                  <p className="text-xs text-gray-500">{s.student_name} · {new Date(s.submitted_at).toLocaleDateString('nb-NO')}</p>
                </div>
              </div>
              {s.submission_text && <p className="text-sm text-gray-700 mt-2 bg-gray-50 border rounded p-2 whitespace-pre-wrap">{s.submission_text}</p>}
              <input
                value={feedback[s.id] || ''}
                onChange={(e) => setFeedback((p) => ({ ...p, [s.id]: e.target.value }))}
                placeholder="Tilbakemelding (valgfritt)"
                className="w-full border rounded px-2 py-1.5 text-sm mt-2"
              />
              <div className="flex items-center gap-2 mt-2">
                <button onClick={() => review(s.id, 'approved')} className="text-sm bg-green-600 text-white px-3 py-1.5 rounded hover:bg-green-700 inline-flex items-center gap-1"><CheckCircle2 size={14} /> Godkjenn</button>
                <button onClick={() => review(s.id, 'rejected')} className="text-sm bg-red-600 text-white px-3 py-1.5 rounded hover:bg-red-700 inline-flex items-center gap-1"><XCircle size={14} /> Avslå</button>
              </div>
            </div>
          ))}
          {pending.length === 0 && <div className="bg-white border rounded-lg p-6 text-sm text-gray-500">Ingen oppgaver til behandling.</div>}
        </div>
      </section>

      {done.length > 0 && (
        <section>
          <h3 className="font-semibold mb-2">Behandlet ({done.length})</h3>
          <ul className="bg-white border rounded-lg divide-y">
            {done.map((s) => (
              <li key={s.id} className="px-4 py-2.5 flex items-center justify-between text-sm">
                <span>{s.assignment_title} — {s.student_name}</span>
                <span className={`text-xs px-2 py-0.5 rounded ${s.status === 'approved' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {s.status === 'approved' ? 'Godkjent' : 'Avslått'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
