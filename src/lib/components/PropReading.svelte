<script>
  import { longDay, num, tr, trn } from '$lib/i18n';
  // The rule-based reading of one prop (nba/analysis.js) with every reason behind it.
  /** Result of analyseProp(). */
  export let reading;
  export let side = 'over';
  export let line = 0;
  /** Old statistics describe the past: the reasons stay, the verdict does not. */
  export let stale = false;
  export let through = null;
  /** The full history is still on its way. */
  export let partial = false;
</script>

<section class="reading" aria-labelledby="reading-title">
  <div class="head">
    <h3 id="reading-title">{tr('Lectura de los datos')}</h3>
    {#if stale}<span class="verdict mixta">{tr('Sin veredicto')}</span>{:else}<span class={`verdict ${reading.reading}`}>{reading.reading === 'favorable' ? tr('Favorable') : reading.reading === 'desfavorable' ? tr('Desfavorable') : tr('Mixta')}</span>{/if}
  </div>
  <p class="tally">{#if stale}{tr('Datos hasta el {statsThrough}: demasiado antiguos para un veredicto sobre el partido de hoy.{v}', { statsThrough: longDay(through), v: ' ' })}{/if}{trn(reading.favour, '{n} señal a favor', '{n} señales a favor')} · {tr('{n} en contra', { n: reading.against })} · {side === 'over' ? tr('para «más de {line}»', { line: num(line) }) : tr('para «menos de {line}»', { line: num(line) })}{#if partial} {tr('· cargando historial…')}{/if}</p>
  <ul>
    {#each reading.findings as f}
      <li class:pro={f.weight > 0} class:con={f.weight < 0} class:caution={f.caution}>
        <span class="mark" aria-hidden="true">{f.weight > 0 ? '▲' : f.weight < 0 ? '▼' : f.caution ? '!' : '•'}</span>
        <span><b>{f.title}.</b> {f.text}</span>
      </li>
    {/each}
  </ul>
  <p class="muted">{tr('Resumen automático de datos verificados. No es una probabilidad ni una recomendación de apuesta.')}</p>
</section>

<style>
  .reading { margin: 0 0 20px; padding: 18px 0; border-block: 1px solid var(--nio-border); }
  .head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
  h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 22px; margin: 0; letter-spacing: .01em; }
  .verdict { font-size: 13px; font-weight: 700; padding: 3px 10px; border-radius: 999px; border: 1px solid var(--nio-border); color: var(--nio-muted); }
  .verdict.favorable { color: var(--nio-hit); border-color: color-mix(in srgb, var(--nio-hit) 45%, transparent); }
  .verdict.desfavorable { color: var(--nio-miss); border-color: color-mix(in srgb, var(--nio-miss) 45%, transparent); }
  .tally { margin: 6px 0 12px; font-size: 13px; line-height: 1.5; color: var(--nio-muted); }
  ul { list-style: none; margin: 0 0 10px; padding: 0; display: grid; gap: 8px; }
  li { display: grid; grid-template-columns: 18px 1fr; gap: 6px; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  li b { color: var(--nio-ink); }
  .mark { font-size: 11px; line-height: 1.9; color: var(--nio-muted); text-align: center; }
  .pro .mark { color: var(--nio-hit); }
  .con .mark { color: var(--nio-miss); }
  .caution .mark { color: var(--nio-accent); font-weight: 800; }
  .muted { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
</style>
