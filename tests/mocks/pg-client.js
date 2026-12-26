// The few supabase-js calls the server modules use, over a real Postgres (PGlite).
const TABLE_FUNCTIONS = ['nba_teams_played', 'nba_box_status', 'nba_link_players'];
const day = d => d.toISOString().slice(0, 10);

export function pgClient(pg) {
  const plain = r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? (/(date|day)$/.test(k) ? day(v) : v.toISOString()) : typeof v === 'bigint' ? Number(v) : v]));
  const run = async (q, v) => { try { return { data: (await pg.query(q, v)).rows.map(plain), error: null }; } catch (error) { return { data: null, error }; } };
  const value = v => (v && typeof v === 'object' && !(v instanceof Date) ? JSON.stringify(v) : v);
  return {
    async rpc(name, args) {
      const keys = Object.keys(args), rows = TABLE_FUNCTIONS.includes(name);
      const r = await run(`select ${rows ? '*' : 'x'} from ${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')}) x`, keys.map(k => (name !== 'nba_link_players' && Array.isArray(args[k]) ? args[k] : value(args[k]))));
      return rows || r.error ? r : { data: r.data[0].x, error: null };
    },
    from(table) {
      const where = [], values = []; let cols = '*', order = [], tail = '', one = false;
      const add = (k, op, v) => { values.push(v); where.push(`${k} ${op} $${values.length}`); return q; };
      async function insert(input, conflict = '') {
        for (const row of [input].flat()) {
          const keys = Object.keys(row);
          const r = await run(`insert into ${table}(${keys.join(',')}) values(${keys.map((_, i) => `$${i + 1}`).join(',')}) ${conflict && conflict(keys)}`, keys.map(k => value(row[k])));
          if (r.error) return { data: null, error: r.error };
        }
        return { data: null, error: null };
      }
      const q = {
        select: c => { cols = c; return q; }, eq: (k, v) => add(k, '=', v), neq: (k, v) => add(k, '<>', v),
        in: (k, list) => { where.push(`${k} in (${list.map(v => { values.push(v); return `$${values.length}`; }).join(',')})`); return q; },
        not: k => { where.push(`${k} is not null`); return q; },
        order: (k, o) => { order.push(`${k} ${o?.ascending === false ? 'desc' : 'asc'}`); return q; },
        limit: x => { tail = ` limit ${x}`; return q; }, range: (a, b) => { tail = ` limit ${b - a + 1} offset ${a}`; return q; },
        maybeSingle: () => { one = true; return q; },
        insert: rows => insert(rows),
        upsert: (rows, { onConflict, ignoreDuplicates } = {}) => insert(rows, keys => `on conflict (${onConflict}) do ${ignoreDuplicates ? 'nothing' : `update set ${keys.map(k => `${k} = excluded.${k}`).join(',')}`}`),
        then: (ok, ko) => run(`select ${cols} from ${table}${where.length ? ` where ${where.join(' and ')}` : ''}${order.length ? ` order by ${order.join(',')}` : ''}${tail}`, values).then(r => (one ? { ...r, data: r.data?.[0] ?? null } : r)).then(ok, ko)
      };
      return q;
    }
  };
}
