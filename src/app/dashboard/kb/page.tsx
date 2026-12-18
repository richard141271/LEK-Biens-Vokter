'use client';

import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/utils/supabase/client';
import { hasRole } from '@/lib/access';
import { getTopics, getEntries, getEntrySources, buildTopicTree, type KbTopic, type KbEntry, type KbTopicNode, type KbSource, type KbStatus } from '@/lib/kb';
import { BookOpen, Plus, Loader2, ChevronRight, ChevronDown, Edit, Save, X, Eye, EyeOff, History, Link2, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { marked } from 'marked';

marked.setOptions({ breaks: true, gfm: true });

export default function KnowledgeBasePage() {
  const supabase = createClient();
  const [loading, setLoading] = useState(true);
  const [isCurator, setIsCurator] = useState(false);
  const [isReviewer, setIsReviewer] = useState(false);
  const [topics, setTopics] = useState<KbTopic[]>([]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [entries, setEntries] = useState<KbEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);

  // Redigeringsmodus
  const [editing, setEditing] = useState<KbEntry | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editStatement, setEditStatement] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editStatus, setEditStatus] = useState<KbStatus>('draft');
  const [editTab, setEditTab] = useState<'edit' | 'preview'>('edit');
  const [saving, setSaving] = useState(false);

  // Ny entry
  const [showForm, setShowForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newStatement, setNewStatement] = useState('');
  const [newBody, setNewBody] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Kilder
  const [sources, setSources] = useState<KbSource[]>([]);

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { setLoading(false); return; }
      const curator = await hasRole(supabase, user.id, 'kb_curator');
      const reviewer = await hasRole(supabase, user.id, 'kb_reviewer');
      setIsCurator(curator);
      setIsReviewer(reviewer);
      if (!curator) { setLoading(false); return; }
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
    setEditing(null);
    try {
      const [approved, drafts, review, outdated] = await Promise.all([
        getEntries(supabase, topicId, 'godkjent'),
        getEntries(supabase, topicId, 'draft'),
        getEntries(supabase, topicId, 'under_gjennomgang'),
        getEntries(supabase, topicId, 'utdatert'),
      ]);
      setEntries([...drafts, ...review, ...approved, ...outdated]);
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

  const openEditor = async (entry: KbEntry) => {
    setEditing(entry);
    setEditTitle(entry.title || '');
    setEditStatement(entry.statement);
    setEditBody(entry.body || '');
    setEditStatus(entry.status);
    setEditTab('edit');
    try {
      const s = await getEntrySources(supabase, entry.id);
      setSources(s);
    } catch {
      setSources([]);
    }
  };

  const closeEditor = () => {
    setEditing(null);
    setSources([]);
  };

  const handleSave = async () => {
    if (!editing) return;
    setSaving(true);
    // Kun reviewer kan sette status til 'godkjent'
    const finalStatus: KbStatus = (editStatus === 'godkjent' && !isReviewer) ? 'under_gjennomgang' : editStatus;
    const { error } = await supabase
      .from('kb_entries')
      .update({
        title: editTitle.trim() || null,
        statement: editStatement.trim(),
        body: editBody.trim() || null,
        status: finalStatus,
      })
      .eq('id', editing.id);
    setSaving(false);
    if (error) {
      alert(`Kunne ikke lagre: ${error.message}`);
      return;
    }
    if (finalStatus === 'godkjent' && !isReviewer) {
      alert('Du er ikke godkjenner. Artikkelen er sendt til "under gjennomgang".');
    }
    await loadEntries(editing.topic_id || '');
    closeEditor();
  };

  const handleDelete = async () => {
    if (!editing) return;
    if (!confirm(`Sikker på at du vil slette "${editing.title || editing.statement}"?`)) return;
    const { error } = await supabase
      .from('kb_entries')
      .delete()
      .eq('id', editing.id);
    if (error) {
      alert(`Kunne ikke slette: ${error.message}`);
      return;
    }
    await loadEntries(editing.topic_id || '');
    closeEditor();
  };

  const renderedBody = useMemo(() => {
    if (!editBody) return '';
    try {
      return marked.parse(editBody) as string;
    } catch {
      return editBody;
    }
  }, [editBody]);

  const renderEntryBody = (body: string) => {
    try {
      return marked.parse(body) as string;
    } catch {
      return body;
    }
  };

  if (loading) {
    return <div className="p-8 text-center"><Loader2 className="mx-auto animate-spin" /></div>;
  }
  if (!isCurator) {
    return (
      <div className="p-8 max-w-md mx-auto text-center">
        <BookOpen className="mx-auto mb-4 text-gray-400" size={48} />
        <h1 className="text-xl font-bold mb-2">LEK-Knowledge Core™️</h1>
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

  const statusBadge = (status: KbStatus) => ({
    'godkjent': 'bg-green-100 text-green-700',
    'draft': 'bg-yellow-100 text-yellow-700',
    'under_gjennomgang': 'bg-blue-100 text-blue-700',
    'utdatert': 'bg-gray-100 text-gray-600',
  } as Record<KbStatus, string>)[status];

  // Redigeringsvisning
  if (editing) {
    return (
      <div className="max-w-5xl mx-auto p-4">
        <div className="flex items-center justify-between mb-4">
          <button onClick={closeEditor} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-900">
            <ChevronRight size={16} className="rotate-180" /> Tilbake til artikler
          </button>
          <div className="flex gap-2">
            <button
              onClick={handleDelete}
              className="flex items-center gap-1 text-sm text-red-600 hover:text-red-800 px-3 py-1.5 rounded border border-red-200"
            >
              <Trash2 size={14} /> Slett
            </button>
            <button
              onClick={handleSave}
              disabled={saving || !editStatement.trim()}
              className="flex items-center gap-1 bg-orange-600 text-white px-4 py-1.5 rounded text-sm hover:bg-orange-700 disabled:opacity-50"
            >
              <Save size={14} /> {saving ? 'Lagrer…' : 'Lagre'}
            </button>
          </div>
        </div>

        <div className="bg-white rounded-lg border p-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Tittel</label>
            <input
              value={editTitle}
              onChange={e => setEditTitle(e.target.value)}
              className="w-full px-3 py-2 border rounded text-sm font-medium"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Faglig påstand (statement)</label>
            <input
              value={editStatement}
              onChange={e => setEditStatement(e.target.value)}
              className="w-full px-3 py-2 border rounded text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Status</label>
            <select
              value={editStatus}
              onChange={e => setEditStatus(e.target.value as KbStatus)}
              className="px-3 py-2 border rounded text-sm"
            >
              <option value="draft">Utkast</option>
              <option value="under_gjennomgang">Under faglig gjennomgang</option>
              <option value="godkjent" disabled={!isReviewer}>
                Godkjent {!isReviewer && '(krever godkjenner-rolle)'}
              </option>
              <option value="utdatert">Utdatert</option>
            </select>
            <p className="text-xs text-gray-400 mt-1">
              Nåværende versjon: v{editing.version}. Ved lagring av endringer i innhold lages det en ny versjon automatisk.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-gray-500 uppercase">Brødtekst (Markdown)</label>
              <div className="flex gap-1">
                <button
                  onClick={() => setEditTab('edit')}
                  className={`flex items-center gap-1 text-xs px-2 py-1 rounded ${editTab === 'edit' ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                >
                  <Edit size={12} /> Rediger
                </button>
                <button
                  onClick={() => setEditTab('preview')}
                  className={`flex items-center gap-1 text-xs px-2 py-1 rounded ${editTab === 'preview' ? 'bg-gray-200' : 'hover:bg-gray-100'}`}
                >
                  <Eye size={12} /> Forhåndsvis
                </button>
              </div>
            </div>
            {editTab === 'edit' ? (
              <textarea
                value={editBody}
                onChange={e => setEditBody(e.target.value)}
                rows={18}
                className="w-full px-3 py-2 border rounded text-sm font-mono"
                placeholder="Skriv faglig innhold med Markdown..."
              />
            ) : (
              <div
                className="w-full px-3 py-2 border rounded text-sm min-h-[300px] prose prose-sm max-w-none"
                dangerouslySetInnerHTML={{ __html: renderedBody }}
              />
            )}
          </div>

          {/* Kilder */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 uppercase mb-2 flex items-center gap-1">
              <Link2 size={12} /> Kilder ({sources.length})
            </label>
            {sources.length === 0 ? (
              <p className="text-sm text-gray-400">Ingen kilder knyttet. Kilder legges til via kb_sources + kb_entry_sources.</p>
            ) : (
              <div className="space-y-2">
                {sources.map(s => (
                  <div key={s.id} className="p-2 bg-gray-50 rounded border text-sm">
                    <div className="font-medium">{s.title}</div>
                    {s.author && <div className="text-xs text-gray-500">{s.author}{s.publisher ? ` · ${s.publisher}` : ''}</div>}
                    {s.url && <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline break-all">{s.url}</a>}
                    {s.notes && <div className="text-xs text-gray-500 mt-1">{s.notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-gray-400 pt-2 border-t">
            <History size={12} />
            <span>Opprettet: {new Date(editing.created_at).toLocaleString('nb-NO')}</span>
            <span>·</span>
            <span>Sist oppdatert: {new Date(editing.updated_at).toLocaleString('nb-NO')}</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-4">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BookOpen size={24} className="text-orange-600" />
            LEK-Knowledge Core™️ — Kurator
          </h1>
          <p className="text-sm text-gray-500">Fagområder, temaer, artikler og kilder.</p>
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
                    placeholder="Brødtekst (Markdown, valgfri)"
                    value={newBody}
                    onChange={e => setNewBody(e.target.value)}
                    rows={4}
                    className="w-full px-3 py-2 border rounded text-sm font-mono"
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
                    <div key={e.id} className="p-3 border rounded hover:border-orange-300 transition-colors">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <h3 className="font-medium">{e.title || e.statement}</h3>
                          {e.body && (
                            <div
                              className="text-sm text-gray-600 mt-1 line-clamp-3 prose prose-sm max-w-none"
                              dangerouslySetInnerHTML={{ __html: renderEntryBody(e.body).slice(0, 400) }}
                            />
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className={`text-xs px-2 py-0.5 rounded ${statusBadge(e.status)}`}>
                            {e.status} v{e.version}
                          </span>
                          <button
                            onClick={() => openEditor(e)}
                            className="flex items-center gap-1 text-xs text-orange-600 hover:text-orange-800"
                          >
                            <Edit size={12} /> Rediger
                          </button>
                        </div>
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
        {!isReviewer && ' Som kurator kan du ikke godkjenne — send til "under faglig gjennomgang".'}
      </p>
    </div>
  );
}
