// @vitest-environment node
// Statistics and injuries from the provider to a real Postgres: what is stored, what is refused and what a repeat changes.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { pgClient } from '../mocks/pg-client.js';
import { syncBoxScores, liveBox, liveLines } from '../../src/lib/server/nba-box.js';
import { injuriesOf, loadInjuries } from '../../src/lib/server/nba-injuries.js';

let pg, db;
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for (const f of ['20261101211742_nba_player_games', '20261102012329_nba_players_positions', '20261224024348_nba_results', '20261225000340_nba_complete_games', '20261226160000_balldontlie_players']) await pg.exec(readFileSync(`supabase/migrations/${f}.sql`, 'utf8'));
  await pg.exec('create table ingest_runs(id int generated always as identity, sport text, kind text, provider text, trigger text, status text, started_at timestamptz, records_in int, records_valid int, records_rejected int, data_as_of text, error_code text, details jsonb);');
  db = pgClient(pg);
}, 60000);
afterAll(async () => { await pg?.close(); });

const NOW = Date.parse('2026-12-26T10:00:00Z'), TODAY = '2026-12-26';
const memory = () => { const m = new Map(); return { m, get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, lock: async () => true }; };
const TEAM = { BOS: 2, MIA: 16 };
// Five men per team, 48 minutes and 20 or 19 points each: 100-95. Ids: Boston 1-5, Miami 11-15.
const men = [...[1, 2, 3, 4, 5].map(i => [i, 'BOS', 20]), ...[11, 12, 13, 14, 15].map(i => [i, 'MIA', 19])];
const line = (game, [i, team, pts], o = {}) => ({ min: '48:00', pts, fgm: 8, fg3m: pts - 16, fg3a: 9, fga: 20, ftm: 0, fta: 0, oreb: 1, dreb: 4, reb: 5, ast: 3, stl: 1, blk: 0, turnover: 2, pf: 2, plus_minus: team === 'BOS' ? 5 : -5,
  player: { id: 1000 + i, first_name: 'Man', last_name: `Number${String.fromCharCode(96 + i)}`, position: 'G' }, team: { id: TEAM[team], abbreviation: team }, game: { id: game }, ...o });
const box = game => men.map(m => line(game, m));
/** The provider: answers by path; `rows` may be a function of the asked game ids. */
const provider = (rows, status = 200) => vi.fn(async url => {
  const u = new URL(url), ids = u.searchParams.getAll('game_ids[]').map(Number);
  const data = typeof rows === 'function' ? rows(ids, u) : rows;
  return new Response(JSON.stringify(status === 200 ? { data, meta: { per_page: 100 } } : { error: 'x' }), { status });
});
const sync = (fetchImpl, o = {}) => syncBoxScores(db, { today: TODAY, apiKey: 'k', store: memory(), now: NOW, fetchImpl, ...o });
const result = (id, day, o = {}) => pg.query(`insert into nba_results(game_id,season,game_date,home,visitor,home_pts,visitor_pts,counts) values($1,'2026-27',$2,'BOS','MIA',100,95,$3)`, [id, day, o.counts ?? true]);
const official = async (gameId, day, list = men) => { for (const [i, team, pts] of list) await pg.query(`insert into nba_player_games(game_id,player_id,season,season_type,game_date,player_name,team,opponent,is_home,won,minutes,pts,reb,ast,fg3m,fg3a,fgm,fga,ftm,fta,oreb,dreb,stl,blk,tov,pf)
  values($1,$2,'2026-27','Regular Season',$3,$4,$5,$6,$7,$7,48,$8,5,3,$9,9,8,20,0,0,1,4,1,0,2,2)`, [gameId, i, day, `Man Number${String.fromCharCode(96 + i)}`, team, team === 'BOS' ? 'MIA' : 'BOS', team === 'BOS', pts, pts - 16]); };
const games = async () => (await pg.query('select game_id, source, count(*)::int n, sum(pts)::int pts from nba_complete_player_games group by 1,2 order by 1')).rows;

