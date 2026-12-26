// @vitest-environment node
import { beforeAll, afterAll, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { parseRows } from '../../src/lib/models/nba-props-model.js';

const DAY = '2026-12-23';
let db;

// Five players per team; `minutes` and `pts` are the team totals.
async function side(game, team, opp, home, { minutes = 240, pts = 100, date = DAY } = {}) {
  for (let i = 0; i < 5; i++) {
    const p = i === 0 ? pts - 4 * Math.floor(pts / 5) : Math.floor(pts / 5);
    const id = [...team].reduce((s, c) => s * 26 + c.charCodeAt(0) - 65, 0) * 10 + i + 1;
    await db.query(
      `insert into nba_player_games(game_id,player_id,season,season_type,game_date,player_name,team,opponent,is_home,won,minutes,pts,reb,ast,fg3m,fg3a,fgm,fga,ftm,fta,oreb,dreb,stl,blk,tov,pf,plus_minus)
       values($1,$2,'2026-27','Regular Season',$3,$4,$5,$6,$7,true,$8,$9,5,4,0,0,0,10,$9,$9,1,4,1,0,2,2,0)`,
      [game, id, date, `${team} ${i}`, team, opp, home, minutes / 5, p]);
  }
}
const final = (id, home, visitor, hp, vp, date = DAY) => db.query(
  "insert into nba_results(game_id,season,game_date,home,visitor,home_pts,visitor_pts,counts) values($1,'2026-27',$2,$3,$4,$5,$6,true)", [id, date, home, visitor, hp, vp]);
const teams = rows => rows.map(r => r.team).sort();

beforeAll(async () => {
  db = new PGlite();
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;alter default privileges grant all on tables to service_role;alter default privileges grant all on tables to anon;');
  for (const f of ['20261101210228_provider_cache', '20261101211742_nba_player_games', '20261101215102_nba_recent_player_games', '20261101220927_nba_team_allowed',
    '20261102012329_nba_players_positions', '20261102012743_nba_team_recent_games', '20261102173119_nba_season_stats', '20261224024348_nba_results',
    '20261224030635_nba_model_inputs', '20261225000340_nba_complete_games', '20261225203000_nba_forecast_inputs']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
  // Complete and equal to the final score.
  await side('0022600001', 'NYK', 'UTA', true, { pts: 110 }); await side('0022600001', 'UTA', 'NYK', false, { pts: 101 });
  await final(1, 'NYK', 'UTA', 110, 101);
  // Stored in the first quarter.
  await side('0022600002', 'LAL', 'DEN', true, { minutes: 25, pts: 18 }); await side('0022600002', 'DEN', 'LAL', false, { minutes: 24, pts: 22 });
  await final(2, 'LAL', 'DEN', 110, 132);
  // Last minute missing: enough minutes, but not the final points.
  await side('0022600003', 'MIL', 'MIN', true, { minutes: 236, pts: 96 }); await side('0022600003', 'MIN', 'MIL', false, { minutes: 236, pts: 102 });
  await final(3, 'MIL', 'MIN', 96, 104);
  // Full game whose final score has not arrived yet.
  await side('0022600004', 'BOS', 'POR', true, { pts: 120 }); await side('0022600004', 'POR', 'BOS', false, { pts: 99 });
  // Only one of the two teams.
  await side('0022600005', 'GSW', 'LAC', false);
  // Earlier complete game of a team whose last one is incomplete.
  await side('0022600006', 'LAL', 'SAC', true, { pts: 115, date: '2026-12-21' }); await side('0022600006', 'SAC', 'LAL', false, { pts: 105, date: '2026-12-21' });
}, 60000);
afterAll(() => db?.close());

it('keeps only games with both teams, full minutes and the final points', async () => {
  const { rows } = await db.query('select distinct game_id from nba_complete_player_games order by 1');
  expect(rows.map(r => r.game_id)).toEqual(['0022600001', '0022600004', '0022600006']);
});

it('falls back to the previous complete game for props and the model', async () => {
  for (const sql of ["nba_recent_player_games(array['LAL'])", "nba_model_player_history(array['LAL'], '2026-12-25')"]) {
    const { rows } = await db.query(`select * from ${sql}`);
    expect(rows).toHaveLength(5);
    for (const r of rows) expect(r.games.map(g => g[0])).toEqual(['2026-12-21']);
  }
});

it('leaves incomplete games out of team totals, season figures and settlement', async () => {
  const good = ['BOS', 'LAL', 'NYK', 'POR', 'SAC', 'UTA'];
  expect(teams((await db.query("select * from nba_model_team_games('2026-12-25')")).rows)).toEqual(good);
  expect(teams((await db.query("select * from nba_team_allowed('2026-27')")).rows)).toEqual(good);
  expect(teams((await db.query("select * from nba_team_season_games('2026-27')")).rows)).toEqual(good);
  expect(teams((await db.query("select * from nba_team_recent_games(array['LAL','MIN','NYK'])")).rows)).toEqual(['LAL', 'NYK']);
  expect((await db.query("select * from nba_player_season('2026-27')")).rows.every(r => r.gp === 1)).toBe(true);
  expect(teams((await db.query(`select * from nba_teams_played(array['${DAY}']::date[])`)).rows)).toEqual(['BOS', 'NYK', 'POR', 'UTA']);
});

it('brings the game back once the full box score arrives', async () => {
  await db.query("delete from nba_player_games where game_id='0022600002'");
  await side('0022600002', 'LAL', 'DEN', true, { pts: 110 }); await side('0022600002', 'DEN', 'LAL', false, { pts: 132 });
  const { rows } = await db.query("select * from nba_recent_player_games(array['LAL'])");
  expect(rows[0].games.map(g => g[0])).toEqual([DAY, '2026-12-21']);
});

it('is readable by the server only', async () => {
  const { rows } = await db.query("select has_table_privilege('anon','nba_complete_player_games','select') a, has_table_privilege('authenticated','nba_complete_player_games','select') b, has_table_privilege('service_role','nba_complete_player_games','select') s");
  expect(rows).toEqual([{ a: false, b: false, s: true }]);
});

it('gives the model one line per complete player-game before the day, and only to the server', async () => {
  const rows = async (since, before) => parseRows((await db.query('select nba_model_rows($1, $2) csv', [since, before])).rows[0].csv);
  const all = await rows('2026-12-01', '2026-12-24');
  expect(new Set(all.map(r => r.team))).toEqual(new Set((await db.query("select distinct team from nba_complete_player_games where game_date < '2026-12-24'")).rows.map(r => r.team)));
  for (const partial of ['MIL', 'GSW']) expect(all.map(r => r.team)).not.toContain(partial);
  expect(all.find(r => r.team === 'NYK')).toMatchObject({ date: DAY, opponent: 'UTA', home: true, minutes: 48, pts: 22, reb: 5, ast: 4, tov: 2, stl: 1, blk: 0 });
  expect(await rows('2026-10-01', DAY)).toEqual((await rows('2026-10-01', '2026-12-24')).filter(r => r.date < DAY));
  await db.exec('set role anon');
  try { await expect(db.query("select nba_model_rows('2026-12-01', '2026-12-24')")).rejects.toThrow(); } finally { await db.exec('reset role'); }
});

it('adds turnovers, steals and blocks at the end of each game of the board', async () => {
  const { rows } = await db.query("select games from nba_recent_player_games(array['NYK'], 5)");
  expect(rows[0].games[0].slice(9)).toEqual(['NYK', '0022600001', 2, 1, 0]);
});

it('keeps game lines append-only, taken before tip-off and private', async () => {
  const insert = fetched => db.query(`insert into nba_game_lines(event_id,fetched_at,commence_time,home,visitor,books) values('e',$1,'2026-12-25T00:00:00Z','A','B','[{"key":"x"}]')`, [fetched]);
  await db.exec('set role service_role');
  try {
    await insert('2026-12-24T17:00:00Z');
    await expect(insert('2026-12-25T01:00:00Z')).rejects.toThrow();
    await expect(db.exec("update nba_game_lines set home = 'C'")).rejects.toThrow();
    await expect(db.exec('delete from nba_game_lines')).rejects.toThrow();
  } finally { await db.exec('reset role'); }
  await db.exec('set role anon');
  try { await expect(db.exec('select * from nba_game_lines')).rejects.toThrow(); } finally { await db.exec('reset role'); }
});

it('the daily data check names each mismatch and fixes the home side of neutral games', async () => {
  for (const f of ['20261102002438_nba_signal_editions', '20261102025324_first_party_observability', '20261107014907_prediction_seal_ledger', '20261107015003_ingest_runs']) await db.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
  const day = '2026-12-10';
  await side('0022600101', 'DEN', 'IND', false, { pts: 110, date: day }); await side('0022600101', 'IND', 'DEN', false, { pts: 101, date: day });
  await final(101, 'IND', 'DEN', 101, 110, day);
  await final(102, 'ATL', 'MIA', 120, 110, day);
  await db.exec(readFileSync('supabase/migrations/20261226161000_nba_data_audit.sql', 'utf8'));
  const homes = (await db.query("select distinct team, is_home from nba_player_games where game_id = '0022600101' order by 1")).rows;
  expect(homes).toEqual([{ team: 'DEN', is_home: false }, { team: 'IND', is_home: true }]);
  const audit = async () => Object.fromEntries((await db.query("select nba_data_audit('2026-27') as a")).rows[0].a.issues.map(i => [i.check, i.sample]));
  const before = await audit();
  expect(before.missing_box).toEqual([`${day} MIA-ATL`]);
  expect(before.incomplete_box).toEqual([`${DAY} GSW-LAC`, `${DAY} MIL-MIN`]);
  expect(before.home_side).toBeUndefined();
  await db.exec("update nba_player_games set is_home = true where game_id = '0022600101'; update nba_player_games set fgm = fgm + 1, fga = fga + 1 where game_id = '0022600101' and player_name = 'DEN 1'");
  const after = await audit();
  expect(after.home_side).toEqual([`${day} DEN`]);
  expect(after.box_math).toContain(`${day} DEN 1`);
  await db.query("insert into ingest_runs(sport,kind,provider,trigger,status,started_at,details) values('nba','audit','nio-audit','cron','partial',now(),'{\"issues\":[]}')");
  expect((await db.query('select ops_health() as h')).rows[0].h.runs[0]).toMatchObject({ kind: 'audit', details: { issues: [] } });
  await db.exec('set role anon');
  try { await expect(db.query("select nba_data_audit('2026-27')")).rejects.toThrow(); } finally { await db.exec('reset role'); }
});
