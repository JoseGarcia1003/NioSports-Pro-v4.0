// Pure helpers for the "duel" (featured game), the scores rail and the day's
// readings. Everything here rearranges facts already received from a provider.
import { tr, trn, num } from '$lib/i18n';
import { gameStatus, teamColor, totalLineFor } from './teams.js';

const finite = Number.isFinite;
const margin = g => (finite(g.home_team_score) && finite(g.visitor_team_score) ? Math.abs(g.home_team_score - g.visitor_team_score) : 99);

/** The game worth opening with: closest live one, else the next to start, else the closest final. */
export function featuredGame(games, now = Date.now()) {
  const list = (games || []).map(g => ({ g, s: gameStatus(g, () => '') }));
  const live = list.filter(x => x.s.live).sort((a, b) => (b.g.period || 0) - (a.g.period || 0) || margin(a.g) - margin(b.g));
  if (live.length) return live[0].g;
  const start = x => Date.parse(x.g.datetime);
  const next = list.filter(x => !x.s.score && ![tr('Aplazado'), tr('Cancelado')].includes(x.s.label) && start(x) > now - 4 * 3600e3).sort((a, b) => start(a) - start(b));
  if (next.length) return next[0].g;
  const done = list.filter(x => x.s.score).sort((a, b) => margin(a.g) - margin(b.g));
  return done[0]?.g ?? games?.[0] ?? null;
}

/** [['C1', visitor, home], …] for the periods the provider has sent. */
export function periodsOf(g) {
  return [1, 2, 3, 4].map(n => [tr('C{n}', { n }), g[`visitor_q${n}`], g[`home_q${n}`]])
    .concat([1, 2, 3].map(n => [tr('PR{n}', { n }), g[`visitor_ot${n}`], g[`home_ot${n}`]]))
    .filter(([, v, h]) => Number.isInteger(v) && Number.isInteger(h));
}

/** «en 2 h 14 min», «en 8 min» or null when it already started or is over a day away. */
export function countdown(iso, now = Date.now()) {
  const min = Math.ceil((Date.parse(iso) - now) / 60000);
  if (!finite(min) || min <= 0 || min >= 1440) return null;
  return min < 60 ? tr('en {min} min', { min }) : min % 60 ? tr('en {h} h {min} min', { h: Math.floor(min / 60), min: min % 60 }) : tr('en {h} h', { h: min / 60 });
}

/** Team colour lifted until it stays visible as a thin bar on a graphite background. */
export function teamBright(abbreviation) {
  let rgb = [1, 3, 5].map(i => parseInt(teamColor(abbreviation).slice(i, i + 2), 16));
  const light = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  for (let i = 0; i < 12 && light(rgb) < 105; i++) rgb = rgb.map(c => c + (255 - c) * 0.12);
  return `#${rgb.map(c => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

/** Inline custom properties for a duel: base and lifted colour of each side. */
export function duelStyle(g) {
  const v = g.visitor_team?.abbreviation, h = g.home_team?.abbreviation;
  return `--v:${teamColor(v)};--h:${teamColor(h)};--vb:${teamBright(v)};--hb:${teamBright(h)}`;
}

const one = n => num(n, 1, 1);

/**
 * Notable facts of today's games from the stored results: streaks, rest and
 * recent totals next to the market line. Descriptions, never forecasts.
 */
export function dayReadings(games, previews, lines = null, limit = 4) {
  const found = [];
  for (const g of games || []) {
    const p = previews?.[g.id];
    if (!p?.home || !p?.visitor || gameStatus(g, () => '').score) continue;
    const add = (kind, weight, team, value, title, detail) => found.push({ id: `${kind}:${g.id}:${team}`, kind, weight, gameId: g.id, team, value, title, detail });
    for (const [t, o] of [[p.home, p.visitor], [p.visitor, p.home]]) {
      if (t.streak.n >= 4) add('streak', t.streak.n * 10, t.team, String(t.streak.n), tr(t.streak.won ? '{team} llega con {n} victorias seguidas' : '{team} llega con {n} derrotas seguidas', { team: t.team, n: t.streak.n }), tr('Juega contra {team} ({record}).', { team: o.team, record: `${o.record.w}-${o.record.l}` }));
      const played = t.last10.w + t.last10.l;
      if (played === 10 && t.streak.n < 4 && (t.last10.w >= 8 || t.last10.l >= 8)) add('last10', 32 + Math.max(t.last10.w, t.last10.l), t.team, `${t.last10.w}-${t.last10.l}`, tr(t.last10.w >= 8 ? '{team} ha ganado {n} de sus últimos 10' : '{team} ha perdido {n} de sus últimos 10', { team: t.team, n: Math.max(t.last10.w, t.last10.l) }), tr('Juega contra {team}, que va {w}-{l} en ese tramo.', { team: o.team, w: o.last10.w, l: o.last10.l }));
      if (t.restDays === 0 && o.restDays > 0) add('rest', 38 + Math.min(o.restDays, 4) * 2, t.team, `0-${o.restDays}`, tr('{team} jugó el día anterior', { team: t.team }), tr('{team} llega con {restDays} {v} de descanso.', { team: o.team, restDays: o.restDays, v: o.restDays === 1 ? tr('día') : tr('días') }));
    }
    const line = totalLineFor(g, lines);
    if (line && finite(p.home.total) && finite(p.visitor.total)) {
      const avg = (p.home.total + p.visitor.total) / 2, gap = avg - line.point;
      if (Math.abs(gap) >= 5) add('total', 30 + Math.min(Math.abs(gap), 20), g.home_team.abbreviation, `${gap > 0 ? '+' : '−'}${one(Math.abs(gap))}`, tr('{team} y {team2} vienen de partidos {v} de su línea de hoy', { team: p.visitor.team, team2: p.home.team, v: gap > 0 ? tr('por encima') : tr('por debajo') }), tr('Media de sus últimos 10: {avg} puntos. Línea: {point}.', { avg: one(avg), point: one(line.point) }));
    }
  }
  // At most two of each kind, so one hot week does not fill the whole list.
  const seen = {};
  return found.sort((a, b) => b.weight - a.weight).filter(r => (seen[r.kind] = (seen[r.kind] || 0) + 1) <= 2).slice(0, limit);
}