beforeEach(async () => {
  await pg.exec('truncate nba_player_games, nba_results, nba_players, nba_player_links, nba_injury_reports, ingest_runs');
  for (const [i, team] of men) await pg.query(`insert into nba_players(player_id,player_name,team,position,season) values($1,$2,$3,'G','2026-27')`, [i, `Man Number${String.fromCharCode(96 + i)}`, team]);
});

describe('storing finished games', () => {
  it('checks the provider against the official games, then stores the missing one with our player ids', async () => {
    await result(8, '2026-12-23'); await official('0022600008', '2026-12-23'); await result(9, '2026-12-25');
    expect(await sync(provider(ids => ids.flatMap(box)))).toMatchObject({ status: 'ok', games: 1, stored: 10 });
    expect(await games()).toEqual([{ game_id: '0022600008', source: 'stats.nba.com', n: 10, pts: 195 }, { game_id: '9000000009', source: 'balldontlie', n: 10, pts: 195 }]);
    expect((await pg.query("select player_id, won, is_home, opponent, minutes::int m from nba_player_games where game_id='9000000009' and player_id in (1,11) order by 1")).rows)
      .toEqual([{ player_id: 1, won: true, is_home: true, opponent: 'MIA', m: 48 }, { player_id: 11, won: false, is_home: false, opponent: 'BOS', m: 48 }]);
    const run = (await pg.query('select * from ingest_runs')).rows[0];
    expect(run).toMatchObject({ provider: 'balldontlie', status: 'ok', data_as_of: '2026-12-25', details: { check: { ok: true, players: 10, wrong: 0 } } });
  });
  it('stores nothing when the provider contradicts the official box scores', async () => {
    await result(8, '2026-12-23'); await official('0022600008', '2026-12-23'); await result(9, '2026-12-25');
    expect(await sync(provider(ids => ids.flatMap(g => men.map(m => line(g, m, { ast: 7 })))))).toMatchObject({ status: 'failed', error: 'sources_disagree', stored: 0 });
    expect(await games()).toHaveLength(1);
  });
  it('waits for a game that does not add up yet and refuses impossible lines', async () => {
    await result(9, '2026-12-25');
    expect(await sync(provider(ids => ids.flatMap(box).slice(1)))).toMatchObject({ status: 'partial', stored: 0, skipped: 1 });
    expect(await sync(provider(ids => ids.flatMap(g => men.map((m, i) => line(g, m, i ? {} : { reb: 9 })))))).toMatchObject({ status: 'partial', stored: 0, skipped: 1 });
    expect(await games()).toEqual([]);
  });
  it('completes a game half sent by the PC under the same id', async () => {
    await result(9, '2026-12-25'); await official('0022600009', '2026-12-25', men.slice(0, 6));
    expect(await sync(provider(ids => ids.flatMap(box)))).toMatchObject({ games: 1 });
    expect(await games()).toEqual([{ game_id: '0022600009', source: 'balldontlie', n: 10, pts: 195 }]);
  });
  it('gives a new player one id for good and lists his position', async () => {
    await pg.exec('delete from nba_players where player_id = 5');
    await result(8, '2026-12-24'); await result(9, '2026-12-25');
    await sync(provider(ids => ids.flatMap(box)));
    const rows = (await pg.query("select distinct player_id from nba_player_games where player_name = 'Man Numbere'")).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].player_id).toBeGreaterThanOrEqual(1900000000);
    expect((await pg.query('select position, source from nba_players where player_id = $1', [rows[0].player_id])).rows).toEqual([{ position: 'G', source: 'balldontlie' }]);
  });
  it('reads recent games again for corrections, but not at once, and leaves out the Cup final', async () => {
    await result(9, '2026-12-25'); await result(10, '2026-12-24', { counts: false });
    const first = provider(ids => ids.flatMap(box)); await sync(first);
    expect(first.mock.calls.map(c => new URL(c[0]).searchParams.getAll('game_ids[]'))).toEqual([['9']]);
    const again = provider(ids => ids.flatMap(box)); await sync(again);
    expect(again).not.toHaveBeenCalled();
    // The next morning one assist was corrected.
    await sync(provider(ids => ids.flatMap(g => men.map((m, i) => line(g, m, i ? {} : { ast: 4 })))), { now: NOW + 11 * 3600e3 });
    expect((await pg.query('select ast from nba_player_games where player_id = 1')).rows).toEqual([{ ast: 4 }]);
  });
  it('without the plan it stores nothing, leaves no failure and does not insist', async () => {
    await result(9, '2026-12-25');
    const store = memory(), refuses = provider([], 401);
    expect(await sync(refuses, { store })).toMatchObject({ status: 'skipped', error: 'plan_required' });
    await sync(refuses, { store }); expect(refuses).toHaveBeenCalledTimes(1);
    // The owner's button asks again; the first answer opens the plan for everyone.
    expect(await sync(provider(ids => ids.flatMap(box)), { store, trigger: 'manual' })).toMatchObject({ games: 1 });
    expect(store.m.get('nba:plan').open).toBe(true);
    expect((await pg.query('select status from ingest_runs')).rows).toEqual([{ status: 'ok' }]);
  });
});

