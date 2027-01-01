// LEK-Bieakademiet™ — delt datalag (typer + lese/skrive-hjelpere).
// Én kilde for kursstruktur, påmelding, progresjon, quiz, oppgaver og diplom
// slik at alle akademi-sidene regner likt.

type DbClient = {
  from: (table: string) => any;
  rpc: (fn: string, args?: Record<string, unknown>) => any;
};

export type BkCourse = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  version: number;
  total_hours: number | null;
  practical_hours_min: number | null;
  price_nok: number | null;
  status: 'draft' | 'published' | 'archived';
  published_at: string | null;
};

export type BkModule = {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  hours: number | null;
};

export type BkLessonType = 'teori' | 'praksis' | 'digital';

export type BkLesson = {
  id: string;
  module_id: string;
  title: string;
  description: string | null;
  sort_order: number;
  hours: number | null;
  lesson_type: BkLessonType;
};

export type BkEnrollment = {
  id: string;
  course_id: string;
  user_id: string;
  instructor_id: string | null;
  status: 'active' | 'completed' | 'withdrawn';
  access_type: 'paid' | 'admin_grant' | 'pilot';
  enrolled_at: string;
  completed_at: string | null;
};

export type BkLessonProgressStatus = 'not_started' | 'in_progress' | 'completed';

export type BkLessonProgress = {
  id: string;
  enrollment_id: string;
  lesson_id: string;
  status: BkLessonProgressStatus;
  started_at: string | null;
  completed_at: string | null;
};

export type BkResourceType = 'bilde' | 'video' | 'illustrasjon' | 'forklaring';

export type BkResource = {
  id: string;
  lesson_id: string;
  resource_type: BkResourceType;
  url: string | null;
  body: string | null;
  title: string | null;
  sort_order: number;
};

export type BkAssignmentType = 'teori' | 'praksis' | 'digital';

export type BkAssignment = {
  id: string;
  lesson_id: string;
  title: string;
  description: string | null;
  assignment_type: BkAssignmentType;
  is_required: boolean;
  sort_order: number;
};

export type BkPracticalActionType =
  | 'opprett_bigaard' | 'inspeksjon' | 'varroa' | 'dronning'
  | 'yngle' | 'styrke' | 'helse' | 'avlegger';

export type BkPracticalTask = {
  id: string;
  assignment_id: string;
  action_type: BkPracticalActionType;
  description: string | null;
  validation_config: Record<string, unknown> | null;
  sort_order: number;
};

export type BkQuiz = {
  id: string;
  lesson_id: string;
  title: string;
  passing_score: number;
  is_required: boolean;
  sort_order: number;
};

export type BkQuizQuestion = {
  id: string;
  quiz_id: string;
  question_text: string;
  question_type: 'flervalg' | 'tekst';
  options: string[] | null;
  correct_answer: string | null;
  sort_order: number;
};

export type BkSubmission = {
  id: string;
  enrollment_id: string;
  assignment_id: string;
  submission_text: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewed_by: string | null;
  reviewed_at: string | null;
  feedback: string | null;
  submitted_at: string;
};

export type BkQuizAttempt = {
  id: string;
  enrollment_id: string;
  quiz_id: string;
  score: number;
  passed: boolean;
  answers: Record<string, string> | null;
  attempted_at: string;
};

export type BkCourseFarm = {
  id: string;
  course_id: string;
  user_id: string;
  template_id: string | null;
  demo_session_id: string | null;
  status: 'active' | 'reset' | 'converted';
  created_at: string;
  updated_at: string;
};

export type BkDiploma = {
  id: string;
  enrollment_id: string;
  diploma_number: string;
  holder_name: string | null;
  course_title: string | null;
  course_version: number | null;
  scope_hours: number | null;
  practical_hours: number | null;
  issued_place: string | null;
  signed_by: string | null;
  issued_at: string;
  issued_by: string | null;
  pdf_url: string | null;
  verified_at: string | null;
};

export type BkDiplomaRequirementType =
  | 'min_attendance' | 'required_activities' | 'min_practical_hours';

export type BkDiplomaRequirement = {
  id: string;
  course_id: string;
  requirement_type: BkDiplomaRequirementType;
  threshold: Record<string, unknown> | null;
  description: string | null;
};

export type DiplomaStatus = {
  met: boolean;
  missing: string[];
  attendance_percent: number;
  practical_hours: number;
  total_lessons: number;
  completed_lessons: number;
};

