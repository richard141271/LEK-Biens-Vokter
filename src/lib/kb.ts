// LEK Knowledge Core — TypeScript-klient
// Lese-API for kunnskapsdatabasen. Skriving gjennomgår kurator-UI og
// valideres av RLS-policyene (kb_curator / kb_reviewer).

export type KbStatus = 'draft' | 'under_gjennomgang' | 'godkjent' | 'utdatert';
export type KbEvidenceLevel = 'juridisk' | 'fagfellevurdert' | 'erfaring' | 'trend';
export type KbSourceType = 'myndighet' | 'forskning' | 'fellesskap' | 'personlig' | 'juridisk';
export type KbRelationType =
  | 'avhenger_av' | 'motsier' | 'erstatter' | 'relatert'
  | 'forklarer' | 'konsekvens_av' | 'støttes_av';

export interface KbTopic {
  id: string;
  slug: string;
  title: string;
  category: string | null;
  difficulty: 'nybegynner' | 'erfaren' | 'ekspert' | null;
  description: string | null;
  parent_id: string | null;
  sort_order: number;
  status: 'aktiv' | 'arkivert';
  valid_from: string | null;
  created_at: string;
}

export interface KbSource {
  id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  published_at: string | null;
  url: string | null;
  source_type: KbSourceType | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface KbEntry {
  id: string;
  topic_id: string | null;
  title: string | null;
  slug: string | null;
  statement: string;
  answer: string | null;
  body: string | null;
  media: any | null;
  evidence_level: KbEvidenceLevel | null;
  source_type: KbSourceType | null;
  source_ref: string | null;
  geo_scope: 'nasjon' | 'sone' | 'lokal' | null;
  valid_from: string | null;
  valid_to: string | null;
  status: KbStatus;
  version: number;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
}

type DbClient = { from: (table: string) => any };

/**
 * Hent alle topics (fagområder/tema). Sortert etter parent + sort_order.
 * Returnerer hierarki-flate; bruk parent_id for å bygge tre.
 */
export async function getTopics(supabase: DbClient): Promise<KbTopic[]> {
  const { data, error } = await supabase
    .from('kb_topics')
    .select('*')
    .eq('status', 'aktiv')
    .order('sort_order', { ascending: true });
  if (error) throw new Error(`getTopics: ${error.message}`);
  return Array.isArray(data) ? data : [];
}

/**
 * Hent entries for et gitt tema. Default kun godkjent, med valgfri status.
 */
export async function getEntries(
  supabase: DbClient,
  topicId?: string,
  status: KbStatus = 'godkjent'
): Promise<KbEntry[]> {
  let q = supabase
    .from('kb_entries')
    .select('*')
    .eq('status', status);
  if (topicId) q = q.eq('topic_id', topicId);
  const { data, error } = await q.order('created_at', { ascending: false });
  if (error) throw new Error(`getEntries: ${error.message}`);
  return Array.isArray(data) ? data : [];
}

/**
 * Hent en enkelt entry etter slug.
 */
export async function getEntryBySlug(
  supabase: DbClient,
  slug: string
): Promise<KbEntry | null> {
  const { data, error } = await supabase
    .from('kb_entries')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error(`getEntryBySlug: ${error.message}`);
  return data || null;
}

/**
 * Hent kilder knyttet til en entry.
 */
export async function getEntrySources(
  supabase: DbClient,
  entryId: string
): Promise<KbSource[]> {
  const { data, error } = await supabase
    .from('kb_entry_sources')
    .select('kb_sources!inner(*)')
    .eq('entry_id', entryId);
  if (error) throw new Error(`getEntrySources: ${error.message}`);
  return Array.isArray(data)
    ? data.map((r: any) => r.kb_sources)
    : [];
}

export type KbTopicNode = KbTopic & { children: KbTopicNode[] };

/**
 * Bygg topics-tre fra flate listen.
 */
export function buildTopicTree(topics: KbTopic[]): KbTopicNode[] {
  const map = new Map<string, KbTopicNode>();
  const roots: KbTopicNode[] = [];
  for (const t of topics) {
    map.set(t.id, { ...t, children: [] });
  }
  for (const t of map.values()) {
    if (t.parent_id && map.has(t.parent_id)) {
      map.get(t.parent_id)!.children.push(t);
    } else {
      roots.push(t);
    }
  }
  return roots;
}
