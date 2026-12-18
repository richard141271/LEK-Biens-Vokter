'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { getTopics, getEntries, type KbEntry, type KbTopic } from '@/lib/kb';
import { marked } from 'marked';
import { BookOpen, ChevronDown, ChevronUp, Loader2, ExternalLink, Lightbulb } from 'lucide-react';

marked.setOptions({ breaks: true, gfm: true });

interface VarroaKnowledgePanelProps {
  /** Antall midd (estimat) — brukes til å prioritere relevante artikler */
  count?: number;
  /** Risikonivå fra computeRisk */
  riskLevel?: 'low' | 'moderate' | 'high';
}

/**
 * Kartlegging fra risikonivå til hvilke KB-temaer som er mest relevante.
 * Dette er den ENESTE kilden for situasjonsvalg i hele appen — alle tre
 * VarroaScan-innganger bruker dette panelet, så rådene er identiske uavhengig
 * av hvor økten startes.
 *
 *   - lav:      overvåking, sesong, bunnbrett (fortsett å måle)
 *   - moderat:  tolkning, sesong (observer og vurder)
 *   - høy:      tolkning, biologi (behandling)
 */
const RISK_TOPIC_PRIORITY: Record<string, string[]> = {
  low: ['varroa-sesong', 'varroa-bunnbrett', 'varroa-tolkning'],
  moderate: ['varroa-tolkning', 'varroa-sesong', 'varroa-biologi'],
  high: ['varroa-tolkning', 'varroa-biologi', 'varroa-identifikasjon'],
};

/**
 * Hent en kort rådtekst fra en KB-entry. Foretrekker `statement`,
 * ellers første avsnitt av `body`. Begrenser til ~280 tegn for å holde
 * råd-biten kompakt.
 */
function extractAdvice(entry: KbEntry): string {
  const source = entry.statement?.trim() || firstParagraph(entry.body);
  if (!source) return '';
  const clipped = source.length > 280 ? source.slice(0, 277).trimEnd() + '…' : source;
  return clipped;
}

