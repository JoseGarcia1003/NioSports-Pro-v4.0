<script>
  import { day, num, pct, tr } from '$lib/i18n';
  /** What each kind of trend kept later: [{ label, share, repeats, pairs }]. */
  export let kinds;
  export let evidence;
  /** «partidos» measured, already in words. */
  export let sample = '';
</script>

<section aria-labelledby="repeats">
  <h2 id="repeats" class="slash">{tr('¿Se repite?')}</h2>
  <p class="sp-muted">{tr('Tomamos cada tipo de tendencia, la detectamos en una parte de los partidos y miramos cuánto quedaba en los siguientes. Si queda casi nada, es historia, no un pronóstico.')}</p>
  <ul>
    {#each kinds as k}
      <li class:yes={k.repeats}><span>{k.label}</span><i aria-hidden="true"><b style={`width:${Math.max(1.5, 100 * Math.min(1, Math.max(0, k.share)))}%`}></b></i><em>{pct(Math.max(0, k.share), 0)}</em><small>{k.repeats ? tr('Se repite') : tr('No se repite')}</small></li>
    {/each}
  </ul>
  <p class="sp-muted">{tr('Porcentaje de la diferencia que se mantuvo. Medido en {sample}, del {from} al {to}. Por debajo del 25 % lo tratamos como dato histórico y no cambia la estimación.', { sample, from: day(evidence.from, { month: 'short', year: 'numeric' }), to: day(evidence.to, { month: 'short', year: 'numeric' }), n: num(0) })}</p>
</section>

<style>
  ul { list-style: none; margin: 0 0 16px; padding: 0; max-width: 860px; }
  li { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(80px, 1fr) 52px 104px; gap: 16px; align-items: center; min-height: 44px; padding: 6px 0; border-bottom: 1px solid var(--nio-border); font-size: 15px; }
  i { display: block; height: 8px; border-radius: 4px; background: var(--nio-border); overflow: hidden; } i b { display: block; height: 100%; border-radius: 4px; background: var(--nio-muted); } .yes i b { background: var(--nio-gold); }
  em { font-style: normal; font-family: var(--font-display); font-weight: 800; font-size: 22px; text-align: right; }
  small { font-size: 13px; color: var(--nio-muted); } .yes small { color: var(--nio-accent); font-weight: 700; }
  @media (max-width: 640px) { li { grid-template-columns: minmax(0, 1fr) 46px; gap: 4px 12px; } i { grid-column: 1 / -1; grid-row: 2; } small { grid-column: 1 / -1; } }
</style>
