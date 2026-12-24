// One tennis tour (ATP or WTA): the stored matches, the latest draws on top and
// the level of every player before each match. Pure functions.
import { TENNIS_SPEC, createTennisState, applyTennisMatch, winChance } from '../../models/tennis-elo.js';
import { playerName } from './wikipedia.js';

export const TOURS = Object.freeze([{ id: 'atp', name: 'ATP' }, { id: 'wta', name: 'WTA' }]);
export const LEVELS = Object.freeze(['slam', 'finals', '1000', '500', '250']);
const SURFACE = ['hard', 'clay', 'grass', 'carpet'], STATUS = ['completed', 'retired', 'walkover'], DAY = 86400e3;
const iso = d => `${String(d).slice(0, 4)}-${String(d).slice(4, 6)}-${String(d).slice(6, 8)}`;

// Links to the same person: former or married names, and surname first or last.
const ALIAS = {
  'yen-hsun-lu': 'lu-yen-hsun', 'pablo-carreno': 'pablo-carreno-busta', 'albert-ramos': 'albert-ramos-vinolas', 'stanislas-wawrinka': 'stan-wawrinka', 'daniel-evans': 'dan-evans', 'laslo-dere': 'laslo-djere', 'christian-garin': 'cristian-garin', 'dominik-kopfer': 'dominik-koepfer', 'zhizhen-zhang': 'zhang-zhizhen', 'mukund-sasikumar': 'sasikumar-mukund', 'marcelo-tomas-barrios-vera': 'tomas-barrios-vera', 'hamad-mededovic': 'hamad-medjedovic', 'juncheng-shang': 'shang-juncheng', 'abedallah-shelbayh': 'abdullah-shelbayh', 'jose-statham': 'rubin-statham', 'jose-rubin-statham': 'rubin-statham', 'jj-wolf': 'j-j-wolf', 'jabor-mohammed-ali-mutawa': 'jabor-al-mutawa',
  'barbora-zahlavova-strycova': 'barbora-strycova', 'daria-gavrilova': 'daria-saville', 'alison-riske': 'alison-riske-amritraj', 'jarmila-gajdosova': 'jarmila-wolfe', 'shuai-zhang': 'zhang-shuai', 'anna-schmiedlova': 'anna-karolina-schmiedlova', 'saisai-zheng': 'zheng-saisai', 'qinwen-zheng': 'zheng-qinwen', 'xinyu-wang': 'wang-xinyu', 'alexandra-cadantu': 'alexandra-cadantu-ignatik', 'alexandra-ignatik': 'alexandra-cadantu-ignatik', 'bojana-jovanovski': 'bojana-jovanovski-petrovic', 'kateryna-kozlova': 'kateryna-baindl', 'storm-sanders': 'storm-hunter', 'kimiko-date-krumm': 'kimiko-date', 'denisa-allertova': 'denisa-satralova', 'kateryna-bondarenko': 'kateryna-volodko', 'chan-yung-jan': 'latisha-chan', 'su-wei-hsieh': 'hsieh-su-wei', 'catherine-bellis': 'cici-bellis', 'paula-badosa-gibert': 'paula-badosa', 'andrea-sestini-hlavackova': 'andrea-hlavackova', 'paula-kania-chodun': 'paula-kania', 'lesley-kerkhove': 'lesley-pattinama-kerkhove', 'jil-belen-teichmann': 'jil-teichmann', 'xiaodi-you': 'you-xiaodi', 'viktoria-kuzmova': 'viktoria-hruncakova', 'leylah-annie-fernandez': 'leylah-fernandez', 'cori-gauff': 'coco-gauff', 'natalija-kostic': 'natalija-stevanovic', 'alex-eala': 'alexandra-eala', 'yuriko-miyazaki': 'lily-miyazaki', 'irene-burillo': 'irene-burillo-escorihuela', 'yexin-ma': 'ma-yexin', 'priska-madelyn-nugroho': 'priska-nugroho', 'maaya-rajeshwaran-revathi': 'maaya-rajeshwaran', 'darya-kasatkina': 'daria-kasatkina', 'mingge-xu': 'mimi-xu', 'tiantsoa-sarah-rakotomanga-rajaonah': 'tiantsoa-rakotomanga-rajaonah'
};
/** The same player whatever link the draw uses: «Iga Świątek», «Iga Swiatek». */
export const playerKey = page => { const key = slug(page); return ALIAS[key] ?? key; };
const slug = page => page.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/ø/g, 'o').replace(/ \([^)]*\)$/, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

