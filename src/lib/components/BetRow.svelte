<script>
  // One saved bet, in play or settled. Automatic bets settle on their own; the
  // manual result stays one click away for what our sources cannot decide.
  import { tr, num, usd, day, clock } from '$lib/i18n';
  import { pickTitle, MARKETS } from '$lib/bankroll/picks.js';
  import { gameStatus } from '$lib/product/teams.js';
  import JerseyMark from './JerseyMark.svelte';
  import TeamMark from './TeamMark.svelte';

  export let ticket;
  /** Server view of the game (lib/server/bets.js liveState); undefined before tip-off. */
  export let live = undefined;
  export let disabled = false;
  /** (outcome) => void: settles a pending bet or corrects a settled one. */
  export let onResult = null;

  let editing = false;
  const OUTCOMES = [['win', tr('Ganada')], ['loss', tr('Perdida')], ['push', tr('Empate')], ['void', tr('Anulada')]];
  const LABEL = { ...Object.fromEntries(OUTCOMES), pending: tr('En juego') };
  const REVIEW = {
    postponed: tr('El partido se aplazó o cambió de día. Cada casa lo trata distinto: marca lo que hizo la tuya.'),
    overtime: tr('Hubo prórroga y el resultado depende de si tu casa la cuenta en la 2.ª mitad. Marca el que te dieron.'),
    no_periods: tr('Falta el detalle por cuartos de este partido. Marca el resultado que te dio tu casa.'),
    no_stat: tr('Falta esa estadística. Marca el resultado que te dio tu casa.')
  };
  const STANDING = { ahead: tr('Va ganando'), behind: tr('Va perdiendo'), level: tr('Va empatada'), passed: tr('Ya superó la línea') };
  const money = v => usd(Number(v) / 100);
  $: pick = ticket.pick;
  $: open = ticket.status === 'pending';
  $: net = ticket.status === 'win' ? Math.round(ticket.stake_minor * ticket.odds) - ticket.stake_minor : ticket.status === 'loss' ? -ticket.stake_minor : 0;
  $: score = live?.score ?? ticket.result?.score;
  $: state = live?.final ? tr('Final') : live?.game ? gameStatus(live.game, d => clock(d)).label : null;
  $: value = open ? live?.value : ticket.result?.actual;
  $: counted = value != null && pick && !['winner', 'spread'].includes(pick.market);
  $: manual = open && (!pick || live?.review);
  $: choices = OUTCOMES.filter(([id]) => id !== ticket.status);
</script>