export type CourseStructure = {
  course: BkCourse;
  modules: (BkModule & { lessons: BkLesson[] })[];
};

export type LessonDetail = {
  lesson: BkLesson;
  module: BkModule;
  course: BkCourse;
  objectives: { id: string; text: string; sort_order: number }[];
  prevLessonId: string | null;
  nextLessonId: string | null;
};

// ─────────────────────────────────────────────────────────────
// Etiketter / formatering
// ─────────────────────────────────────────────────────────────

export function lessonTypeLabel(t: BkLessonType | string): string {
  switch (t) {
    case 'praksis': return 'Praksis';
    case 'digital': return 'Digital';
    default: return 'Teori';
  }
}

export function lessonTypeColor(t: BkLessonType | string): string {
  switch (t) {
    case 'praksis': return 'bg-green-100 text-green-700';
    case 'digital': return 'bg-blue-100 text-blue-700';
    default: return 'bg-amber-100 text-amber-700';
  }
}

export function enrollmentStatusLabel(s: string): string {
  switch (s) {
    case 'completed': return 'Fullført';
    case 'withdrawn': return 'Trukket';
    default: return 'Pågår';
  }
}

export function accessTypeLabel(s: string): string {
  switch (s) {
    case 'paid': return 'Betalt';
    case 'pilot': return 'Pilot';
    default: return 'Gitt av kursansvarlig';
  }
}

export function practicalActionLabel(a: BkPracticalActionType | string): string {
  switch (a) {
    case 'opprett_bigaard': return 'Opprett bigård';
    case 'inspeksjon': return 'Gjennomfør inspeksjon';
    case 'varroa': return 'Varroa-observasjon';
    case 'dronning': return 'Dronning kontrollert';
    case 'yngle': return 'Yngle kontrollert';
    case 'styrke': return 'Vurdert styrke';
    case 'helse': return 'Helse/sykdom sjekket';
    case 'avlegger': return 'Laget avlegger';
    default: return a;
  }
}

export function progressPercent(completed: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.round((completed / total) * 100);
}

// ─────────────────────────────────────────────────────────────
// Lesing — kurs og struktur
// ─────────────────────────────────────────────────────────────

/** Alle publiserte kurs. */
export async function listPublishedCourses(supabase: DbClient): Promise<BkCourse[]> {
  const { data, error } = await supabase
    .from('bk_courses')
    .select('*')
    .eq('status', 'published')
    .order('created_at');
  if (error) throw error;
  return (data || []) as BkCourse[];
}

/** Alle kurs (også utkast) — for staff. */
export async function listAllCourses(supabase: DbClient): Promise<BkCourse[]> {
  const { data, error } = await supabase
    .from('bk_courses')
    .select('*')
    .order('created_at');
  if (error) throw error;
  return (data || []) as BkCourse[];
}

export async function getCourseBySlug(supabase: DbClient, slug: string): Promise<BkCourse | null> {
  const { data, error } = await supabase
    .from('bk_courses')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return (data as BkCourse) || null;
}

/** Kurs med moduler og leksjoner i riktig rekkefølge. */
export async function getCourseStructure(supabase: DbClient, courseId: string): Promise<CourseStructure | null> {
  const { data: course } = await supabase.from('bk_courses').select('*').eq('id', courseId).maybeSingle();
  if (!course) return null;

  const { data: modules } = await supabase
    .from('bk_modules')
    .select('*')
    .eq('course_id', courseId)
    .order('sort_order');

  const moduleIds = (modules || []).map((m: any) => m.id);
  let lessons: BkLesson[] = [];
  if (moduleIds.length > 0) {
    const { data: lessonRows } = await supabase
      .from('bk_lessons')
      .select('*')
      .in('module_id', moduleIds)
      .order('sort_order');
    lessons = (lessonRows || []) as BkLesson[];
  }

  return {
    course: course as BkCourse,
    modules: (modules || []).map((m: any) => ({
      ...(m as BkModule),
      lessons: lessons.filter((l) => l.module_id === m.id),
    })),
  };
}

