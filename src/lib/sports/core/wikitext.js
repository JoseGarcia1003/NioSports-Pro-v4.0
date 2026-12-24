// Small reader of Wikipedia source text: links, notes and tables with row spans.
// It only extracts facts (scores, names, points); no prose is reused.

/** Text a reader would see: no notes, flags, links or formatting. */
export function plain(source) {
  return String(source ?? '')
    .replace(/<!--[\s\S]*?-->/g, '').replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '')
    .replace(/\{\{\s*(?:flagathlete|nowrap|small|center)\s*\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}/gi, (_, x) => x.replace(/\|[A-Z]{3}\s*$/, ''))
    .replace(/\{\{[^{}]*\}\}/g, '').replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[[^\]|]*\|([^\]]*)\]\]/g, '$1').replace(/\[\[([^\]]*)\]\]/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/'{2,}/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
/** Page a cell links to: «[[Luis Suárez (Colombian footballer)|Luis Suárez]]» → «Luis Suárez (Colombian footballer)». */
export const linkTarget = source => /\[\[([^\]|#]+)/.exec(String(source ?? '').replace(/\{\{\s*flagicon[^{}]*\}\}/gi, ''))?.[1].trim() ?? null;

/** Cells separated by `||` or new lines, outside links and templates. */
function cells(row) {
  const out = []; let depth = 0, cell = null;
  for (const line of row.split('\n')) {
    let from = 0;
    if (depth === 0 && /^[|!]/.test(line)) { out.push(''); cell = out.length - 1; from = 1; }
    if (cell === null) continue;
    for (let i = from; i < line.length; i++) {
      const two = line.slice(i, i + 2);
      if (two === '{{' || two === '[[') { depth++; out[cell] += two; i++; }
      else if (two === '}}' || two === ']]') { depth = Math.max(0, depth - 1); out[cell] += two; i++; }
      else if (depth === 0 && (two === '||' || two === '!!')) { out.push(''); cell = out.length - 1; i++; }
      else out[cell] += line[i];
    }
    out[cell] += '\n';
  }
  // «align="left"|Rome» → attributes and content.
  return out.map(c => { const m = /^((?:\s*[\w-]+\s*=\s*(?:"[^"]*"|[\w#%.]+)\s*)+)\|(?!\|)([\s\S]*)$/.exec(c); return { span: Number(/rowspan\s*=\s*"?(\d+)/.exec(m?.[1] ?? '')?.[1] ?? 1), text: (m ? m[2] : c).trim() }; });
}

/** Grid of source cells of a `{| … |}` table; a cell with rowspan is repeated in every row it covers. */
export function wikiTable(source) {
  const start = source.indexOf('{|'); if (start < 0) return [];
  const end = source.indexOf('\n|}', start), body = source.slice(start, end < 0 ? undefined : end).replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '');
  const pending = [], rows = [];
  for (const chunk of body.split(/\n\|-[^\n]*/).slice(0)) {
    const own = cells(chunk.startsWith('{|') ? chunk.slice(chunk.indexOf('\n') + 1 || chunk.length) : chunk);
    if (!own.length) continue;
    const row = []; let k = 0;
    for (let col = 0; k < own.length || pending[col]?.left > 0; col++) {
      if (pending[col]?.left > 0) { row.push(pending[col].text); pending[col].left--; }
      else { const c = own[k++]; row.push(c.text); if (c.span > 1) pending[col] = { text: c.text, left: c.span - 1 }; }
    }
    rows.push(row);
  }
  return rows;
}
/** Text under a heading, up to the next heading of the same or higher level. */
export function section(source, title) {
  const m = new RegExp(`^(=+)\\s*(?:${title})\\s*\\1\\s*$`, 'im').exec(source); if (!m) return null;
  const rest = source.slice(m.index + m[0].length), end = new RegExp(`^={1,${m[1].length}}[^=]`, 'm').exec(rest);
  return end ? rest.slice(0, end.index) : rest;
}
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** «21 December 2026» or «December 21, 2026» → 2026-12-21. */
export function isoDate(text) {
  const m = /(\d{1,2})\s+([A-Z][a-z]+)\s+(\d{4})/.exec(text) ?? /([A-Z][a-z]+)\s+(\d{1,2}),?\s+(\d{4})/.exec(text); if (!m) return null;
  const [d, name] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]], month = MONTHS.indexOf(name.toLowerCase());
  return month < 0 ? null : `${m[3]}-${String(month + 1).padStart(2, '0')}-${d.padStart(2, '0')}`;
}
