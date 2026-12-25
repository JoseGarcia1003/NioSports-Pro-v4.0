// Lets Node scripts import site modules that use the $lib alias.
import { register } from 'node:module';
const lib = new URL('../../src/lib/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) {
  if (!s.startsWith('$lib/')) return n(s, c);
  const path = s.slice(5);
  return n(${JSON.stringify(lib)} + (/\\.[a-z]+$/.test(path) ? path : path + '/index.js'), c);
}`));
