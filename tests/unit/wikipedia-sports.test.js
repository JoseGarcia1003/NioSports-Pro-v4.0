// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { linkTarget, plain, wikiTable } from '../../src/lib/sports/core/wikitext.js';
import { fetchPages } from '../../src/lib/sports/core/wikipedia-api.js';
import { parseResults, parseScorers, leaguePages } from '../../src/lib/sports/football/wikipedia.js';
import { withResults } from '../../src/lib/sports/football/league.js';
import { parseDraw, parseRanking, parseSeason } from '../../src/lib/sports/tennis/wikipedia.js';
import { checkDraw, checkGrid, drawsToRead, syncWikipedia } from '../../src/lib/server/wikipedia-refresh.js';

const DRAW = `{{4TeamBracket-Tennis3
| RD1=Semifinals
| RD2=Final
| RD1-seed1=1
| RD1-team1='''{{flagicon|ITA}} [[Jannik Sinner|J Sinner]]'''
| RD1-score1-1='''6'''
| RD1-score1-2=6<sup>5</sup>
| RD1-score1-3='''6'''
| RD1-team2={{flagicon|SRB}} [[Novak Djokovic|N Djokovic]]
| RD1-score2-1=4
| RD1-score2-2='''7<sup>7</sup>'''
| RD1-score2-3=2
| RD1-team3={{flagicon|USA}} [[Ben Shelton|B Shelton]]
| RD1-score3-1=3<sup>r</sup>
| RD1-team4='''{{flagicon|ESP}} [[Carlos Alcaraz|C Alcaraz]]'''
| RD1-score4-1='''5'''
| RD2-team1={{flagicon|ITA}} [[Jannik Sinner|J Sinner]]
| RD2-team2={{flagicon|ESP}} [[Carlos Alcaraz|C Alcaraz]]
}}`;
const SEASON = `=== January ===
{| class="wikitable"
! Week || Tournament
|-
|rowspan=2|5 Jan|| style="x" |[[2026 Test Open|Test Open]]<br />[[City]], Spain<br />ATP 250<br />Clay (i) – $1 – 32S<br />{{dl2|2026 Test Open|S=1|D=1}} || a
|-
| 12 Jan || [[2026 Next Open|Next Open]]<br />ATP 1000<br />Hard –  – 56S<br />Singles || b
|-
| 12 Jan || [[2026 United Cup|United Cup]]<br />Hard –  – 18 teams || c
|}`;

describe('wiki text', () => {
  it('reads links, notes and tables with row spans', () => {
    expect(plain("'''[[Luis Suárez (footballer)|Luis Suárez]]'''<ref>x</ref> {{small|y}}")).toContain('Luis Suárez');
    expect(linkTarget('{{flagicon|ESP}} [[Luis Suárez (footballer)|Luis]]')).toBe('Luis Suárez (footballer)');
    expect(wikiTable('{|\n|-\n|rowspan=2|a||b\n|-\n|c\n|}').map(r => r.map(plain))).toEqual([['a', 'b'], ['a', 'c']]);
  });
  it('asks once, in one request, and returns nothing when the service says to wait', async () => {
    let calls = 0; const busy = async () => { calls++; return { ok: false, status: 429, headers: new Headers({ 'retry-after': '40' }) }; };
    expect(await fetchPages(['A', 'B'], { agent: 'x', fetchImpl: busy })).toMatchObject({ status: 429, retryAfter: 40 }); expect(calls).toBe(1);
    const ok = async (url, o) => { expect(o.headers['User-Agent']).toBe('x'); expect(String(o.body)).toContain('A%7CB'); return { ok: true, status: 200, headers: new Headers(), json: async () => ({ query: { redirects: [{ from: 'B', to: 'C' }], pages: [{ title: 'A', missing: true }, { title: 'C', revisions: [{ revid: 1, timestamp: 't', slots: { main: { content: 'z' } } }] }] } }) }; };
    const { pages } = await fetchPages(['A', 'B'], { agent: 'x', fetchImpl: ok });
    expect(pages.get('A').missing).toBe(true); expect(pages.get('B')).toMatchObject({ title: 'C', text: 'z' });
  });
});

describe('football pages', () => {
  const GRID = '|update=20 December 2026\n|name_ARS=[[Arsenal F.C.|Arsenal]]|name_CHE=[[Chelsea F.C.|Chelsea]]\n|name_LIV=[[Liverpool F.C.|Liverpool]]\n|match_ARS_CHE=4–1<ref>x</ref>|match_CHE_ARS=\n|match_LIV_ARS=[http://x 0–0]\n';
  it('reads the results grid, several fields per line included', () => {
    const r = parseResults(GRID);
    expect(r.update).toBe('2026-12-20'); expect(r.results).toEqual([['arsenal', 'chelsea', 4, 1], ['liverpool', 'arsenal', 0, 0]]); expect(r.codes.arsenal).toBe('ARS');
    expect(leaguePages('esp1', 2026)).toEqual({ page: '2026–27 La Liga', results: 'Template:2026–27 La Liga table' });
    expect(parseScorers('no table')).toEqual([]);
  });
  const stored = { season: 2026, asOf: '2026-12-01', matches: [{ date: '2026-11-01', h: 'arsenal', a: 'chelsea', hg: 4, ag: 1, season: 2026 }], fixtures: [{ date: '2026-12-10', h: 'liverpool', a: 'arsenal', season: 2026 }, { date: '2027-02-01', h: 'chelsea', a: 'arsenal', season: 2026 }] };
  it('adds only new results, on the day they were scheduled', () => {
    const r = withResults(stored, { season: 2026, ...parseResults(GRID) });
    expect(r.matches).toHaveLength(2); expect(r.matches[1]).toMatchObject({ h: 'liverpool', hg: 0, date: '2026-12-10' }); expect(r.fixtures).toHaveLength(1); expect(r.asOf).toBe('2026-12-20'); expect(r.unmatched).toBe(0);
  });
  it('refuses an emptied, vandalised or foreign grid', () => {
    const fresh = { season: 2026, ...parseResults(GRID) };
    expect(checkGrid(stored, fresh)).toBe(null);
    expect(checkGrid(stored, { ...fresh, results: [] })).toBe('empty_grid');
    expect(checkGrid(stored, { ...fresh, results: [['arsenal', 'chelsea', 99, 1]] })).toBe('implausible_score');
    expect(checkGrid(stored, { ...fresh, results: [['liverpool', 'arsenal', 0, 0]] })).toBe('results_missing');
    expect(checkGrid(stored, { ...fresh, results: [...fresh.results, ['real-madrid', 'arsenal', 1, 1]] })).toBe('unknown_pair');
  });
});