// The pages give the week of the event, not the day of each match: the rounds are
// spread over its usual length, which keeps their order.
const LENGTH = { slam: 14, 1000: 9 };
export function roundDate(event, round, first) {
  const share = first >= 7 ? 0 : (Math.max(first, round ?? first) - first) / (7 - first);
  return new Date(Date.parse(event.date) + Math.round(share * ((LENGTH[event.level] ?? 6) - 1)) * DAY).toISOString().slice(0, 10);
}
export const bestOf = (tour, event) => (tour === 'atp' && event.level === 'slam' ? 5 : 3);

/** One parsed draw → matches ready to add. @param {ReturnType<typeof import('./wikipedia.js').parseDraw>} list */
export function drawMatches(event, list) {
  const first = Math.min(...list.map(m => m.round ?? 7));
  return list.map(m => { const flip = m.winner === 1, sets = flip ? m.sets.map(([x, y]) => [y, x]) : m.sets, pair = flip ? [m.b, m.a] : [m.a, m.b], flags = flip ? [m.flags[1], m.flags[0]] : m.flags;
    return { event: event.draw, date: roundDate(event, m.round, first), round: m.round ?? first, w: playerKey(pair[0]), l: playerKey(pair[1]), names: pair.map(playerName), flags, sets, status: m.status }; });
}
const order = (a, b) => a.date.localeCompare(b.date) || (a.event < b.event ? -1 : a.event > b.event ? 1 : 0) || a.round - b.round;

export function pack(tour, events, matches, asOf) {
  const at = new Map(events.map((e, i) => [e.draw, i])), players = new Map(), person = (id, name, flag) => { const known = players.get(id); if (!known) players.set(id, [id, name, flag]); else { if (slug(name) === id) known[1] = name; if (flag) known[2] = flag; } };
  for (const m of matches) { person(m.w, m.names[0], m.flags[0]); person(m.l, m.names[1], m.flags[1]); }
  const row = new Map([...players.keys()].map((k, i) => [k, i]));
  return { tour, asOf, source: 'Wikipedia', players: [...players.values()], events: events.map(e => [e.draw, e.name, Number(e.date.replaceAll('-', '')), SURFACE.indexOf(e.surface), e.indoor ? 1 : 0, e.level, e.season]),
    matches: matches.map(m => [at.get(m.event), m.round, Number(m.date.replaceAll('-', '')), row.get(m.w), row.get(m.l), m.sets.map(s => s.join('-')).join(' '), STATUS.indexOf(m.status)]) };
}
export function unpackTour(file) {
  const events = new Map(file.events.map(([draw, name, date, surface, indoor, level, season]) => [draw, { draw, name, date: iso(date), surface: SURFACE[surface], indoor: !!indoor, level, season }])), keys = file.events.map(e => e[0]);
  return { tour: file.tour, asOf: file.asOf, players: Object.fromEntries(file.players.map(([id, name, flag]) => [id, { id, name, flag }])), events,
    matches: file.matches.map(([e, round, date, w, l, sets, status]) => ({ event: keys[e], round, date: iso(date), w: file.players[w][0], l: file.players[l][0], sets: sets ? sets.split(' ').map(s => s.split('-').map(Number)) : [], status: STATUS[status] })) };
}
/** Replaces the draws the daily copy has read again and adds the new ones. */
export function withDraws(data, fresh) {
  if (!fresh?.events?.length) return data;
  const events = new Map(data.events), players = { ...data.players }, again = new Set(fresh.events.map(e => e.draw)), added = [];
  for (const e of fresh.events) { const { list, ...event } = e; events.set(e.draw, event); added.push(...drawMatches(event, list)); }
  for (const m of added) [m.w, m.l].forEach((id, i) => { players[id] = { id, name: players[id]?.name ?? m.names[i], flag: m.flags[i] ?? players[id]?.flag ?? null }; });
  const played = added.filter(m => m.status !== 'scheduled').map(({ names, flags, ...m }) => m);
  return { ...data, events, players, asOf: [data.asOf, String(fresh.fetchedAt).slice(0, 10)].sort()[1], matches: [...data.matches.filter(m => !again.has(m.event)), ...played].sort(order), open: added.filter(m => m.status === 'scheduled').map(({ names, flags, ...m }) => m).sort(order) };
}