describe('a game being played', () => {
  const game = (o = {}) => ({ id: 9, period: 3, status_state: 'in_progress', home_team: { abbreviation: 'BOS' }, visitor_team: { abbreviation: 'MIA' }, home_team_score: 100, visitor_team_score: 95, ...o });
  it('shares one copy for a while and is final only on a finished game that adds up', async () => {
    const store = memory(), api = provider(box(9)), read = (g, now = NOW, f = api) => liveLines(db, 'k', g, { store, now, fetchImpl: f });
    expect((await read(game())).final).toBe(false);
    await read(game(), NOW + 20000); expect(api).toHaveBeenCalledTimes(1);
    const done = await read(game({ status_state: 'final', period: 4 }), NOW + 60000);
    expect(done.final).toBe(true);
    expect(liveBox(done, 'BOS', 'MIA').home[0]).toMatchObject({ id: 1, pts: 20, min: 48 });
    expect((await liveLines(db, 'k', game({ status_state: 'final', home_team_score: 102 }), { store: memory(), now: NOW, fetchImpl: api })).final).toBe(false);
    expect(await liveLines(db, 'k', game({ period: 0 }), { store: memory(), now: NOW, fetchImpl: api })).toBeNull();
  });
});

describe('injury report', () => {
  const hurt = (i, status, o = {}) => ({ player: { id: 1000 + i, first_name: 'Man', last_name: `Number${String.fromCharCode(96 + i)}`, team_id: 2 }, status, return_date: 'Dec 28', description: 'x', ...o });
  const load = (store, f, o = {}) => loadInjuries(db, 'k', { store, now: NOW, fetchImpl: f, ...o });
  it('keeps one copy for the site and the record of the day', async () => {
    const store = memory(), api = provider([hurt(2, 'Day-To-Day'), hurt(1, 'Out')]);
    const report = await load(store, api, { refresh: true, trigger: 'cron' });
    expect(injuriesOf(report, ['MIA', 'BOS']).teams).toMatchObject({ MIA: [], BOS: [{ id: 1, kind: 'out', returnDay: '2026-12-28' }, { id: 2, kind: 'questionable' }] });
    await load(store, api); expect(api).toHaveBeenCalledTimes(1);
    await load(store, provider([hurt(2, 'Out')]), { now: NOW + 3600e3 });
    const kept = (await pg.query('select player_id, status, first_seen_at < last_seen_at as later from nba_injury_reports order by 1, 2')).rows;
    expect(kept).toEqual([{ player_id: 1, status: 'Out', later: false }, { player_id: 2, status: 'Day-To-Day', later: false }, { player_id: 2, status: 'Out', later: false }]);
  });
  it('is unknown, never empty, when the source fails for long', async () => {
    const store = memory();
    expect(await load(store, provider([], 401))).toBeNull();
    expect(injuriesOf(null, ['BOS'])).toBeNull();
    await load(store, provider([hurt(1, 'Out')]), { refresh: true, trigger: 'manual' });
    expect((await load(store, provider([]), { now: NOW + 3600e3 })).players).toHaveLength(1);
    expect(await load(store, provider([], 500), { now: NOW + 13 * 3600e3 })).toBeNull();
  });
});
