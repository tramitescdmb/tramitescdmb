import type { Red } from "@/lib/red-monitoreo";
import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import { deNombre, intervalo, type Contexto } from "@/lib/red-monitoreo-formato";
import { familia, FUENTE_HUMANA } from "@/lib/red-monitoreo-inferencias";
import { TECNICAS } from "@/lib/red-monitoreo-tecnicas";

/**
 * La presentación de cada resultado de la minería: su título con la variable, la estación y el periodo, el algoritmo que
 * usa, lo que mide y lo que busca demostrar. La clave es el título corto que comparten el análisis y la inferencia.
 */
export type Item = { titulo: string; donde: string; algoritmo: string; mide: string; objetivo: string };

const FEMENINO = /^(temperatura|humedad|lluvia|saturación|DBO5|DQO|conductividad|turbiedad|dureza|alcalinidad)/;
const PLURAL = /^(sólidos|coliformes|nitratos)/;

/** «el PM2.5», «del PM2.5», «la conductividad», «de los sólidos suspendidos». `delBase` omite «(máximo de 8 horas)». */
function nombres(c: Contexto) {
  const base = c.p.acumulado ? "lluvia" : deNombre(c.p);
  const x = c.p.exposicion ? `${base} (máximo de ${c.p.exposicion})` : base;
  const articulo = PLURAL.test(base) ? "los" : FEMENINO.test(base) ? "la" : "el";
  const de = (t: string) => (articulo === "el" ? `del ${t}` : `de ${articulo} ${t}`);
  return { el: `${articulo} ${x}`, del: de(x), delBase: de(base) };
}

/** Los años que cubre el análisis: «2022 a 2026» o «2026». */
const anios = (m: Mineria) => {
  const [a, b] = [m.desde?.slice(0, 4), m.hasta?.slice(0, 4)];
  return !a || !b ? "" : a === b ? a : `${a} a ${b}`;
};

