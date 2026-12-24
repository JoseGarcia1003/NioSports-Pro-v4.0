// Reads Wikipedia pages through its public API the way its rules ask: one
// request at a time, up to 50 pages each, an honest identification and a pause
// whenever the service asks for it. Text is CC BY-SA 4.0: pages are credited.
const API = 'https://en.wikipedia.org/w/api.php';
export const LICENCE = 'CC BY-SA 4.0';
export const pageUrl = title => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
export const agentFor = site => `NioSportsBot/1.0 (+${site}; sports results)`;

/**
 * @param {string[]} titles up to 50
 * @returns {Promise<{ status: number, retryAfter: number, pages: Map<string, { asked: string, title?: string, rev?: number, at?: string, text?: string, missing?: true }> }>}
 *   pages by requested title; those that did not fit in the answer are left out
 */
export async function fetchPages(titles, { agent, fetchImpl = fetch, timeoutMs = 20000 }) {
  const body = new URLSearchParams({ format: 'json', formatversion: '2', action: 'query', prop: 'revisions', rvprop: 'content|timestamp|ids', rvslots: 'main', redirects: '1', maxlag: '5', titles: titles.join('|') });
  const res = await fetchImpl(API, { method: 'POST', headers: { 'User-Agent': agent, 'Content-Type': 'application/x-www-form-urlencoded', 'Accept-Encoding': 'gzip' }, body, signal: AbortSignal.timeout(timeoutMs) });
  const retryAfter = Number(res.headers.get('retry-after')) || 0, pages = new Map();
  if (!res.ok) return { status: res.status, retryAfter, pages };
  const answer = await res.json();
  if (answer.error) return { status: 503, retryAfter: retryAfter || 5, pages };
  const renamed = new Map([...(answer.query?.normalized ?? []), ...(answer.query?.redirects ?? [])].map(x => [x.from, x.to]));
  const found = new Map((answer.query?.pages ?? []).map(p => [p.title, p]));
  for (const asked of titles) {
    let title = asked;
    for (let i = 0; i < 4 && renamed.has(title); i++) title = renamed.get(title);
    const p = found.get(title), r = p?.revisions?.[0];
    if (p?.missing || p?.invalid) pages.set(asked, { asked, missing: true });
    else if (r) pages.set(asked, { asked, title: p.title, rev: r.revid, at: r.timestamp, text: r.slots.main.content });
  }
  return { status: 200, retryAfter, pages };
}
