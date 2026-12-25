// @vitest-environment node
// The whole path against a real Postgres: save, settle, correct, and what each does to the balance.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, describe, it, expect, vi } from 'vitest';
vi.mock('$env/dynamic/private', () => ({ env: {} }));
import { preparePick, settlePicks, bankrollView } from '../../src/lib/server/bets.js';

let pg, db, n = 0;
const sql = f => readFileSync(`supabase/migrations/${f}`, 'utf8');
beforeAll(async () => {
  pg = new PGlite();
  await pg.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  for (const f of ['20260919225143_identity_billing_ledger.sql', '20261101211742_nba_player_games.sql', '20261224024348_nba_results.sql', '20261225000340_nba_complete_games.sql', '20261225221500_bankroll_picks.sql'].flatMap(f => (f.includes('complete') ? ['20261102012329_nba_players_positions.sql', f] : [f]))) await pg.exec(sql(f));
  db = client();
}, 60000);
afterAll(async () => { await pg?.close(); });

/** The few supabase-js calls the module uses, over PGlite. */
function client() {
  const run = async (q, v) => { try { return { data: (await pg.query(q, v)).rows.map(plain), error: null }; } catch (error) { return { data: null, error }; } };
  const plain = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? (/date|day/.test(k) ? v.toISOString().slice(0, 10) : v.toISOString()) : typeof v === 'bigint' ? Number(v) : v]));
  return {
    async rpc(name, args) {
      const keys = Object.keys(args);
      const r = await run(`select ${name === 'nba_teams_played' ? '*' : 'x'} from ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')}) x`, keys.map(k => (args[k] && typeof args[k] === 'object' && !Array.isArray(args[k]) ? JSON.stringify(args[k]) : args[k])));
      return name === 'nba_teams_played' || r.error ? r : { data: r.data[0].x, error: null };
    },
    from(table) {
      const where = [], values = []; let cols = '*', tail = '', one = false;
      const add = (k, op, v) => { values.push(v); where.push(`${k} ${op} $${values.length}`); return q; };
      const q = {
        select: c => { cols = c; return q; }, eq: (k, v) => add(k, '=', v), neq: (k, v) => add(k, '<>', v),
        in: (k, list) => { where.push(`${k} in (${list.map(v => { values.push(v); return `$${values.length}`; }).join(',')})`); return q; },
        not: k => { where.push(`${k} is not null`); return q; }, order: (k, o) => { tail += ` order by ${k} ${o.ascending ? 'asc' : 'desc'}`; return q; }, limit: x => { tail += ` limit ${x}`; return q; },
        maybeSingle: () => { one = true; return q; },
        then: (ok, ko) => run(`select ${cols} from ${table}${where.length ? ` where ${where.join(' and ')}` : ''}${tail}`, values).then(r => (one ? { ...r, data: r.data?.[0] ?? null } : r)).then(ok, ko)
      };
      return q;
    }
  };
}

const NOW = Date.parse('2026-12-26T06:00:00Z'), BEFORE = Date.parse('2026-12-25T20:00:00Z'), DAY = '2026-12-25';
const raw = (over = {}) => ({ id: 9, date: DAY, season: 2026, datetime: '2026-12-26T00:00:00Z', status: 'Final', status_state: 'final', period: 4, postseason: false,
  home_team: { abbreviation: 'BOS' }, visitor_team: { abbreviation: 'MIA' }, home_team_score: 100, visitor_team_score: 95,
  home_q1: 30, home_q2: 20, home_q3: 25, home_q4: 25, visitor_q1: 20, visitor_q2: 25, visitor_q3: 25, visitor_q4: 25, ...over });
const scheduled = raw({ status: 'x', status_state: 'scheduled', period: 0, home_team_score: 0, visitor_team_score: 0 });
const schedule = g => async () => ({ games: g ? [g] : [] });
const key = () => `operation-${String(++n).padStart(8, '0')}`;
const wallet = async uid => (await db.rpc('bankroll_snapshot', { p_user: uid })).data.wallet;
async function save(uid, selection, { stake = 1000, odds = 1.91, game = scheduled } = {}) {
  const pick = await preparePick(db, {}, { gameId: 9, day: DAY, ...selection }, { now: BEFORE, schedule: schedule(game) });
  const r = await db.rpc('bankroll_stake_pick', { p_user: uid, p_key: key(), p_amount: stake, p_odds: odds, p_note: 'n', p_pick: pick });
  expect(r.error).toBeNull();
  return r.data.tickets[0].id;
}
const user = async () => { const uid = `u${++n}`; await db.rpc('bankroll_apply', { p_user: uid, p_key: key(), p_kind: 'deposit', p_amount: 10000, p_ticket: null, p_odds: null, p_outcome: null, p_note: '' }); return uid; };

