import { tr } from '$lib/i18n';
import { calendarDays } from '$lib/tennis/domain.js';
export function nbaCalendarUrl(now=Date.now(), dayIndex=0) {
 if (![-1,0,1].includes(dayIndex)) throw new RangeError(tr('El calendario admite ayer, hoy y mañana.'));
 const days=calendarDays(now,'America/New_York');
 const day=dayIndex===-1?new Date(Date.parse(`${days[0]}T12:00:00Z`)-86400000).toISOString().slice(0,10):days[dayIndex];
 return `/api/nba/schedule?day=${day}`;
}
export function nbaCalendarRows(response,body) {
 if(!response.ok || response.headers.get('X-Data-Source')!=='balldontlie' || !Array.isArray(body.data))throw new Error(tr('Calendario NBA no confirmado.'));
 if(body.data.some(game=>!game||game.id==null||!game.home_team?.full_name||!game.visitor_team?.full_name)||new Set(body.data.map(game=>game.id)).size!==body.data.length)throw new Error(tr('Partidos NBA incompletos.'));
 return body.data;
}
