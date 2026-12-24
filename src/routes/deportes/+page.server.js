import { env } from '$env/dynamic/private';
import { feedStatus } from '$lib/server/feed-status.js';

// Rendered on the server so the cards arrive with the HTML.
export async function load() {
  return { sports: (await feedStatus(env)).map(s => ({ ...s, kinds: s.kinds.map(k => ({ kind: k.kind, state: k.state })) })) };
}
