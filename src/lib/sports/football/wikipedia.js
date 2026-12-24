// Results and scorers of the current season from the league's Wikipedia page.
import { plain, section, wikiTable, isoDate } from '../core/wikitext.js';
import { clubKey } from './leagues.js';

const PAGES = { eng1: 'Premier League', esp1: 'La Liga', ita1: 'Serie A', ger1: 'Bundesliga', fra1: 'Ligue 1', ned1: 'Eredivisie', por1: 'Primeira Liga', eng2: 'EFL Championship' };
// These leagues keep the results in a template of their own.
const OWN_TABLE = ['esp1', 'ger1', 'fra1'];
/** Pages to read for a league: { page, results }. `season` is the year it starts. */
export function leaguePages(league, season) {
  const page = league === 'bra1' ? `${season} Campeonato Brasileiro Série A` : `${season}–${String(season + 1).slice(2)} ${PAGES[league]}`;
  return { page, results: OWN_TABLE.includes(league) ? `Template:${page} table` : page };
}

const update = source => {
  const text = /\|\s*update\s*=\s*([^\n|]*)/.exec(source)?.[1] ?? '';
  return isoDate(text) ?? (/complete/i.test(text) ? 'complete' : null);
};

/** Results grid: `match_ARS_BOU=4–1`, with club names in `name_ARS=`. */
export function parseResults(source) {
  // One parameter per line or several on the same line.
  const fields = [...source.matchAll(/\|\s*(name|match)_([^\s_=|]+)(?:_([^\s_=|]+))?\s*=((?:(?!\|\s*\w+\s*=)[^\n])*)/g)];
  const names = Object.fromEntries(fields.filter(m => m[1] === 'name').map(m => [m[3] ? `${m[2]}_${m[3]}` : m[2], plain(m[4])]));
  const results = [];
  for (const [, kind, h, a, text] of fields) {
    if (kind !== 'match' || !names[h] || !names[a]) continue;
    const score = /(?:^|\D)(\d{1,2})\s*[–-]\s*(\d{1,2})(?!\d)/.exec(plain(text));
    if (score) results.push([clubKey(names[h]), clubKey(names[a]), Number(score[1]), Number(score[2])]);
  }
  return { update: update(source), results, codes: Object.fromEntries(Object.entries(names).map(([code, name]) => [clubKey(name), code])) };
}
/** Top scorers: [{ name, club, goals }]. */
export function parseScorers(source) {
  const part = section(source, 'Top (?:goal)?scorers|Goalscorers|Top goal scorers'); if (!part) return [];
  return wikiTable(part).flatMap(row => {
    const goals = Number(plain(row[3])), name = plain(row[1]), club = plain(row[2]);
    return Number.isInteger(goals) && goals > 0 && name && club ? [{ name, club: clubKey(club), goals }] : [];
  });
}
