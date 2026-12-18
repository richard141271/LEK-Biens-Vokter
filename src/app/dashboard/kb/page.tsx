'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { hasRole } from '@/lib/access';
import { getTopics, getEntries, buildTopicTree, type KbTopic, type KbEntry, type KbTopicNode } from '@/lib/kb';
import { BookOpen, Plus, Loader2, ChevronRight, ChevronDown } from 'lucide-react';
import Link from 'next/link';

export default function KnowledgeBasePage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [topics, setTopics] = useState<KbTopic[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [entries, setEntries] = useState<KbEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);

  // Ny entry
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newStatement, setNewStatement] = useState('');
  const [newBody, setNewBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      const isCurator = await hasRole(supabase, user.id, 'kb_curator');
      if (!isCurator) { setLoading(false); return; }
      setAuthorized(true);
      try {
        const t = await getTopics(supabase);
        setTopics(t);
      } catch (e) {
        console.error('getTopics failed', e);
      }
      setLoading(false);
    })();
  }, []);

  const loadEntries = async (topicId: string) => {
    setEntriesLoading(true);
    setSelectedTopicId(topicId);
    try {
      // Kurator ser alle statuser, ikke bare godkjent
      const [approved, drafts] = await Promise.all([
        getEntries(supabase, topicId, 'godkjent'),
        getEntries(supabase, topicId, 'draft'),
      ]);
      setEntries([...drafts, ...approved]);
    } catch (e) {
      console.error('getEntries failed', e);
    }
    setEntriesLoading(false);
  };

  const toggleExpand = (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id); else next.add(id);
    setExpanded(next);
  };

  const handleCreateEntry = async () => {
    if (!selectedTopicId || !newTitle.trim() || !newStatement.trim()) return;
    setSubmitting(true);
    const slug = newTitle
      .toLowerCase()
      .replace(/[^a-z0-9æøå]+/g, '-')
      .replace(/^-+|-+$/g, '');
    const { error } = await supabase
      .from('kb_entries')
      .insert({
        topic_id: selectedTopicId,
        title: newTitle.trim(),
        slug,
        statement: newStatement.trim(),
        body: newBody.trim() || null,
        status: 'draft',
      });
    setSubmitting(false);
    if (error) {
      alert(`Kunne ikke opprette: ${error.message}`);
      return;
    }
    setNewTitle(''); setNewStatement(''); setNewBody(''); setShowForm(false);
    loadEntries(selectedTopicId);
  };

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin" /></div>;
  }
  if (!authorized) {
    return (
      <div className="p-8 max-w-md mx-auto text-center">
        <BookOpen className="mx-auto mb-4 text-gray-400" size={48} />
        <h1 className="text-xl font-bold mb-2">Kunngjøringsbase</h1>
        <p className="text-gray-600">Du har ikke tilgang til kurator-arbeidsområdet. Kontakt admin for å bli tildelt <code>kb_curator</code>.</p>
        <Link href="/dashboard" className="text-orange-600 hover:underline mt-4 inline-block">← Tilbake til Min Side</Link>
      </div>
    );
  }

  const tree = buildTopicTree(topics);

  const renderNode = (node: KbTopicNode, depth = 0) => {
    const isOpen = expanded.has(node.id);
    const hasChildren = node.children.length > 0;
    return (
      <div key={node.id}>
        <div
          className={`flex items-center gap-2 py-2 px-2 rounded cursor-pointer ${selectedTopicId === node.id ? 'bg-orange-100' : 'hover:bg-gray-100'}`}
          style={{ paddingLeft: `${depth * 20 + 8}px` }}
        >
          {hasChildren ? (
            <button onClick={() => toggleExpand(node.id)} className="text-gray-500">
              {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            </button>
          ) : <span className="w-4" />}
          <span
            className="flex-1 text-sm"
            onClick={() => loadEntries(node.id)}
          >
            {node.title}
          </span>
          {node.category && (
            <span className="text-xs text-gray-400">{node.category}</span>
          )}
        </div>
        {isOpen && node.children.map(c => renderNode(c, depth + 1))}
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto p-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BookOpen size={24} className="text-orange-600" />
            Knowledge Core — Kurator
          </h1>
          <p className="text-sm text-gray-500">LEK kunnskapsdatabase. Fagområder, temaer og artikler.</p>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {/* Venstre: topics-tre */}
        <div className="md:col-span-1 bg-white rounded-lg border p-3">
          <h2 className="font-semibold mb-3 text-sm uppercase text-gray-500">Fagområder & Temaer</h2>
          {tree.length === 0 && <p className="text-sm text-gray-400">Ingen temaer.</p>}
          {tree.map(n => renderNode(n))}
        </div>

        {/* Høyre: entries */}
        <div className="md:col-span-2">
          {!selectedTopicId && (
            <div className="bg-white rounded-lg border p-8 text-center text-gray-400">
              Velg et tema i venstre kolonne for å se artikler.
            </div>
          )}
          {selectedTopicId && (
            <div className="bg-white rounded-lg border p-4">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-semibold">Artikler</h2>
                <button
                  onClick={() => setShowForm(!showForm)}
                  className="flex items-center gap-1 bg-orange-600 text-white px-3 py-1.5 rounded text-sm hover:bg-orange-700"
                >
                  <Plus size={14} /> Ny artikkel
                </button>
              </div>

              {showForm && (
                <div className="mb-6 p-4 bg-gray-50 rounded border space-y-3">
                  <input
                    placeholder="Tittel"
                    value={newTitle}
                    onChange={e => setNewTitle(e.target.value)}
                    className="w-full px-3 py-2 border rounded text-sm"
                  />
                  <input
                    placeholder="Faglig påstand (statement)"
                    value={newStatement}
                    onChange={e => setNewStatement(e.target.value)}
                    className="w-full px-3 py-2 border rounded text-sm"
                  />
                  <textarea
                    placeholder="Brødtekst (valgfri)"
                    value={newBody}
                    onChange={e => setNewBody(e.target.value)}
                    rows={4}
                    className="w-full px-3 py-2 border rounded text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={handleCreateEntry}
                      disabled={submitting || !newTitle.trim() || !newStatement.trim()}
                      className="bg-orange-600 text-white px-4 py-1.5 rounded text-sm disabled:opacity-50"
                    >
                      {submitting ? 'Lagrer…' : 'Opprett (utkast)'}
                    </button>
                    <button onClick={() => setShowForm(false)} className="text-sm text-gray-500">Avbryt</button>
                  </div>
                </div>
              )}

              {entriesLoading ? (
                <Loader2 className="mx-auto animate-spin" />
              ) : entries.length === 0 ? (
                <p className="text-sm text-gray-400">Ingen artikler i dette temaet.</p>
              ) : (
                <div className="space-y-3">
                  {entries.map(e => (
                    <div key={e.id} className="p-3 border rounded">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-medium">{e.title || e.statement}</h3>
                          {e.body && <p className="text-sm text-gray-600 mt-1 line-clamp-2">{e.body}</p>}
                        </div>
                        <span className={`text-xs px-2 py-0.5 rounded ${
                          e.status === 'godkjent' ? 'bg-green-100 text-green-700'
                          : e.status === 'draft' ? 'bg-yellow-100 text-yellow-700'
                          : e.status === 'under_gjennomgang' ? 'bg-blue-100 text-blue-700'
                          : 'bg-gray-100 text-gray-600'
                        }`}>
                          {e.status} v{e.version}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-gray-400 mt-6">
        Husk: alt faglig innhold må ha kilder. Status <code>draft</code> vises ikke for vanlige brukere før det er <code>godkjent</code>.
      </p>
    </div>
  );
}
