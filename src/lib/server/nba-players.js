// Which of our players (NBA ids) each balldontlie player is.
import { matchPlayers } from '$lib/nba/bdl-stats.js';
import { readAll } from './paged.js';

/**
 * @param {{ bdlId: number, name: string, team: string|null }[]} players
 * @param {{ create?: boolean }} options create: give an id of ours to whoever is new (only when storing a game he played)
 * @returns {Promise<Map<number, number>>} our id by provider id; unknown players are left out unless created
 */
export async function linkPlayers(db, players, { create = false } = {}) {
  const list = [...new Map(players.map(p => [p.bdlId, p])).values()], out = new Map();
  if (!list.length) return out;
  const stored = await db.from('nba_player_links').select('bdl_id, player_id').in('bdl_id', list.map(p => p.bdlId));
  if (stored.error) throw Object.assign(new Error('db'), { code: 'database_read' });
  for (const r of stored.data || []) out.set(Number(r.bdl_id), r.player_id);
  const missing = list.filter(p => !out.has(p.bdlId));
  if (!missing.length) return out;
  const known = await readAll(() => db.from('nba_players').select('player_id, player_name, team').order('player_id'));
  if (known.error) throw Object.assign(new Error('db'), { code: 'database_read' });
  const matches = matchPlayers(missing, known.data);
  const rows = missing.filter(p => create || matches.has(p.bdlId)).map(p => ({ bdl_id: p.bdlId, player_id: matches.get(p.bdlId)?.player_id ?? null, player_name: p.name.slice(0, 80), method: matches.get(p.bdlId)?.method ?? 'new' }));
  if (!rows.length) return out;
  const linked = await db.rpc('nba_link_players', { p_players: rows });
  if (linked.error) throw Object.assign(new Error('db'), { code: 'database_write' });
  for (const r of linked.data || []) out.set(Number(r.bdl_id), r.player_id);
  return out;
}
