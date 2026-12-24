// Saves Wikipedia pages in a folder, skipping those already there.
//   node scripts/sports/fetch-wikipedia.mjs <folder> <file with one title per line>
// Behind a proxy: NODE_USE_ENV_PROXY=1. Requests go one by one with a pause.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { agentFor, fetchPages } from '../../src/lib/sports/core/wikipedia-api.js';
import { SITE } from '../../src/lib/product/page-meta.js';

const [folder, list] = process.argv.slice(2), PER_REQUEST = 40, PAUSE = 20, MAX_FAILURES = 40;
const path = title => join(folder, `${createHash('md5').update(title).digest('hex')}.json`);
const wait = seconds => new Promise(done => setTimeout(done, seconds * 1000));
mkdirSync(folder, { recursive: true });
let left = readFileSync(list, 'utf8').split('\n').filter(t => t && !existsSync(path(t))), failures = 0;
while (left.length && failures < MAX_FAILURES) {
  const { status, retryAfter, pages } = await fetchPages(left.slice(0, PER_REQUEST), { agent: agentFor(SITE), timeoutMs: 90000 });
  if (!pages.size) { failures++; const s = Math.max(retryAfter, 45) + 5; console.log(status, `espera ${s} s`); await wait(s); continue; }
  for (const [title, page] of pages) writeFileSync(path(title), JSON.stringify(page));
  left = left.filter(t => !pages.has(t)); failures = 0;
  console.log(`guardadas ${pages.size}, faltan ${left.length}`);
  if (left.length) await wait(PAUSE);
}
process.exitCode = left.length ? 1 : 0;
