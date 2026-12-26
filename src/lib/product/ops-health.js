// Turns the owner health summary (ops_health RPC) into readable checks.
// Thresholds for Web Vitals are Google's "good" / "poor" limits.
import { tr, msg } from '$lib/i18n';
export const VITAL_LIMITS = { LCP: 2500, INP: 200, CLS: 0.1, FCP: 1800, TTFB: 800 };
const POOR = { LCP: 4000, INP: 500, CLS: 0.25, FCP: 3000, TTFB: 1800 };

export function vitalStatus(metric, p75) {
  if (!(metric in VITAL_LIMITS) || !Number.isFinite(p75)) return '';
  return p75 <= VITAL_LIMITS[metric] ? 'good' : p75 <= POOR[metric] ? 'needs-improvement' : 'poor';
}

const RUN_STATUS = { ok: msg('correcta'), partial: msg('parcial'), failed: msg('fallida'), skipped: msg('omitida') };
const AUDIT = {
  missing_box: msg('partidos terminados sin estadísticas de jugadores'), incomplete_box: msg('partidos incompletos o con puntos distintos del resultado final'),
  no_result: msg('partidos sin resultado final'), home_side: msg('equipos con la localía equivocada'),
  box_math: msg('jugadores con cifras que no suman'), duplicate: msg('jugadores repetidos el mismo día')
};
const hours = (from, now) => (now - Date.parse(from)) / 3600000;
const ago = h => (h < 1 ? tr('hace menos de 1 h') : h < 48 ? tr('hace {n} h', { n: Math.round(h) }) : tr('hace {n} días', { n: Math.round(h / 24) }));

