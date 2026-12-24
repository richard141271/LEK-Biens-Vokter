/**
 * Hjelpefunksjoner for inspeksjonsnotater.
 *
 * Notater-feltet i inspections-tabellen kan inneholde:
 *   - "Bilde N: https://..." — bilde-URL-er som skal IKKE vises som ren tekst
 *   - [[LEK_UTFORT_AV:...]] — metadata-tag
 *   - [[LEK_PERFORMED_ACTIONS:...]] — JSON-metadata
 *   - [[LEK_VOICE_LOG:...]] — tale-logg
 *   - Vanlig notat-tekst
 *
 * Disse hjelperfunksjonene fjerner metadata og URL-er slik at bare meningsfylt
 * notat-tekst vises til birøkteren.
 */

/**
 * Fjerner bilde-URL-linjer ("Bilde 2: https://...") fra notater.
 * Bildene vises i stedet i eget bildegalleri.
 */
export function stripImageUrlsFromNotes(notes: string): string {
  if (!notes) return '';
  return notes
    .split('\n')
    .filter((line) => {
      const trimmed = line.trim();
      if (/^Bilde\s+\d+:\s*https?:\/\//i.test(trimmed)) return false;
      if (/^https?:\/\/[^\s]+$/.test(trimmed)) return false;
      return true;
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Parser ut [[LEK_...]]-tags og bilde-URL-er fra notater.
 * Returnerer kun ren notat-tekst.
 */
export function parseInspectionNotes(raw: unknown): {
  cleanNotes: string;
  performedActions: Array<{ id: string; meta?: any }>;
  voiceLog: Array<{ ts: number; text: string }>;
  performedBy: string;
} {
  const s = String(raw || '');
  const performedByMatch = s.match(/\[\[LEK_UTFORT_AV:([^\]]+)\]\](?:\r?\n)?/);
  const actionsMatch = s.match(/\[\[LEK_PERFORMED_ACTIONS:([^\]]+)\]\](?:\r?\n)?/);
  const voiceLogMatch = s.match(/\[\[LEK_VOICE_LOG:([^\]]+)\]\](?:\r?\n)?/);

  const performedBy = performedByMatch ? String(performedByMatch[1] || '').trim() : '';

  let performedActions: Array<{ id: string; meta?: any }> = [];
  if (actionsMatch?.[1]) {
    try {
      const rawJson = decodeURIComponent(String(actionsMatch[1]));
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        performedActions = parsed.filter(Boolean) as any;
      }
    } catch {}
  }

  let voiceLog: Array<{ ts: number; text: string }> = [];
  if (voiceLogMatch?.[1]) {
    try {
      const rawJson = decodeURIComponent(String(voiceLogMatch[1]));
      const parsed = JSON.parse(rawJson);
      if (Array.isArray(parsed)) {
        voiceLog = parsed
          .filter(Boolean)
          .map((x: any) => ({ ts: Number(x?.ts || 0), text: String(x?.text || '').trim() }))
          .filter((x: any) => x.text);
      }
    } catch {}
  }

  let cleanNotes = s;
  if (performedByMatch?.[0]) cleanNotes = cleanNotes.replace(performedByMatch[0], '');
  if (actionsMatch?.[0]) cleanNotes = cleanNotes.replace(actionsMatch[0], '');
  if (voiceLogMatch?.[0]) cleanNotes = cleanNotes.replace(voiceLogMatch[0], '');
  cleanNotes = stripImageUrlsFromNotes(cleanNotes);

  return { cleanNotes, performedActions, voiceLog, performedBy };
}
