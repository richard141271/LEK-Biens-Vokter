/**
 * Hjelpefunksjoner for inspeksjonsnotater.
 *
 * Notater-feltet i inspections-tabellen kan inneholde:
 *   - "Bilde N: https://..." — bilde-URL-er som skal IKKE vises som ren tekst
 *   - [[LEK_UTFORT_AV:...]] — metadata-tag
 *   - [[LEK_PERFORMED_ACTIONS:...]] — JSON-metadata
 *   - [[LEK_VOICE_LOG:...]] — tale-logg
 *   - [[LEK_VARROA_CASE:<uuid>]] — kobling til en bunnbrett-sak
 *   - "LEK-VarroaScan™: ..." — resultatet av en varroa-skanning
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
 * Returnerer kun ren notat-tekst pluss ekstrahert varroa-metadata.
 */
export function parseInspectionNotes(raw: unknown): {
  cleanNotes: string;
  performedActions: Array<{ id: string; meta?: any }>;
  voiceLog: Array<{ ts: number; text: string }>;
  performedBy: string;
  /** ID på bunnbrett-saken hvis inspeksjonen er koblet til en. */
  varroaCaseId: string | null;
  /** Rå tekstlinje med LEK-VarroaScan™-resultat, hvis tilstede. */
  varroaScanLine: string | null;
} {
  const s = String(raw || '');
  const performedByMatch = s.match(/\[\[LEK_UTFORT_AV:([^\]]+)\]\](?:\r?\n)?/);
  const actionsMatch = s.match(/\[\[LEK_PERFORMED_ACTIONS:([^\]]+)\]\](?:\r?\n)?/);
  const voiceLogMatch = s.match(/\[\[LEK_VOICE_LOG:([^\]]+)\]\](?:\r?\n)?/);
  const varroaCaseMatch = s.match(/\[\[LEK_VARROA_CASE:([^\]]+)\]\]/);

  const performedBy = performedByMatch ? String(performedByMatch[1] || '').trim() : '';
  const varroaCaseId = varroaCaseMatch ? String(varroaCaseMatch[1] || '').trim() : null;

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

  // Ekstraher LEK-VarroaScan™-linjen før vi fjerner den fra cleanNotes.
  let varroaScanLine: string | null = null;
  const scanLineMatch = s.match(/^LEK-VarroaScan™:.+$/m);
  if (scanLineMatch) varroaScanLine = scanLineMatch[0].trim();

  let cleanNotes = s;
  if (performedByMatch?.[0]) cleanNotes = cleanNotes.replace(performedByMatch[0], '');
  if (actionsMatch?.[0]) cleanNotes = cleanNotes.replace(actionsMatch[0], '');
  if (voiceLogMatch?.[0]) cleanNotes = cleanNotes.replace(voiceLogMatch[0], '');
  if (varroaCaseMatch?.[0]) cleanNotes = cleanNotes.replace(varroaCaseMatch[0], '');
  // Fjern LEK-VarroaScan™-linjen (vises i eget felt, ikke i notatene)
  cleanNotes = cleanNotes.replace(/^LEK-VarroaScan™:.+\r?\n?/m, '');
  cleanNotes = stripImageUrlsFromNotes(cleanNotes);

  return { cleanNotes, performedActions, voiceLog, performedBy, varroaCaseId, varroaScanLine };
}
