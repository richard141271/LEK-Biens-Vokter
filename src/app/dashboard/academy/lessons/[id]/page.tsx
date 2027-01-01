'use client';

import { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { marked } from 'marked';
import {
  getLessonDetail,
  getEnrollmentForCourse,
  getLessonProgress,
  getLessonEntries,
  getLessonResources,
  getLessonAssignments,
  getPracticalTasksForAssignments,
  getLessonQuizzes,
  getQuizQuestions,
  getSubmissions,
  getQuizAttempts,
  setLessonStatus,
  logLessonActivity,
  refreshModuleProgress,
  submitAssignment,
  saveQuizAttempt,
  validatePracticalTask,
  lessonTypeLabel,
  lessonTypeColor,
  practicalActionLabel,
  type LessonDetail,
  type BkEnrollment,
  type BkLessonProgress,
  type BkResource,
  type BkAssignment,
  type BkPracticalTask,
  type BkQuiz,
  type BkQuizQuestion,
  type BkSubmission,
  type BkQuizAttempt,
  type PracticalValidation,
} from '@/lib/academy';
import {
  ArrowLeft, ArrowRight, Loader2, CheckCircle2, Circle, Clock,
  GraduationCap, BookText, ListChecks, HelpCircle, ClipboardList,
  Lock, Send, PlayCircle, Target, Image as ImageIcon, Video, Info, Sparkles,
} from 'lucide-react';

marked.setOptions({ breaks: true, gfm: true });

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const supabase = createClient();

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LessonDetail | null>(null);
  const [enrollment, setEnrollment] = useState<BkEnrollment | null>(null);
  const [progress, setProgress] = useState<Record<string, BkLessonProgress>>({});
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof getLessonEntries>>>([]);
  const [resources, setResources] = useState<BkResource[]>([]);
  const [assignments, setAssignments] = useState<BkAssignment[]>([]);
  const [practicalByAssignment, setPracticalByAssignment] = useState<Record<string, BkPracticalTask[]>>({});
  const [submissions, setSubmissions] = useState<Record<string, BkSubmission>>({});
  const [quizzes, setQuizzes] = useState<BkQuiz[]>([]);
  const [questionsByQuiz, setQuestionsByQuiz] = useState<Record<string, BkQuizQuestion[]>>({});
  const [attemptsByQuiz, setAttemptsByQuiz] = useState<Record<string, BkQuizAttempt[]>>({});
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setUserId(user?.id ?? null);

    const d = await getLessonDetail(supabase, id);
    setDetail(d);
    if (!d) { setLoading(false); return; }

    let enr: BkEnrollment | null = null;
    if (user) {
      enr = await getEnrollmentForCourse(supabase, user.id, d.course.id);
      setEnrollment(enr);
    }

    if (enr) {
      const prog = await getLessonProgress(supabase, enr.id);
      setProgress(prog);
      if (!prog[id]) {
        setLessonStatus(supabase, enr.id, id, 'in_progress').catch(() => {});
      }
      setSubmissions(await getSubmissions(supabase, enr.id));
      setAttemptsByQuiz(await getQuizAttempts(supabase, enr.id));
    }

    // Innhold (RLS gir tomt hvis eleven ikke har aktiv påmelding)
    const [ent, res, asg] = await Promise.all([
      getLessonEntries(supabase, id),
      getLessonResources(supabase, id),
      getLessonAssignments(supabase, id),
    ]);
    setEntries(ent);
    setResources(res);
    setAssignments(asg);

    const practical = await getPracticalTasksForAssignments(supabase, asg.map((a) => a.id));
    const byA: Record<string, BkPracticalTask[]> = {};
    for (const p of practical) {
      if (!byA[p.assignment_id]) byA[p.assignment_id] = [];
      byA[p.assignment_id].push(p);
    }
    setPracticalByAssignment(byA);

    const qs = await getLessonQuizzes(supabase, id);
    setQuizzes(qs);
    const questions = await getQuizQuestions(supabase, qs.map((q) => q.id));
    const qByQuiz: Record<string, BkQuizQuestion[]> = {};
    for (const q of questions) {
      if (!qByQuiz[q.quiz_id]) qByQuiz[q.quiz_id] = [];
      qByQuiz[q.quiz_id].push(q);
    }
    setQuestionsByQuiz(qByQuiz);

    setLoading(false);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const isCompleted = progress[id]?.status === 'completed';

  const handleToggleComplete = async () => {
    if (!enrollment || !detail) return;
    setMarking(true);
    setError(null);
    try {
      if (isCompleted) {
        await setLessonStatus(supabase, enrollment.id, id, 'in_progress');
      } else {
        await setLessonStatus(supabase, enrollment.id, id, 'completed');
        const hours = Number(detail.lesson.hours || 0);
        const actType = detail.lesson.lesson_type === 'praksis' ? 'praksis' : 'teori';
        await logLessonActivity(supabase, enrollment.id, actType, hours, `Leksjon: ${detail.lesson.title}`);
        await refreshModuleProgress(supabase, enrollment.id, detail.lesson.module_id);
      }
      setProgress(await getLessonProgress(supabase, enrollment.id));
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke oppdatere progresjon');
    }
    setMarking(false);
  };

  const onQuizSaved = async (quizId: string) => {
    if (!enrollment) return;
    setAttemptsByQuiz(await getQuizAttempts(supabase, enrollment.id));
  };

  const onSubmissionSaved = async () => {
    if (!enrollment) return;
    setSubmissions(await getSubmissions(supabase, enrollment.id));
  };

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin text-amber-600" /></div>;
  }
  if (!detail) {
    return <div className="p-8 text-center text-gray-500">Fant ikke leksjonen.</div>;
  }

  const { lesson, module: mod, course, objectives } = detail;
  const hasContent = entries.length > 0 || resources.length > 0 || assignments.length > 0 || quizzes.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Link href={`/dashboard/academy/courses/${course.slug}`} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900">
          <ArrowLeft size={16} /> {course.title}
        </Link>
        <span className="text-xs text-gray-400">{mod.title}</span>
      </div>

      <header className="bg-white border rounded-lg p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold">{lesson.title}</h2>
            <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-500">
              <span className={`px-2 py-0.5 rounded ${lessonTypeColor(lesson.lesson_type)}`}>{lessonTypeLabel(lesson.lesson_type)}</span>
              {lesson.hours ? <span className="inline-flex items-center gap-1"><Clock size={13} /> {lesson.hours} t</span> : null}
              {isCompleted ? (
                <span className="inline-flex items-center gap-1 text-green-700"><CheckCircle2 size={14} /> Fullført</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-gray-400"><Circle size={14} /> Ikke fullført</span>
              )}
            </div>
          </div>
          {enrollment && (
            <button
              onClick={handleToggleComplete}
              disabled={marking}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded text-sm font-medium ${
                isCompleted
                  ? 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  : 'bg-green-600 text-white hover:bg-green-700'
              } disabled:opacity-50`}
            >
              {marking ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
              {isCompleted ? 'Angre fullført' : 'Merk fullført'}
            </button>
          )}
        </div>
        {lesson.description && <p className="text-sm text-gray-600 mt-3">{lesson.description}</p>}
        {error && <p className="text-sm text-red-600 mt-3">{error}</p>}
      </header>

      {!enrollment && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-lg p-4 text-sm flex items-center gap-2">
          <Lock size={16} /> Du er ikke meldt på kurset. Innhold og oppgaver vises når du har aktiv påmelding.
        </div>
      )}

      {objectives.length > 0 && (
        <section className="bg-white border rounded-lg p-5">
          <h3 className="font-semibold mb-3 flex items-center gap-2"><Target size={16} className="text-amber-600" /> Læringsmål</h3>
          <ul className="space-y-1.5">
            {objectives.map((o) => (
              <li key={o.id} className="text-sm text-gray-700 flex gap-2">
                <span className="text-amber-500">•</span> {o.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {enrollment && !hasContent && (
        <div className="bg-white border rounded-lg p-6 text-sm text-gray-500 flex items-center gap-2">
          <Info size={16} /> Innholdet i denne leksjonen er ikke lagt ut ennå.
        </div>
      )}

      {entries.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-semibold flex items-center gap-2"><BookText size={16} className="text-amber-600" /> Fagartikler</h3>
          {entries.map((e) => (
            <article key={e.entry_id} className="bg-white border rounded-lg p-5">
              <h4 className="font-semibold text-lg">{e.title || e.statement || 'Fagartikkel'}</h4>
              {e.statement && e.title ? <p className="text-sm text-gray-500 mt-1">{e.statement}</p> : null}
              {e.body ? (
                <div
                  className="prose prose-sm max-w-none mt-3 text-gray-800"
                  dangerouslySetInnerHTML={{ __html: marked.parse(e.body) as string }}
                />
              ) : null}
            </article>
          ))}
        </section>
      )}

      {resources.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-semibold flex items-center gap-2"><Sparkles size={16} className="text-amber-600" /> Ressurser</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {resources.map((r) => (
              <div key={r.id} className="bg-white border rounded-lg p-4">
                <div className="flex items-center gap-2 mb-1">
                  {r.resource_type === 'video' ? <Video size={15} className="text-blue-600" />
                    : r.resource_type === 'bilde' || r.resource_type === 'illustrasjon' ? <ImageIcon size={15} className="text-green-600" />
                    : <Info size={15} className="text-amber-600" />}
                  <span className="font-medium text-sm">{r.title || r.resource_type}</span>
                </div>
                {r.body ? <p className="text-sm text-gray-600">{r.body}</p> : null}
                {r.url ? (
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="text-sm text-amber-700 hover:underline">
                    Åpne ressurs →
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      )}

      {quizzes.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-semibold flex items-center gap-2"><HelpCircle size={16} className="text-amber-600" /> Quiz</h3>
          {quizzes.map((q) => (
            <QuizCard
              key={q.id}
              quiz={q}
              questions={questionsByQuiz[q.id] || []}
              attempts={attemptsByQuiz[q.id] || []}
              enrollmentId={enrollment?.id || null}
              onSaved={() => onQuizSaved(q.id)}
            />
          ))}
        </section>
      )}

      {assignments.length > 0 && (
        <section className="space-y-4">
          <h3 className="font-semibold flex items-center gap-2"><ClipboardList size={16} className="text-amber-600" /> Oppgaver</h3>
          {assignments.map((a) => (
            <AssignmentCard
              key={a.id}
              assignment={a}
              userId={userId}
              enrollmentId={enrollment?.id || null}
              submission={submissions[a.id] || null}
              practicalTasks={practicalByAssignment[a.id] || []}
              onSaved={onSubmissionSaved}
            />
          ))}
        </section>
      )}

      <nav className="flex items-center justify-between pt-2">
        {detail.prevLessonId ? (
          <Link href={`/dashboard/academy/lessons/${detail.prevLessonId}`} className="inline-flex items-center gap-1 text-sm text-gray-600 hover:text-gray-900">
            <ArrowLeft size={16} /> Forrige
          </Link>
        ) : <span />}
        {detail.nextLessonId ? (
          <Link href={`/dashboard/academy/lessons/${detail.nextLessonId}`} className="inline-flex items-center gap-1 text-sm bg-amber-600 text-white px-3 py-1.5 rounded hover:bg-amber-700">
            Neste leksjon <ArrowRight size={16} />
          </Link>
        ) : <span />}
      </nav>
    </div>
  );
}

function QuizCard({
  quiz, questions, attempts, enrollmentId, onSaved,
}: {
  quiz: BkQuiz;
  questions: BkQuizQuestion[];
  attempts: BkQuizAttempt[];
  enrollmentId: string | null;
  onSaved: () => void;
}) {
  const supabase = createClient();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ score: number; passed: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const bestAttempt = useMemo(
    () => attempts.reduce<BkQuizAttempt | null>((best, a) => (!best || a.score > best.score ? a : best), null),
    [attempts]
  );
  const passed = attempts.some((a) => a.passed);

  const grade = (): number => {
    let correct = 0;
    for (const q of questions) {
      const given = (answers[q.id] || '').trim().toLowerCase();
      const expected = (q.correct_answer || '').trim().toLowerCase();
      if (!expected) { correct += 1; continue; } // åpne spørsmål telles som riktige
      if (given && given === expected) correct += 1;
    }
    return questions.length ? Math.round((correct / questions.length) * 100) : 0;
  };

  const handleSubmit = async () => {
    if (!enrollmentId) return;
    setSubmitting(true);
    setError(null);
    const score = grade();
    const didPass = score >= quiz.passing_score;
    try {
      await saveQuizAttempt(supabase, enrollmentId, quiz.id, score, didPass, answers);
      setResult({ score, passed: didPass });
      setAnswers({});
      onSaved();
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke lagre forsøk');
    }
    setSubmitting(false);
  };

  return (
    <div className="bg-white border rounded-lg p-5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h4 className="font-semibold">{quiz.title}</h4>
        <div className="flex items-center gap-2 text-xs">
          {quiz.is_required && <span className="px-2 py-0.5 rounded bg-red-100 text-red-700">Obligatorisk</span>}
          {passed && <span className="px-2 py-0.5 rounded bg-green-100 text-green-700 inline-flex items-center gap-1"><CheckCircle2 size={12} /> Bestått</span>}
        </div>
      </div>
      <p className="text-xs text-gray-500 mb-3">Beståttgrense {quiz.passing_score}% · {questions.length} spørsmål</p>

      {!enrollmentId ? (
        <p className="text-sm text-gray-500 flex items-center gap-2"><Lock size={14} /> Quizen er tilgjengelig når du er påmeldt.</p>
      ) : (
        <>
          <div className="space-y-4">
            {questions.map((q, qi) => (
              <div key={q.id}>
                <p className="text-sm font-medium mb-2">{qi + 1}. {q.question_text}</p>
                {q.question_type === 'flervalg' && Array.isArray(q.options) ? (
                  <div className="space-y-1.5">
                    {q.options.map((opt) => (
                      <label key={opt} className="flex items-center gap-2 text-sm cursor-pointer">
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          value={opt}
                          checked={answers[q.id] === opt}
                          onChange={() => setAnswers((p) => ({ ...p, [q.id]: opt }))}
                        />
                        {opt}
                      </label>
                    ))}
                  </div>
                ) : (
                  <input
                    type="text"
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((p) => ({ ...p, [q.id]: e.target.value }))}
                    placeholder="Ditt svar"
                    className="w-full border rounded px-3 py-2 text-sm"
                  />
                )}
              </div>
            ))}
          </div>

          {result && (
            <p className={`text-sm mt-3 ${result.passed ? 'text-green-700' : 'text-red-600'}`}>
              {result.passed ? 'Bestått' : 'Ikke bestått'} — {result.score}%
            </p>
          )}
          {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

          <div className="flex items-center gap-3 mt-4">
            <button
              onClick={handleSubmit}
              disabled={submitting || questions.length === 0}
              className="inline-flex items-center gap-1.5 bg-amber-600 text-white px-3 py-2 rounded text-sm hover:bg-amber-700 disabled:opacity-50"
            >
              {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Send inn
            </button>
            {bestAttempt && (
              <span className="text-xs text-gray-500">
                {attempts.length} forsøk · beste: {bestAttempt.score}%
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AssignmentCard({
  assignment, userId, enrollmentId, submission, practicalTasks, onSaved,
}: {
  assignment: BkAssignment;
  userId: string | null;
  enrollmentId: string | null;
  submission: BkSubmission | null;
  practicalTasks: BkPracticalTask[];
  onSaved: () => void;
}) {
  const supabase = createClient();
  const [text, setText] = useState(submission?.submission_text || '');
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const [validations, setValidations] = useState<PracticalValidation[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isPractical = assignment.assignment_type === 'praksis' && practicalTasks.length > 0;

  const handleSubmit = async () => {
    if (!enrollmentId) return;
    setSubmitting(true);
    setError(null);
    try {
      await submitAssignment(supabase, enrollmentId, assignment.id, text, 'pending');
      onSaved();
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke levere oppgaven');
    }
    setSubmitting(false);
  };

  const handleValidate = async () => {
    if (!enrollmentId || !userId) return;
    setChecking(true);
    setError(null);
    try {
      const results: PracticalValidation[] = [];
      for (const t of practicalTasks) {
        results.push(await validatePracticalTask(supabase, userId, t.action_type));
      }
      setValidations(results);
      const allMet = results.every((r) => r.met);
      if (allMet) {
        await submitAssignment(supabase, enrollmentId, assignment.id, text || 'Automatisk validert via appen.', 'approved');
        onSaved();
      }
    } catch (e: any) {
      setError(e?.message || 'Kunne ikke validere');
    }
    setChecking(false);
  };

  return (
    <div className="bg-white border rounded-lg p-5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h4 className="font-semibold">{assignment.title}</h4>
        <div className="flex items-center gap-2 text-xs">
          {assignment.is_required && <span className="px-2 py-0.5 rounded bg-red-100 text-red-700">Obligatorisk</span>}
          {submission && (
            <span className={`px-2 py-0.5 rounded ${
              submission.status === 'approved' ? 'bg-green-100 text-green-700'
                : submission.status === 'rejected' ? 'bg-red-100 text-red-700'
                : 'bg-amber-100 text-amber-700'
            }`}>
              {submission.status === 'approved' ? 'Godkjent' : submission.status === 'rejected' ? 'Avslått' : 'Til behandling'}
            </span>
          )}
        </div>
      </div>
      {assignment.description && <p className="text-sm text-gray-600 mb-3">{assignment.description}</p>}

      {practicalTasks.length > 0 && (
        <ul className="mb-3 space-y-1">
          {practicalTasks.map((t) => (
            <li key={t.id} className="text-sm text-gray-700 flex items-start gap-2">
              <ListChecks size={14} className="text-amber-600 mt-0.5 shrink-0" />
              <span>{practicalActionLabel(t.action_type)}{t.description ? ` — ${t.description}` : ''}</span>
            </li>
          ))}
        </ul>
      )}

      {!enrollmentId ? (
        <p className="text-sm text-gray-500 flex items-center gap-2"><Lock size={14} /> Oppgaven er tilgjengelig når du er påmeldt.</p>
      ) : (
        <>
          {!isPractical && (
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              placeholder="Skriv inn din besvarelse"
              className="w-full border rounded px-3 py-2 text-sm"
            />
          )}

          {submission?.feedback && (
            <p className="text-sm mt-3 bg-gray-50 border rounded p-3">
              <span className="font-medium">Tilbakemelding:</span> {submission.feedback}
            </p>
          )}

          {validations && (
            <ul className="mt-3 space-y-1">
              {validations.map((v, i) => (
                <li key={i} className={`text-sm flex items-center gap-2 ${v.met ? 'text-green-700' : 'text-gray-500'}`}>
                  {v.met ? <CheckCircle2 size={14} /> : <Circle size={14} />}
                  {v.label}: {v.detail}
                </li>
              ))}
            </ul>
          )}
          {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

          <div className="flex items-center gap-3 mt-4">
            {isPractical ? (
              <button
                onClick={handleValidate}
                disabled={checking}
                className="inline-flex items-center gap-1.5 bg-amber-600 text-white px-3 py-2 rounded text-sm hover:bg-amber-700 disabled:opacity-50"
              >
                {checking ? <Loader2 size={15} className="animate-spin" /> : <PlayCircle size={15} />} Sjekk og fullfør
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={submitting || !text.trim()}
                className="inline-flex items-center gap-1.5 bg-amber-600 text-white px-3 py-2 rounded text-sm hover:bg-amber-700 disabled:opacity-50"
              >
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Lever
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
