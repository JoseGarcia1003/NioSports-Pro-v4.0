// @vitest-environment node
import { beforeAll, afterAll, it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

let db;
beforeAll(async () => {
  db = new PGlite();
  await db.exec('create role anon;create role authenticated;create role service_role bypassrls;alter default privileges grant all on tables to service_role;');
  const migrate = f => db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'));
  await migrate('20261101210228_provider_cache.sql'); await migrate('20261101211742_nba_player_games.sql');
  await db.query('insert into provider_cache(key, payload) values($1, $2)', ['niosports:odds:nba:player-points:v1', JSON.stringify({
    events: { e1: { fetchedAt: '2026-12-20T19:00:00Z', commenceTime: '2026-12-21T00:00:00Z' } },
    players: { 'luka doncic': { name: 'Luka Dončić', eventId: 'e1', consensus: 33.5, books: [{ key: 'a' }] }, ghost: { name: 'Ghost', eventId: 'gone', consensus: 9.5, books: [{ key: 'a' }] } } })]);
  await migrate('20261224040000_nba_model_inputs.sql');
  const add = (game, player, date, team, opp, minutes = 30, season = '2026-27') => db.query(
    `insert into nba_player_games(game_id,player_id,season,season_type,game_date,player_name,team,opponent,is_home,won,minutes,pts,reb,ast,fg3m,fg3a,fgm,fga,ftm,fta,oreb,dreb,stl,blk,tov,pf,plus_minus)
     values($1,$2,$3,'Regular Season',$4,'P',$5,$6,true,true,$7,21,5,4,3,7,8,15,2,5,1,4,1,0,2,2,0)`, [game, player, season, date, team, opp, minutes]);
  await add('0022600001', 1, '2026-10-20', 'BOS', 'ORL'); await add('0022600001', 2, '2026-10-20', 'BOS', 'ORL');
  await add('0022600002', 1, '2026-10-22', 'BOS', 'NYK'); await add('0022600002', 2, '2026-10-22', 'BOS', 'NYK', 0);
  await add('0022600003', 1, '2026-10-24', 'BOS', 'MIA');
  await add('0022500900', 3, '2026-03-01', 'BOS', 'MIA', 30, '2025-26');
}, 30000);
afterAll(() => db?.close());

it('returns history strictly before the day, without unplayed games or players of a past season', async () => {
  const { rows } = await db.query("select * from nba_model_player_history(array['BOS'], '2026-10-24')");
  expect(rows.map(r => [r.player_id, r.games.length]).sort()).toEqual([[1, 2], [2, 1]]);
  expect(rows.find(r => r.player_id === 1).games[0]).toEqual(['2026-10-22', 30, 21, 5, 4, 3, 15, 7, 5]);
});

it('adds up team totals and possessions before the day', async () => {
  const { rows } = await db.query("select * from nba_model_team_games('2026-10-22')");
  const bos = rows.find(r => r.team === 'BOS').games;
  expect(bos).toHaveLength(2);
  expect(bos[0]).toEqual(['2026-10-20', 'ORL', 42, 10, 8, 6, 36.4]);
});

it('rescues the lines that were only in the cache', async () => {
  const { rows } = await db.query('select event_id, player_key, consensus from nba_player_lines');
  expect(rows).toEqual([{ event_id: 'e1', player_key: 'luka doncic', consensus: '33.5' }]);
});

it('keeps sportsbook lines append-only, taken before tip-off and private', async () => {
  const insert = (fetched, start = '2026-12-25T00:00:00Z') => db.query(`insert into nba_player_lines(event_id,market,player_key,fetched_at,player_name,commence_time,consensus,books) values('e','player_points','p',$1,'P',$2,20.5,'[{"key":"x"}]')`, [fetched, start]);
  await db.exec('set role service_role');
  try {
    await insert('2026-12-24T17:00:00Z');
    await expect(insert('2026-12-25T01:00:00Z')).rejects.toThrow();
    await expect(db.exec('update nba_player_lines set consensus = 1')).rejects.toThrow();
    await expect(db.exec('delete from nba_player_lines')).rejects.toThrow();
  } finally { await db.exec('reset role'); }
  await db.exec('set role anon');
  try { await expect(db.exec('select * from nba_player_lines')).rejects.toThrow(); await expect(db.exec("select nba_model_team_games('2026-10-22')")).rejects.toThrow(); } finally { await db.exec('reset role'); }
});