export function healthChecks(d, now = Date.now()) {
  const out = [];
  const add = (level, title, text) => out.push({ level, title, text });

  const ingest = d?.stats?.lastIngest;
  if (!ingest) add('bad', tr('Estadísticas NBA'), tr('No hay cargas registradas.'));
  else {
    const h = hours(ingest, now);
    add(h <= 30 ? 'ok' : h <= 54 ? 'warn' : 'bad', tr('Estadísticas NBA'), tr('Último partido {lastGame}; última carga {h}.{v}', { lastGame: d.stats.lastGame, h: ago(h), v: h > 30 ? tr(' Los box scores llegan desde la tarea programada de tu PC: comprueba que está activa.') : '' }));
  }

  const cache = Array.isArray(d?.cache) ? d.cache : [];
  const totals = cache.find(c => c.key?.includes(':totals:'));
  if (!totals) add('warn', tr('Líneas de totales'), tr('Sin caché todavía.'));
  else {
    const q = Number(totals.quotaRemaining);
    add(!Number.isFinite(q) ? 'warn' : q < 50 ? 'bad' : q < 150 ? 'warn' : 'ok', tr('Créditos The Odds API'), tr('{n} restantes este mes; totales actualizados {when}.', { n: Number.isFinite(q) ? q : '—', when: ago(hours(totals.fetchedAt, now)) }));
  }
  const points = cache.find(c => c.key?.includes(':player-points:'));
  add(points ? 'ok' : 'warn', tr('Líneas de puntos de jugadores'), points ? tr('Actualizadas {when}{cost}.', { when: ago(hours(points.fetchedAt, now)), cost: Number.isFinite(Number(points.creditsPerGame)) && points.creditsPerGame !== null ? tr('; {n} crédito(s) por partido', { n: points.creditsPerGame }) : '' }) : tr('Aún no se han consultado. Se piden al abrir Props con partidos próximos.'));
  const diag = cache.find(c => c.key?.includes(':last-error:'));
  if (diag && hours(diag.updatedAt, now) <= 48) add('warn', tr('Proveedor de cuotas'), tr('Último fallo ({v}): HTTP {v2} {v3}.', { v: diag.market || tr('mercado'), v2: diag.upstreamStatus ?? '—', v3: ago(hours(diag.updatedAt, now)) }));

  const editions = Number(d?.signals?.editions) || 0;
  if (!editions) add('warn', tr('Señales'), tr('Ninguna edición sellada todavía.'));
  else add(hours(`${d.signals.lastDay}T12:00:00Z`, now) <= 60 ? 'ok' : 'warn', tr('Señales'), tr('{editions} ediciones; la última del {lastDay}.', { editions, lastDay: d.signals.lastDay }));

  add(Number(d?.positions) > 0 ? 'ok' : 'warn', tr('Posiciones de jugadores'), Number(d?.positions) > 0 ? tr('{positions} jugadores con posición oficial.', { positions: d.positions }) : tr('Sin cargar: ejecuta el script actualizado para activar la defensa por posición.'));

  const runs = Array.isArray(d?.runs) ? d.runs : [];
  const box = runs.find(r => r.sport === 'nba' && r.kind === 'boxscores');
  if (box?.provider === 'nba-stats-ingest') add(box.status === 'failed' ? 'bad' : 'ok', tr('Entrega de box scores'),
    tr(box.status !== 'failed' ? 'Revisado {when}: al día{last}.' : 'Revisado {when}: atrasada; el envío desde tu PC no está llegando{last}.', { when: ago(hours(box.finished_at, now)), last: box.data_as_of ? tr(' (último partido {day})', { day: box.data_as_of }) : '' }));
  else if (box) add(box.status === 'ok' ? 'ok' : box.status === 'partial' ? 'warn' : 'bad', tr('Sincronización de box scores'),
    tr('Última ejecución {when} ({provider}): {status}{detail}.', { when: ago(hours(box.finished_at, now)), provider: box.provider, status: tr(RUN_STATUS[box.status] ?? box.status), detail: `${box.records_valid ? tr(', {n} filas', { n: box.records_valid }) : ''}${box.error_code ? ` · ${box.error_code}` : ''}` }));
  const finals = runs.find(r => r.sport === 'nba' && r.kind === 'results');
  if (finals) add(finals.status === 'ok' && hours(finals.finished_at, now) <= 30 ? 'ok' : finals.status === 'failed' ? 'bad' : 'warn', tr('Resultados NBA'),
    tr('Última actualización {v}: {v2}{v3}{v4}.', { v: ago(hours(finals.finished_at, now)), v2: tr(RUN_STATUS[finals.status] ?? finals.status), v3: finals.data_as_of ? tr(', hasta el {data_as_of}', { data_as_of: finals.data_as_of }) : '', v4: finals.error_code ? ` · ${finals.error_code}` : '' }));
  const audit = runs.find(r => r.sport === 'nba' && r.kind === 'audit');
  if (audit) {
    const issues = audit.details?.issues ?? [], when = ago(hours(audit.finished_at, now));
    const list = issues.map(i => `${i.n} ${tr(AUDIT[i.check] ?? i.check)} (${i.sample.join(', ')})`).join('; ');
    if (audit.status === 'failed') add('bad', tr('Comprobación de datos'), tr('No se pudo hacer {when}.', { when }));
    else if (issues.length) add('bad', tr('Comprobación de datos'), tr('Revisada {when}. No coincide: {list}.', { when, list }));
    else add(hours(audit.finished_at, now) <= 30 ? 'ok' : 'warn', tr('Comprobación de datos'), tr('Revisada {when}: {n} partidos sin diferencias.', { when, n: audit.records_valid }));
  }
  const hurt = runs.find(r => r.sport === 'nba' && r.kind === 'injuries');
  if (!hurt) add('warn', tr('Parte de lesiones'), tr('Sin activar: necesita el plan ALL-STAR de balldontlie.'));
  else add(hurt.status === 'ok' && hours(hurt.finished_at, now) <= 30 ? 'ok' : 'warn', tr('Parte de lesiones'),
    tr('Última lectura {when}: {status}, {n} jugadores.', { when: ago(hours(hurt.finished_at, now)), status: tr(RUN_STATUS[hurt.status] ?? hurt.status), n: hurt.records_valid ?? 0 }));
  const seals = d?.seals;
  if (seals && Number(seals.count) > 0) add(Number(seals.anchored) >= Number(seals.count) ? 'ok' : 'warn', tr('Registro sellado'), tr('{count} sellos; {anchored} con anclaje externo.', { count: seals.count, anchored: seals.anchored }));
  const failed = Number(d?.failedRuns24h) || 0;
  if (failed) add('warn', tr('Sincronizaciones fallidas'), tr('{failed} en las últimas 24 h.', { failed }));

  const errors = Number(d?.errors24h) || 0;
  add(errors === 0 ? 'ok' : errors < 10 ? 'warn' : 'bad', tr('Errores'), tr('{errors} en las últimas 24 h.', { errors }));
  return out;
}