/** Leksjon med modul/kurs, læringsmål og neste/forrige leksjon. */
export async function getLessonDetail(supabase: DbClient, lessonId: string): Promise<LessonDetail | null> {
  const { data: lesson } = await supabase.from('bk_lessons').select('*').eq('id', lessonId).maybeSingle();
  if (!lesson) return null;

  const { data: module } = await supabase.from('bk_modules').select('*').eq('id', lesson.module_id).maybeSingle();
  if (!module) return null;

  const { data: course } = await supabase.from('bk_courses').select('*').eq('id', module.course_id).maybeSingle();
  if (!course) return null;

  const { data: objectives } = await supabase
    .from('bk_learning_objectives')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('sort_order');

  const structure = await getCourseStructure(supabase, module.course_id);
  const flat = structure ? flattenLessons(structure) : [];
  const idx = flat.findIndex((l) => l.id === lessonId);

  return {
    lesson: lesson as BkLesson,
    module: module as BkModule,
    course: course as BkCourse,
    objectives: (objectives || []) as { id: string; text: string; sort_order: number }[],
    prevLessonId: idx > 0 ? flat[idx - 1].id : null,
    nextLessonId: idx >= 0 && idx < flat.length - 1 ? flat[idx + 1].id : null,
  };
}

// ─────────────────────────────────────────────────────────────
// Lesing — innhold per leksjon
// ─────────────────────────────────────────────────────────────

export async function getLessonResources(supabase: DbClient, lessonId: string): Promise<BkResource[]> {
  const { data } = await supabase
    .from('bk_resources')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('sort_order');
  return (data || []) as BkResource[];
}

export async function getLessonAssignments(supabase: DbClient, lessonId: string): Promise<BkAssignment[]> {
  const { data } = await supabase
    .from('bk_assignments')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('sort_order');
  return (data || []) as BkAssignment[];
}

export async function getPracticalTasksForAssignments(
  supabase: DbClient,
  assignmentIds: string[]
): Promise<BkPracticalTask[]> {
  if (assignmentIds.length === 0) return [];
  const { data } = await supabase
    .from('bk_practical_tasks')
    .select('*')
    .in('assignment_id', assignmentIds)
    .order('sort_order');
  return (data || []) as BkPracticalTask[];
}

export async function getLessonQuizzes(supabase: DbClient, lessonId: string): Promise<BkQuiz[]> {
  const { data } = await supabase
    .from('bk_quizzes')
    .select('*')
    .eq('lesson_id', lessonId)
    .order('sort_order');
  return (data || []) as BkQuiz[];
}

export async function getQuizQuestions(supabase: DbClient, quizIds: string[]): Promise<BkQuizQuestion[]> {
  if (quizIds.length === 0) return [];
  const { data } = await supabase
    .from('bk_quiz_questions')
    .select('*')
    .in('quiz_id', quizIds)
    .order('sort_order');
  return (data || []) as BkQuizQuestion[];
}

/** Fagartikler (Knowledge Core) knyttet til leksjonen. */
export async function getLessonEntries(
  supabase: DbClient,
  lessonId: string
): Promise<{ entry_id: string; sort_order: number; title: string | null; statement: string | null; body: string | null }[]> {
  const { data: links } = await supabase
    .from('bk_lesson_entries')
    .select('entry_id, sort_order')
    .eq('lesson_id', lessonId)
    .order('sort_order');
  const linksArr = (links || []) as { entry_id: string; sort_order: number }[];
  if (linksArr.length === 0) return [];

  const ids = linksArr.map((l) => l.entry_id);
  const { data: entries } = await supabase
    .from('kb_entries')
    .select('id, title, statement, body')
    .in('id', ids);

  const byId = new Map((entries || []).map((e: any) => [e.id, e]));
  return linksArr.map((l) => {
    const e = byId.get(l.entry_id) as any;
    return {
      entry_id: l.entry_id,
      sort_order: l.sort_order,
      title: e?.title ?? null,
      statement: e?.statement ?? null,
      body: e?.body ?? null,
    };
  });
}

// ─────────────────────────────────────────────────────────────
// Lesing — elevens data
// ─────────────────────────────────────────────────────────────

export async function getMyEnrollments(supabase: DbClient, userId: string): Promise<BkEnrollment[]> {
  const { data, error } = await supabase
    .from('bk_enrollments')
    .select('*')
    .eq('user_id', userId)
    .order('enrolled_at', { ascending: false });
  if (error) throw error;
  return (data || []) as BkEnrollment[];
}

export async function getEnrollment(supabase: DbClient, enrollmentId: string): Promise<BkEnrollment | null> {
  const { data } = await supabase.from('bk_enrollments').select('*').eq('id', enrollmentId).maybeSingle();
  return (data as BkEnrollment) || null;
}

