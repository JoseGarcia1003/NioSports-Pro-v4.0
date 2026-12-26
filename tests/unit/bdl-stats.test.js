import { describe, expect, it } from 'vitest';
import { compareBoxes, completeBox, matchPlayers, minutes, ownGameId, playerLine, returnDay, teamCode, tookTheCourt, toInjury } from '../../src/lib/nba/bdl-stats.js';

const stat = (o = {}) => ({ id: 1, min: '31:42', pts: 20, reb: 5, ast: 4, fg3m: 2, fg3a: 5, fgm: 8, fga: 15, ftm: 2, fta: 2, oreb: 1, dreb: 4, stl: 1, blk: 0, turnover: 3, pf: 2, plus_minus: 6,
  player: { id: 434, first_name: 'Jayson', last_name: 'Tatum', position: 'F' }, team: { id: 2, abbreviation: 'BOS' }, game: { id: 9 }, ...o });

describe('provider statistics', () => {
  it('reads minutes in every format and rounds them like the stored ones', () => {
    expect(['31', '31:42', '00:12', 'PT31M42.00S', '', null, '0'].map(minutes)).toEqual([31, 32, 0, 32, 0, 0, 0]);
    expect(minutes('DNP')).toBeNull();
  });
  it('keeps a missing statistic missing and drops a line without player or team', () => {
    expect(playerLine(stat())).toMatchObject({ bdlId: 434, name: 'Jayson Tatum', team: 'BOS', minutes: 32, tov: 3 });
    expect(playerLine(stat({ blk: null })).blk).toBeNull();
    expect(playerLine(stat({ player: null }))).toBeNull();
    expect(playerLine(stat({ team: { id: 99 } }))).toBeNull();
    expect(teamCode(null, 14)).toBe('LAL');
  });
  it('tells who took the court from a line of zeros', () => {
    const zeros = Object.fromEntries(['pts', 'reb', 'ast', 'fg3m', 'fg3a', 'fgm', 'fga', 'ftm', 'fta', 'oreb', 'dreb', 'stl', 'blk', 'turnover', 'pf', 'plus_minus'].map(k => [k, 0]));
    expect(tookTheCourt(playerLine(stat({ ...zeros, min: '00' })))).toBe(false);
    expect(tookTheCourt(playerLine(stat({ ...zeros, min: '00', pf: 1 })))).toBe(true);
  });
  it('accepts a game only when both teams are whole and add up to the final score', () => {
    const five = (team, pts) => Array.from({ length: 5 }, () => ({ team, minutes: 48, pts }));
    const result = { home: 'BOS', visitor: 'MIA', home_pts: 100, visitor_pts: 95 };
    expect(completeBox([...five('BOS', 20), ...five('MIA', 19)], result)).toBe(true);
    expect(completeBox([...five('BOS', 20), ...five('MIA', 18)], result)).toBe(false);
    expect(completeBox(five('BOS', 20), result)).toBe(false);
  });
  it('makes game ids that are never an NBA one', () => {
    expect(ownGameId(21718335)).toBe('9021718335');
    expect(ownGameId(1e9)).toBeNull();
  });
});

describe('who is who', () => {
  const known = [{ player_id: 1, player_name: 'Jimmy Butler III', team: 'GSW' }, { player_id: 2, player_name: 'Nic Claxton', team: 'BKN' }, { player_id: 3, player_name: 'Jalen Williams', team: 'OKC' }, { player_id: 4, player_name: 'Jaylin Williams', team: 'OKC' }, { player_id: 5, player_name: 'Luka Dončić', team: 'LAL' }];
  it('ignores accents and suffixes, and accepts a nickname only without doubt', () => {
    const m = matchPlayers([{ bdlId: 10, name: 'Jimmy Butler', team: 'GSW' }, { bdlId: 20, name: 'Nicolas Claxton', team: 'BKN' }, { bdlId: 50, name: 'Luka Doncic', team: 'DAL' }, { bdlId: 60, name: 'J. Williams', team: 'OKC' }, { bdlId: 70, name: 'Somebody New', team: 'OKC' }], known);
    expect(Object.fromEntries(m)).toEqual({ 10: { player_id: 1, method: 'name' }, 20: { player_id: 2, method: 'similar' }, 50: { player_id: 5, method: 'name' } });
  });
});

describe('comparison with the official box scores', () => {
  const ours = { player_id: 1, player_name: 'A', minutes: '31.00', pts: 20, reb: 5, ast: 4, fg3m: 2, fg3a: 5, fgm: 8, fga: 15, ftm: 2, fta: 2, oreb: 1, dreb: 4, stl: 1, blk: 0, tov: 3, pf: 2 };
  it('says exactly what differs', () => {
    expect(compareBoxes([ours], [{ ...ours, minutes: 32 }])).toEqual({ players: 1, wrong: 0, examples: [] });
    expect(compareBoxes([ours], [{ ...ours, minutes: 31, ast: 5 }]).examples).toEqual(['A: ast 4/5']);
    expect(compareBoxes([ours], [{ ...ours, player_id: null, minutes: 31 }]).wrong).toBe(2);
  });
});

describe('injuries', () => {
  const raw = (o = {}) => ({ player: { id: 434, first_name: 'Jayson', last_name: 'Tatum', team_id: 2 }, return_date: 'Dec 28', description: 'Tatum (ankle)…', status: 'Out', ...o });
  it('understands the status and the day of return', () => {
    expect(toInjury(raw(), '2026-12-26')).toMatchObject({ bdlId: 434, team: 'BOS', kind: 'out', returnDay: '2026-12-28' });
    expect(['Out For Season', 'Doubtful', 'Day-To-Day', 'Questionable', 'Probable', 'Rest'].map(status => toInjury(raw({ status }), '2026-12-26').kind)).toEqual(['out', 'doubtful', 'questionable', 'questionable', 'probable', 'other']);
    expect(toInjury(raw({ status: '' }), '2026-12-26')).toBeNull();
  });
  it('places the day in the right year and invents nothing', () => {
    expect(returnDay('Jan 3', '2026-12-26')).toBe('2027-01-03');
    expect(returnDay('Dec 30', '2027-01-02')).toBe('2026-12-30');
    expect(['TBD', 'Feb 31', null].map(t => returnDay(t, '2026-12-26'))).toEqual([null, null, null]);
  });
});