function firstParagraph(body: string | null | undefined): string {
  if (!body) return '';
  const match = body.match(/^([\s\S]+?)(?:\n\n|$)/);
  return match ? match[1].replace(/[#>*_`]/g, '').trim() : '';
}

/**
 * Viser faglig informasjon fra LEK-Knowledge Core™️ knyttet til et Varroa-scann-resultat.
 *
 * Henter godkjente artikler fra Varroa-temaene og viser dem under resultatet.
 * Plukker én situasjonsbasert råd-bit basert på risikonivå og viser den fremstående.
 * Hvis ingen godkjente artikler finnes, vises ingenting (silent fallback).
 *
 * VIKTIG: Alle <button> i denne komponenten har type="button" — panelet renders
 * inne i inspeksjonsformen i /hives/[id]/new-inspection, så uten type="button"
 * ville klikk på utvider-knapp trigger form-submit og lagret inspeksjonen.
 */
export default function VarroaKnowledgePanel({ count, riskLevel }: VarroaKnowledgePanelProps) {
  const supabase = createClient();
  const [entries, setEntries] = useState<KbEntry[]>([]);
  const [topics, setTopics] = useState<KbTopic[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // 1. Finn Varroa-fagområdet og dets undertemaer
        const allTopics = await getTopics(supabase);
        const varroaParent = allTopics.find((t: KbTopic) => t.slug === 'varroa');
        if (!varroaParent) {
          setLoading(false);
          return;
        }
        const varroaTopicIds = new Set<string>([varroaParent.id]);
        for (const t of allTopics) {
          if (t.parent_id === varroaParent.id) varroaTopicIds.add(t.id);
        }

        // 2. Hent alle godkjente artikler i Varroa-temaene
        const allApproved = await getEntries(supabase, undefined, 'godkjent');
        const varroaEntries = allApproved.filter((e: KbEntry) =>
          e.topic_id && varroaTopicIds.has(e.topic_id)
        );

        // 3. Prioriter: tolkning/sesong først (mest relevant for resultat)
        const topicOrder = ['varroa-tolkning', 'varroa-sesong', 'varroa-identifikasjon', 'varroa-biologi', 'varroa-bunnbrett'];
        const topicBySlug = new Map(allTopics.map((t: KbTopic) => [t.id, t.slug]));
        varroaEntries.sort((a, b) => {
          const ai = topicOrder.indexOf(topicBySlug.get(a.topic_id || '') || '');
          const bi = topicOrder.indexOf(topicBySlug.get(b.topic_id || '') || '');
          if (ai === -1 && bi === -1) return 0;
          if (ai === -1) return 1;
          if (bi === -1) return -1;
          return ai - bi;
        });

        if (!cancelled) {
          setTopics(allTopics);
          setEntries(varroaEntries);
        }
      } catch (e) {
        console.error('VarroaKnowledgePanel: failed to load entries', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [supabase]);

  // Velg den situasjonsrelevante råd-artikkelen basert på risikonivå.
  // Single source of truth — denne logikken finnes kun her.
  const adviceEntry = useMemo(() => {
    if (entries.length === 0) return null;
    const priority = riskLevel ? RISK_TOPIC_PRIORITY[riskLevel] : null;
    if (!priority) return entries[0];

    const topicSlugById = new Map(topics.map((t) => [t.id, t.slug]));
    for (const slug of priority) {
      const hit = entries.find((e) => topicSlugById.get(e.topic_id || '') === slug);
      if (hit) return hit;
    }
    return entries[0];
  }, [entries, topics, riskLevel]);

  const advice = adviceEntry ? extractAdvice(adviceEntry) : '';

  if (loading) {
    return (
      <div className="bg-blue-50 border border-blue-100 rounded-xl p-4 flex items-center gap-2 text-sm text-blue-700">
        <Loader2 className="w-4 h-4 animate-spin" />
        Laster faglig informasjon fra LEK-Knowledge Core™️…
      </div>
    );
  }

  if (entries.length === 0) return null;

  return (
    <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <BookOpen className="w-4 h-4 text-blue-600" />
        <h3 className="text-sm font-bold text-blue-900">
          Faglig informasjon fra LEK-Knowledge Core™️
        </h3>
      </div>
      <p className="text-xs text-blue-700 mb-3">
        Kvalitetssikret kunnskap om varroa og tolkning av målinger.
      </p>

      {/* Situasjonsbasert råd — valgt ut fra risikonivå */}
      {advice && adviceEntry && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
            <span className="text-xs font-semibold text-amber-800 uppercase tracking-wide">
              Råd for din situasjon
            </span>
          </div>
          <p className="text-sm text-amber-900 leading-relaxed">{advice}</p>
          <button
            type="button"
            onClick={() => setExpandedId(expandedId === adviceEntry.id ? null : adviceEntry.id)}
            className="mt-2 text-xs font-medium text-amber-700 hover:text-amber-900 underline underline-offset-2"
          >
            {expandedId === adviceEntry.id ? 'Skjul hele artikkelen' : `Les «${adviceEntry.title || 'artikkelen'}»`}
          </button>
        </div>
      )}

      <div className="space-y-2">
        {entries.map((entry) => {
          const isExpanded = expandedId === entry.id;
          return (
            <div key={entry.id} className="bg-white rounded-lg border border-blue-100 overflow-hidden">
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : entry.id)}
                className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-blue-50 transition-colors"
              >
                <span className="text-sm font-medium text-gray-900">
                  {entry.title || entry.statement}
                </span>
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4 text-gray-400 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
                )}
              </button>
              {isExpanded && (
                <div className="px-3 pb-3 border-t border-blue-50">
                  {entry.statement && (
                    <p className="text-sm font-medium text-gray-700 mt-2">{entry.statement}</p>
                  )}
                  {entry.body && (
                    <div
                      className="text-sm text-gray-600 mt-2 prose prose-sm max-w-none"
                      dangerouslySetInnerHTML={{ __html: marked.parse(entry.body) as string }}
                    />
                  )}
                  {entry.evidence_level && (
                    <div className="mt-2 text-xs text-gray-400">
                      Nivå: {entry.evidence_level}
                      {entry.source_ref && ` · Kilde: ${entry.source_ref}`}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-blue-500 mt-3 flex items-center gap-1">
        <ExternalLink className="w-3 h-3" />
        Innholdet er faglig kvalitetssikret. Dette er ikke medisinsk råd.
      </p>
    </div>
  );
}
