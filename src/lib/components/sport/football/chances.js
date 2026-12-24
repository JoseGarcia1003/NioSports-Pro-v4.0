import { tr } from '$lib/i18n';
/** Home, draw, away for the bar, in that order. */
export const chancesOf = (p, home, away, short = false) => [{ p: p.home, label: home, side: 'v' }, { p: p.draw, label: short ? 'X' : tr('Empate||fútbol'), side: 'x' }, { p: p.away, label: away, side: 'h' }];
