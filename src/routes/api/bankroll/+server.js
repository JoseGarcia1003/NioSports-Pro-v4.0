import { tr, msg } from '$lib/i18n';
import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { requireIdentity } from '$lib/server/identity.js';
import { adminDatabase } from '$lib/server/entitlements.js';
import { loadLimitState, recentTickets } from '$lib/server/bankroll-limits.js';
import { effectiveLimits, checkStake } from '$lib/bankroll/responsible.js';
import { bankrollView, preparePick } from '$lib/server/bets.js';
import { pickTitle } from '$lib/bankroll/picks.js';

const NO_STORE = { 'Cache-Control': 'no-store' };

// Opening the page settles the bets whose result is already known.
export async function GET({ request }) {
  const { uid } = await requireIdentity(request);
  try { return json(await bankrollView(adminDatabase(), env, uid), { headers: NO_STORE }); }
  catch { return json({ error: tr('No se pudo cargar el registro contable. Verifica la migración.') }, { status: 503 }); }
}

const LIMIT_MESSAGES = {
  paused: msg('Tienes una pausa activa. No se pueden registrar nuevos tickets hasta que termine.'),
  max_stake: msg('El importe supera tu límite por ticket.'),
  daily_stake: msg('Este ticket superaría tu límite diario.'),
  weekly_loss: msg('Alcanzaste tu límite de pérdida semanal.')
};
const PICK_MESSAGES = {
  invalid: msg('No reconocemos esa selección. Vuelve a abrirla desde el partido.'),
  closed: msg('Ese partido ya terminó o no se juega: no se puede registrar una apuesta con el resultado conocido.'),
  unavailable: msg('No pudimos confirmar el partido ahora mismo. Inténtalo de nuevo en un minuto.')
};

export async function POST({ request }) {
  const { uid } = await requireIdentity(request);
  let body;
  try { body = await request.json(); } catch { return json({ error: tr('Solicitud inválida') }, { status: 400 }); }
  const key = request.headers.get('idempotency-key');
  if (!key || !/^[a-zA-Z0-9-]{16,100}$/.test(key)) return json({ error: tr('Identificador de operación requerido') }, { status: 400 });
  if (!body || typeof body !== 'object' || !['deposit', 'withdraw', 'stake', 'settle', 'correct'].includes(body.type) ||
      !Number.isSafeInteger(body.amountMinor) || body.amountMinor < 0 || body.amountMinor > 100000000) {
    return json({ error: tr('Tipo o importe inválido') }, { status: 400 });
  }
  const db = adminDatabase();
  // Responsible-use limits are enforced here, on the server, before any stake is logged.
  if (body.type === 'stake') {
    let verdict;
    try { verdict = checkStake(body.amountMinor, effectiveLimits(await loadLimitState(db, uid)), await recentTickets(db, uid)); }
    catch { return json({ error: tr('No se pudieron comprobar tus límites. Inténtalo de nuevo.') }, { status: 503 }); }
    if (!verdict.allowed) return json({ error: tr(LIMIT_MESSAGES[verdict.reason]), limit: verdict }, { status: 403 });
  }
  let pick = null;
  if (body.type === 'stake' && body.pick) {
    try { pick = await preparePick(db, env, body.pick); }
    catch (e) { return json({ error: tr(PICK_MESSAGES[e?.code] ?? PICK_MESSAGES.unavailable) }, { status: e?.code === 'unavailable' ? 503 : 422 }); }
  }
  const note = String(body.note || '').slice(0, 500);
  const { data, error } = pick
    ? await db.rpc('bankroll_stake_pick', { p_user: uid, p_key: key, p_amount: body.amountMinor, p_odds: body.odds ?? null, p_note: note || pickTitle(pick), p_pick: pick })
    : body.type === 'correct'
      ? await db.rpc('bankroll_correct', { p_user: uid, p_key: key, p_ticket: body.ticketId || null, p_outcome: body.outcome || null })
      : await db.rpc('bankroll_apply', {
        p_user: uid, p_key: key, p_kind: body.type, p_amount: body.amountMinor,
        p_ticket: body.ticketId || null, p_odds: body.odds ?? null,
        p_outcome: body.outcome || null, p_note: note
      });
  if (error) return json({ error: tr('Operación rechazada. Revisa saldo, ticket e importe.') }, { status: 409 });
  return json(await bankrollView(db, env, uid, { settle: false, snapshot: data }), { headers: NO_STORE });
}