export async function getEnrollmentForCourse(
  supabase: DbClient,
  userId: string,
  courseId: string
): Promise<BkEnrollment | null> {
  const { data } = await supabase
    .from('bk_enrollments')
    .select('*')
    .eq('user_id', userId)
    .eq('course_id', courseId)
    .maybeSingle();
  return (data as BkEnrollment) || null;
}

export async function getLessonProgress(
  supabase: DbClient,
  enrollmentId: string
): Promise<Record<string, BkLessonProgress>> {
  const { data } = await supabase
    .from('bk_lesson_progress')
    .select('*')
    .eq('enrollment_id', enrollmentId);
  const map: Record<string, BkLessonProgress> = {};
  for (const row of (data || []) as BkLessonProgress[]) {
    map[row.lesson_id] = row;
  }
  return map;
}

export async function getSubmissions(
  supabase: DbClient,
  enrollmentId: string
): Promise<Record<string, BkSubmission>> {
  const { data } = await supabase
    .from('bk_assignment_submissions')
    .select('*')
    .eq('enrollment_id', enrollmentId);
  const map: Record<string, BkSubmission> = {};
  for (const row of (data || []) as BkSubmission[]) {
    map[row.assignment_id] = row;
  }
  return map;
}

export async function getQuizAttempts(
  supabase: DbClient,
  enrollmentId: string
): Promise<Record<string, BkQuizAttempt[]>> {
  const { data } = await supabase
    .from('bk_quiz_attempts')
    .select('*')
    .eq('enrollment_id', enrollmentId)
    .order('attempted_at');
  const map: Record<string, BkQuizAttempt[]> = {};
  for (const row of (data || []) as BkQuizAttempt[]) {
    if (!map[row.quiz_id]) map[row.quiz_id] = [];
    map[row.quiz_id].push(row);
  }
  return map;
}

export async function getMyDiplomas(
  supabase: DbClient,
  userId: string
): Promise<{ diploma: BkDiploma; enrollment: BkEnrollment }[]> {
  const { data } = await supabase
    .from('bk_diplomas')
    .select('*, bk_enrollments!inner(*)')
    .eq('bk_enrollments.user_id', userId)
    .order('issued_at', { ascending: false });
  return ((data || []) as any[]).map((row) => ({
    diploma: row as BkDiploma,
    enrollment: row.bk_enrollments as BkEnrollment,
  }));
}

export async function getDiplomaStatus(supabase: DbClient, enrollmentId: string): Promise<DiplomaStatus> {
  const { data, error } = await supabase.rpc('bk_diploma_status', { p_enrollment_id: enrollmentId });
  if (error) throw error;
  const d = (data || {}) as any;
  return {
    met: Boolean(d.met),
    missing: Array.isArray(d.missing) ? d.missing : [],
    attendance_percent: Number(d.attendance_percent ?? 0),
    practical_hours: Number(d.practical_hours ?? 0),
    total_lessons: Number(d.total_lessons ?? 0),
    completed_lessons: Number(d.completed_lessons ?? 0),
  };
}

export async function getCourseDiplomaRequirements(
  supabase: DbClient,
  courseId: string
): Promise<BkDiplomaRequirement[]> {
  const { data } = await supabase
    .from('bk_diploma_requirements')
    .select('*')
    .eq('course_id', courseId);
  return (data || []) as BkDiplomaRequirement[];
}

// ─────────────────────────────────────────────────────────────
// Lesing — kursbigård
// ─────────────────────────────────────────────────────────────

export async function getMyCourseFarms(supabase: DbClient, userId: string): Promise<BkCourseFarm[]> {
  const { data } = await supabase
    .from('bk_course_farms')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  return (data || []) as BkCourseFarm[];
}

export async function getCourseFarmHives(
  supabase: DbClient,
  demoSessionId: string
): Promise<{ id: string; name: string | null; hive_number: string | null; type: string | null; strength: string | null; status: string | null }[]> {
  const { data } = await supabase
    .from('hives')
    .select('id, name, hive_number, type, strength, status')
    .eq('demo_session_id', demoSessionId)
    .order('hive_number');
  return (data || []) as any[];
}

// ─────────────────────────────────────────────────────────────
// Skriving — progresjon
// ─────────────────────────────────────────────────────────────

