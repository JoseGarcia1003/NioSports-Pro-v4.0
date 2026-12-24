<script>
  import { tr } from '$lib/i18n';
  import { Check, Minus } from 'lucide-svelte';
  /** What today's edition is waiting for, from the server's own reason. */
  export let reason = null;
  /** true when the stored statistics are current; null when unknown. */
  export let fresh = null;
  $: steps = [
    [tr('Estadísticas al día'), reason === 'data_stale' || fresh === false ? 'stop' : reason === 'lines_unavailable' || fresh ? 'ok' : 'wait'],
    [tr('Líneas de las casas'), reason === 'lines_unavailable' ? 'stop' : 'wait'],
    [tr('Sellado antes del partido'), reason === 'no_upcoming_games' ? 'stop' : 'wait']
  ];
  const WORD = { ok: tr('Listo'), stop: tr('Falta'), wait: tr('En espera') };
</script>

<ol>
  {#each steps as [name, state]}
    <li class={state}><i aria-hidden="true">{#if state === 'ok'}<Check size={14} strokeWidth={3} />{:else}<Minus size={14} strokeWidth={3} />{/if}</i><b>{name}</b><span>{WORD[state]}</span></li>
  {/each}
</ol>

<style>
  ol { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  li { position: relative; display: grid; gap: 3px; align-content: start; padding: 34px 12px 0 0; font-size: 14px; line-height: 1.35; }
  li::before { content: ''; position: absolute; top: 11px; left: 0; right: 0; height: 2px; background: var(--nio-border); }
  li:last-child::before { right: auto; width: 24px; }
  i { position: absolute; top: 0; left: 0; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--nio-raised); color: var(--nio-muted); box-shadow: 0 0 0 4px var(--nio-surface); }
  .ok i { background: var(--nio-hit); color: var(--nio-page); }
  .stop i { background: var(--nio-gold); color: #111317; }
  b { font-weight: 600; }
  span { font-size: 13px; color: var(--nio-muted); }
  .stop span { color: var(--nio-accent); font-weight: 600; }
</style>
