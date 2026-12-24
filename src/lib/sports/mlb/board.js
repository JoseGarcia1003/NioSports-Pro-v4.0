// MLB pages computed from the stored games: standings, meetings, splits and
// player lines against a rival, a starter or a pitching hand. Pure functions.
import { MLB_TEAMS, PARK_NAMES } from './teams.js';
import { buildTrend, gradeAll, latest } from '../trend-record.js';

const iso = n => { const s = String(n); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}`; };
export function unpackMlb(file) {
  const games = file.games.map(([d, v, h, rv, rh, sv, sh, park, innings], i) => ({ i, date: iso(d), season: Math.floor(d / 10000), v: file.teams[v], h: file.teams[h], rv, rh, sv, sh, park: file.parks[park][0], innings }));
  return { asOf: file.asOf, source: file.source, games, starters: file.starters.map(([id, name, throws]) => ({ id, name, throws })), parks: { ...Object.fromEntries(file.parks), ...PARK_NAMES } };
}
/** Games of one club, oldest first, from its side. */
export function clubGames(data, id) {
  return data.games.filter(g => g.v === id || g.h === id).map(g => {
    const home = g.h === id, own = home ? g.rh : g.rv, other = home ? g.rv : g.rh, opponent = home ? g.v : g.h, rival = data.starters[home ? g.sv : g.sh];
    return { i: g.i, date: g.date, season: g.season, home, opponent, opponentName: MLB_TEAMS[opponent].abbr, runs: own, against: other, margin: own - other, won: own > other ? 1 : 0, total: own + other, score: `${own}-${other}`, hand: rival?.throws, park: g.park, innings: g.innings };
  });
}
const tally = l => [l.filter(g => g.won).length, l.filter(g => !g.won).length];

export function standings(data, season) {
  return Object.entries(MLB_TEAMS).map(([id, t]) => {
    const l = clubGames(data, id).filter(g => g.season === season), [w, lost] = tally(l);
    const rf = l.reduce((s, g) => s + g.runs, 0), ra = l.reduce((s, g) => s + g.against, 0);
    let streak = 0; for (let i = l.length - 1; i >= 0 && l[i].won === l.at(-1).won; i--) streak++;
    return { id, ...t, w, l: lost, pct: l.length ? w / l.length : 0, rf, ra, diff: rf - ra, home: tally(l.filter(g => g.home)), away: tally(l.filter(g => !g.home)), last10: tally(l.slice(-10)), left: tally(l.filter(g => g.hand === 'L')), streak: l.length ? { won: !!l.at(-1).won, n: streak } : null };
  }).sort((a, b) => b.pct - a.pct || b.diff - a.diff);
}
/** Six divisions with games behind the leader. */
export function divisions(rows) {
  return ['AL', 'NL'].flatMap(league => ['E', 'C', 'W'].map(division => {
    const list = rows.filter(r => r.league === league && r.division === division), top = list[0];
    return { league, division, teams: list.map((r, i) => ({ ...r, rank: i + 1, gb: ((top.w - r.w) + (r.l - top.l)) / 2 })) };
  }));
}

export const BAT_METRICS = { hits: 'h', bases: 'tb', strikeouts: 'k' };

/** Everything known about visitor at home, optionally with both starters. */
export function mlbMatchup({ data, visitor, home, rosters, starters = [null, null], evidence, meta }) {
  const kinds = evidence.kinds, season = data.games.at(-1).season, sides = [visitor, home], team = Object.fromEntries(sides.map(id => [id, clubGames(data, id)]));
  const subject = id => ({ type: 'team', id, name: MLB_TEAMS[id].name }), other = id => (id === visitor ? home : visitor);
  const meetings = latest(team[home].filter(g => g.opponent === visitor), 10);
  const wins = meetings.filter(g => g.won).length, leader = wins * 2 >= meetings.length ? home : visitor;
  const seasons = new Set(latest(team[leader].filter(g => g.opponent === other(leader)), 10).map(g => g.season));
  const h2h = gradeAll([buildTrend({ sport: 'mlb', kind: 'h2h', subject: subject(leader), opponent: subject(other(leader)), metric: 'win', condition: { opponent: other(leader), last: 10 }, inside: latest(team[leader].filter(g => g.opponent === other(leader)), 10),
    outside: team[leader].filter(g => g.opponent !== other(leader) && seasons.has(g.season)), value: g => g.won, evidence: kinds.h2h, baselineKey: 'same_team_other_rivals', textKey: 'mlb.h2h', reference: 20, params: { wins: Math.max(wins, meetings.length - wins) } })], kinds.h2h, meta)[0] ?? null;
  const split = (id, kind, condition, test, textKey, evidenceOf, min = 10) => {
    const l = team[id].filter(g => g.season === season), inside = l.filter(test), outside = l.filter(g => !test(g));
    return buildTrend({ sport: 'mlb', kind, subject: subject(id), metric: 'win', condition, inside, outside, value: g => g.won, evidence: evidenceOf, baselineKey: 'same_team_other_games', textKey, min, reference: 10, params: { record: tally(inside).join('-'), other: tally(outside).join('-') } });
  };
  const venue = gradeAll([split(home, 'venue', { venue: 'home' }, g => g.home, 'mlb.venue.home', kinds.venue), split(visitor, 'venue', { venue: 'away' }, g => !g.home, 'mlb.venue.away', kinds.venue)], kinds.venue, meta);
  const form = gradeAll(sides.map(id => { const l = team[id].filter(g => g.season === season), cut = l.length - 10; const last = new Set(l.slice(cut).map(g => g.i)); return split(id, 'form', { last: 10 }, g => last.has(g.i), 'mlb.form', kinds.form); }), kinds.form, meta);

  const hands = starters.map(id => data.starters.find(s => s.id === id) ?? null);
  const batters = sides.map((id, s) => {
    const rival = hands[1 - s], list = rosters[id].batters.map(b => ({ ...b, games: b.g.map(r => ({ i: r[0], pa: r[1], ab: r[2], h: r[3], hr: r[4], tb: r[5], bb: r[6], k: r[7], started: r[8] })).map(l => ({ ...l, ...data.games[l.i], i: l.i })) }));
    const enriched = list.map(b => {
      // His side: the club both his neighbouring games share; a traded player's
      // earlier games are read from the club that is common to that stretch.
      const lines = sideOf(b.games).map(g => ({ ...g, opponent: g.home ? g.v : g.h, opponentName: MLB_TEAMS[g.home ? g.v : g.h].abbr, hand: data.starters[g.home ? g.sv : g.sh]?.throws }));
      return { id: b.id, name: b.name, bats: b.bats, vs: b.vs, lines };
    }).filter(b => b.lines.filter(g => g.season === season && g.started).length >= 40);
    const regular = b => b.lines.filter(g => g.started && g.pa >= 3), who = b => ({ type: 'player', id: b.id, name: b.name, team: id });
    const search = (kind, condition, test, textKey, evidenceOf, extra = {}) => Object.entries(BAT_METRICS).map(([metric, key]) => gradeAll(enriched.map(b => { const l = regular(b); return buildTrend({ sport: 'mlb', kind, subject: who(b), metric, condition, inside: l.filter(test), outside: l.filter(g => !test(g)), value: g => g[key], evidence: evidenceOf(b, metric), group: extra.group?.(b, metric) ?? 0, baselineKey: 'same_player_other_games', textKey, min: extra.min ?? 5, reference: 20, params: extra.params ?? {} }); }), { repeats: extra.repeats ?? false }, meta)).flat();
    const vsTeam = search('vs_opponent', { opponent: other(id) }, g => g.opponent === other(id), 'mlb.vs_opponent', () => kinds.vs_opponent).map(t => ({ ...t, opponent: subject(other(id)) }));
    // Left or right: what lasts is the effect shared by every batter of that side.
    const side = b => evidence.sides[b.bats], sign = rival?.throws === 'L' ? 1 : -1;
    const vsHand = rival?.throws && rival.throws !== 'B' ? search('split', { hand: rival.throws }, g => g.hand === rival.throws, 'mlb.split', () => kinds.split, { min: 10, group: (b, m) => (side(b)?.[m].repeats ? sign * side(b)[m].gap : 0) }) : [];
    const vsStarter = rival ? enriched.flatMap(b => { const c = b.vs[rival.id]; return c && c[0] >= 5 ? [{ id: b.id, name: b.name, pa: c[0], ab: c[1], h: c[2], hr: c[3], tb: c[4], bb: c[5], k: c[6] }] : []; }).sort((a, b) => b.pa - a.pa) : [];
    return { team: id, vsTeam, vsHand, vsStarter };
  });
  const arms = sides.map((id, s) => {
    const p = rosters[id].pitchers.find(x => x.id === starters[s]);
    if (!p) return null;
    const lines = p.g.map(r => ({ i: r[0], bf: r[1], outs: r[2], h: r[3], hr: r[4], bb: r[5], k: r[6], er: r[7], date: data.games[r[0]].date, season: data.games[r[0]].season, rival: data.games[r[0]].sv >= 0 && data.starters[data.games[r[0]].sv].id === p.id ? data.games[r[0]].h : data.games[r[0]].v }));
    const now = lines.filter(l => l.season === season), sum = k => now.reduce((t, l) => t + l[k], 0);
    return { id: p.id, name: p.name, throws: p.throws, starts: now.length, era: sum('outs') ? (27 * sum('er')) / sum('outs') : null, whip: sum('outs') ? (3 * (sum('h') + sum('bb'))) / sum('outs') : null, k9: sum('outs') ? (27 * sum('k')) / sum('outs') : null, strikeouts: now.length ? sum('k') / now.length : null,
      last: lines.slice(-5).reverse(), vsRival: lines.filter(l => l.rival === other(id)).reverse().slice(0, 5) };
  });
  // Regulars with most bases per game: what the team and the others did without each one.
  const absent = sides.flatMap(id => {
    const stars = rosters[id].batters.map(b => ({ ...b, lines: sideOf(b.g.map(r => ({ i: r[0], tb: r[5], hr: r[4], started: r[8], ...data.games[r[0]], i: r[0] }))).filter(g => g.club === id && g.season === season && g.started) }))
      .filter(b => b.lines.length >= 70).map(b => ({ ...b, perGame: b.lines.reduce((t, g) => t + g.tb, 0) / b.lines.length })).sort((a, b) => b.perGame - a.perGame).slice(0, 3);
    return stars.map(star => {
      const on = new Set(star.lines.map(g => g.i)), first = star.lines[0].i, own = team[id].filter(g => g.season === season && g.i >= first), without = own.filter(g => !on.has(g.i)), withHim = own.filter(g => on.has(g.i));
      const onTeam = gradeAll([buildTrend({ sport: 'mlb', kind: 'absence_team', subject: subject(id), metric: 'win', condition: { absent: star.id }, inside: without, outside: withHim, value: g => g.won, evidence: kinds.absence_team, baselineKey: 'same_team_with_player', textKey: 'mlb.absence_team', params: { absent: star.name, record: tally(without).join('-'), recordWith: tally(withHim).join('-') } })], kinds.absence_team, meta)[0] ?? null;
      const mates = gradeAll(stars.filter(m => m !== star).map(m => { const l = m.lines.filter(g => g.i >= first).map(g => ({ ...g, opponent: g.home ? g.v : g.h, opponentName: MLB_TEAMS[g.home ? g.v : g.h].abbr })); return buildTrend({ sport: 'mlb', kind: 'absence_player', subject: { type: 'player', id: m.id, name: m.name, team: id }, metric: 'bases', condition: { absent: star.id }, inside: l.filter(g => !on.has(g.i)), outside: l.filter(g => on.has(g.i)), value: g => g.tb, evidence: kinds.absence_player, baselineKey: 'same_player_with_teammate', textKey: 'mlb.absence_player', params: { absent: star.name } }); }), kinds.absence_player, meta);
      return { id: star.id, name: star.name, club: id, missed: without.length, homers: star.lines.reduce((t, g) => t + g.hr, 0), team: onTeam, mates };
    });
  });
  return { visitor, home, season, absences: absent, meetings: meetings.map(g => ({ date: g.date, home, visitor, homeRuns: g.runs, visitorRuns: g.against, innings: g.innings })), allMeetings: latest(team[home].filter(g => g.opponent === visitor), 200).length, h2h, venue, form, batters, arms };
}

/** Marks each game of a player as home or away: the club shared by his run of games. */
export function sideOf(lines) {
  const out = []; let from = 0;
  while (from < lines.length) {
    let options = new Set([lines[from].v, lines[from].h]), to = from;
    while (to < lines.length) { const next = [lines[to].v, lines[to].h].filter(t => options.has(t)); if (!next.length) break; options = new Set(next); to++; }
    const club = [...options][0];
    for (let i = from; i < to; i++) out.push({ ...lines[i], club, home: lines[i].h === club });
    from = to;
  }
  return out;
}
