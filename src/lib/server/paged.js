// Supabase's API returns at most 1,000 rows per request (default project limit)
// and gives no error when it cuts a longer answer. Anything that can exceed it
// must be read page by page.
export const PAGE_ROWS = 1000;

/** @param {() => any} query builds a fresh, deterministically ordered query */
export async function readAll(query, { pageRows = PAGE_ROWS, maxPages = 10 } = {}) {
  const rows = [];
  for (let page = 0; page < maxPages; page++) {
    const { data, error } = await query().range(page * pageRows, (page + 1) * pageRows - 1);
    if (error) return { data: null, error };
    rows.push(...(data || []));
    if ((data || []).length < pageRows) return { data: rows, error: null };
  }
  return { data: null, error: new Error('too_many_rows') };
}