/** Two complete teams whose points add up to `home`/`visitor`; player 7 (BOS) as given. */
async function boxScore(star) {
  let id = 100;
  const row = (team, opp, home, player, pts, minutes) => pg.query(`insert into nba_player_games(game_id,player_id,season,season_type,game_date,player_name,team,opponent,is_home,won,minutes,pts,reb,ast,fg3m,fg3a,fgm,fga,ftm,fta,oreb,dreb,stl,blk,tov,pf,plus_minus)
    values('0022600001',$1,'2026-27','Regular Season',$2,$3,$4,$5,$6,true,$7,$8,5,5,0,0,0,0,$8,$8,0,5,1,1,1,1,0)`, [player, DAY, `P${player}`, team, opp, home, minutes, pts]);
  if (star != null) await row('BOS', 'MIA', true, 7, star, 40);
  for (let i = 0; i < 5; i++) await row('BOS', 'MIA', true, id++, star == null ? 20 : i ? 10 : 60 - star, i || star == null ? 48 : 40);
  for (let i = 0; i < 5; i++) await row('MIA', 'BOS', false, id++, 19, 48);
}
const player = { market: 'player', playerId: 7, stat: 'pts', side: 'over', line: 25.5 };
beforeEach(async () => {
  await pg.exec("delete from nba_player_games; delete from nba_results; update bankroll_tickets set status = 'void' where status = 'pending';");
  // His previous game: how the server knows name and team.
  await pg.query(`insert into nba_player_games(game_id,player_id,season,season_type,game_date,player_name,team,opponent,is_home,won,minutes,pts,reb,ast,fg3m,fg3a,fgm,fga,ftm,fta,oreb,dreb,stl,blk,tov,pf,plus_minus)
    values('0022600000',7,'2026-27','Regular Season','2026-12-23','Jayson Tatum','BOS','NYK',true,true,36,20,5,5,0,0,0,0,20,20,0,5,1,1,1,1,0)`);
});

