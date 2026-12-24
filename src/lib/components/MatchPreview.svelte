<script>
  import { tr, intlTag, trn } from '$lib/i18n';
  import { teamStyle } from '$lib/product/teams.js';
  import { teamBright } from '$lib/product/duel.js';

  /** { home, visitor, meetings } from /api/nba/context; form objects may be null. */
  export let preview;
  export let through = null;

  const num = v => (v == null ? '—' : v.toLocaleString(intlTag(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const wl = r => `${r.w}-${r.l}`;
  const shortDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString(intlTag(), { day: 'numeric', month: 'short' });
  const streak = s => (s.won ? trn(s.n, '{n} ganado', '{n} ganados') : trn(s.n, '{n} perdido', '{n} perdidos'));
  const rest = d => (d == null ? tr('Sin confirmar') : d === 0 ? tr('Jugó el día anterior') : trn(d, '{n} día', '{n} días'));
  $: v = preview.visitor;
  $: h = preview.home;
  const share = r => (r.w + r.l ? r.w / (r.w + r.l) : 0);
  // [label, visitor text, home text, visitor size, home size]; sizes only where the two are comparable.
  $: rows = v && h ? [
    [tr('Balance'), wl(v.record), wl(h.record), share(v.record), share(h.record)],
    [tr('Como visitante / local'), wl(v.venue), wl(h.venue), share(v.venue), share(h.venue)],
    [tr('Últimos 10'), wl(v.last10), wl(h.last10), share(v.last10), share(h.last10)],
    [tr('Racha'), streak(v.streak), streak(h.streak)],
    [tr('Descanso'), rest(v.restDays), rest(h.restDays)],
    [tr('Anota (últ. 10)'), num(v.ptsFor), num(h.ptsFor), v.ptsFor, h.ptsFor],
    [tr('Permite (últ. 10)'), num(v.ptsAgainst), num(h.ptsAgainst), v.ptsAgainst, h.ptsAgainst],
    [tr('Total de sus partidos'), num(v.total), num(h.total), v.total, h.total],
    [tr('Su 1.ª mitad'), num(v.firstHalf), num(h.firstHalf), v.firstHalf, h.firstHalf],
    [tr('Su 1.er cuarto'), num(v.firstQuarter), num(h.firstQuarter), v.firstQuarter, h.firstQuarter]
  ].map(([label, a, b, x, y]) => ({ label, a, b, x: x == null || y == null || !(x + y) ? null : x / Math.max(x, y), y: x == null || y == null || !(x + y) ? null : y / Math.max(x, y) })) : [];
</script>

{#if rows.length}
  <div class="preview" style={`--vb:${teamBright(v.team)};--hb:${teamBright(h.team)}`}>
    <div>
    <h2 class="slash" id="preview-title">{tr('Cómo llegan')}</h2>
    <table aria-labelledby="preview-title">
      <thead><tr><th scope="col"><i style={teamStyle(v.team)}>{v.team}</i></th><td></td><th scope="col"><i style={teamStyle(h.team)}>{h.team}</i></th></tr></thead>
      <tbody>
        {#each rows as r}<tr><td class="a" class:more={r.x === 1 && r.y < 1}>{#if r.x != null}<span class="bar" style={`--n:${r.x}`}></span>{/if}<b>{r.a}</b></td><th scope="row">{r.label}</th><td class="b" class:more={r.y === 1 && r.x < 1}>{#if r.y != null}<span class="bar" style={`--n:${r.y}`}></span>{/if}<b>{r.b}</b></td></tr>{/each}
      </tbody>
    </table>
    </div>
    <aside>
      {#each [v, h] as t}
        <section>
          <h3>{tr('Últimos de {team}', { team: t.team })}</h3>
          <ul>{#each t.recent as g}<li><span class:won={g.pts > g.oppPts} class:lost={g.pts < g.oppPts}>{g.pts > g.oppPts ? tr('G') : tr('P')}</span><b>{g.pts}-{g.oppPts}</b> <small>{g.home ? 'vs' : '@'} {g.opponent} · {shortDate(g.date)}</small></li>{/each}</ul>
        </section>
      {/each}
      <section class="meet">
        <h3>{tr('Entre ellos esta temporada')}</h3>
        {#if preview.meetings.length}
          <ul>{#each preview.meetings as m}<li><b>{m.visitor} {m.visitorPts} – {m.homePts} {m.home}</b> <small>{shortDate(m.date)}{m.overtime ? tr(' · prórroga') : ''}</small></li>{/each}</ul>
        {:else}<p>{tr('Todavía no se han enfrentado.')}</p>{/if}
      </section>
    </aside>
  </div>
  <p class="foot">{tr('Resultados: balldontlie')}{#if through}{tr(', hasta el {through}', { through: shortDate(through) })}{/if}{tr('. El balance no incluye la final de la Copa NBA. Lesiones y alineaciones: sin fuente conectada.')}</p>
{:else}
  <p>{tr('Todavía no hay resultados suficientes para comparar a estos equipos.')}</p>
{/if}

<style>
  .preview { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 40px; align-items: start; font-variant-numeric: tabular-nums; }
  table { width: 100%; border-collapse: collapse; font-size: 15px; table-layout: fixed; }
  h2, h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 24px; line-height: 1; letter-spacing: .01em; color: var(--nio-ink); margin: 0; padding: 0; margin-bottom: 14px; }
  h3 { font-size: 18px; margin-bottom: 12px; }
  td, th { padding: 0; height: 44px; text-align: center; vertical-align: middle; }
  thead th { height: 34px; }
  thead th:first-child { text-align: left; } thead th:last-child { text-align: right; }
  tbody th { font-weight: 500; font-size: 13px; line-height: 1.25; color: var(--nio-muted); width: 34%; padding: 0 8px; }
  td.a { text-align: left; } td.b { text-align: right; }
  /* Each pair of bars leaves from the middle and shares one scale. */
  td.a, td.b { position: relative; }
  td b { position: relative; font-weight: 600; }
  td.more b { font-weight: 800; }
  .bar { position: absolute; bottom: 5px; height: 4px; border-radius: 2px; width: calc(var(--n) * 100%); opacity: .5; animation: extend .6s .1s var(--ease-out) both; }
  .a .bar { right: 0; background: var(--vb); transform-origin: right; }
  .b .bar { left: 0; background: var(--hb); transform-origin: left; }
  .more .bar { opacity: 1; }
  @keyframes extend { from { transform: scaleX(0); } }
  i { display: inline-grid; place-items: center; width: 54px; height: 30px; border-radius: 7px; background: var(--team); color: var(--team-ink, #fff); font-style: normal; font-family: var(--font-display); font-weight: 700; font-size: 17px; }
  aside { display: grid; grid-template-columns: 1fr 1fr; gap: 28px 20px; }
  .meet { grid-column: 1 / -1; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 9px; font-size: 14px; }
  li b { font-weight: 600; }
  li span { display: inline-grid; place-items: center; width: 20px; height: 20px; margin-right: 7px; border-radius: 5px; font-size: 12px; font-weight: 800; background: var(--nio-raised); }
  .won { color: var(--nio-hit); }
  .lost { color: var(--nio-miss); }
  small, p { color: var(--nio-muted); font-weight: 400; font-size: 13px; }
  aside li small { display: block; margin-left: 27px; }
  .meet li small { display: inline; margin-left: 6px; }
  p { margin: 0; line-height: 1.6; }
  .foot { margin: 22px 0 0; }
  @media (max-width: 860px) { .preview { grid-template-columns: minmax(0, 1fr); gap: 30px; } }
  @media (prefers-reduced-motion: reduce) { .bar { animation: none; } }
</style>
