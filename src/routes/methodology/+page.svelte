<script>
  import { tr } from '$lib/i18n';
  const status = [
    { label: tr('Datos deportivos'), value: tr('Conectados'), note: tr('Calendario (balldontlie), estadísticas oficiales por jugador y partido (stats.nba.com, carga diaria) y líneas de las casas (The Odds API, plan gratuito: totales y puntos de jugadores). Sin lesiones confirmadas todavía.') },
    { label: tr('Modelos predictivos'), value: 'Props NBA', note: tr('Un modelo propio estima puntos, rebotes, asistencias y triples con el rendimiento reciente, los minutos, el volumen de tiro, el ritmo y el rival. No conoce lesiones. La «lectura de los datos» es aparte: un resumen por reglas, no una probabilidad.') },
    { label: tr('Probabilidades calibradas'), value: tr('En prueba histórica'), note: tr('Calibradas y evaluadas con partidos que el modelo no había visto, frente a una línea de referencia propia. Aún no hay muestra suficiente para compararlas con las líneas de las casas. Detalle en Transparencia.') },
    { label: tr('Historial de señales'), value: tr('En marcha'), note: tr('Las señales se sellan antes del partido, no se editan y se liquidan con el box score oficial. La muestra aún es pequeña para medir acierto.') }
  ];

  // ok = available today with real data; false = planned (shown as «Próximamente»).
  const scopes = [
    {
      title: tr('Props de jugadores'),
      items: [[tr('Minutos recientes frente a la temporada'), true], [tr('Acierto L5, L10, L20 y temporada'), true], [tr('Local, visitante y cara a cara'), true], [tr('Con y sin un compañero'), true], [tr('Defensa del rival por posición'), false], [tr('Ritmo del partido y del rival'), true], [tr('Lesiones y ausencias confirmadas'), false]]
    },
    {
      title: tr('Props de equipo y totales'),
      items: [[tr('Puntos por equipo y total frente a la línea'), true], [tr('Puntos permitidos por el rival'), true], [tr('Tendencia reciente frente a la temporada'), true], [tr('Primera mitad y primer cuarto por separado'), false], [tr('Ritmo, eficiencia, descanso y viajes'), false]]
    },
    {
      title: tr('Tenis'),
      items: [[tr('Orden de juego, superficie y circuito'), true], [tr('Rendimiento de la temporada en esa superficie'), false], [tr('Puntos de saque y de resto ganados'), false], [tr('Carga de partidos y fatiga'), false], [tr('El historial directo solo como un dato más'), false]]
    }
  ];

  const steps = [
    [tr('Datos con fuente'), tr('Cada cifra indica de dónde viene y hasta qué hora está actualizada. Si falta un dato, se muestra la ausencia.')],
    [tr('Contexto'), tr('Se estudia por qué una cifra es como es: rival, superficie, minutos, ausencias, calendario.')],
    [tr('Estimación'), tr('Se calcula un rango de resultados posibles, no un número aislado.')],
    [tr('Comparación con la línea'), tr('La estimación se contrasta con la línea y la cuota publicadas en ese momento.')],
    [tr('Decisión o abstención'), tr('Si la evidencia no es suficiente, no se publica pick. Abstenerse también es un resultado del análisis.')],
    [tr('Explicación'), tr('La inteligencia artificial redacta el razonamiento únicamente a partir de los datos verificados del paso 1.')]
  ];

  const rules = [
    tr('No inventamos partidos, lesiones, estadísticas, cuotas ni resultados.'),
    tr('No usamos información posterior al momento del análisis.'),
    tr('Separamos proyección, probabilidad y recomendación.'),
    tr('Los ejemplos de demostración se rotulan como tales y nunca se mezclan con datos reales.'),
    tr('Un acierto o un fallo aislado no valida ni invalida el método; se evalúa sobre muestras amplias.')
  ];

  const glossary = [
    [tr('Proyección'), tr('Valor esperado de la estadística (puntos, rebotes, juegos…) según los datos disponibles.')],
    [tr('Línea'), tr('Umbral publicado por la casa de apuestas, por ejemplo 2,5 triples.')],
    [tr('Probabilidad'), tr('Frecuencia con la que el resultado superaría la línea si la situación se repitiera muchas veces.')],
    [tr('Cuota decimal'), tr('Pago total por unidad apostada. Una cuota de 2,00 implica una probabilidad del 50 % sin margen.')],
    [tr('Valor esperado'), tr('Ganancia o pérdida media por unidad, combinando probabilidad y cuota. Solo tiene sentido con probabilidades calibradas.')]
  ];
</script>

<svelte:head>
  <title>{tr('Metodología · NioSports Pro')}</title>
</svelte:head>

