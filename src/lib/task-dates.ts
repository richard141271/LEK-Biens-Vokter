/**
 * Dato-hjelpere for oppgaver og påminnelser.
 *
 * Alle funksjoner er rene: tar parametre, returnerer verdier. Ingen
 * lukking over komponent-tilstand. Kan brukes og testes i isolasjon.
 */

export type DueKind = 'NEXT_VISIT' | 'TOMORROW' | 'DAYS_3' | 'NEXT_WEEK' | 'PICK_DATE';

export type DueMeta = { dueKind: DueKind; dueDate: string };

/** Formater en Date til ISO-dato (YYYY-MM-DD). */
export function toDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Human-readable label for en oppgaves forfalls-type. */
export function dueLabel(task: any): string {
  const kind = String(task?.due_kind || '').trim();
  const date = task?.due_date ? String(task.due_date).slice(0, 10) : '';
  if (kind === 'NEXT_VISIT') return 'Neste besøk';
  if (kind === 'TOMORROW') return 'I morgen';
  if (kind === 'DAYS_3') return 'Om 3 dager';
  if (kind === 'NEXT_WEEK') return 'Neste uke';
  if (date) return new Date(date).toLocaleDateString();
  return 'Neste besøk';
}

/** Human-readable label for en forfalls-type og valgt dato. */
export function dueKindLabel(kind: string, date?: string): string {
  if (kind === 'NEXT_VISIT') return 'Neste besøk';
  if (kind === 'TOMORROW') return 'I morgen';
  if (kind === 'DAYS_3') return 'Om 3 dager';
  if (kind === 'NEXT_WEEK') return 'Neste uke';
  if (kind === 'PICK_DATE') return date ? new Date(String(date).slice(0, 10)).toLocaleDateString() : 'Velg dato';
  return 'Neste besøk';
}

/** Beregn forfallsdato basert på type og valgt dato. */
export function computeDue(kind: DueKind, picked: string): { due_kind: DueKind; due_date: string | null } {
  if (kind === 'NEXT_VISIT') return { due_kind: kind, due_date: null };
  if (kind === 'PICK_DATE') return { due_kind: kind, due_date: picked || toDateOnly(new Date()) };

  const base = new Date();
  if (kind === 'TOMORROW') base.setDate(base.getDate() + 1);
  if (kind === 'DAYS_3') base.setDate(base.getDate() + 3);
  if (kind === 'NEXT_WEEK') base.setDate(base.getDate() + 7);
  return { due_kind: kind, due_date: toDateOnly(base) };
}

/** Trekk ut en ISO-dato fra fri tekst (støtter 2026-12-15, 15.12.2026, 15/12/2026, 15.12). */
export function extractDateISOFromText(text: string): string | null {
  const s = String(text || '');
  const iso = s.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const y = Number(iso[1]);
    const m = Number(iso[2]);
    const d = Number(iso[3]);
    const date = new Date(y, m - 1, d);
    if (!Number.isNaN(date.getTime())) return toDateOnly(date);
  }

  const dot = s.match(/\b(\d{1,2})[./](\d{1,2})[./](20\d{2})\b/);
  if (dot) {
    const d = Number(dot[1]);
    const m = Number(dot[2]);
    const y = Number(dot[3]);
    const date = new Date(y, m - 1, d);
    if (!Number.isNaN(date.getTime())) return toDateOnly(date);
  }

  const dayMonth = s.match(/\b(\d{1,2})[./](\d{1,2})\b/);
  if (dayMonth) {
    const d = Number(dayMonth[1]);
    const m = Number(dayMonth[2]);
    const y = new Date().getFullYear();
    const date = new Date(y, m - 1, d);
    if (!Number.isNaN(date.getTime())) return toDateOnly(date);
  }

  return null;
}

/** Finn neste planlagte inspeksjonsdato (ren funksjon — tar listen som parameter). */
export function getNextPlannedInspectionDateISO(inspections: any[] | null | undefined): string | null {
  const list = Array.isArray(inspections) ? inspections : [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming = list
    .map((x: any) => String(x?.planned_date || '').slice(0, 10))
    .filter(Boolean)
    .map((d) => new Date(d))
    .filter((d) => !Number.isNaN(d.getTime()))
    .filter((d) => d.getTime() >= today.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  if (upcoming.length === 0) return null;
  return toDateOnly(upcoming[0]);
}

/** Finn tidligste åpen oppgaves forfallsdato (ren funksjon). */
export function getEarliestOpenTaskDueDateISO(apiaryTasks: any[] | null | undefined): string | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const list = (apiaryTasks || [])
    .filter((t: any) => !t?.completed_at && t?.due_date)
    .map((t: any) => String(t.due_date).slice(0, 10))
    .filter(Boolean)
    .map((d) => new Date(d))
    .filter((d) => !Number.isNaN(d.getTime()))
    .filter((d) => d.getTime() >= today.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  if (list.length === 0) return null;
  return toDateOnly(list[0]);
}

/**
 * Velg en smart forfalls-meta for et Aurora-forslag basert på notatets innhold,
 * eksisterende inspeksjoner og oppgaver, samt brukerens valgte forfalls-type.
 *
 * Ren funksjon — all tilstand sendes inn via `ctx`.
 */
export function smartDefaultDueMetaForSuggestion(
  noteText: string,
  suggestionTitle: string,
  ctx: {
    inspections: any[] | null | undefined;
    apiaryTasks: any[] | null | undefined;
    taskDraftDueKind: DueKind;
    taskDraftDueDate: string;
  },
): DueMeta {
  const note = String(noteText || '');
  const title = String(suggestionTitle || '');
  const combined = `${title}\n${note}`.toLowerCase();

  const extracted = extractDateISOFromText(combined);
  if (extracted) return { dueKind: 'PICK_DATE', dueDate: extracted };

  if (combined.includes('i morgen')) {
    return { dueKind: 'TOMORROW', dueDate: toDateOnly(new Date()) };
  }
  if (combined.match(/\bom\s*3\s*dager\b/)) {
    return { dueKind: 'DAYS_3', dueDate: toDateOnly(new Date()) };
  }
  if (combined.includes('neste uke')) {
    return { dueKind: 'NEXT_WEEK', dueDate: toDateOnly(new Date()) };
  }
  if (combined.includes('neste besøk')) {
    return { dueKind: 'NEXT_VISIT', dueDate: toDateOnly(new Date()) };
  }

  const nextInspection = getNextPlannedInspectionDateISO(ctx.inspections);
  if (nextInspection) return { dueKind: 'PICK_DATE', dueDate: nextInspection };

  const earliestOpen = getEarliestOpenTaskDueDateISO(ctx.apiaryTasks);
  if (earliestOpen) return { dueKind: 'PICK_DATE', dueDate: earliestOpen };

  if (ctx.taskDraftDueKind !== 'NEXT_VISIT') {
    return { dueKind: ctx.taskDraftDueKind, dueDate: ctx.taskDraftDueDate };
  }

  return { dueKind: 'NEXT_VISIT', dueDate: ctx.taskDraftDueDate };
}
