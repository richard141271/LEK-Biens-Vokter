'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { getTopics, getEntries, type KbEntry, type KbTopic } from '@/lib/kb';
import { marked } from 'marked';
import { BookOpen, ChevronDown, ChevronUp, Loader2, ExternalLink } from 'lucide-react';

marked.setOptions({ breaks: true, gfm: true });

interface VarroaKnowledgePanelProps {
  /** Antall midd (estimat) — brukes til å prioritere relevante artikler */
  count?: number;
  /** Risikonivå fra computeRisk */
  riskLevel?: 'low' | 'moderate' | 'high';
}

/**
 * Viser faglig informasjon fra LEK-Knowledge Core™️ knyttet til et Varroa-scann-resultat.
 *
 * Henter godkjente artikler fra Varroa-temaene og viser dem under resultatet.
 * Hvis ingen godkjente artikler finnes, vises ingenting (silent fallback).
 */
export default function VarroaKnowledgePanel({ count, riskLevel }: VarroaKnowledgePanelProps) {
  const supabase = createClient();
  const [entries, setEntries] = useState<KbEntry[]>([]);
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

      <div className="space-y-2">
        {entries.map((entry) => {
          const isExpanded = expandedId === entry.id;
          return (
            <div key={entry.id} className="bg-white rounded-lg border border-blue-100 overflow-hidden">
              <button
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