export async function setLessonStatus(
  supabase: DbClient,
  enrollmentId: string,
  lessonId: string,
  status: BkLessonProgressStatus
): Promise<void> {
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = {
    enrollment_id: enrollmentId,
    lesson_id: lessonId,
    status,
  };
  if (status === 'in_progress') patch.started_at = now;
  if (status === 'completed') {
    patch.completed_at = now;
    patch.started_at = now;
  }
  const { error } = await supabase
    .from('bk_lesson_progress')
    .upsert(patch, { onConflict: 'enrollment_id,lesson_id' });
  if (error) throw error;
}

/** Logger teori/praksis-timer én gang per leksjon (unngår dobbelttelling). */
export async function logLessonActivity(
  supabase: DbClient,
  enrollmentId: string,
  activityType: 'teori' | 'praksis',
  hours: number,
  description: string
): Promise<void> {
  if (!hours || hours <= 0) return;
  const { data: existing } = await supabase
    .from('bk_activity_log')
    .select('id')
    .eq('enrollment_id', enrollmentId)
    .eq('description', description)
    .limit(1);
  if (Array.isArray(existing) && existing.length > 0) return;
  await supabase.from('bk_activity_log').insert({
    enrollment_id: enrollmentId,
    activity_type: activityType,
    hours,
    description,
  });
}

/** Oppdaterer modulprogresjon: fullført når alle leksjoner i modulen er fullført. */
export async function refreshModuleProgress(
  supabase: DbClient,
  enrollmentId: string,
  moduleId: string
): Promise<void> {
  const { data: lessons } = await supabase.from('bk_lessons').select('id').eq('module_id', moduleId);
  const ids = (lessons || []).map((l: any) => l.id);
  if (ids.length === 0) return;

  const { data: done } = await supabase
    .from('bk_lesson_progress')
    .select('lesson_id')
    .eq('enrollment_id', enrollmentId)
    .eq('status', 'completed')
    .in('lesson_id', ids);
  const completedCount = (done || []).length;

  const status: BkLessonProgressStatus =
    completedCount === 0 ? 'not_started' : completedCount >= ids.length ? 'completed' : 'in_progress';

  await supabase.from('bk_module_progress').upsert(
    {
      enrollment_id: enrollmentId,
      module_id: moduleId,
      status,
      completed_at: status === 'completed' ? new Date().toISOString() : null,
    },
    { onConflict: 'enrollment_id,module_id' }
  );
}

// ─────────────────────────────────────────────────────────────
// Skriving — oppgaver og quiz
// ─────────────────────────────────────────────────────────────

export async function submitAssignment(
  supabase: DbClient,
  enrollmentId: string,
  assignmentId: string,
  text: string,
  status: 'pending' | 'approved' = 'pending'
): Promise<void> {
  const { error } = await supabase.from('bk_assignment_submissions').upsert(
    {
      enrollment_id: enrollmentId,
      assignment_id: assignmentId,
      submission_text: text,
      status,
      reviewed_by: null,
      reviewed_at: null,
      feedback: null,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: 'enrollment_id,assignment_id' }
  );
  if (error) throw error;
}

export async function saveQuizAttempt(
  supabase: DbClient,
  enrollmentId: string,
  quizId: string,
  score: number,
  passed: boolean,
  answers: Record<string, string>
): Promise<void> {
  const { error } = await supabase.from('bk_quiz_attempts').insert({
    enrollment_id: enrollmentId,
    quiz_id: quizId,
    score,
    passed,
    answers,
  });
  if (error) throw error;
}

// ─────────────────────────────────────────────────────────────
// Praktisk validering (Task 14)
// ─────────────────────────────────────────────────────────────

export type PracticalValidation = {
  met: boolean;
  label: string;
  detail: string;
};

/**
 * Sjekker om en praktisk handling faktisk er utført av brukeren.
 * Validerer mot brukerens egne data (både reell bigård og kursbigård —
 * vi skiller ikke på demo_session_id her, begge teller).
 */
