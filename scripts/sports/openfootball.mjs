// Reader for openfootball Football.TXT (public domain): results, fixtures and,
// in the "full" files, goals, line-ups, substitutions and red cards.
const MONTHS = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };
const DAY = /^\s*(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*[ ,]+([A-Z][a-z]{2})[a-z]*[ /](\d{1,2})(?:[ ,]+(\d{4}))?(?:\s+(\d{1,2}[:.]\d{2}))?/;
const two = n => String(n).padStart(2, '0');
/** «Jorge DE FRUTOS» → «Jorge De Frutos»; mixed-case words stay as they are. */
export const personName = s => s.replace(/\s*\[c\]/g, '').trim().replace(/[\p{Lu}'’]{2,}(?![\p{Ll}])/gu, w => w[0] + w.slice(1).toLowerCase());

function goalsOf(text) {
  let who = null; const out = [];
  for (const part of text.split(',')) {
    const m = /^\s*(.*?)\s*(\d+)(?:\+(\d+))?'?\s*(\((?:p|pen\.?|og|o\.g\.)\))?\s*$/.exec(part);
    if (!m) continue;
    if (m[1]) who = personName(m[1]);
    if (who) out.push({ name: who, minute: Number(m[2]), penalty: /p/.test(m[4] || ''), own: /o/.test(m[4] || '') });
  }
  return out;
}

/** Players of one line-up with the minute they came on and off. */
function lineupOf(text) {
  const players = [], stack = []; let cur = '';
  // «58' Hugo Rincón» inside brackets: he replaces the player before the bracket.
  const read = () => {
    const m = /^\s*(?:(\d+)(?:\+\d+)?'\s*)?(.*)$/s.exec(cur); cur = '';
    const name = personName(m[2]); if (!name) return null;
    const on = m[1] ? Math.min(90, Number(m[1])) : 0, replaced = stack.at(-1);
    if (replaced) replaced.off = on;
    const p = { name, on, off: 90 }; players.push(p); return p;
  };
  for (const c of text) {
    if (c === '(') stack.push(read() ?? players.at(-1));
    else if (c === ')') { read(); stack.pop(); }
    else if (c === ',' && !stack.length) read();
    else cur += c;
  }
  read();
  return players;
}

/** @returns matches { date, time, round, home, away, ft, ht, goals?, lineups?, reds? } */
export function readFootballTxt(text) {
  const header = /(\d{4})(?:\/(\d{2}))?/.exec(text.slice(0, 200)), first = Number(header?.[1]);
  const lines = text.split(/\r?\n/), out = [];
  let year = first, month = null, date = null, time = null, round = null, m = null, block = '', mode = null;
  const close = () => {
    if (!m || !block) { block = ''; mode = null; return; }
    if (mode === 'goals') { const parts = block.replace(/^\s*\(/, '').replace(/\)\s*$/, '').split(';'); if (parts.length < 2 && m.ft?.[0] === 0) parts.unshift(''); m.goals = [goalsOf(parts[0]), goalsOf(parts[1] ?? '')]; }
    else if (mode === 'lineup') {
      const i = block.indexOf(':'), team = block.slice(0, i).trim(), body = block.slice(i + 1);
      const [line, ...cards] = body.split(/\s(?=(?:Yellow-Red|Yellow|Red):)/);
      const side = team === m.home ? 0 : team === m.away ? 1 : null;
      if (side !== null) {
        const players = lineupOf(line.replace(/\s-\s/g, ', ')), reds = cards.filter(c => /^(Yellow-)?Red:/.test(c)).flatMap(c => goalsOf(c.replace(/^[^:]+:/, '')));
        for (const r of reds) { const p = players.find(x => x.name === r.name); if (p) p.off = Math.min(p.off, r.minute); }
        (m.lineups ??= [null, null])[side] = players;
      }
    }
    block = ''; mode = null;
  };
  for (const raw of lines) {
    const line = raw.replace(/\s+#.*$/, '');
    if (/^[=#]/.test(line)) continue;
    if (!line.trim()) { close(); continue; }
    const r = /^\s*[▪»]\s*(.+)$/.exec(line);
    if (r) { close(); round = r[1].trim(); continue; }
    const d = DAY.exec(line);
    if (d && !/ v /.test(line.split('@')[0])) {
      close(); const next = MONTHS[d[1]];
      if (d[3]) year = Number(d[3]); else if (month && next < month - 6) year++; else if (month && next > month + 6) year--;
      month = next; date = `${year}-${two(next)}-${two(d[2])}`; time = d[4]?.replace('.', ':') ?? null; continue;
    }
    const g = /^\s+(?:(\d{1,2}[:.]\d{2})\s+(?:UTC\S*\s+)?)?(\S.*?)\s+v\s+(.+?)(?:\s+(\d+)-(\d+)(?:\s+\((\d+)-(\d+)\))?)?(\s*\[[^\]]*\])?\s*$/.exec(line);
    if (g && !mode) {
      if (g[1]) time = g[1].replace('.', ':');
      m = { date, time, round, home: g[2].trim(), away: g[3].trim(), ft: g[4] == null ? null : [Number(g[4]), Number(g[5])], ht: g[6] == null ? null : [Number(g[6]), Number(g[7])], note: g[8]?.trim() ?? null };
      out.push(m); continue;
    }
    if (!mode && m && /^\s+\(/.test(line)) { mode = 'goals'; block = line.trim(); continue; }
    if (mode === 'goals') { block += ` ${line.trim()}`; continue; }
    if (!mode && m && /^\S[^:]*:\s/.test(line)) { if (/^Refs:/.test(line)) continue; mode = 'lineup'; block = line.trim(); continue; }
    if (mode === 'lineup') { block += ` ${line.trim()}`; }
  }
  close();
  return out;
}
