<script>
  import { pairStyle } from '$lib/sports/core/duel-colors.js';
  import { pct } from '$lib/i18n';

  /** Two sides on a gold seam. left/right: { abbr, name, color, detail, form: ['w','d','l'] }. */
  export let left;
  export let right;
  export let label = '';
  export let center = '';
  /** Chances that add up to 1: [{ p, label, side: 'v'|'x'|'h' }]. */
  export let chances = [];
  /** Accessible name of the chances. */
  export let chancesLabel = '';
  export let level = 2;
</script>

<div class="duel" style={pairStyle(left.color, right.color)}>
  <div class="field" aria-hidden="true"><i class="half v"></i><i class="half h"></i><i class="glow"></i><i class="seam"></i></div>
  {#if label}<p class="label">{label}</p>{/if}
  <div class="face">
    {#each [['v', left], ['h', right]] as [key, s] (key)}
      <div class={`side ${key}`}>
        <span class="abbr" class:long={s.abbr.length > 3} aria-hidden="true">{s.abbr}</span>
        <div class="who">
          <svelte:element this={`h${level}`} class="name">{s.name}</svelte:element>
          {#if s.detail}<span class="detail">{s.detail}</span>{/if}
          {#if s.form?.length}<span class="form" role="img" aria-label={s.formLabel}>{#each s.form as f}<i class={f}></i>{/each}</span>{/if}
        </div>
      </div>
    {/each}
    {#if center}<strong class="mid">{center}</strong>{/if}
  </div>
  {#if chances.length}
    <div class="chances" role="group" aria-label={chancesLabel}>
      <div class="bar" aria-hidden="true">{#each chances as c}<i class={c.side} style={`flex-grow:${c.p}`}></i>{/each}</div>
      <dl class:three={chances.length > 2}>{#each chances as c}<div class={c.side}><dt>{c.label}</dt><dd>{pct(c.p, 0)}</dd></div>{/each}</dl>
    </div>
  {/if}
  {#if $$slots.default}<div class="extra"><slot /></div>{/if}
</div>

<style>
  .duel { --ink: #fff; --soft: rgba(255, 255, 255, .78); position: relative; isolation: isolate; overflow: hidden; border-radius: 24px; background: #0a0c10; color: var(--ink); padding: 20px 28px 24px; box-shadow: 0 30px 70px -20px var(--nio-shadow); font-variant-numeric: tabular-nums; container-type: inline-size; }
  .field, .field i { position: absolute; inset: 0; }
  .field { z-index: -1; }
  .half.v { clip-path: polygon(0 0, 57% 0, 43% 100%, 0 100%); background: radial-gradient(120% 130% at 0% 0%, color-mix(in srgb, var(--v) 74%, #0a0c10), color-mix(in srgb, var(--v) 34%, #0a0c10) 58%, color-mix(in srgb, var(--v) 16%, #0a0c10)); animation: from-left .6s var(--ease-out) both; }
  .half.h { clip-path: polygon(57% 0, 100% 0, 100% 100%, 43% 100%); background: radial-gradient(120% 130% at 100% 0%, color-mix(in srgb, var(--h) 74%, #0a0c10), color-mix(in srgb, var(--h) 34%, #0a0c10) 58%, color-mix(in srgb, var(--h) 16%, #0a0c10)); animation: from-right .6s var(--ease-out) both; }
  .glow { background: radial-gradient(38% 90% at 50% 50%, rgba(245, 192, 74, .2), transparent 70%); }
  .seam { clip-path: polygon(calc(57% - 1.5px) 0, calc(57% + 1.5px) 0, calc(43% + 1.5px) 100%, calc(43% - 1.5px) 100%); background: linear-gradient(180deg, #f5c04a, #fff3cf 50%, #f5c04a); animation: strike .5s .28s cubic-bezier(.7, 0, .2, 1) both; }
  @keyframes from-left { from { transform: translateX(-14%); opacity: 0; } }
  @keyframes from-right { from { transform: translateX(14%); opacity: 0; } }
  @keyframes strike { from { transform: translateY(-101%); } }
  .label { margin: 0; font-size: 13px; font-weight: 600; color: var(--soft); }
  .face { position: relative; display: grid; grid-template-columns: 1fr 1fr; align-items: center; min-height: 190px; }
  .side { min-width: 0; padding-right: 14%; }
  .side.h { text-align: right; padding: 0 0 0 14%; }
  .abbr { display: block; font-family: var(--font-display); font-weight: 800; font-size: clamp(56px, 10cqi, 120px); line-height: .82; }
  .abbr.long { font-size: clamp(38px, 6.4cqi, 78px); line-height: .95; overflow-wrap: anywhere; }
  .who { margin-top: 16px; display: grid; gap: 5px; }
  .side.h .who { justify-items: end; }
  .duel .name { margin: 0; font: 700 18px/1.2 var(--font-sans); text-transform: none; color: var(--ink); }
  .detail { font-size: 13px; line-height: 1.45; color: var(--soft); }
  .form { display: inline-flex; gap: 4px; margin-top: 3px; }
  .form i { width: 16px; height: 5px; border-radius: 3px; background: rgba(255, 255, 255, .28); }
  .form i.w { background: #fff; } .form i.d { background: rgba(255, 255, 255, .6); width: 8px; }
  .mid { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 8px 14px; border-radius: 999px; background: #0a0c10; border: 1px solid rgba(245, 192, 74, .55); font-size: 14px; font-weight: 700; white-space: nowrap; }
  .chances { margin-top: 14px; padding: 14px 18px 16px; border-radius: 16px; background: rgba(10, 12, 16, .86); }
  .bar { display: flex; gap: 3px; height: 10px; }
  .bar i { min-width: 3px; border-radius: 2px; transform: skewX(-24deg); background: rgba(255, 255, 255, .34); transition: flex-grow .4s var(--ease-out); }
  .bar .v { background: var(--vb); } .bar .h { background: var(--hb); }
  dl { display: flex; justify-content: space-between; margin: 12px 0 0; gap: 12px; }
  dl div { display: flex; flex-direction: column-reverse; min-width: 0; } dl .x { align-items: center; } dl .h { align-items: flex-end; text-align: right; }
  dt { font-size: 13px; color: var(--soft); overflow-wrap: anywhere; } dd { margin: 0; font-family: var(--font-display); font-weight: 800; font-size: 40px; line-height: 1; }
  .extra { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px 28px; margin-top: 18px; }
  @container (max-width: 640px) { .face { min-height: 0; padding: 22px 0 6px; align-items: start; } .side { padding-right: 8px; } .side.h { padding-left: 8px; } .abbr { font-size: 46px; } .abbr.long { font-size: 30px; } .duel .name, .name { font-size: 15px; } .mid { top: 44px; font-size: 13px; padding: 6px 11px; } .chances { padding: 12px 14px; } dd { font-size: 32px; } }
  @media (max-width: 640px) { .duel { padding: 16px 18px 18px; border-radius: 20px; } }
  @media (prefers-reduced-motion: reduce) { .duel .field i { animation: none; } .bar i { transition: none; } }
</style>