export async function validatePracticalTask(
  supabase: DbClient,
  userId: string,
  actionType: BkPracticalActionType | string
): Promise<PracticalValidation> {
  const count = async (table: string, build?: (q: any) => any): Promise<number> => {
    let q = supabase.from(table).select('id', { count: 'exact', head: true }).eq('user_id', userId);
    if (build) q = build(q);
    const { count: c } = await q;
    return c || 0;
  };

  switch (actionType) {
    case 'opprett_bigaard': {
      const n = await count('apiaries');
      return { met: n > 0, label: 'Opprett bigård', detail: n > 0 ? `${n} bigård(er) registrert` : 'Ingen bigård registrert ennå' };
    }
    case 'inspeksjon': {
      const n = await count('inspections');
      return { met: n > 0, label: 'Gjennomfør inspeksjon', detail: n > 0 ? `${n} inspeksjon(er) registrert` : 'Ingen inspeksjon registrert ennå' };
    }
    case 'dronning': {
      const n = await count('inspections', (q) => q.eq('queen_seen', true));
      return { met: n > 0, label: 'Dronning kontrollert', detail: n > 0 ? `${n} inspeksjon(er) med dronning observert` : 'Ingen inspeksjon med dronning observert' };
    }
    case 'yngle': {
      const n = await count('inspections', (q) => q.eq('eggs_seen', true));
      return { met: n > 0, label: 'Yngle kontrollert', detail: n > 0 ? `${n} inspeksjon(er) med egg/yngle` : 'Ingen inspeksjon med egg/yngle registrert' };
    }
    case 'helse': {
      const n = await count('inspections');
      return { met: n > 0, label: 'Helse/sykdom sjekket', detail: n > 0 ? `${n} helsesjekk(er) registrert` : 'Ingen helsesjekk registrert ennå' };
    }
    case 'styrke': {
      const n = await count('hives', (q) => q.not('strength', 'is', null));
      return { met: n > 0, label: 'Vurdert styrke', detail: n > 0 ? `${n} kube(r) med styrkevurdering` : 'Ingen kube med styrkevurdering' };
    }
    case 'avlegger': {
      const n = await count('hives', (q) => q.ilike('type', '%AVLEGGER%'));
      return { met: n > 0, label: 'Lag avlegger', detail: n > 0 ? `${n} avlegger(e) registrert` : 'Ingen avlegger registrert' };
    }
    case 'varroa': {
      const { count: c } = await supabase
        .from('varroa_observations')
        .select('id', { count: 'exact', head: true })
        .eq('owner_id', userId);
      const n = c || 0;
      return { met: n > 0, label: 'Varroa-observasjon', detail: n > 0 ? `${n} varroa-observasjon(er) registrert` : 'Ingen varroa-observasjon registrert' };
    }
    default:
      return { met: false, label: String(actionType), detail: 'Ukjent oppgavetype' };
  }
}

// ─────────────────────────────────────────────────────────────
// Kursbigård (RPC-er)
// ─────────────────────────────────────────────────────────────

export async function startCourseFarm(
  supabase: DbClient,
  userId: string,
  courseId: string
): Promise<{ farm_id: string; demo_session_id: string }> {
  const { data, error } = await supabase.rpc('bk_start_course_farm', {
    p_user_id: userId,
    p_course_id: courseId,
  });
  if (error) throw error;
  return data as { farm_id: string; demo_session_id: string };
}

export async function resetCourseFarm(supabase: DbClient, demoSessionId: string): Promise<void> {
  const { error } = await supabase.rpc('bk_reset_course_farm', { p_demo_session_id: demoSessionId });
  if (error) throw error;
}

export async function createRealApiaryFromFarm(
  supabase: DbClient,
  demoSessionId: string,
  userId: string,
  newName: string
): Promise<string> {
  const { data, error } = await supabase.rpc('bk_create_real_apiary_from_farm', {
    p_demo_session_id: demoSessionId,
    p_user_id: userId,
    p_new_name: newName,
  });
  if (error) throw error;
  return data as string;
}

// ─────────────────────────────────────────────────────────────
// Struktur-hjelpere
// ─────────────────────────────────────────────────────────────

/** Alle leksjoner i kurset, flatet ut i rekkefølge. */
export function flattenLessons(structure: CourseStructure): BkLesson[] {
  return structure.modules.flatMap((m) => m.lessons);
}

/** Finner første leksjon som ikke er fullført (for «Fortsett der du slapp»). */
export function nextIncompleteLesson(
  structure: CourseStructure,
  progress: Record<string, BkLessonProgress>
): BkLesson | null {
  for (const lesson of flattenLessons(structure)) {
    const p = progress[lesson.id];
    if (!p || p.status !== 'completed') return lesson;
  }
  return null;
}
