<script>
  import { tr, link } from '$lib/i18n';
  const status = [
    { label: tr('Datos deportivos'), value: tr('Cuatro deportes'), note: tr('NBA: calendario y resultados (balldontlie), estadísticas por jugador y partido (stats.nba.com) y líneas de las casas (The Odds API). Fútbol: openfootball y Wikipedia. Tenis: Wikipedia. MLB: Retrosheet. No tenemos parte de lesiones de ningún deporte.') },
    { label: tr('Modelos predictivos'), value: tr('Uno por deporte'), note: tr('NBA estima puntos, rebotes, asistencias y triples; fútbol, goles; tenis, el nivel en cada superficie; MLB, carreras. Ninguno conoce lesiones. La «lectura de los datos» es aparte: un resumen por reglas, no una probabilidad.') },
    { label: tr('Probabilidades'), value: tr('Probadas con partidos no vistos'), note: tr('Cada modelo supera a una referencia sencilla en partidos que no había visto. No hemos demostrado que supere a las casas de apuestas: en NBA, con una muestra muy corta, todavía pierde. Detalle en Transparencia.') },
    { label: tr('Historial sellado'), value: tr('En marcha'), note: tr('NBA, fútbol y tenis se sellan antes de los partidos, no se editan y se comparan con el resultado final. La muestra aún es pequeña para medir acierto.') }
  ];

  // ok = available today with real data; false = we do not have it.
  const scopes = [
    {
      title: tr('Props de jugadores NBA'),
      items: [[tr('Minutos recientes frente a la temporada'), true], [tr('Acierto L5, L10, L20 y temporada'), true], [tr('Local, visitante y cara a cara'), true], [tr('Con y sin un compañero'), true], [tr('Puntos, rebotes, asistencias y triples que permite el rival'), true], [tr('Ritmo del partido y del rival'), true], [tr('Lesiones y ausencias confirmadas'), false]]
    },
    {
      title: tr('Props de equipo y totales NBA'),
      items: [[tr('Puntos por equipo y total frente a la línea'), true], [tr('Puntos permitidos por el rival'), true], [tr('Tendencia reciente frente a la temporada'), true], [tr('Primera mitad y primer cuarto por separado'), true], [tr('Días de descanso'), true], [tr('Viajes'), false]]
    },
    {
      title: tr('Fútbol'),
      items: [[tr('Ataque y defensa descontando el rival'), true], [tr('Ventaja de jugar en casa'), true], [tr('Enfrentamientos entre los dos equipos'), true], [tr('Qué cambia sin el goleador'), true], [tr('Alineaciones y bajas del próximo partido'), false], [tr('Remates y ocasiones'), false]]
    },
    {
      title: tr('Tenis'),
      items: [[tr('Nivel en cada superficie'), true], [tr('Historial entre los dos jugadores'), true], [tr('Último set y desempates'), true], [tr('Ranking ATP y WTA'), true], [tr('Puntos de saque y de resto ganados'), false], [tr('Carga de partidos y fatiga'), false]]
    },
    {
      title: tr('Béisbol'),
      items: [[tr('Bateo, abridor y relevo'), true], [tr('Efecto de cada estadio'), true], [tr('Bateadores ante zurdos y diestros'), true], [tr('Cara a cara con el abridor'), true], [tr('Partidos en vivo de 2027'), false], [tr('Clima y alineación del día'), false]]
    }
  ];

  const steps = [
    [tr('Datos con fuente'), tr('Cada cifra indica de dónde viene y hasta qué hora está actualizada. Si falta un dato, se muestra la ausencia.')],
    [tr('Contexto'), tr('Se estudia por qué una cifra es como es: rival, superficie, minutos, ausencias, calendario.')],
    [tr('Estimación'), tr('Se calcula un rango de resultados posibles, no un número aislado.')],
    [tr('Comparación con la línea'), tr('La estimación se contrasta con la línea y la cuota publicadas en ese momento.')],
    [tr('Decisión o abstención'), tr('Si la evidencia no es suficiente, no se publica pick. Abstenerse también es un resultado del análisis.')],
    [tr('Explicación'), tr('Las frases se construyen con las cifras del paso 1, no las escribe una inteligencia artificial. Cada tendencia dice cuántos partidos la sostienen y si suele repetirse.')]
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
          <ul>{#each scope.items as [item, ok]}<li class:planned={!ok}><span>{item}</span><em>{ok ? tr('Disponible') : tr('Sin datos')}</em></li>{/each}</ul>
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

  <p class="product-note foot">{tr('Ningún análisis garantiza un resultado. Apuesta solo lo que puedas permitirte perder.')} <a class="product-link" href={link('/legal/responsible-gambling')}>{tr('Juego responsable ↗')}</a></p>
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