describe('tennis pages', () => {
  it('reads a draw: winners, tie-breaks, retirements and, when asked, what is still to be played', () => {
    const list = parseDraw(DRAW);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ round: 6, a: 'Jannik Sinner', b: 'Novak Djokovic', flags: ['ITA', 'SRB'], winner: 0, sets: [[6, 4], [6, 7], [6, 2]], status: 'completed' });
    expect(list[1]).toMatchObject({ a: 'Ben Shelton', winner: 1, status: 'retired' });
    const open = parseDraw(DRAW, { open: true }); expect(open).toHaveLength(3); expect(open[2]).toMatchObject({ round: 7, winner: null, status: 'scheduled' });
    expect(checkDraw(open)).toBe(true); expect(checkDraw([...open, { ...open[2], b: 'X' }])).toBe(false); expect(checkDraw(list)).toBe(false);
  });
  it('reads the calendar; events without a draw only when asked, team events never', () => {
    expect([...parseSeason(SEASON, 2026, false)]).toEqual([['2026 Test Open – Singles', { date: '2026-01-05', surface: 'clay', indoor: true, level: '250', name: 'Test Open' }]]);
    const ahead = parseSeason(SEASON, 2026, false, { ahead: true }); expect([...ahead.keys()]).toEqual(['2026 Test Open – Singles', '2026 Next Open']); expect(ahead.get('2026 Next Open')).toMatchObject({ date: '2026-01-12', level: '1000' });
  });
  it('reads the rankings of the tour asked for', () => {
    const page = '<section begin=ATP singles ranking />\n{|\n|+as of {{as of|2026|12|7}}\n|-\n| 1 || {{flagicon|ITA}} [[Jannik Sinner]] || 7,950\n|}\n<section end=ATP singles ranking />';
    expect(parseRanking(page, false)).toMatchObject({ asOf: '2026-12-07', rows: [{ rank: 1, player: 'Jannik Sinner', points: 7950 }] }); expect(parseRanking(page, true)).toBe(null);
  });
  it('reads again the draws of the last three weeks and any it never stored', () => {
    const e = (draw, date, linked = true) => ({ draw, date, linked }), all = [e('old', '2026-03-01'), e('lost', '2026-04-01'), e('now', '2026-06-20'), e('soon', '2026-07-01'), e('later', '2026-08-01'), e('undrawn', '2026-06-29', false)];
    expect(drawsToRead(all, new Set(['old', 'now']), '2026-06-30').map(x => x.draw)).toEqual(['soon', 'now', 'lost']);
  });
});

describe('daily refresh', () => {
  const db = () => { const runs = []; return { runs, from: () => ({ insert: async r => { runs.push(r); return { error: null }; } }) }; };
  const memory = () => { const kept = {}; return { kept, get: async k => kept[k] ?? null, put: async (k, v) => { kept[k] = v; } }; };
  it('keeps the previous copy and does not insist when Wikipedia asks to wait', async () => {
    const d = db(), store = memory(); let calls = 0;
    const r = await syncWikipedia(d, { today: '2026-12-24', store, fetchImpl: async () => { calls++; return { ok: false, status: 429, headers: new Headers() }; } });
    expect(calls).toBe(1); expect(store.kept).toEqual({}); expect(r.football).toMatchObject({ status: 'failed', error: 'http_429' });
    expect(d.runs.map(x => [x.sport, x.kind, x.provider, x.status, x.error_code])).toEqual([['football', 'results', 'wikipedia', 'failed', 'http_429'], ['tennis', 'results', 'wikipedia', 'failed', 'http_429']]);
  });
  it('stores the draws of the week and the calendar of a tour whose pages answer', async () => {
    const d = db(), store = memory(), text = { '2026 ATP Tour': SEASON, '2026 Test Open – Singles': DRAW };
    const r = await syncWikipedia(d, { today: '2026-01-08', store, fetchImpl: async (u, o) => ({ ok: true, status: 200, headers: new Headers(), json: async () => ({ query: { pages: new URLSearchParams(String(o.body)).get('titles').split('|').map(title => (text[title] ? { title, revisions: [{ revid: 1, timestamp: 't', slots: { main: { content: text[title] } } }] } : { title, missing: true })) } }) }) });
    expect(r.tennis).toMatchObject({ status: 'partial', stored: 1, problems: ['wta:no_calendar'] });
    const copy = store.kept['tennis:season:atp']; expect(copy.events[0]).toMatchObject({ draw: '2026 Test Open – Singles', surface: 'clay' }); expect(copy.events[0].list).toHaveLength(3); expect(copy.calendar.map(e => e.name)).toEqual(['Next Open']);
  });
});
