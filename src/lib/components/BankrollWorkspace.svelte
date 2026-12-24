<script>
  import { tr, intlTag, usd as fmtUsd, num, pct, percentSign } from '$lib/i18n';
  import BankrollLimits from './BankrollLimits.svelte';
  import { onMount, onDestroy } from 'svelte';
  import { userId, authLoading } from '$lib/stores/auth.js';
  import { authenticatedFetch } from '$lib/services/authenticated-fetch.js';
  import { ArrowDownLeft, ArrowUpRight, Check, RotateCw, Ticket } from 'lucide-svelte';
  import { stakePlan } from '$lib/bankroll/stake-plan.js';
  import BalanceChart from './BalanceChart.svelte';
  import { createBankrollWorkspace } from '$lib/bankroll/workspace.js';
  let type='deposit', amount='', odds='1.91', note='', draftVersion, prefilled=false, shown=12;
  const money=v=>fmtUsd(Number(v||0)/100);
  const signed=v=>`${v>0?'+':v<0?'−':''}${money(Math.abs(v))}`;
  const labels={deposit:tr('Capital añadido'),withdraw:tr('Capital retirado'),stake:tr('Ticket registrado'),settle:tr('Ticket liquidado')};
  const example={wallet:{available_minor:128450,reserved_minor:7500,deposited_minor:120000,withdrawn_minor:0,profit_minor:15950,settled_stake_minor:17500},entryCount:6,
    entries:[['stake',-7500,128450,tr('Lakers · Total del partido')],['settle',19100,135950,tr('Celtics · Ticket ganado')],['stake',-10000,116850,tr('Celtics · Total del partido')],['settle',14350,126850,tr('Nuggets · Ticket ganado')],['stake',-7500,112500,tr('Nuggets · Total del partido')],['deposit',120000,120000,tr('Capital de ejemplo')]].map((e,i)=>({id:6-i,kind:e[0],delta_minor:e[1],balance_minor:e[2],note:e[3],created_at:`2026-09-${String(10-i).padStart(2,'0')}T12:00:00Z`})),
    tickets:[{id:'demo',stake_minor:7500,odds:1.91,note:tr('Lakers · Total del partido')}]};
  const workspace=createBankrollWorkspace({session:userId,request:authenticatedFetch,example});
  const {load,showDemo,transact}=workspace;
  let start='';
  onMount(()=>{const q=new URLSearchParams(location.search);start=/^\d{1,7}(\.\d{1,2})?$/.test(q.get('inicio')||'')?q.get('inicio'):'';workspace.start({demo:q.get('demo')==='1'});});
  onDestroy(workspace.destroy);
  $: ({data,loading,failure,success,demo,saving}=$workspace);
  $: if(draftVersion!==$workspace.draftVersion){draftVersion=$workspace.draftVersion;amount='';note='';odds='1.91';}
  $: w=data?.wallet||{};
  $: available=Number(w.available_minor||0);
  $: reserved=Number(w.reserved_minor||0);
  $: profit=Number(w.profit_minor||0);
  $: capital=Number(w.deposited_minor||0)-Number(w.withdrawn_minor||0);
  $: roi=Number(w.settled_stake_minor)>0?(profit/Number(w.settled_stake_minor)*100).toLocaleString(intlTag(),{minimumFractionDigits:1,maximumFractionDigits:1})+percentSign():'—';
  // Server-computed metrics (real stake and odds of every settled ticket); the demo falls back to its example wallet.
  $: metrics=data?.metrics;
  $: yieldText=metrics?.yield!=null?(metrics.yield*100).toLocaleString(intlTag(),{minimumFractionDigits:1,maximumFractionDigits:1})+percentSign():roi;
  $: exposure=available+reserved>0?Math.round(reserved/(available+reserved)*100):0;
  $: series=[...(data?.entries||[])].reverse().map(e=>({value:Number(e.balance_minor),label:`${labels[e.kind]||e.kind}, ${new Date(e.created_at).toLocaleDateString(intlTag(),{day:'numeric',month:'short'})}`}));
  // First time with data: a new member starts by adding capital, the rest by a ticket.
  $: if(data&&!prefilled){prefilled=true;type=available>0?'stake':'deposit';if(!data.wallet&&start)amount=start;}
  $: amountMinor=/^\d+([.,]\d{1,2})?$/.test(amount.trim())?Math.round(Number(amount.replace(',','.'))*100):0;
  $: price=Number(String(odds).replace(',','.'));
  $: plan=type==='stake'&&amountMinor<=available?stakePlan(available,amountMinor/available*100,price):null;
  const percent=(v,d=1)=>pct(v,d);
  const share=p=>{amount=(Math.floor(available*p/100)/100).toFixed(2);};
  const TYPES=[['stake',tr('Ticket')],['deposit',tr('Aportar')],['withdraw',tr('Retirar')]];
  function submit(){if(!amountMinor){workspace.setFailure(tr('Introduce un importe positivo con máximo dos decimales.'));return;}transact({type,amountMinor,odds:type==='stake'?price:null,note});}
