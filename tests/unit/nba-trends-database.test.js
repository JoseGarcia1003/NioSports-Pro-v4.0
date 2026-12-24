// @vitest-environment node
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

let db;
beforeAll(async () => {
  db = new PGlite();
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;');
  for (const f of ['20261101211742_nba_player_games.sql', '20261224230612_nba_trend_inputs.sql']) await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  const add = (game, player, date, team, opp, season = '2026-27', minutes = 30) => db.query(
    `insert into nba_player_games(game_id,player_id,season,season_type,game_date,player_name,team,opponent,is_home,won,minutes,pts,reb,ast,fg3m,fg3a,fgm,fga,ftm,fta,oreb,dreb,stl,blk,tov,pf,plus_minus)
     values($1,$2,$3,'Regular Season',$4,'P'||$2::int,$5,$6,true,true,$7,21,5,4,3,7,8,15,2,5,1,4,1,0,2,2,0)`, [game, player, season, date, team, opp, minutes]);
  await add('0022500001', 1, '2025-11-01', 'MIA', 'BOS', '2025-26'); await add('0022600001', 1, '2026-10-20', 'BOS', 'ORL');
  await add('0022600001', 2, '2026-10-20', 'BOS', 'ORL'); await add('0022600002', 2, '2026-10-22', 'BOS', 'NYK', '2026-27', 0);
  await add('0022500002', 3, '2025-11-01', 'BOS', 'MIA', '2025-26'); await add('0022400001', 1, '2024-11-01', 'BOS', 'MIA', '2024-25');
}, 30000);
afterAll(() => db?.close());

it('returns current players of the teams with their games for other teams too', async () => {
  const { rows } = await db.query("select * from nba_trend_players(array['BOS'], '2025-26') order by player_id");
  // Player 3 has not played this season; the 2024-25 game is out of range; no zero-minute games.
  expect(rows.map(r => [r.player_id, r.games.length])).toEqual([[1, 2], [2, 1]]);
  expect(rows[0].games).toEqual([['0022600001', '2026-10-20', 'BOS', 'ORL', true, 30, 21, 5, 4, 3, '2026-27'], ['0022500001', '2025-11-01', 'MIA', 'BOS', true, 30, 21, 5, 4, 3, '2025-26']]);
});
it('adds up points and minutes per team game', async () => {
  const { rows } = await db.query("select * from nba_trend_teams('2026-27')");
  expect(rows).toEqual([{ team: 'BOS', games: [['0022600002', '2026-10-22', 'NYK', true, 21, 0, '2026-27'], ['0022600001', '2026-10-20', 'ORL', true, 42, 60, '2026-27']] }]);
});
it('is closed to visitors', async () => {
  const { rows } = await db.query("select has_function_privilege('anon','nba_trend_players(text[],text)','execute') a, has_function_privilege('authenticated','nba_trend_teams(text)','execute') b");
  expect(rows[0]).toEqual({ a: false, b: false });
});
