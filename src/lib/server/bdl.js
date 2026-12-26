// Requests to balldontlie's paid endpoints (player statistics and injuries). The
// same key serves both plans: until the account has ALL-STAR they answer 401, so
// one refusal closes them for a while and the site goes on without them. Nothing
// has to be switched on: the first answer after the upgrade opens them.
const BASE = 'https://api.balldontlie.io/v1/';
const PLAN_KEY = 'nba:plan';
const RETRY_MS = 30 * 60 * 1000;
const fail = code => Object.assign(new Error(code), { code });

/**
 * Every row of a list, page by page.
 * @param {{ apiKey: string, store: any, now?: number, force?: boolean, maxPages?: number, timeoutMs?: number, fetchImpl?: typeof fetch }} options
 *   force: ask even if the plan was refused a moment ago (the owner's button)
 */
export async function readPaid(path, params, { apiKey, store, now = Date.now(), force = false, maxPages = 5, timeoutMs = 6000, fetchImpl = fetch }) {
  if (!apiKey) throw fail('no_configured_provider');
  const plan = await store.get(PLAN_KEY).catch(() => null);
  if (plan && !plan.open && !force && now - Date.parse(plan.at) < RETRY_MS) throw fail('plan_required');
  const mark = open => (plan?.open === open && open ? null : store.put(PLAN_KEY, { open, at: new Date(now).toISOString() }).catch(() => {}));
  const rows = [];
  let cursor = null;
  for (let page = 0; page < maxPages; page++) {
    const q = new URLSearchParams([...params, ['per_page', '100'], ...(cursor ? [['cursor', String(cursor)]] : [])]);
    let res;
    try { res = await fetchImpl(`${BASE}${path}?${q}`, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(timeoutMs) }); }
    catch (e) { throw fail(e?.name === 'TimeoutError' ? 'timeout' : 'network'); }
    if (res.status === 401 || res.status === 403) { await mark(false); throw fail('plan_required'); }
    if (!res.ok) throw fail(`http_${res.status}`);
    const body = await res.json().catch(() => null);
    if (!Array.isArray(body?.data)) throw fail('invalid_payload');
    if (!page) await mark(true);
    rows.push(...body.data);
    cursor = body.meta?.next_cursor ?? null;
    if (!cursor) return rows;
  }
  throw fail('too_many_pages'); // a cut list must never pass for a whole one
}
