// @vitest-environment node
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, it } from 'vitest';
let db;
const file = name => readFileSync(name, 'utf8');
beforeAll(async () => {
  db = new PGlite();
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(file('schema.sql'));
  for (const m of ['20260919225143_identity_billing_ledger', '20261107021249_bankroll_limits', '20261225223000_account_erase', '20261226160000_billing_memberships']) await db.exec(file(`supabase/migrations/${m}.sql`));
}, 60000);
afterAll(() => db?.close());
const rows = async (sql, params) => (await db.query(sql, params)).rows;
async function fill(uid) {
  for (const [key, kind, amount, odds] of [['deposit', 'deposit', 1000, null], ['stake', 'stake', 100, 1.9]]) await db.query('select bankroll_apply($1,$2,$3,$4,null,$5,null,$6)', [uid, key.padEnd(16, '0'), kind, amount, odds, '']);
  await db.query("insert into bankroll_limits(user_id) values($1)", [uid]);
  await db.query("insert into bankroll_limit_events(user_id,request,applied,deferred) values($1,'{}','{}','{}')", [uid]);
  await db.query("insert into billing_accounts(user_id) values($1)", [uid]);
  await db.query("insert into billing_events(event_id,user_id,event_type,event_created) values($1,$1,'x',1)", [uid]);
  await db.query("insert into picks(user_id,home_team,away_team,period,bet_type,line) values($1,'H','A','FULL','OVER',210)", [uid]);
  await db.query("insert into bankroll_transactions(user_id,type,amount,balance) values($1,'deposit',1,1)", [uid]);
  await db.query("insert into user_profiles(id) values($1)", [uid]);
}
async function left(uid) {
  const tables = await rows("select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name) where c.table_schema='public' and t.table_type='BASE TABLE' and c.column_name='user_id'");
  const out = {};
  for (const { table_name: t } of tables) out[t] = Number((await rows(`select count(*) n from ${t} where user_id=$1`, [uid]))[0].n);
  out.user_profiles = Number((await rows('select count(*) n from user_profiles where id=$1', [uid]))[0].n);
  return out;
}

it('erases every table that belongs to the person and nobody else', async () => {
  await fill('gone'); await fill('stays');
  const before = await left('stays');
  expect(Object.values(await left('gone')).every(n => n > 0)).toBe(true); // a new table must be added to the fixture too
  await db.exec('set role service_role');
  try { await db.query("select account_erase('gone')"); } finally { await db.exec('reset role'); }
  expect(Object.values(await left('gone')).every(n => n === 0)).toBe(true);
  expect(await left('stays')).toEqual(before);
});
it('keeps the log of limit changes append-only for everything else', async () => {
  await expect(db.exec("delete from bankroll_limit_events where user_id='stays'")).rejects.toThrow(/append-only/);
  await expect(db.exec("update bankroll_limit_events set request='{}'")).rejects.toThrow(/append-only/);
});
it('refuses while a subscription is being charged, and changes nothing', async () => {
  await db.exec("update billing_accounts set subscription_status='active' where user_id='stays'");
  const before = await left('stays');
  await expect(db.query("select account_erase('stays')")).rejects.toThrow('Active subscription');
  expect(await left('stays')).toEqual(before);
});
it('cannot be called from the browser', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    try { await expect(db.query("select account_erase('stays')")).rejects.toThrow(/permission denied/); } finally { await db.exec('reset role'); }
  }
});
