<script>
  import { tr, intlTag, pct as fmtPct } from '$lib/i18n';
  const decimals = n => n.toLocaleString(intlTag(), { maximumFractionDigits: 1 });
  // The model's estimate for one player and statistic: where it expects the
  // result, how wide its 80 % interval is, and where the line falls inside it.
  export let projection;
  export let line;
  export let odds;
  export let side = 'over';
  export let unit = '';

  const pct = v => fmtPct(v, 0);
  $: [low, high] = projection.interval80;
  $: top = Math.max(high, line, projection.mean) * 1.15 || 1;
  $: at = v => `${Math.min(100, Math.max(0, (v / top) * 100))}%`;
  $: p = side === 'under' ? odds.under : odds.over;
</script>

<section class="projection" aria-labelledby="projection-title">
  <div class="top"><h3 id="projection-title">{tr('Estimación del modelo')}</h3><span class="trial">{tr('En prueba')}</span></div>
  <div class="figures">
    <p><b>{decimals(projection.mean)}</b><span>{tr('{unit} esperados', { unit })}</span></p>
    <p><b class="gold">{pct(p)}</b><span>{tr('{v} de {line}', { v: side === 'under' ? tr('menos') : tr('más'), line: decimals(line) })}{#if odds.push >= .005}{tr(', {push} exacto', { push: pct(odds.push) })}{/if}</span></p>
  </div>
  <div class="strip" role="img" aria-label={tr('Entre {low} y {high} en 8 de cada 10 casos estimados. Media {mean}, línea {line}', { low, high, mean: decimals(projection.mean), line: decimals(line) })}>
    <i class="range" style={`left:${at(low)};right:calc(100% - ${at(high)})`}></i>
    <i class="mean" style={`left:${at(projection.mean)}`}></i>
    <i class="line" style={`left:${at(line)}`}></i>
  </div>
  <p class="note"><span class="key"></span> {tr('línea {line} · franja: entre {low} y {high} en 8 de cada 10 casos estimados. No conoce lesiones ni alineaciones y todavía no ha demostrado ser más preciso que las casas: no es una recomendación de apuesta.', { line: decimals(line), low, high })} <a href="/transparencia">{tr('Ver resultados')}</a></p>
</section>

<style>
  .projection { padding: 18px 0 0; margin: 0 0 18px; border-top: 1px solid var(--nio-border); }
  .top { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 14px; }
  .trial { padding: 4px 10px; border-radius: 999px; background: var(--nio-gold-soft); border: 1px solid var(--nio-gold-border); font-size: 13px; font-weight: 600; white-space: nowrap; }
  h3 { font-family: var(--font-display); text-transform: uppercase; font-weight: 800; font-size: 22px; margin: 0; }
  .figures { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .figures p { margin: 0; display: grid; gap: 4px; }
  .figures b { font-family: var(--font-display); font-weight: 800; font-size: 46px; line-height: .9; }
  .figures .gold { color: var(--nio-accent); }
  .figures span { font-size: 14px; color: var(--nio-muted); }
  .strip { position: relative; height: 34px; margin: 16px 0 10px; border-radius: 8px; background: var(--nio-raised); overflow: hidden; }
  .strip i { position: absolute; top: 0; bottom: 0; }
  .range { background: color-mix(in srgb, var(--nio-ink) 22%, transparent); }
  .mean { width: 2px; margin-left: -1px; background: var(--nio-ink); }
  .line { width: 4px; margin-left: -2px; background: var(--nio-gold); transform: skewX(-14deg); transition: left .25s cubic-bezier(.2, .7, .2, 1); }
  .note { margin: 0; font-size: 13px; line-height: 1.55; color: var(--nio-muted); }
  .key { display: inline-block; width: 4px; height: 12px; margin: 0 5px -1px 2px; background: var(--nio-gold); transform: skewX(-14deg); }
  .note a { color: var(--nio-accent); }
  @media (prefers-reduced-motion: reduce) { .line { transition: none; } }
</style>
