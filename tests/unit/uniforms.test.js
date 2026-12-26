import { describe, expect, it } from 'vitest';
import { TEAMS } from '../../src/lib/nba/season.js';
import { toTuple } from '../../src/lib/nba/results.js';
import { forPeriod, PERIODS, toTeamGame } from '../../src/lib/nba/team-props.js';
import { backName, jerseyNumber, leaders, topScorer, uniform } from '../../src/lib/product/uniforms.js';

describe('player and team artwork', () => {
  it('has a shirt for the 30 teams, with a readable number', () => {
    const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
    const unknown = uniform('XXX');
    for (const team of Object.keys(TEAMS)) {
      const { shirt, trim } = uniform(team);
      expect(shirt, team).not.toBe(unknown.shirt);
      const [a, b] = [lum(shirt), lum(trim)].sort((x, y) => y - x);
      expect((a + 0.05) / (b + 0.05), team).toBeGreaterThan(2);
    }
  });
  it('matches the number to the player and the team, and never guesses it', () => {
    expect(jerseyNumber('Luka Dončić', 'LAL')).toBe('77');
    expect(jerseyNumber('Luka Doncic', 'LAL')).toBe('77');
    expect(jerseyNumber('Luka Dončić', 'DAL')).toBeNull();
    expect(jerseyNumber('Nadie Conocido', 'LAL')).toBeNull();
    // Rosters and sportsbooks write these names in another way.
    expect([['Jakob Poeltl', 'TOR'], ['Svi Mykhailiuk', 'UTA'], ['Ronald Holland II', 'DET'], ['Ron Holland', 'DET'], ['Yang Hansen', 'POR']].map(p => jerseyNumber(...p))).toEqual(['19', '10', '5', '5', '16']);
  });
  it('writes the surname as it goes on the back', () => {
    expect(['Shai Gilgeous-Alexander', 'Michael Porter Jr.', 'Nenê'].map(backName)).toEqual(['Gilgeous-Alexander', 'Porter Jr.', 'Nenê']);
  });
  it('leaves out leaders with less than half of the games', () => {
    const players = [{ name: 'A', team: 'BOS', gp: 30, pts: 25, ast: 3 }, { name: 'B', team: 'BOS', gp: 4, pts: 40, ast: 20 }, { name: 'C', team: 'NYK', gp: 28, pts: 27, ast: 9 }];
    expect(topScorer(players, 'BOS').name).toBe('A');
    expect(topScorer(players, 'MIA')).toBeNull();
    expect(leaders(players, ['pts', 'ast', 'reb']).map(x => [x.key, x.player.name])).toEqual([['pts', 'C'], ['ast', 'C']]);
  });
});

describe('points by quarter and half', () => {
  const row = toTuple({ game_date: '2026-12-20', opponent: 'NYK', is_home: true, pts: 120, opp_pts: 115, season: '2026-27', own: [30, 25, 28, 27], opp: [22, 31, 27, 30] });
  it('reads the four quarters and both halves, without overtime', () => {
    const game = toTeamGame(row);
    expect(PERIODS.map(([id]) => id)).toEqual(['game', 'h1', 'h2', 'q1', 'q2', 'q3', 'q4']);
    expect(game.q2).toEqual({ pf: 25, pa: 31, total: 56 });
    expect(game.h2).toEqual({ pf: 55, pa: 57, total: 112 });
    expect(game.h1.total + game.h2.total).toBe(220);
    expect(game.total).toBe(235);
  });
  it('leaves out games stored without periods', () => {
    expect(forPeriod([toTeamGame(row.slice(0, 6))], 'q3')).toEqual([]);
  });
});