<article class={`bet ${ticket.status}`}>
  <div class="mark">
    {#if pick?.market === 'player'}<JerseyMark name={pick.name} team={pick.team} size={46} />
    {:else if pick?.team}<TeamMark team={pick.team} size={42} decorative />
    {:else if pick}<span class="both"><TeamMark team={pick.visitor} size={32} decorative /><TeamMark team={pick.home} size={32} decorative /></span>
    {:else}<span class="plain" aria-hidden="true"></span>{/if}
  </div>
  <div class="body">
    <h3>{pick ? pickTitle(pick) : ticket.note || tr('Ticket manual')}</h3>
    <p class="meta">
      {#if pick}<span>{pick.visitor}{#if score}{' '}<b>{score[0]}–{score[1]}</b>{' '}{:else}{' @ '}{/if}{pick.home}</span><span>{day(pick.day)}{#if open && !state && pick.tipoff}{', '}{clock(pick.tipoff)}{/if}</span>{:else}<span>{day(ticket.created_at)}</span>{/if}
      {#if open && state}<span class:live={live.value != null && !live.final}>{state}</span>{/if}
      {#if pick?.late}<span>{tr('Guardada con el partido empezado')}</span>{/if}
      {#if !open && ticket.settled_by === 'manual'}<span>{tr('Resultado puesto por ti')}</span>{/if}
    </p>
    {#if counted}
      {@const top = Math.max(value, pick.line) * 1.15 || 1}
      <div class="track" role="img" aria-label={tr('{value} frente a la línea de {line}', { value: num(value), line: num(pick.line) })}><i style={`width:${value / top * 100}%`}></i><em style={`left:${pick.line / top * 100}%`}></em></div>
      <p class="meta"><span><b>{num(value)}</b> {tr('de {line}', { line: num(pick.line) })}</span>{#if open && live.standing}<span>{STANDING[live.standing]}</span>{/if}</p>
    {:else if open && live?.standing}<p class="meta"><span>{STANDING[live.standing]}</span></p>{/if}
    {#if open && live?.review}<p class="hint">{REVIEW[live.review]}</p>
    {:else if open && pick?.market === 'player' && live}<p class="hint">{live.final ? tr('Partido terminado. Se liquida al llegar el box score oficial, normalmente por la mañana.') : tr('Las estadísticas del jugador llegan con el box score oficial, normalmente a la mañana siguiente.')}</p>{/if}
  </div>
  <div class="sum">
    <span class="tag">{open && pick && !live ? tr('Por empezar') : LABEL[ticket.status]}</span>
    <b class="net">{open ? money(ticket.stake_minor) : net > 0 ? `+${money(net)}` : net < 0 ? `−${money(-net)}` : money(0)}</b>
    <small>{open ? tr('a {odds}, paga {pays}', { odds: num(ticket.odds, 2, 2), pays: money(Math.round(ticket.stake_minor * ticket.odds)) }) : tr('{stake} a {odds}', { stake: money(ticket.stake_minor), odds: num(ticket.odds, 2, 2) })}</small>
  </div>
  {#if onResult}
    {#if manual || editing}
      <div class="actions" role="group" aria-label={tr('Resultado de {ticket}', { ticket: pick ? pickTitle(pick) : ticket.note || tr('ticket manual') })}>
        {#each choices as [id, label]}<button type="button" class={id} {disabled} on:click={() => { editing = false; onResult(id); }}>{label}</button>{/each}
        {#if !manual}<button type="button" class="quiet" on:click={() => (editing = false)}>{tr('Cancelar')}</button>{/if}
      </div>
    {:else}<button type="button" class="edit" {disabled} on:click={() => (editing = true)}>{open ? tr('Marcar a mano') : tr('Corregir')}</button>{/if}
  {/if}
</article>

<style>
  .bet { display: grid; grid-template-columns: 52px minmax(0, 1fr) auto; gap: 6px 16px; align-items: start; padding: 18px 0; border-top: 1px solid var(--nio-border); font-variant-numeric: tabular-nums; }
  .mark { display: grid; place-items: center; min-height: 46px; }
  .mark { grid-area: 1 / 1 / span 2; } .body { grid-area: 1 / 2; } .sum { grid-area: 1 / 3 / span 2; }
  .both { display: flex; } .both > :global(* + *) { margin-left: -12px; }
  .plain { width: 34px; height: 34px; border-radius: 10px; background: var(--nio-raised); }
  h3 { margin: 0; font: 600 16px/1.35 var(--font-sans); overflow-wrap: anywhere; }
  .meta { display: flex; flex-wrap: wrap; gap: 2px 14px; margin: 4px 0 0; font-size: 14px; line-height: 1.5; color: var(--nio-muted); }
  .meta b { color: var(--nio-ink); font-weight: 600; }
  .live { color: var(--nio-ink); font-weight: 600; }
  .live::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 7px; border-radius: 50%; background: var(--nio-gold); animation: beat 1.6s ease-in-out infinite; }
  @keyframes beat { 50% { opacity: .3; } }
  .hint { margin: 6px 0 0; font-size: 13px; line-height: 1.5; color: var(--nio-muted); max-width: 60ch; }
  .track { position: relative; height: 8px; margin-top: 12px; max-width: 420px; border-radius: 4px; background: var(--nio-raised); }
  .track i { display: block; height: 100%; border-radius: 4px; background: var(--nio-muted); transition: width .5s var(--ease-out); }
  .win .track i { background: var(--nio-hit); } .loss .track i { background: var(--nio-miss); }
  .track em { position: absolute; top: -4px; width: 3px; height: 16px; margin-left: -1px; border-radius: 2px; background: var(--nio-gold); }
  .sum { display: grid; align-content: start; justify-items: end; gap: 3px; text-align: right; white-space: nowrap; }
  .tag { font-size: 13px; font-weight: 600; color: var(--nio-muted); }
  .win .tag, .win .net { color: var(--nio-hit); } .loss .tag, .loss .net { color: var(--nio-miss); }
  .net { font-family: var(--font-display); font-weight: 700; font-size: 26px; line-height: 1; }
  small { font-size: 13px; color: var(--nio-muted); }
  .actions, .edit { grid-column: 2; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; }
  button { min-height: 44px; padding: 0 14px; border: 1px solid var(--nio-border); border-radius: 12px; background: none; color: var(--nio-ink); font: 600 14px/1 var(--font-sans); cursor: pointer; }
  button:disabled { opacity: .5; cursor: not-allowed; }
  button:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  button.win { color: var(--nio-hit); border-color: color-mix(in srgb, var(--nio-hit) 45%, transparent); }
  button.loss { color: var(--nio-miss); border-color: color-mix(in srgb, var(--nio-miss) 45%, transparent); }
  .edit, .quiet { justify-self: start; border-color: transparent; color: var(--nio-muted); font-weight: 500; font-size: 13px; } .edit { padding: 0; text-decoration: underline; text-underline-offset: 4px; }
  @media (max-width: 640px) {
    .bet { grid-template-columns: 46px minmax(0, 1fr); gap: 6px 12px; }
    .mark { grid-area: 1 / 1; } .sum { grid-area: 2 / 2; display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-top: 4px; }
  }
  @media (prefers-reduced-motion: reduce) { .live::before { animation: none; } .track i { transition: none; } }
</style>