</script>

<div class="workspace">
  <header>
    <div><h1>Bankroll</h1><p>{tr('Tu registro personal en dólares. NioSports no mueve dinero ni envía apuestas.')}</p></div>
    <button type="button" class="round" on:click={()=>demo?showDemo():load()} disabled={loading||saving} aria-label={tr('Actualizar bankroll')} title={tr('Actualizar')}><RotateCw size={18} aria-hidden="true"/></button>
  </header>
  {#if demo}<aside class="note"><p><strong>{tr('Estás viendo un ejemplo.')}</strong> {tr('Los datos son simulados y no representan rendimiento real.')}</p><button type="button" on:click={load}>{tr('Volver a mi cuenta')}</button></aside>{/if}
  {#if failure}<div class="note bad" role="alert"><p>{failure}</p><button type="button" on:click={load} disabled={saving}>{tr('Reintentar carga')}</button></div>{/if}
  {#if success}<div class="note good" role="status"><Check size={18} aria-hidden="true"/><p>{success}</p></div>{/if}

  {#if loading || ($authLoading && !demo)}<div role="status"><span class="sr">{tr('Consultando tu registro…')}</span><div class="skeleton hero-wait"></div><div class="skeleton strip-wait"></div></div>
  {:else if !data}<div class="panel empty"><h2>{$userId?tr('Tu registro todavía no está disponible'):tr('Un lugar para cada movimiento')}</h2><p>{$userId?tr('No mostramos un saldo inventado cuando no podemos verificar los datos.'):tr('Inicia sesión para consultar tu capital y registrar tus tickets.')}</p><div class="row">{#if !$userId}<a class="primary" href="/login">{tr('Iniciar sesión')}</a>{/if}<button type="button" on:click={showDemo}>{tr('Ver un ejemplo')}</button></div></div>
  {:else}
    <section class="hero" aria-label={tr('Resumen de capital')}>
      <div class="worth">
        <span class="label">{tr('Patrimonio')}</span>
        <span class="figure">{money(available+reserved)}</span>
        <div class="split" role="img" aria-label={tr('{available} disponible y {reserved} en juego, {exposure} % del patrimonio', { available: money(available), reserved: money(reserved), exposure })}>{#if available>0}<i style={`flex:${available}`}></i>{/if}{#if reserved>0}<i class="play" style={`flex:${reserved}`}></i>{/if}</div>
        <div class="legend"><span><b>{money(available)}</b> {tr('disponible')}</span><span class="play"><b>{money(reserved)}</b> {tr('en juego')}{#if reserved>0}, {exposure}{percentSign()}{/if}</span></div>
      </div>
      <div class="trend">
        {#if series.length>1}<BalanceChart points={series} height={190} format={money} label={tr('Saldo disponible')}/><small>{tr('Saldo disponible, con aportaciones y retiros. No es una curva de rentabilidad.')}</small>
        {:else}<div class="blank"><svg viewBox="0 0 300 90" aria-hidden="true"><path d="M0 74H70V56H140V62H200V34H300"/></svg><p>{data.wallet?tr('Tu evolución aparece con el segundo movimiento.'):tr('Añade tu capital inicial y aquí verás cada paso.')}</p></div>{/if}
      </div>
    </section>

    <dl class="strip">
      <div><dt>{tr('Beneficio neto')}</dt><dd class:negative={profit<0} class:positive={profit>0}>{signed(profit)}</dd></div>
      <div><dt>{tr('Yield, beneficio por dólar apostado')}</dt><dd>{yieldText}</dd></div>
      <div><dt>{tr('Tickets acertados')}</dt><dd>{metrics?.decided?tr('{won} de {decided}', { won: metrics.won, decided: metrics.decided }):'—'}</dd></div>
      <div><dt>{tr('Cuota media')}</dt><dd>{metrics?.averageOdds?metrics.averageOdds.toLocaleString(intlTag(),{minimumFractionDigits:2,maximumFractionDigits:2}):'—'}</dd></div>
      <div><dt>{tr('Capital aportado')}</dt><dd>{money(capital)}</dd></div>
    </dl>
    {#if metrics?.decided&&!metrics.conclusive}<p class="small">{tr('Con menos de 30 tickets liquidados, estas cifras son orientativas.')}</p>{/if}

    <div class="grid">
      <section class="panel form-panel" aria-labelledby="move-title">
        <h2 id="move-title" class="slash">{tr('Nuevo movimiento')}</h2>
        <div class="tabs" role="group" aria-label={tr('Tipo de movimiento')}>{#each TYPES as [id,name]}<button type="button" class:on={type===id} aria-pressed={type===id} on:click={()=>type=id} disabled={demo||saving}>{name}</button>{/each}</div>
        <form on:submit|preventDefault={submit}>
          <label for="bank-amount">{type==='stake'?tr('Cuánto apuestas'):tr('Importe')}</label>
          <div class="money"><span aria-hidden="true">$</span><input id="bank-amount" bind:value={amount} inputmode="decimal" autocomplete="off" placeholder="0" required disabled={demo||saving}/></div>
          {#if type==='stake'&&available>0}<div class="quick" role="group" aria-label={tr('Porcentaje del saldo')}>{#each [1,2,3,5] as p}<button type="button" on:click={()=>share(p)} disabled={demo||saving}>{p}{percentSign()}</button>{/each}</div>{/if}
          {#if type==='stake'}<label for="bank-odds">{tr('Cuota decimal aceptada')}</label><input id="bank-odds" inputmode="decimal" autocomplete="off" bind:value={odds} required disabled={demo||saving}/>{/if}
          <label for="bank-note">{tr('Nota, opcional')}</label><input id="bank-note" bind:value={note} maxlength="500" placeholder={type==='stake'?tr('Lakers, total del partido'):tr('Referencia del movimiento')} disabled={demo||saving}/>
          {#if type==='stake'}
            {#if plan}
              <dl class="plan" aria-live="polite">
                <div><dt>{tr('Si aciertas')}</dt><dd class="positive">+{money(plan.profitMinor)}</dd></div>
                <div><dt>{tr('Debe acertar más del')}</dt><dd>{percent(plan.breakEven)}</dd></div>
                <div><dt>{tr('Parte de tu saldo')}</dt><dd class:warn={amountMinor/available>.05}>{percent(amountMinor/available)}</dd></div>
              </dl>
              <p class="small">{tr('Con ese tamaño, 5 fallos seguidos te dejarían en {balanceMinor} y 10 en {balanceMinor2}.', { balanceMinor: money(plan.losingRun[0].balanceMinor), balanceMinor2: money(plan.losingRun[1].balanceMinor) })}</p>
            {:else if amountMinor>available}<p class="small warn">{tr('Supera tu saldo disponible de {available}.', { available: money(available) })}</p>
            {:else}<p class="small">{tr('Escribe un importe y verás qué implica para tu saldo antes de registrarlo.')}</p>{/if}
          {/if}
          <button class="primary" type="submit" disabled={demo||saving}>{saving?tr('Registrando…'):type==='stake'?tr('Registrar ticket'):type==='deposit'?tr('Añadir capital'):tr('Registrar retiro')}</button>
        </form>
      </section>

      <div class="col">
        <section class="panel" aria-labelledby="open-title"><h2 id="open-title" class="slash">{tr('En juego')} <span class="count">{data.tickets.length}</span></h2>
          {#each data.tickets as ticket(ticket.id)}<div class="ticket"><div><strong>{ticket.note||tr('Ticket manual')}</strong><p>{tr('{stake} a cuota {odds}, paga {pays}',{stake:money(ticket.stake_minor),odds:num(ticket.odds,2,2),pays:money(Math.round(ticket.stake_minor*ticket.odds))})}</p></div><div class="ticket-actions" role="group" aria-label={tr('Resultado de {ticket}',{ticket:ticket.note||tr('ticket manual')})}>{#each [['win',tr('Ganado')],['loss',tr('Perdido')],['push',tr('Empate')],['void',tr('Anulado')]] as outcome}<button type="button" class={outcome[0]} disabled={demo||saving} on:click={()=>transact({type:'settle',amountMinor:0,ticketId:ticket.id,outcome:outcome[0],note:tr('Resultado manual: {result}',{result:outcome[1]})})}>{outcome[1]}</button>{/each}</div></div>
          {:else}<p class="quiet">{tr('No tienes capital comprometido. Los tickets que registres aparecen aquí hasta que marques su resultado.')}</p>{/each}
        </section>

        <section class="panel" aria-labelledby="log-title"><div class="panel-head"><h2 id="log-title" class="slash">{tr('Movimientos')}</h2>{#if data.entryCount}<small>{tr('{entryCount} en total', { entryCount: data.entryCount })}</small>{/if}</div>
          {#if data.entries.length}<ul class="log">{#each data.entries.slice(0,shown) as entry(entry.id)}<li><i class={entry.kind} aria-hidden="true">{#if entry.kind==='stake'}<Ticket size={17}/>{:else if entry.kind==='withdraw'}<ArrowUpRight size={17}/>{:else if entry.kind==='settle'}<Check size={17}/>{:else}<ArrowDownLeft size={17}/>{/if}</i><span class="what"><strong>{labels[entry.kind]||entry.kind}</strong><small>{entry.note||tr('Sin nota')} · {new Date(entry.created_at).toLocaleDateString(intlTag(),{day:'numeric',month:'short'})}</small></span><span class="sum"><b class:positive={entry.kind==='settle'&&entry.delta_minor>0}>{signed(entry.delta_minor)}</b><small>{tr('saldo {balance_minor}', { balance_minor: money(entry.balance_minor) })}</small></span></li>{/each}</ul>
          {#if data.entries.length>shown}<button type="button" on:click={()=>shown+=20}>{tr('Ver más movimientos')}</button>{/if}
          {:else}<p class="quiet">{tr('Tu registro comienza con la primera aportación.')}</p>{/if}
        </section>
      </div>
    </div>
    {#if !demo}<BankrollLimits />{/if}
  {/if}
</div>

<style>
  .workspace { max-width:1320px; margin:auto; padding:26px 24px 100px; color:var(--nio-ink); font-family:var(--font-sans); font-variant-numeric:tabular-nums; }
  header { display:flex; justify-content:space-between; align-items:flex-end; gap:20px; margin-bottom:22px; }
  h1 { font-family:var(--font-display); text-transform:uppercase; font-weight:800; font-size:clamp(34px,4vw,52px); line-height:.95; margin:0 0 8px; }
  h2 { font-family:var(--font-display); text-transform:uppercase; font-weight:800; font-size:24px; line-height:1; margin:0; }
  header p { margin:0; font-size:15px; color:var(--nio-muted); }
  small,.small { font-size:13px; color:var(--nio-muted); line-height:1.55; }
  .small { margin:0; }
  .sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); }
  button,a.primary { display:inline-flex; justify-content:center; align-items:center; min-height:46px; padding:0 16px; border:1px solid var(--nio-border); border-radius:12px; background:none; color:var(--nio-ink); font:600 14px/1 var(--font-sans); text-decoration:none; cursor:pointer; transition:border-color .18s,background-color .18s,transform .18s; }
  button:hover:not(:disabled) { border-color:var(--nio-muted); }
  button:active:not(:disabled) { transform:scale(.97); }
  button:disabled { opacity:.5; cursor:not-allowed; }
  button:focus-visible,a:focus-visible,input:focus-visible { outline:2px solid var(--nio-accent); outline-offset:3px; }
  button.primary,a.primary { min-height:52px; border-color:transparent; background:var(--nio-action); color:var(--nio-action-ink); font-size:15px; font-weight:700; }
  button.primary:hover:not(:disabled),a.primary:hover { border-color:transparent; filter:brightness(1.08); }
  .round { width:50px; height:50px; padding:0; border-radius:13px; background:var(--nio-surface); flex:none; }
  .note { display:flex; align-items:center; gap:14px; margin-bottom:18px; padding:10px 16px; border-left:3px solid var(--nio-gold); border-radius:4px 12px 12px 4px; background:var(--nio-surface); font-size:14px; line-height:1.5; }
  .note p { margin:0; } .note button { margin-left:auto; flex:none; }
  .note.bad { border-color:var(--nio-miss); } .note.good { border-color:var(--nio-hit); min-height:50px; animation:pop .3s var(--ease-out); } .note.good :global(svg) { color:var(--nio-hit); flex:none; }
  @keyframes pop { from { opacity:0; transform:translateY(-6px); } }

  /* Same gold seam as the games: what you own on one side, how it got there on the other. */
  .hero { position:relative; isolation:isolate; overflow:hidden; display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1.25fr); gap:90px; align-items:center; min-height:300px; padding:30px 32px; border:1px solid var(--nio-border); border-radius:24px; background:var(--nio-surface); }
  .hero::before { content:''; position:absolute; z-index:-1; inset:0; background:radial-gradient(120% 140% at 0 0,color-mix(in srgb,var(--nio-gold) 24%,var(--nio-surface)),color-mix(in srgb,var(--nio-gold) 5%,var(--nio-surface)) 70%); clip-path:polygon(0 0,49% 0,40% 100%,0 100%); }
  .hero::after { content:''; position:absolute; z-index:-1; inset:0; background:var(--nio-gold); clip-path:polygon(calc(49% - 1px) 0,calc(49% + 1px) 0,calc(40% + 1px) 100%,calc(40% - 1px) 100%); }
  .label { font-size:15px; color:var(--nio-muted); }
  .figure { display:block; margin:6px 0 24px; font-family:var(--font-display); font-weight:800; font-size:clamp(56px,6.4vw,92px); line-height:.9; white-space:nowrap; }
  .worth { max-width:400px; }
  .split { display:flex; gap:3px; height:12px; }
  .split i { min-width:8px; background:var(--nio-gold); border-radius:6px 2px 2px 6px; transform-origin:left; animation:fill .7s var(--ease-out) both; }
  .split i:only-child { border-radius:6px; }
  .split .play { background:var(--nio-ink); border-radius:2px 6px 6px 2px; }
  @keyframes fill { from { transform:scaleX(0); } }
  .legend { display:flex; justify-content:space-between; gap:14px; margin-top:10px; font-size:14px; color:var(--nio-muted); }
  .legend b { display:block; color:var(--nio-ink); font-size:16px; font-weight:600; }
  .legend .play { text-align:right; }
  .trend { min-width:0; }
  .blank p { margin:12px 0 0; color:var(--nio-muted); font-size:15px; }
  .blank path { fill:none; stroke:var(--nio-gold); stroke-width:2; stroke-dasharray:5 5; opacity:.6; }

  .strip { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); margin:0; padding:22px 0; }
  .strip div { display:flex; flex-direction:column; justify-content:space-between; gap:4px; padding:0 18px; }
  .strip div:first-child { padding-left:0; } .strip div+div { border-left:1px solid var(--nio-border); }
  dt { font-size:13px; line-height:1.4; color:var(--nio-muted); }
  dd { margin:0; font-family:var(--font-display); font-weight:700; font-size:30px; line-height:1.05; white-space:nowrap; }
  .positive { color:var(--nio-hit); } .negative { color:var(--nio-miss); } .warn { color:var(--nio-accent); }

  .grid { display:grid; grid-template-columns:minmax(0,430px) minmax(0,1fr); gap:24px; align-items:start; margin:14px 0 24px; }
  .col { display:grid; grid-template-columns:minmax(0,1fr); gap:24px; }
  .panel { min-width:0; padding:24px; border:1px solid var(--nio-border); border-radius:20px; background:var(--nio-surface); }
  .panel-head { display:flex; justify-content:space-between; align-items:center; gap:16px; }
  .form-panel { position:sticky; top:84px; }
  .tabs { display:grid; grid-template-columns:repeat(3,1fr); margin:20px 0; padding:3px; border:1px solid var(--nio-border); border-radius:13px; }
  .tabs button { border:0; border-radius:10px; color:var(--nio-muted); }
  .tabs .on { background:var(--nio-selection); color:var(--nio-ink); box-shadow:inset 0 0 0 1px var(--nio-gold-border); }
  form { display:grid; grid-template-columns:minmax(0,1fr); gap:8px; }
  label { font-size:14px; font-weight:500; color:var(--nio-muted); margin-top:8px; }
  input { width:100%; min-height:50px; padding:0 14px; border:1px solid var(--nio-border); border-radius:12px; background:var(--nio-page); color:var(--nio-ink); font:16px var(--font-sans); }
  input::placeholder { color:var(--nio-muted); opacity:.8; }
  .money { display:flex; align-items:baseline; gap:6px; border-bottom:2px solid var(--nio-border); font-family:var(--font-display); font-weight:800; font-size:56px; line-height:1; transition:border-color .18s; }
  .money:focus-within { border-color:var(--nio-gold); }
  .money span { color:var(--nio-muted); }
  .money input { min-width:0; padding:4px 0; border:0; background:none; font:inherit; outline:none; }
  .quick { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin-top:8px; }
  .quick button { padding:0; min-height:44px; }
  .plan { display:grid; grid-template-columns:repeat(3,auto); justify-content:space-between; gap:10px; margin:12px 0 0; padding-top:14px; border-top:1px solid var(--nio-border); }
  .plan dd { font-size:24px; }
  form .primary { margin-top:14px; }
  .count { color:var(--nio-muted); font-weight:700; }
  .quiet { margin:16px 0 0; color:var(--nio-muted); font-size:15px; line-height:1.6; }
  .ticket { display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px 20px; padding:18px 0; border-top:1px solid var(--nio-border); }
  h2+.ticket { margin-top:20px; } .ticket:last-child { padding-bottom:0; }
  .ticket strong { font-size:16px; font-weight:600; overflow-wrap:anywhere; } .ticket p { margin:3px 0 0; font-size:14px; color:var(--nio-muted); }
  .ticket-actions { display:flex; gap:8px; flex-wrap:wrap; }
  .ticket-actions .win { border-color:color-mix(in srgb,var(--nio-hit) 45%,transparent); color:var(--nio-hit); }
  .ticket-actions .loss { border-color:color-mix(in srgb,var(--nio-miss) 45%,transparent); color:var(--nio-miss); }
  .log { list-style:none; margin:12px 0 0; padding:0; }
  .log li { display:grid; grid-template-columns:40px minmax(0,1fr) auto; gap:14px; align-items:center; padding:13px 0; }
  .log li+li { border-top:1px solid var(--nio-border); }
  .log i { display:grid; place-items:center; width:40px; height:40px; border-radius:50%; background:var(--nio-raised); color:var(--nio-muted); }
  .log i.deposit { color:var(--nio-accent); } .log i.settle { color:var(--nio-ink); }
  .what,.sum { display:grid; gap:1px; min-width:0; } .sum { text-align:right; }
  .what strong,.sum b { font-size:15px; font-weight:600; } .what small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .empty h2 { font-size:30px; } .empty p { color:var(--nio-muted); max-width:520px; line-height:1.6; margin:12px 0 20px; } .row { display:flex; flex-wrap:wrap; gap:10px; }
  .skeleton { background:linear-gradient(100deg,var(--nio-surface) 30%,var(--nio-raised) 50%,var(--nio-surface) 70%) 0 0/220% 100%; animation:shimmer 1.4s linear infinite; }
  .hero-wait { height:300px; border-radius:24px; } .strip-wait { height:70px; border-radius:14px; margin-top:20px; }
  @keyframes shimmer { from { background-position:110% 0; } to { background-position:-110% 0; } }
  @media (max-width:1000px) { .strip { grid-template-columns:repeat(2,minmax(0,1fr)); gap:18px 0; } .strip div:nth-child(odd) { padding-left:0; border-left:0; } .strip div:last-child { grid-column:1/-1; } .grid { grid-template-columns:minmax(0,1fr); } .form-panel { position:static; } }
  @media (max-width:760px) {
    .workspace { padding:18px 16px 100px; }
    .note:has(button) { flex-wrap:wrap; } .note:has(button) p { flex:1 1 100%; } .note button { margin-left:0; }
    header p { display:none; } h1 { margin:0; } header { align-items:center; margin-bottom:16px; }
    .hero { grid-template-columns:minmax(0,1fr); gap:54px; padding:24px 20px; }
    .hero::before { clip-path:polygon(0 0,100% 0,100% 208px,0 248px); } .hero::after { clip-path:polygon(0 247px,100% 207px,100% 209px,0 249px); }
    .worth { max-width:none; }
    .panel { padding:20px 18px; }
    .ticket-actions { width:100%; display:grid; grid-template-columns:repeat(4,1fr); } .ticket-actions button { padding:0; font-size:13px; }
  }
  @media (prefers-reduced-motion:reduce) { .skeleton,.split i,.note.good { animation:none; } button { transition:none; } button:active:not(:disabled) { transform:none; } }
</style>
