import { clubCode } from '../../src/lib/sports/mlb/teams.js';

// Compact game records used by the MLB model and by the trend search.
const sum = (rows, keys) => Object.fromEntries(keys.map(k => [k, rows.reduce((s, r) => s + r[k], 0)]));
const ARM = ['bf', 'outs', 'h', 'hr', 'bb', 'k', 'er'];

export function compact(g) {
  const sides = [0, 1].map(s => {
    const bats = Object.values(g.bat[s]), arms = Object.entries(g.pit[s]);
    const bat = { ...sum(bats, ['pa', 'ab', 'h', 'hr', 'bb', 'k', 'tb']) };
    bat.xb = Math.max(0, bat.tb - bat.h - 3 * bat.hr); // extra bases that are not home runs (a triple counts twice)
    const first = arms.find(([, a]) => a.start);
    return { runs: g.runs[s], bat, starter: first?.[0], arms: { starter: sum(first ? [first[1]] : [], ARM), pen: sum(arms.filter(a => a !== first).map(a => a[1]), ARM) } };
  });
  const [y, m, d] = g.info.date.split('/');
  return { id: g.id, season: Number(y), date: `${y}-${m}-${d}`, teams: [g.info.visteam, g.info.hometeam].map(clubCode), park: g.info.site, sides,
    innings: Math.max(...Object.keys(g.outs).map(k => Number(k.split(':')[0]))) };
}
