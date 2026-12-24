import { redirect } from '@sveltejs/kit';
// The old workspace stays only as a demonstration; the real pages live in /deportes/tenis.
export const load = ({ url }) => { if (url.searchParams.get('demo') !== '1') redirect(307, '/deportes/tenis'); };
