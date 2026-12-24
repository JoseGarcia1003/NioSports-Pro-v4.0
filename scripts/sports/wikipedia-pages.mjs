// Pages saved by fetch-wikipedia.mjs: requested title → { title, rev, at, text }.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
export const readPages = folder => new Map(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(folder, f), 'utf8'))).filter(p => p.text).map(p => [p.asked, p]));