describe('saving a pick', () => {
  const prepare = (selection, g = scheduled, now = BEFORE) => preparePick(db, {}, { gameId: 9, day: DAY, ...selection }, { now, schedule: schedule(g) });
  it('takes names, teams and times from our data and not from the request', async () => {
    expect(await prepare({ ...player, name: 'Fake', team: 'LAL', tipoff: 'x' })).toMatchObject({ name: 'Jayson Tatum', team: 'BOS', home: 'BOS', visitor: 'MIA', tipoff: '2026-12-26T00:00:00.000Z', late: false });
  });
  it('refuses finished games, other teams and other days', async () => {
    await expect(prepare({ market: 'winner', team: 'BOS' }, raw())).rejects.toMatchObject({ code: 'closed' });
    await expect(prepare({ market: 'winner', team: 'LAL' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(prepare({ market: 'winner', team: 'BOS', day: '2026-11-01' })).rejects.toMatchObject({ code: 'invalid' });
    await expect(prepare({ ...player, playerId: 12345 })).rejects.toMatchObject({ code: 'invalid' });
  });
  it('marks a bet saved after tip-off', async () => {
    expect(await prepare({ market: 'winner', team: 'BOS' }, raw({ status_state: 'in_progress', status: '2nd Qtr' }), Date.parse('2026-12-26T01:00:00Z'))).toMatchObject({ late: true });
  });
});

describe('settling', () => {
  const settle = (uid, g = raw()) => settlePicks(db, {}, { uid, now: NOW, schedule: schedule(g) });
  it('pays a winning team bet once, however many times it runs', async () => {
    const uid = await user(); await save(uid, { market: 'total', side: 'over', line: 190.5 });
    expect(await wallet(uid)).toMatchObject({ available_minor: 9000, reserved_minor: 1000 });
    const runs = await Promise.all([settle(uid), settle(uid)]);
    expect(runs[0].settled + runs[1].settled).toBe(1);
    expect(await wallet(uid)).toMatchObject({ available_minor: 10910, reserved_minor: 0, profit_minor: 910 });
    const { history, metrics } = await bankrollView(db, {}, uid, { settle: false });
    expect(history[0]).toMatchObject({ status: 'win', settled_by: 'auto', result: { actual: 195, score: [95, 100], source: 'balldontlie' } });
    expect(metrics.consistentWithLedger).toBe(true);
  });
  it('uses the stored final when the provider does not answer', async () => {
    const uid = await user(); await save(uid, { market: 'winner', team: 'MIA' });
    await pg.query(`insert into nba_results(game_id,season,game_date,home,visitor,home_pts,visitor_pts,counts) values(9,'2026-27','${DAY}','BOS','MIA',100,95,true)`);
    const r = await settlePicks(db, {}, { uid, now: NOW, schedule: async () => { throw new Error('down'); } });
    expect(r.settled).toBe(1);
    expect((await wallet(uid)).available_minor).toBe(9000);
  });
  it('leaves everything pending without a source, during the game, or when the game moved', async () => {
    const uid = await user(), id = await save(uid, { market: 'total', side: 'over', line: 190.5 });
    expect((await settlePicks(db, {}, { uid, now: NOW, schedule: async () => { throw new Error('down'); } })).settled).toBe(0);
    const live = await settle(uid, raw({ status_state: 'in_progress', status: '3rd Qtr', period: 3, home_team_score: 75, visitor_team_score: 70 }));
    expect(live).toMatchObject({ settled: 0, live: { [id]: { value: 145, standing: null, score: [70, 75], final: false } } });
    expect((await settle(uid, raw({ status_state: 'postponed', status: 'Postponed', period: 0 }))).live[id].review).toBe('postponed');
    expect((await wallet(uid)).reserved_minor).toBe(1000);
  });
  it('waits for the complete box score to settle a player, then pays it', async () => {
    const uid = await user(), id = await save(uid, player);
    expect((await settle(uid)).live[id]).toMatchObject({ final: true, review: null });
    await boxScore(31);
    expect((await settle(uid)).settled).toBe(1);
    expect((await wallet(uid)).profit_minor).toBe(910);
  });
  it('returns the stake when the player did not play', async () => {
    const uid = await user(); await save(uid, player);
    await boxScore(null);
    expect((await settle(uid)).settled).toBe(1);
    expect(await wallet(uid)).toMatchObject({ available_minor: 10000, reserved_minor: 0, profit_minor: 0, settled_stake_minor: 0 });
  });
  it('without a member it settles everybody, and never a manual ticket', async () => {
    const a = await user(), b = await user();
    await save(a, { market: 'winner', team: 'BOS' }); await save(b, { market: 'winner', team: 'MIA' });
    await db.rpc('bankroll_apply', { p_user: a, p_key: key(), p_kind: 'stake', p_amount: 500, p_ticket: null, p_odds: 2, p_outcome: null, p_note: 'manual' });
    expect((await settlePicks(db, {}, { now: NOW, schedule: schedule(raw()) })).settled).toBe(2);
    expect((await wallet(a)).reserved_minor).toBe(500);
  });
});

describe('correcting', () => {
  it('moves only the difference, once, and only for the owner', async () => {
    const uid = await user(), id = await save(uid, { market: 'winner', team: 'BOS' });
    await settlePicks(db, {}, { uid, now: NOW, schedule: schedule(raw()) });
    const args = { p_user: uid, p_key: key(), p_ticket: id, p_outcome: 'loss' };
    expect((await db.rpc('bankroll_correct', { ...args, p_user: 'other' })).error).toBeTruthy();
    expect((await db.rpc('bankroll_correct', args)).data.wallet).toMatchObject({ available_minor: 9000, profit_minor: -1000, settled_stake_minor: 1000 });
    expect((await db.rpc('bankroll_correct', args)).data.wallet.available_minor).toBe(9000);
    expect((await db.rpc('bankroll_correct', { ...args, p_key: key(), p_outcome: 'void' })).data.wallet).toMatchObject({ available_minor: 10000, profit_minor: 0, settled_stake_minor: 0 });
    expect((await db.rpc('bankroll_snapshot', { p_user: uid })).data.entries[0]).toMatchObject({ kind: 'correct', delta_minor: 1000 });
  });
  it('is closed to the browser', async () => {
    await pg.exec('set role authenticated');
    try { for (const q of ["select bankroll_correct('a','aaaaaaaaaaaaaaaa','b','win')", "select bankroll_settle_auto('b','win','{}')", "select bankroll_stake_pick('a','aaaaaaaaaaaaaaaa',1,2,'','{}')"]) await expect(pg.exec(q)).rejects.toThrow(/permission denied/); }
    finally { await pg.exec('reset role'); }
  });
});
