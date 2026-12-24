<script>
  import { teamStyle } from '$lib/product/teams.js';

  /** { home, visitor, meetings } from /api/nba/context; form objects may be null. */
  export let preview;
  export let through = null;

  const num = v => (v == null ? '—' : v.toLocaleString('es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const wl = r => `${r.w}-${r.l}`;
  const shortDate = d => new Date(`${d}T12:00:00Z`).toLocaleDateString('es', { day: 'numeric', month: 'short' });
  const streak = s => `${s.n} ${s.won ? (s.n === 1 ? 'ganado' : 'ganados') : (s.n === 1 ? 'perdido' : 'perdidos')}`;
  const rest = d => (d == null ? 'Sin confirmar' : d === 0 ? 'Jugó el día anterior' : `${d} ${d === 1 ? 'día' : 'días'}`);
  $: v = preview.visitor;
  $: h = preview.home;
  $: rows = v && h ? [
    ['Balance', wl(v.record), wl(h.record)],
    ['Como visitante / local', wl(v.venue), wl(h.venue)],
    ['Últimos 10', wl(v.last10), wl(h.last10)],
    ['Racha', streak(v.streak), streak(h.streak)],
    ['Descanso', rest(v.restDays), rest(h.restDays)],
    ['Anota (últ. 10)', num(v.ptsFor), num(h.ptsFor)],
    ['Permite (últ. 10)', num(v.ptsAgainst), num(h.ptsAgainst)],
    ['Total de sus partidos', num(v.total), num(h.total)],
    ['Su 1.ª mitad', num(v.firstHalf), num(h.firstHalf)],
    ['Su 1.er cuarto', num(v.firstQuarter), num(h.firstQuarter)]
  ] : [];
</script>

{#if rows.length}
  <table>
    <caption>Cómo llegan</caption>
    <thead><tr><th scope="col"><i style={teamStyle(v.team)}>{v.team}</i></th><td></td><th scope="col"><i style={teamStyle(h.team)}>{h.team}</i></th></tr></thead>
    <tbody>
      {#each rows as [label, a, b]}<tr><td>{a}</td><th scope="row">{label}</th><td>{b}</td></tr>{/each}
    </tbody>
  </table>
  <div class="recent">
    {#each [v, h] as t}
      <div>
        <h3>Últimos de {t.team}</h3>
        <ul>{#each t.recent as g}<li><span class:won={g.pts > g.oppPts} class:lost={g.pts < g.oppPts}>{g.pts > g.oppPts ? 'G' : 'P'}</span>{g.pts}-{g.oppPts} <small>{g.home ? 'vs' : '@'} {g.opponent} · {shortDate(g.date)}</small></li>{/each}</ul>
      </div>
    {/each}
  </div>
  <h3>Entre ellos esta temporada</h3>
  {#if preview.meetings.length}
    <ul class="meetings">{#each preview.meetings as m}<li>{m.visitor} {m.visitorPts} – {m.homePts} {m.home} <small>{shortDate(m.date)}{m.overtime ? ' · prórroga' : ''}</small></li>{/each}</ul>
  {:else}<p>Todavía no se han enfrentado.</p>{/if}
  <p class="foot">Resultados: balldontlie{#if through}, hasta el {shortDate(through)}{/if}. El balance no incluye la final de la Copa NBA. Lesiones y alineaciones: sin fuente conectada.</p>
{:else}
  <p>Todavía no hay resultados suficientes para comparar a estos equipos.</p>
{/if}

<style>
  table { width: 100%; border-collapse: collapse; font-size: 14px; table-layout: fixed; }
  caption { text-align: left; }
  caption, h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 700; font-size: 18px; letter-spacing: .02em; color: var(--nio-ink); margin: 0; padding: 0 0 10px; }
  td, th { padding: 9px 4px; text-align: center; border-top: 1px solid var(--nio-border); }
  thead th, thead td { border-top: 0; }
  tbody th { font-weight: 500; font-size: 12px; color: var(--nio-muted); }
  tbody td { font-weight: 700; }
  i { display: inline-grid; place-items: center; width: 46px; height: 26px; border-radius: 6px; background: var(--team); color: var(--team-ink, #fff); font-style: normal; font-family: var(--font-display); font-weight: 700; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .14); }
  .recent { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin: 24px 0; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 7px; font-size: 14px; font-weight: 600; }
  li span { display: inline-block; width: 20px; font-weight: 800; }
  .won { color: var(--nio-hit); }
  .lost { color: var(--nio-miss); }
  small, p { color: var(--nio-muted); font-weight: 400; font-size: 13px; }
  p { margin: 0; line-height: 1.6; }
  .foot { margin: 20px 0; font-size: 12px; }
  @media (max-width: 480px) { .recent { gap: 12px; } li small { display: block; margin-left: 20px; } }
</style>