export function itemsMineria(m: Mineria, comparadas: Comparada[], c: Contexto, red: Red, estacion: string | null): Record<string, Item> {
  const { p, continua } = c;
  const { el, del, delBase } = nombres(c);
  const f = familia(p);
  const sitios = red === "MDC" ? "puntos de monitoreo" : "estaciones";
  const todos = red === "MDC" ? "Todos los puntos de monitoreo" : "Todas las estaciones";
  const lugar = estacion ?? (m.conjunto ? `${m.conjunto.estaciones.toLocaleString("es-CO")} ${sitios} en conjunto` : todos);
  const unidad = p.unidad && p.unidad !== p.codigo ? p.unidad : "";
  const donde = (periodo: string) => [lugar, periodo, unidad].filter(Boolean).join(" · ");
  const periodo = donde(anios(m));
  const promedio = p.acumulado ? "Total" : continua ? "Promedio" : "Valor central (mediana)";
  // El valor de un día en las series continuas: el total, el máximo de la exposición de la norma o el promedio.
  const delDia = p.acumulado ? "el total diario" : p.exposicion ? `el máximo de ${p.exposicion}` : "el promedio de 24 horas";
  const clima = f === "temperatura" || f === "humedad" || f === "lluvia";
  const item = (titulo: string, algoritmo: string, mide: string, objetivo: string, dondeDe = periodo): Item => ({ titulo, donde: dondeDe, algoritmo, mide, objetivo });
  const extremos = p.acumulado ? "Días de mayor precipitación" : "Valores atípicos";
  const agrupadas = comparadas.some((e) => e.grupo !== null);

  return {
    "Evolución anual": item(
      `Evolución anual ${del}`,
      (m.conjunto ? TECNICAS.kendallRegional : TECNICAS.mannKendall).algoritmo,
      `${promedio} ${del} en cada año.${m.conjunto ? ` Cada ${red === "MDC" ? "punto se compara consigo mismo" : "estación se compara consigo misma"}.` : ""}`,
      `Establecer si ${el} aumentó o disminuyó de forma sostenida, o si sus cambios son los normales de un año a otro.${p.limiteAnual !== undefined ? ` También se compara con el límite anual de la Resolución 2254 (${p.limiteAnual} ${p.unidad}${p.limiteAnual2030 ? `; ${p.limiteAnual2030} a partir de 2030` : ""}).` : ""}`,
    ),
    "Comportamiento mensual": item(
      `Comportamiento mensual ${del}`,
      TECNICAS.kruskalWallis.algoritmo,
      `${p.acumulado ? "Total usual" : continua ? "Promedio" : "Valor central (mediana)"} ${del} en cada uno de los doce meses, reuniendo el mismo mes de todos los años.`,
      p.acumulado
        ? "Identificar las temporadas de lluvia y las secas."
        : f === "particulas"
          ? `Establecer si hay meses que cada año registran más ${deNombre(p)}, como los secos, de menor ventilación y de quemas.`
          : "Establecer si hay una temporada del año que se repite o si los meses altos cambian de un año a otro.",
    ),
    "Comportamiento semanal": item(
      `Comportamiento semanal ${del}`,
      TECNICAS.friedman.algoritmo,
      `${p.acumulado ? "Total usual" : "Promedio"} ${del} de todos los lunes, de todos los martes y así hasta el domingo.`,
      f === "ozono"
        ? "Establecer si cambia entre días hábiles y fines de semana. Con menos tránsito hay menos óxido nítrico que consuma ozono, y este puede subir."
        : FUENTE_HUMANA.has(f)
          ? "Establecer si la concentración disminuye los fines de semana, cuando disminuyen el tránsito y la actividad industrial y comercial."
          : clima
            ? "Comprobar que no cambia según el día, porque el clima no depende del calendario. Una diferencia señalaría una actividad cercana o una condición del equipo."
            : "Establecer si el valor cambia según el día de la semana.",
    ),
    "Contraste entre días con y sin precipitación": item(
      `Contraste ${del} entre días con y sin lluvia`,
      TECNICAS.mannWhitney.algoritmo,
      `Promedio ${del} en los días con 1 mm de lluvia o más y en los demás, con la lluvia medida en la misma estación.`,
      f === "ozono"
        ? "Establecer si los días de lluvia, con menos radiación solar, tienen menos ozono."
        : f === "particulas" || f === "gas"
          ? "Establecer si la concentración es menor los días de lluvia. El resultado muestra una asociación, no la causa."
          : "Establecer si los días de lluvia cambian el valor.",
      donde(m.lluvia ? intervalo(m.lluvia.desde, m.lluvia.hasta) : anios(m)),
    ),
    "Excedencias del límite diario": item(
      `Excedencias del límite ${p.exposicion ? `de ${p.exposicion}` : "diario"} ${delBase}`,
      TECNICAS.rachas.algoritmo,
      `Días de cada año en que ${delDia} ${delBase} superó ${p.limite?.valor.toLocaleString("es-CO")} ${p.unidad} (Resolución 2254 de 2017)${m.conjunto ? " en al menos una estación" : ""}.`,
      "Establecer con qué frecuencia se supera el límite, en qué meses y si los días sobre el límite se presentan seguidos.",
    ),
    "Proporción de PM2.5 en el PM10": item(
      "Proporción de PM2.5 en el PM10",
      TECNICAS.razon.algoritmo,
      "Porcentaje del PM10 que corresponde a PM2.5 en cada año, con los días que tienen las dos mediciones.",
      "Establecer si predomina la fracción fina o la fracción gruesa de las partículas. El resultado no identifica las fuentes: para eso se requiere el análisis químico.",
      donde(anios(m)).replace(` · ${unidad}`, ""),
    ),
    "Anomalía mensual frente a los años anteriores": item(
      `Anomalía mensual ${del} frente a los años anteriores`,
      TECNICAS.anomalia.algoritmo,
      `Diferencia en porcentaje entre cada mes y el promedio del mismo mes en los años anteriores. En la gráfica, ${p.acumulado ? "azul es por encima y naranja, por debajo" : "naranja es por encima y azul, por debajo"}.`,
      "Identificar los meses que se salieron de lo usual y revisar si coinciden con El Niño o La Niña.",
    ),
    "Muestras por categoría del ICA7": item(
      "Muestras de agua por categoría del ICA7",
      TECNICAS.categoriasAgua.algoritmo,
      "Número de muestras de cada año en cada categoría del ICA7 del IDEAM, calculado con siete variables de la misma muestra.",
      "Establecer si la calidad del agua mejoró o empeoró entre el primer y el último año, y qué variable cambió más el índice.",
    ),
    "Variables que determinan el ICA7": item(
      "Variables que determinan el ICA7",
      TECNICAS.aportesIca7.algoritmo,
      "Puntos que le resta al ICA7 cada una de sus siete variables: oxígeno disuelto, sólidos suspendidos, DQO, conductividad, relación nitrógeno/fósforo, pH y coliformes fecales.",
      "Identificar qué variable limita más la calidad del agua y, con ella, el tipo de presión probable sobre la corriente.",
    ),
    "Calendario del ICA del aire": item(
      `Calendario diario del ICA del aire por ${deNombre(p)}`,
      TECNICAS.indiceAire.algoritmo,
      `Un ICA del aire para cada día de los últimos 12 meses del periodo, calculado con ${delDia} ${delBase} de ese día. Cada casilla es un día y su color, la categoría de la Resolución 2254 de 2017.${m.conjunto ? " Con todas las estaciones se toma la más alta de cada día." : ""}`,
      "Cuantificar los días del aire en cada categoría, de Buena a Peligrosa, e identificar las fechas de los episodios.",
      [lugar, m.calendario.length ? intervalo(m.calendario[0].fecha, m.calendario[m.calendario.length - 1].fecha) : ""].filter(Boolean).join(" · "),
    ),
    "Serie mensual": item(
      `Serie mensual ${del}`,
      TECNICAS.escalaColor.algoritmo,
      `${p.acumulado ? "Suma" : continua ? "Promedio" : "Valor central (mediana)"} ${del} de cada mes de cada año, en una tabla de año por mes.`,
      "Ubicar los meses y años más altos y más bajos de toda la serie y revisar si coinciden con El Niño o La Niña.",
    ),
    [extremos]: item(
      p.acumulado ? "Días de mayor precipitación" : `Valores atípicos ${del}`,
      (p.acumulado ? (m.retorno ? TECNICAS.gumbel : TECNICAS.maximos) : TECNICAS.puntajeZ).algoritmo,
      p.acumulado
        ? "Los ocho días con más lluvia acumulada del periodo, de mayor a menor."
        : `Registros ${del} muy alejados del valor central (mediana) de ${m.conjunto ? (red === "MDC" ? "su punto" : "su estación") : "la serie"}, con puntaje z modificado de 3,5 o más. Se listan los ocho más alejados.`,
      p.acumulado
        ? `${m.retorno ? "Estimar el periodo de retorno, en años, de las lluvias de mayor intensidad" : "Identificar las lluvias diarias de mayor intensidad"}, asociadas a crecientes y deslizamientos.`
        : `Identificar los eventos atípicos y establecer si se concentran en una época${m.conjunto ? (red === "MDC" ? " o en varios puntos a la vez" : " o en varias estaciones a la vez") : ""}.`,
    ),
    "Comparación de estaciones": item(
      `Comparación de ${sitios} por ${p.acumulado ? "lluvia" : deNombre(p)}`,
      `${agrupadas ? TECNICAS.kMedias.algoritmo : "Ordenamiento por valor"} y prueba de Mann-Kendall en cada ${red === "MDC" ? "punto" : "estación"}`,
      `${promedio} ${del} en el último año con datos de cada ${red === "MDC" ? "punto" : "estación"}, de mayor a menor${agrupadas ? " y en tres niveles: alto, medio y bajo" : ""}.`,
      FUENTE_HUMANA.has(f)
        ? "Comparar las concentraciones de las estaciones e identificar la más alta y la más baja. La diferencia no identifica la fuente."
        : "Identificar la ubicación de los valores extremos y la tendencia de cada punto.",
      [todos, unidad].filter(Boolean).join(" · "),
    ),
    "Asociación con otros parámetros": item(
      `Asociación ${del} con otros parámetros`,
      TECNICAS.spearman.algoritmo,
      `Correlación entre ${el} y cada parámetro medido ${continua ? "el mismo día" : "en la misma muestra"}. Va de −1 (uno aumenta cuando el otro disminuye) a +1 (aumentan a la vez).`,
      `Identificar las variables que cambian a la vez que ${el}, lo que sugiere una fuente o condición común. No prueba la causa.`,
    ),
    "El Niño y La Niña": item(
      `Asociación ${del} con El Niño y La Niña`,
      TECNICAS.enso.algoritmo,
      `Diferencia ${del} frente a lo usual de cada mes, en los meses de El Niño, de La Niña y neutros. Cada mes se clasifica con el índice ONI del Centro de Predicción Climática de la NOAA, que el SIC consulta una vez al día.`,
      `Establecer si el fenómeno cambia ${el} y si permite anticipar los meses siguientes.`,
    ),
  };
}
