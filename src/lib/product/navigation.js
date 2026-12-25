import { msg, tr } from '$lib/i18n';
export const PRIMARY_NAV = [
  { href:'/today', label:msg('Hoy'), icon:'Home', paths:['/today'] },
  { href:'/sports/nba', label:'NBA', icon:'Dribbble', paths:['/sports/nba'] },
  { href:'/predictions', label:msg('Señales'), icon:'Signal', paths:['/predictions','/methodology','/verificar','/transparencia'] },
  { href:'/apuestas', label:msg('Apuestas'), icon:'Ticket', paths:['/apuestas'] },
  { href:'/bankroll', label:'Bankroll', icon:'Wallet', paths:['/bankroll'] },
  { href:'/account', label:msg('Cuenta'), icon:'User', paths:['/account','/pricing'] }
];

/** Sections inside NBA, always visible at the top of every NBA page. */
export const NBA_NAV = [
  { href:'/sports/nba', label:msg('Partidos'), exact:true, detail:'/sports/nba/partido' },
  { href:'/sports/nba/tendencias', label:msg('Tendencias') },
  { href:'/sports/nba/props', label:msg('Props jugadores') },
  { href:'/sports/nba/puntos', label:msg('Mercado de puntos') },
  { href:'/sports/nba/estadisticas', label:msg('Estadísticas'), detail:'/sports/nba/jugador' },
  { href:'/sports/nba/clasificacion', label:msg('Clasificación') }
];
export function nbaActive(item, path) {
  // The page of one game or one player belongs to the section that lists them.
  if (item.detail && path.startsWith(`${item.detail}/`)) return true;
  return item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`);
}

const matchLength = (item, path) => Math.max(0, ...item.paths.filter(root => path === root || path.startsWith(`${root}/`)).map(root => root.length));
// The most specific destination wins when two entries share a prefix.
export function navActive(item, path) {
  const own = matchLength(item, path);
  return own > 0 && PRIMARY_NAV.every(other => matchLength(other, path) <= own);
}
export function planLabel(sub) {
  if (sub.status==='loading') return tr('Consultando plan…');
  if (sub.status==='unavailable') return tr('Plan por verificar');
  if (sub.owner) return tr('Propietario');
  return ['pro','elite'].includes(sub.plan)&&['active','trialing'].includes(sub.status)?`Premium · ${sub.plan==='elite'?'Elite':'Pro'}`:sub.beta===false?tr('Plan gratuito'):tr('Beta gratuita');
}

/** Destination after signing in: only same-site paths, never back to /login. */
export function safeNext(value) {
  const n = typeof value === 'string' ? value : '';
  return /^\/(?!\/)[^\\]*$/.test(n) && !n.startsWith('/login') ? n : '/today';
}
