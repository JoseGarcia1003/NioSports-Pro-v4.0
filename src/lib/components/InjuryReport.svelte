<script>
  // Who is out or in doubt in each team of a game (lib/server/nba-injuries.js injuriesOf).
  import { clock, day, tr } from '$lib/i18n';
  import { teamBright } from '$lib/product/duel.js';
  import InjuryTag from './InjuryTag.svelte';
  import JerseyMark from './JerseyMark.svelte';
  import TeamMark from './TeamMark.svelte';

  /** { fetchedAt, teams: { [code]: injury[] } } */
  export let report;
  /** [[code, full name], …] in the order of the page */
  export let teams;
  const back = d => day(d, { day: 'numeric', month: 'short' });
</script>

<div class="teams">
  {#each teams as [code, name] (code)}
    <div style={`--c:${teamBright(code)}`}>
      <h3><TeamMark team={code} size={38} decorative />{name}</h3>
      {#if report.teams[code]?.length}
        <ul>{#each report.teams[code] as p (p.name)}
          <li><JerseyMark name={p.name} team={code} size={36} />
            <svelte:element this={p.id ? 'a' : 'span'} class="who" href={p.id ? `/sports/nba/jugador/${p.id}` : undefined}><b>{p.name}</b>{#if p.returnDay}<small>{tr('Regreso previsto: {date}', { date: back(p.returnDay) })}</small>{/if}</svelte:element>
            <InjuryTag injury={p} /></li>
        {/each}</ul>
      {:else}<p>{tr('Nadie de este equipo figura en el parte.')}</p>{/if}
    </div>
  {/each}
</div>
<p class="note">{tr('Parte de lesiones de balldontlie a las {time}, que puede cambiar hasta el inicio. El modelo todavía no lo usa.', { time: clock(report.fetchedAt) })}</p>

<style>
  .teams { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 34px 48px; }
  h3 { display: flex; align-items: center; gap: 12px; margin: 0; padding-bottom: 12px; border-bottom: 3px solid var(--c); font: 800 22px/1 var(--font-display); text-transform: uppercase; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; min-height: 60px; border-bottom: 1px solid var(--nio-border); }
  .who { display: grid; align-content: center; gap: 2px; min-width: 0; min-height: 48px; color: var(--nio-ink); text-decoration: none; } .who b { font-size: 15px; font-weight: 600; } a.who:hover b { color: var(--nio-accent); }
  a:focus-visible { outline: 2px solid var(--nio-accent); outline-offset: 2px; }
  small { font-size: 13px; color: var(--nio-muted); }
  p { margin: 16px 0 0; font-size: 14px; line-height: 1.6; color: var(--nio-muted); }
  .note { max-width: 820px; font-size: 13px; }
  @media (max-width: 980px) { .teams { grid-template-columns: minmax(0, 1fr); } }
</style>
