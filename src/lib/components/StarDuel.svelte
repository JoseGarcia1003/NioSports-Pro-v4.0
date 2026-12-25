<script>
  import { msg, num, tr } from '$lib/i18n';
  import { backName, backdrop } from '$lib/product/uniforms.js';
  import { teamBright } from '$lib/product/duel.js';
  import PlayerFigure from './PlayerFigure.svelte';
  // The leading scorer of each team, back to back, with this season's averages.
  export let visitor;
  export let home;

  const ROWS = [['pts', msg('Puntos')], ['reb', msg('Rebotes')], ['ast', msg('Asistencias')], ['fg3m', msg('Triples')], ['min', msg('Minutos')]];
  $: rows = ROWS.map(([key, label]) => { const top = Math.max(visitor[key], home[key]) || 1; return { label, a: visitor[key], b: home[key], x: visitor[key] / top, y: home[key] / top }; });
</script>

<div class="stars" style={`--a:${backdrop(visitor.team)};--b:${backdrop(home.team)};--ab:${teamBright(visitor.team)};--bb:${teamBright(home.team)}`}>
  {#each [['a', visitor], ['b', home]] as [side, p] (side)}
    <a class={`star ${side}`} href={`/sports/nba/jugador/${p.id}`}>
      <span class="fig"><PlayerFigure name={p.name} team={p.team} decorative /></span>
      <span class="name"><small>{p.name.slice(0, p.name.length - backName(p.name).length).trim()}</small><b>{backName(p.name)}</b><em>{tr('Ver ficha')}</em></span>
    </a>
  {/each}
  <table>
    <thead class="sr-only"><tr><th scope="col">{visitor.name}</th><td></td><th scope="col">{home.name}</th></tr></thead>
    <tbody>{#each rows as r}<tr><td class="l" class:more={r.x > r.y}><i style={`--n:${r.x}`}></i><b>{num(r.a, 1, 1)}</b></td><th scope="row">{tr(r.label)}</th><td class="r" class:more={r.y > r.x}><i style={`--n:${r.y}`}></i><b>{num(r.b, 1, 1)}</b></td></tr>{/each}</tbody>
  </table>
</div>

<style>
  .stars { position: relative; isolation: isolate; overflow: hidden; display: grid; grid-template-columns: 1fr minmax(300px, 1.05fr) 1fr; align-items: center; min-height: 440px; border-radius: 24px; background: #0a0c10; color: #fff; font-variant-numeric: tabular-nums; }
  .star { position: relative; align-self: stretch; display: flex; align-items: flex-end; padding: 22px 26px; color: #fff; text-decoration: none; background: radial-gradient(90% 90% at 40% 40%, var(--a), color-mix(in srgb, var(--a) 34%, #0a0c10) 72%, #0a0c10); }
  .a { order: 0; } table { order: 1; } .b { order: 2; }
  .b { justify-content: flex-end; text-align: right; background: radial-gradient(90% 90% at 60% 40%, var(--b), color-mix(in srgb, var(--b) 34%, #0a0c10) 72%, #0a0c10); }
  .star::after { content: ''; position: absolute; inset: 45% 0 0; background: linear-gradient(0deg, rgba(10, 12, 16, .92), transparent); }
  .fig { position: absolute; left: 50%; top: 8px; width: 340px; max-width: 108%; transform: translateX(-50%); transition: transform .35s var(--ease-out); }
  .star:hover .fig { transform: translateX(-50%) scale(1.03); }
  .name { position: relative; z-index: 1; display: grid; max-width: 100%; }
  .name small { font-size: 14px; color: rgba(255, 255, 255, .86); }
  .name b { font-family: var(--font-display); font-weight: 800; font-size: 36px; line-height: .95; text-transform: uppercase; overflow-wrap: anywhere; }
  .name em { margin-top: 6px; font-style: normal; font-size: 14px; font-weight: 600; color: #ffd77a; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  td, tbody th { height: 58px; padding: 0 22px; }
  tbody th { width: 34%; padding: 0; font-size: 14px; font-weight: 500; text-align: center; color: rgba(255, 255, 255, .8); }
  td { position: relative; } .l { text-align: left; } .r { text-align: right; }
  td b { font-family: var(--font-display); font-weight: 700; font-size: 30px; color: rgba(255, 255, 255, .8); }
  .more b { font-weight: 800; color: #fff; }
  i { position: absolute; bottom: 4px; height: 4px; width: calc(var(--n) * (100% - 22px)); border-radius: 2px; background: var(--ab); opacity: .55; }
  .l i { right: 0; } .r i { left: 0; background: var(--bb); } .more i { opacity: 1; }
  a:focus-visible { outline: 3px solid #f5c04a; outline-offset: -4px; }
  @media (max-width: 860px) {
    .stars { grid-template-columns: 1fr 1fr; min-height: 0; }
    .star { min-height: 300px; padding: 16px; } .fig { top: 0; width: 220px; max-width: none; } .name b { font-size: 26px; }
    table { grid-column: 1 / -1; order: 3; margin: 8px 0 12px; } td { padding: 0 16px; } i { width: calc(var(--n) * (100% - 16px)); } td, tbody th { height: 50px; }
  }
  @media (prefers-reduced-motion: reduce) { .fig { transition: none; } .star:hover .fig { transform: translateX(-50%); } }
</style>