<div class="product-page method">
  <header class="product-heading">
    <div>
      <span class="product-eyebrow">{tr('Metodología')}</span>
      <h1>{tr('Cómo analizamos un partido.')}</h1>
      <p>{tr('Primero los datos, después el contexto y solo al final una estimación. Esta página explica el método y también lo que todavía no está disponible.')}</p>
    </div>
  </header>

  <section class="product-section" aria-labelledby="estado">
    <h2 id="estado">{tr('Estado actual del sistema')}</h2>
    <div class="status">
      {#each status as item}
        <article class="product-panel">
          <span class="product-eyebrow">{item.label}</span>
          <strong>{item.value}</strong>
          <p>{item.note}</p>
        </article>
      {/each}
    </div>
  </section>

  <section class="product-section" aria-labelledby="alcance">
    <h2 id="alcance">{tr('Qué estudiamos')}</h2>
    <p class="lead">{tr('El historial directo o la racha reciente son puntos de partida, no conclusiones. Cada mercado tiene sus propios factores.')}</p>
    <div class="scopes">
      {#each scopes as scope}
        <article class="product-panel">
          <h3>{scope.title}</h3>
          <ul>{#each scope.items as [item, ok]}<li class:planned={!ok}><span>{item}</span><em>{ok ? tr('Disponible') : tr('Próximamente')}</em></li>{/each}</ul>
        </article>
      {/each}
    </div>
  </section>

  <section class="product-section" aria-labelledby="proceso">
    <h2 id="proceso">{tr('Cómo se construye un análisis')}</h2>
    <ol class="steps">
      {#each steps as [title, text], i}
        <li><span class="num">{String(i + 1).padStart(2, '0')}</span><div><h3>{title}</h3><p>{text}</p></div></li>
      {/each}
    </ol>
  </section>

  <section class="product-section product-panel" aria-labelledby="reglas">
    <h2 id="reglas">{tr('Reglas que no se negocian')}</h2>
    <ul class="rules">{#each rules as rule}<li>{rule}</li>{/each}</ul>
  </section>

  <section class="product-section" aria-labelledby="glosario">
    <h2 id="glosario">{tr('Cómo leer las cifras')}</h2>
    <dl class="glossary">
      {#each glossary as [term, def]}<div><dt>{term}</dt><dd>{def}</dd></div>{/each}
    </dl>
  </section>

  <p class="product-note foot">{tr('Ningún análisis garantiza un resultado. Apuesta solo lo que puedas permitirte perder.')} <a class="product-link" href="/legal/responsible-gambling">{tr('Juego responsable ↗')}</a></p>
</div>

<style>
  .method h2 { font-size: clamp(22px, 2.4vw, 28px); letter-spacing: -.03em; margin: 0 0 14px; }
  .method h3 { font-size: 17px; margin: 0 0 8px; letter-spacing: -.01em; }
  .method .product-section { margin-bottom: 48px; }
  .lead { max-width: 680px; color: var(--color-text-muted); margin: 0 0 20px; }
  .status { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
  .status article { padding: 20px; display: flex; flex-direction: column; gap: 8px; }
  .status strong { font-size: 19px; color: var(--product-accent-text); }
  .status p, .scopes li, .steps p, .glossary dd { font-size: 14px; line-height: 1.65; color: var(--color-text-muted); margin: 0; }
  .scopes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
  .scopes article { padding: 22px; }
  .scopes ul, .rules { margin: 0; padding-left: 18px; display: grid; gap: 6px; }
  .scopes ul { list-style: none; padding-left: 0; gap: 8px; }
  .scopes li { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
  .scopes li em { flex: none; font-style: normal; font-size: 11px; font-weight: 700; color: var(--nio-accent); }
  .scopes li.planned em { color: var(--nio-muted); }
  .steps { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 28px; }
  .steps li { display: flex; gap: 16px; padding: 18px 0; border-top: 1px solid var(--product-border); }
  .num { font-family: var(--font-mono, monospace); font-size: 13px; color: var(--product-accent-text); padding-top: 2px; }
  .rules li { font-size: 15px; line-height: 1.6; }
  .method .product-panel.product-section { padding: 26px; }
  .glossary { margin: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 28px; }
  .glossary div { padding: 16px 0; border-top: 1px solid var(--product-border); }
  .glossary dt { font-weight: var(--font-bold); margin-bottom: 4px; }
  .glossary dd { margin: 0; }
  .foot { display: flex; flex-wrap: wrap; gap: 8px 14px; align-items: center; }
  @media (max-width: 1000px) { .status { grid-template-columns: repeat(2, minmax(0, 1fr)); } .scopes { grid-template-columns: 1fr; } }
  @media (max-width: 680px) { .status, .steps, .glossary { grid-template-columns: 1fr; } }
</style>
