import { day, msg, tr } from '$lib/i18n';
export const SURFACE = { hard: msg('Dura'), clay: msg('Arcilla'), grass: msg('Hierba'), carpet: msg('Moqueta') };
export const LEVEL = { slam: 'Grand Slam', finals: msg('Finales de temporada'), 1000: '1000', 500: '500', 250: '250' };
export const ROUND = { 7: msg('Final'), 6: msg('Semifinal'), 5: msg('Cuartos de final'), 4: msg('Octavos de final'), 3: msg('Tercera ronda'), 2: msg('Segunda ronda'), 1: msg('Primera ronda') };
/** The draws give the week, not the day: only month and year are shown. */
export const month = date => day(date, { month: 'short', year: 'numeric' });
/** Sets as they were played: «6-4 3-6 7-6». */
export const setsText = m => [m.sets.map(s => s.join('-')).join(' '), m.status === 'retired' ? tr('ret.||abandono') : ''].filter(Boolean).join(' ');
