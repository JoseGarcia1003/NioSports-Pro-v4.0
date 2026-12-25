import { error } from '@sveltejs/kit';
export function load({ params }) {
  if (!/^\d{1,12}$/.test(params.id)) error(404);
  return { id: Number(params.id) };
}
