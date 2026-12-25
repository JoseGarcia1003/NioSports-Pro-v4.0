// Keeps an open page current while there are bets waiting for a result: a quiet
// refresh every minute, and a notice when one is settled.
import { get } from 'svelte/store';
import { tr, usd } from '$lib/i18n';
import { toasts } from '$lib/stores/ui.js';
import { pickTitle } from './picks.js';

const HOURS = 3600e3;
/** A bet whose game is being played or has just ended; older ones wait for a daily delivery. */
export const inPlay = (tickets, now = Date.now()) => (tickets || []).some(t => { const start = Date.parse(t.pick?.tipoff); return start <= now && now - start < 5 * HOURS; });

export function announce(ticket) {
  const name = ticket.pick ? pickTitle(ticket.pick) : ticket.note;
  const stake = Number(ticket.stake_minor), profit = Math.round(stake * Number(ticket.odds)) - stake;
  if (ticket.status === 'win') return toasts.success(tr('Ganada: {bet}. +{amount}', { bet: name, amount: usd(profit / 100) }), 8000);
  if (ticket.status === 'loss') return toasts.show({ message: tr('Perdida: {bet}. −{amount}', { bet: name, amount: usd(stake / 100) }), duration: 8000 });
  return toasts.show({ message: tr('Nula: {bet}. Recuperas {amount}', { bet: name, amount: usd(stake / 100) }), duration: 8000 });
}

/** @returns {() => void} stop */
export function followBets(workspace, everyMs = 60e3) {
  const timer = setInterval(async () => {
    if (document.hidden || !inPlay(get(workspace).data?.tickets)) return;
    (await workspace.refresh()).forEach(announce);
  }, everyMs);
  return () => clearInterval(timer);
}