/** Walks every match: what each result was expected to be, and the levels at the end. */
export function replayTour(data, spec = TENNIS_SPEC) {
  const state = createTennisState(), matches = data.matches.map((m, i) => {
    const e = data.events.get(m.event), game = { ...m, i, season: e.season, surface: e.surface, level: e.level, indoor: e.indoor, bestOf: bestOf(data.tour, e) };
    game.p = winChance(state, { a: m.w, b: m.l, surface: e.surface, bestOf: game.bestOf, date: m.date }, spec);
    if (m.status !== 'walkover') applyTennisMatch(state, { winner: m.w, loser: m.l, surface: e.surface, date: m.date }, spec);
    return game;
  });
  return { state, matches };
}
/** Matches of one player, latest first, seen from their side. Walkovers are not matches. */
export function playerMatches(matches, id) {
  const out = [];
  for (const m of matches) {
    if ((m.w !== id && m.l !== id) || m.status === 'walkover') continue;
    const won = m.w === id, sets = won ? m.sets : m.sets.map(([x, y]) => [y, x]), full = m.status === 'completed';
    out.push({ i: m.i, date: m.date, season: m.season, event: m.event, round: m.round, opponent: won ? m.l : m.w, home: false, won: won ? 1 : 0, p: won ? m.p : 1 - m.p, surface: m.surface === 'carpet' ? 'hard' : m.surface, level: m.level, indoor: m.indoor, bestOf: m.bestOf, status: m.status, sets,
      decider: full && sets.length === m.bestOf, firstLost: sets.length > 0 && sets[0][0] < sets[0][1], ties: sets.flatMap(([x, y]) => (Math.max(x, y) === 7 && Math.min(x, y) === 6 ? [x > y ? 1 : 0] : [])) });
  }
  return out.reverse();
}
const mean = l => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
/** Rates of a list of matches of one player. */
export function rates(list) {
  const wins = l => mean(l.map(g => g.won)), sets = list.flatMap(g => g.sets), on = s => list.filter(g => g.surface === s), deciders = list.filter(g => g.decider), behind = list.filter(g => g.firstLost), ties = list.flatMap(g => g.ties);
  return { n: list.length, won: list.filter(g => g.won).length, win: wins(list), sets: sets.length ? mean(sets.map(([x, y]) => (x > y ? 1 : 0))) : null, games: sets.length ? sets.reduce((s, x) => s + x[0], 0) / Math.max(1, sets.reduce((s, x) => s + x[0] + x[1], 0)) : null,
    decider: [wins(deciders), deciders.length], comeback: [wins(behind), behind.length], tiebreak: [mean(ties), ties.length], titles: list.filter(g => g.won && g.round === 7).length, on: Object.fromEntries(['hard', 'clay', 'grass'].map(s => [s, [wins(on(s)), on(s).length]])) };
}

/**
 * Chance of each length of the match when every set is like the others: the set
 * chance that gives this match chance, and from it how likely the last set is.
 */
export function setPlan(p, best = 3, spec = TENNIS_SPEC) {
  const win = s => (best === 5 ? s ** 3 * (1 + 3 * (1 - s) + 6 * (1 - s) ** 2) : s ** 2 * (1 + 2 * (1 - s)));
  let low = 0, high = 1; for (let i = 0; i < 40; i++) { const mid = (low + high) / 2; if (win(mid) < p) low = mid; else high = mid; }
  const s = (low + high) / 2, q = 1 - s;
  return { set: s, decider: spec.last[best] * (best === 5 ? 6 * s ** 2 * q ** 2 : 2 * s * q) };
}
