import { categoriaIca, calcularIca, CATEGORIAS_ICA, parametroDe, type Parametro } from "@/lib/red-monitoreo";
import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import { ANIOS_HISTORICO, ANIOS_TENDENCIA, CATEGORIAS_AGUA, DIAS_SEMANA, GRUPOS_ESTACIONES, leerTendencia, losDias, MESES, MINIMO_AGRUPAR, numero, type Dia } from "@/lib/red-monitoreo-estadistica";
import { decimales, enEstacion, fechaTexto, lista, mayuscula, plural, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";
import * as indicadores from "@/lib/red-monitoreo-indicadores";
import { FASES_ENSO } from "@/lib/red-monitoreo-oni";
import { TECNICAS, type Tecnica } from "@/lib/red-monitoreo-tecnicas";

/**
 * `grafica` dice cómo se lee la gráfica y qué se ve en ella; `metodo`, cómo se aplicó la técnica; `indicadores`, qué mide
 * cada estadístico y qué significa el valor obtenido; `resultado`, las cifras; `interpretacion`, la conclusión.
 */
export type Lectura = Tecnica & { grafica: string; metodo: string; indicadores: indicadores.Indicador[]; resultado: string; interpretacion: string };

const RELEVANTE = 0.05;
const ALFA = 0.05;
const COBERTURA = "Se usan los meses con datos en al menos el 75 % de los días.";

function extremos(xs: number[], nombres: string[], unidad: string): string {
  const mayor = Math.max(...xs);
  const menor = Math.min(...xs);
  if (mayor <= 0 || 1 - menor / mayor < RELEVANTE) return "Las diferencias son menores del 5 %.";
  const diferencia = menor > 0 && mayor / menor < 10 ? ` El más alto es ${porcentaje(mayor / menor - 1)} mayor que el más bajo.` : "";
  return `Valor más alto: ${nombres[xs.indexOf(mayor)]} (${numero(mayor)} ${unidad}). Valor más bajo: ${nombres[xs.indexOf(menor)]} (${numero(menor)} ${unidad}).${diferencia}`;
}

export function lecturaAnual(m: Mineria, c: Contexto): Lectura {
  const { p, unidad, continua } = c;
  const t = m.tendencia;
  const k = m.conjunto;
  const base = continua ? "años con datos en al menos el 75 % de los días" : "años con muestras";
  const primero = m.anios[0];
  const ultimo = m.anios.at(-1);
  const alto = m.anios.reduce((x, a) => (a.valor > x.valor ? a : x), primero);
  const bajo = m.anios.reduce((x, a) => (a.valor < x.valor ? a : x), primero);
  const barra = !continua ? "la mediana de las muestras" : p.acumulado ? "el total" : "el promedio";
  const estaciones = k && m.anios.length ? m.anios.map((a) => a.n) : [];
  const grafica =
    m.anios.length === 0
      ? "El periodo no tiene años con datos suficientes."
      : `Cada barra es ${barra} de un año${k ? (continua ? " en el conjunto de estaciones con datos suficientes" : " en todos los puntos") : ""}. ${
          m.anios.length === 1
            ? `Solo hay datos suficientes en ${primero.anio}: ${numero(primero.valor)} ${unidad}.`
            : `El año más alto es ${alto.anio} (${numero(alto.valor)} ${unidad}) y el más bajo, ${bajo.anio} (${numero(bajo.valor)} ${unidad}). Entre ${primero.anio} y ${ultimo!.anio} pasó de ${numero(primero.valor)} a ${numero(ultimo!.valor)} ${unidad}${
                primero.valor > 0 && ultimo!.valor / primero.valor < 10 ? ` (${signo(ultimo!.valor - primero.valor, porcentaje(ultimo!.valor / primero.valor - 1))})` : ""
              }.`
        }${estaciones.length > 1 && Math.min(...estaciones) < 0.9 * Math.max(...estaciones) ? ` El número de estaciones cambia entre ${Math.min(...estaciones)} y ${Math.max(...estaciones)} por año, y parte de la diferencia entre barras puede deberse a eso.` : ""}`;
  const sobre = p.limiteAnual === undefined ? [] : m.anios.filter((a) => a.valor > p.limiteAnual!);
  const meta =
    p.limiteAnual2030 === undefined || !ultimo || k
      ? ""
      : ` Frente al nivel exigible desde 2030 (${p.limiteAnual2030} ${unidad}), ${ultimo.anio} ${ultimo.valor > p.limiteAnual2030 ? `lo supera en ${numero(ultimo.valor - p.limiteAnual2030)} ${unidad}` : "lo cumple"}.`;
  // La norma se verifica en cada estación, no en el promedio de la red.
  const limite = k?.sobreAnual
    ? ` En ${k.sobreAnual.anio} superaron el límite anual ${k.sobreAnual.sobre} de ${plural(k.sobreAnual.total, "estación", "estaciones")} con datos suficientes.`
    : p.limiteAnual === undefined || !ultimo
      ? ""
      : ` Años sobre el límite anual: ${sobre.length} de ${m.anios.length}.${meta}`;
  const comun = {
    ...(k ? TECNICAS.kendallRegional : TECNICAS.mannKendall),
    grafica,
    metodo: k
      ? `Usa las estaciones con ${ANIOS_TENDENCIA} o más ${base}. Cada una se compara solo consigo misma.`
      : `Se exige 95 % de confianza. Requiere ${ANIOS_TENDENCIA} o más ${base}.`,
    indicadores: indicadores.deTendencia(m, c),
  };
  if (!t)
    return {
      ...comun,
      resultado: `${k ? `Ninguna estación tiene ${ANIOS_TENDENCIA} años con datos suficientes` : `El periodo tiene ${plural(m.anios.length, "año con datos suficientes", "años con datos suficientes")}`}; no se calcula la tendencia.${limite}`,
      interpretacion: "Con tan pocos años no se puede distinguir una tendencia de los cambios normales entre un año y otro.",
    };
  if (t.sentido === "estable")
    return {
      ...comun,
      resultado: `Sin tendencia comprobada entre ${t.desde} y ${t.hasta}.${limite}`,
      interpretacion: `El valor cambia de un año a otro, pero no hay un aumento ni una disminución sostenidos entre ${t.desde} y ${t.hasta}.`,
    };
  const sube = t.sentido === "sube";
  const { texto } = leerTendencia(t, p);
  // Las barras promedian estaciones distintas cada año: pueden ir en sentido contrario a la tendencia.
  const contrario = k && (ultimo!.valor - primero.valor) * t.porAnio < 0 ? " Las barras no muestran ese cambio porque cada año promedian un grupo distinto de estaciones. La tendencia compara cada estación consigo misma." : "";
  return {
    ...comun,
    resultado: `${sube ? "Aumento" : "Disminución"} de ${numero(Math.abs(t.porAnio))} ${unidad} por año, en promedio, entre ${t.desde} y ${t.hasta}.${limite}`,
    interpretacion: `Entre ${t.desde} y ${t.hasta} hay ${sube ? "un aumento sostenido" : "una disminución sostenida"}${k ? " en el conjunto de estaciones" : ""}, mayor que la variación normal entre años.${
      texto === "Mejora" ? " En este parámetro es una mejora de la condición ambiental." : texto === "Empeora" ? " En este parámetro es un deterioro de la condición ambiental." : ""
    }${contrario} El cálculo no identifica la causa.`,
  };
}

export function lecturaMensual(m: Mineria, { p, unidad }: Contexto): Lectura {
  const xs = m.mes!;
  const total = xs.reduce((s, x) => s + x, 0);
  const altos = MESES.filter((_, i) => xs[i] > total / 12);
  const parte = xs.filter((x) => x > total / 12).reduce((s, x) => s + x, 0) / total;
  const claro = m.pMes !== null && m.pMes.p < ALFA;
  const anios = `${m.meses[0].anio} a ${m.meses[m.meses.length - 1].anio}`;
  return {
    ...TECNICAS.kruskalWallis,
    grafica: `Cada barra promedia ese mes en los años de ${anios}${m.conjunto ? " y entre las estaciones con datos" : ""}. ${extremos(xs, MESES, unidad)}`,
    metodo: `La prueba compara los doce meses y requiere tres años de cada uno${p.acumulado ? ". Usa el total mensual" : ""}. ${COBERTURA}`,
    indicadores: indicadores.deMeses(m),
    resultado: `Meses por encima del promedio: ${lista(altos)}.${p.acumulado ? ` Reúnen el ${porcentaje(parte)} de la lluvia del año.` : ""}`,
    interpretacion:
      m.pMes === null
        ? "La serie no tiene los años necesarios para comprobar si el patrón se repite."
        : claro
          ? `El patrón se repite de un año a otro: el valor más alto suele presentarse en ${MESES[xs.indexOf(Math.max(...xs))]} y el más bajo en ${MESES[xs.indexOf(Math.min(...xs))]}.${p.acumulado ? " Los meses por encima del promedio corresponden a la época de lluvias, y los demás, a la época seca." : ""}`
          : "Las diferencias entre meses cambian de un año a otro: el parámetro no tiene un patrón estacional.",
  };
}

export function lecturaSemanal(m: Mineria, { unidad }: Contexto): Lectura {
  const xs = m.semana!;
  const claro = m.pSemana !== null && m.pSemana.p < ALFA;
  const relevante = 1 - Math.min(...xs) / Math.max(...xs) >= RELEVANTE;
  const finDeSemana = Math.min(xs[5], xs[6]) === Math.min(...xs);
  const [habiles, descanso] = [xs.slice(0, 5).reduce((s, x) => s + x, 0) / 5, (xs[5] + xs[6]) / 2];
  return {
    ...TECNICAS.friedman,
    grafica: `Cada barra es el promedio de todos los lunes, todos los martes y así cada día, entre el ${fechaTexto(m.desde!)} y el ${fechaTexto(m.hasta!)}${m.conjunto ? ", con el promedio diario de las estaciones" : ""}. ${extremos(xs, DIAS_SEMANA, unidad)}`,
    metodo: "La prueba compara los siete días dentro de cada semana completa y requiere diez semanas.",
    indicadores: indicadores.deSemana(m),
    resultado: `Promedio de lunes a viernes: ${numero(habiles)} ${unidad}. Sábado y domingo: ${numero(descanso)} ${unidad}.`,
    interpretacion:
      m.pSemana === null
        ? "La serie no tiene las semanas completas necesarias para comprobar si el patrón se repite."
        : !claro
          ? "Las diferencias entre los días cambian de una semana a otra: no hay un patrón semanal."
          : !relevante
            ? "El patrón semanal se repite, pero la diferencia entre días es menor del 5 % y no tiene importancia práctica."
            : `El patrón se repite de una semana a otra: el promedio más alto es el de los ${losDias(xs.indexOf(Math.max(...xs)))} y el más bajo, el de los ${losDias(xs.indexOf(Math.min(...xs)))}.${finDeSemana ? " El valor más bajo se presenta en fin de semana, lo que coincide con menos tránsito y menos actividad laboral." : ""}`,
  };
}

export function lecturaLluvia(m: Mineria, c: Contexto): Lectura {
  const l = m.lluvia!;
  const k = m.conjunto?.lluvia;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const leve = Math.abs(cambio) < RELEVANTE;
  const esperado = c.p.codigo.startsWith("O3")
    ? "Es el efecto esperado: con nubes hay menos radiación solar, que es la que forma el ozono."
    : "Es el efecto esperado: la lluvia arrastra las partículas y los gases del aire (deposición húmeda).";
  const diferencia = leve ? "La diferencia entre días con lluvia y sin lluvia es menor del 5 %" : `El promedio de los días con lluvia es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} que el de los días sin lluvia`;
  return {
    ...TECNICAS.mannWhitney,
    grafica: `Concentración promedio de los días con lluvia (azul) y sin lluvia (naranja)${k ? ", promediada entre estaciones" : ""}: ${numero(l.conLluvia)} y ${numero(l.sinLluvia)} ${c.unidad}.`,
    metodo: `Un día con lluvia registra 1 mm o más en la misma estación; solo se usan los días con ambas mediciones.${k ? " La prueba se hace en cada estación por separado." : ""}`,
    indicadores: indicadores.deLluvia(m, c),
    resultado: k
      ? `${diferencia}. En los días con lluvia la concentración es menor en ${plural(k.baja, "estación", "estaciones")}, mayor en ${k.sube} y similar en ${k.igual}.`
      : `${diferencia}.`,
    interpretacion: k
      ? k.baja > k.sube + k.igual
        ? `En la mayoría de las estaciones la concentración es menor en los días con lluvia. ${esperado}`
        : k.sube > k.baja + k.igual
          ? "En la mayoría de las estaciones la concentración es mayor en los días con lluvia. Lo esperado es lo contrario: en esos días influyen otras condiciones."
          : k.igual > k.baja + k.sube
            ? "En la mayoría de las estaciones la lluvia no tiene un efecto apreciable sobre la concentración."
            : "El efecto de la lluvia cambia de una estación a otra."
      : l.p >= ALFA || leve
        ? "La lluvia no tiene un efecto apreciable sobre la concentración en esta estación."
        : cambio < 0
          ? `La concentración es menor en los días con lluvia. ${esperado}`
          : "La concentración es mayor en los días con lluvia. Lo esperado es lo contrario: en esos días influyen otras condiciones.",
  };
}

const medidaDiaria = (p: Parametro) => (p.exposicion ? `máximo de ${p.exposicion}` : "promedio de 24 horas");

export function lecturaExcedencias(m: Mineria, c: Contexto): Lectura {
  const { p } = c;
  const { anios, racha } = m.excedencias!;
  const mas = m.conjunto?.masExcedencias;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const maximo = anios.reduce((x, a) => (a.dias > x.dias ? a : x), anios[0]);
  const limite = `${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}`;
  const proporcion = decimales((100 * dias) / validos, 1);
  return {
    ...TECNICAS.rachas,
    grafica: `Cada barra es el número de días del año con ${mas ? "al menos una estación" : `${medidaDiaria(p)}`} por encima de ${limite}. ${dias === 0 ? "Todas están en cero." : `El año con más días es ${maximo.anio}, con ${maximo.dias} de ${maximo.validos} medidos.`}${mas ? " El conteo depende también de cuántas estaciones midieron cada año." : ""}`,
    metodo: `Compara el ${medidaDiaria(p)} con el nivel máximo permisible de la Resolución 2254 de 2017. Solo días con 18 horas válidas o más.`,
    indicadores: indicadores.deExcedencias(m),
    resultado:
      dias === 0 || !racha
        ? `Ningún día superó el límite en ${plural(validos, "día medido", "días medidos")}.`
        : `El límite se superó en ${dias.toLocaleString("es-CO")} de ${plural(validos, "día medido", "días medidos")}. Periodo más largo: ${plural(racha.dias, "día seguido", "días seguidos")} desde el ${fechaTexto(racha.desde)}.${mas && mas.dias > 0 ? ` La estación con más días es ${c.nombre(mas.estacionId)}: ${mas.dias} de ${mas.validos.toLocaleString("es-CO")}.` : ""}`,
    interpretacion:
      dias === 0 || !racha
        ? `${mas ? "Las estaciones cumplieron" : "La estación cumplió"} el límite diario en todos los días medidos del periodo.`
        : `${mas ? `En el ${proporcion} % de los días medidos, al menos una estación superó el límite.` : `El límite se superó en el ${proporcion} % de los días medidos.`} ${
            racha.dias >= 3 ? "Hubo al menos un episodio de tres días seguidos o más." : "Fueron días aislados, sin episodios de tres días seguidos o más."
          }`,
  };
}

export function lecturaCalendario(dias: Dia[], parametro: string, conjunto = false): Lectura {
  const nombres = dias.map((d) => categoriaIca(calcularIca(parametro, d.valor)!).nombre);
  const conteo = CATEGORIAS_ICA.map((c) => ({ ...c, n: nombres.filter((x) => x === c.nombre).length })).filter((c) => c.n > 0);
  const frecuente = conteo.reduce((x, c) => (c.n > x.n ? c : x), conteo[0]);
  const daninos = conteo.filter((c) => c.max > 100).reduce((s, c) => s + c.n, 0);
  const mayor = dias.reduce((x, d) => (d.valor > x.valor ? d : x), dias[0]);
  return {
    ...TECNICAS.indiceAire,
    grafica: `Cada fila es un mes y cada celda, el ICA del aire de un día${conjunto ? " en la estación con el valor más alto" : ""}. El color es la categoría; el gris, un día sin dato válido. El valor más alto fue el del ${fechaTexto(mayor.fecha)}: ${calcularIca(parametro, mayor.valor)}.`,
    metodo: `Calculado con el ${medidaDiaria(parametroDe("AIRE", parametro)!)} y los puntos de corte de la Resolución 2254 de 2017.`,
    indicadores: indicadores.deCalendario(dias, parametro),
    resultado: `${conteo.map((c) => `${c.nombre}: ${plural(c.n, "día", "días")}`).join(". ")}.`,
    interpretacion: `La categoría más frecuente fue ${frecuente.nombre} (${porcentaje(frecuente.n / dias.length)} de los días). ${
      daninos ? `${plural(daninos, "día", "días")} en categoría Dañina a la salud de grupos sensibles o superior.` : "Sin días en categoría dañina para la salud."
    }`,
  };
}

export function lecturaDesviaciones(m: Mineria, { unidad }: Contexto): Lectura {
  const ds = m.desviaciones;
  const encima = ds.filter((d) => d.cambio > 0).length;
  const mayor = ds.reduce((x, d) => (Math.abs(d.cambio) > Math.abs(x.cambio) ? d : x), ds[0]);
  const ultimo = ds[ds.length - 1];
  const contra = (d: (typeof ds)[number]) => `${signo(d.cambio, porcentaje(d.cambio))}`;
  return {
    ...TECNICAS.anomalia,
    grafica: `Cada barra es la diferencia de un mes con el promedio de ese mismo mes en años anteriores (anomalía). Naranja: por encima; azul: por debajo. El último mes, ${MESES[ultimo.mes]} de ${ultimo.anio}, fue de ${numero(ultimo.valor)} ${unidad} (${contra(ultimo)}).`,
    metodo: `Compara cada mes con el promedio del mismo mes en los años anteriores, incluidos los previos al periodo, con un mínimo de ${ANIOS_HISTORICO} años.${m.conjunto ? " En los dos lados están las mismas estaciones." : ""} ${COBERTURA}`,
    indicadores: indicadores.deDesviaciones(m),
    resultado: `Meses por encima de su promedio: ${encima} de ${ds.length}. Mayor diferencia: ${MESES[mayor.mes]} de ${mayor.anio} (${contra(mayor)}).`,
    interpretacion:
      encima >= ds.length * 0.75
        ? "El periodo estuvo por encima de lo normal: tres de cada cuatro meses o más superaron su promedio."
        : encima <= ds.length * 0.25
          ? "El periodo estuvo por debajo de lo normal: tres de cada cuatro meses o más quedaron por debajo de su promedio."
          : "Hubo meses por encima y meses por debajo de lo normal, sin un cambio general.",
  };
}

export function lecturaProporcion(m: Mineria): Lectura {
  const ultimo = m.proporcion[m.proporcion.length - 1];
  const primero = m.proporcion[0];
  return {
    ...TECNICAS.razon,
    grafica: `Cada barra es la parte del PM10 que corresponde a PM2.5 en un año. ${primero.anio === ultimo.anio ? `En ${ultimo.anio} fue del ${numero(Math.round(ultimo.valor))} %.` : `Pasó del ${numero(Math.round(primero.valor))} % en ${primero.anio} al ${numero(Math.round(ultimo.valor))} % en ${ultimo.anio}.`}`,
    metodo: `Usa los días con ambas mediciones${m.conjunto ? " en la misma estación" : ""}, con un mínimo de 90 por año.`,
    indicadores: indicadores.deProporcion(m.proporcion),
    resultado: `En ${ultimo.anio}, el PM2.5 representó el ${numero(Math.round(ultimo.valor))} % del PM10.`,
    interpretacion: `${
      ultimo.valor >= 60 ? "Predominan las partículas finas, propias de la combustión: vehículos, industria y quemas." : ultimo.valor <= 40 ? "Predominan las partículas gruesas, propias del polvo de vías, obras y suelo." : "Las partículas finas y las gruesas tienen un peso similar."
    } La proporción orienta sobre el tipo de fuente, pero no la identifica.`,
  };
}

export function lecturaCategorias(m: Mineria, c: Contexto): Lectura {
  const sumar = (filas: Mineria["categorias"], cuales: number[]) => filas.reduce((s, a) => s + cuales.reduce((x, i) => x + a.cuentas[i], 0), 0);
  const cuentas = CATEGORIAS_AGUA.map((_, i) => sumar(m.categorias, [i]));
  const total = cuentas.reduce((s, n) => s + n, 0);
  const buenas = sumar(m.categorias, [3, 4]);
  const malas = sumar(m.categorias, [0, 1]);
  const ultimo = m.categorias[m.categorias.length - 1];
  return {
    ...TECNICAS.categoriasAgua,
    grafica: `Cada barra reúne las muestras de un año, separadas por categoría. En ${ultimo.anio}, ${lista(CATEGORIAS_AGUA.flatMap((k, i) => (ultimo.cuentas[i] ? [`${ultimo.cuentas[i]} en ${k.nombre}`] : [])))}.`,
    metodo: "Se calcula solo en las muestras con las siete variables medidas el mismo día.",
    indicadores: indicadores.deCategorias(m, c),
    resultado: `${plural(buenas, "muestra", "muestras")} de ${total.toLocaleString("es-CO")} con ICA7 en categoría Buena o Aceptable y ${malas.toLocaleString("es-CO")} en Mala o Muy mala.`,
    interpretacion:
      `La categoría más frecuente es ${CATEGORIAS_AGUA[cuentas.indexOf(Math.max(...cuentas))].nombre}, con ${Math.max(...cuentas).toLocaleString("es-CO")} de ${plural(total, "muestra", "muestras")}${m.conjunto ? " de todos los puntos" : ""}.`,
  };
}

export function lecturaHistorico(m: Mineria, { unidad }: Contexto): Lectura {
  const celdas = m.meses.flatMap((f) => f.valores.flatMap((valor, mes) => (valor === null ? [] : [{ anio: f.anio, mes, valor }])));
  const alto = celdas.reduce((x, d) => (d.valor > x.valor ? d : x));
  const bajo = celdas.reduce((x, d) => (d.valor < x.valor ? d : x));
  const mes = (d: (typeof celdas)[number]) => `${MESES[d.mes]} de ${d.anio}`;
  // El mes que más veces fue el más alto de su año, entre los años casi completos.
  const picos = m.meses.filter((f) => f.valores.filter((v) => v !== null).length >= 10).map((f) => f.valores.indexOf(Math.max(...f.valores.filter((v): v is number => v !== null))));
  const veces = MESES.map((_, i) => picos.filter((x) => x === i).length);
  const comun = Math.max(...veces);
  return {
    ...TECNICAS.escalaColor,
    grafica: `Cada fila es un año y cada columna, un mes. A mayor valor, color más oscuro. El valor más alto fue el de ${mes(alto)} (${numero(alto.valor)} ${unidad}) y el más bajo, el de ${mes(bajo)} (${numero(bajo.valor)} ${unidad}).`,
    metodo: `${COBERTURA} La celda vacía no tiene datos suficientes.${m.conjunto ? " El valor es el promedio de las estaciones con dato ese mes." : ""}`,
    indicadores: indicadores.deHistorico(m),
    resultado: `${plural(celdas.length, "mes", "meses")} con datos suficientes entre ${m.meses[0].anio} y ${m.meses[m.meses.length - 1].anio}.${picos.length > 1 && comun > 1 ? ` ${mayuscula(MESES[veces.indexOf(comun)])} fue el mes más alto del año en ${comun} de ${picos.length} años.` : ""}`,
    interpretacion: "Una columna oscura en todos los años indica un mes que siempre es alto. Una fila oscura indica un año alto. Una celda oscura aislada indica un hecho puntual.",
  };
}

export function lecturaAtipicos(m: Mineria, c: Contexto): Lectura {
  const { p, unidad } = c;
  const primero = m.atipicos[0];
  if (p.acumulado) {
    const anual = m.anios.length ? m.anios.reduce((s, a) => s + a.valor, 0) / m.anios.length : 0;
    return {
      ...(m.retorno ? TECNICAS.gumbel : TECNICAS.maximos),
      grafica: `Los ocho días con más lluvia, de mayor a menor. Al elegir uno se abren los datos de esas fechas.`,
      metodo: `Toma el total diario de ${m.conjunto ? "todas las estaciones" : "la estación"}, en ${unidad}.`,
      indicadores: indicadores.deMaximos(m, c),
      resultado: primero ? `Máximo del periodo: ${numero(primero.valor)} ${unidad} el ${fechaTexto(primero.fecha)}${enEstacion(m, primero.estacionId, c)}.` : "",
      interpretacion: primero ? `Son los días con más lluvia del periodo.${anual > 0 ? ` En el mayor cayó el ${porcentaje(primero.valor / anual)} de la lluvia media de un año.` : ""}` : "",
    };
  }
  return {
    ...TECNICAS.puntajeZ,
    grafica: primero
      ? `Los registros más alejados del valor central (mediana)${m.conjunto ? " de su estación" : ""} y cuántas veces equivalen a él. Al elegir uno se abren los datos de esas fechas.`
      : "Ningún registro se aleja de lo habitual lo suficiente para ser atípico.",
    metodo: `Distancia de cada registro a la mediana${m.conjunto ? " de su propia estación" : ""}, con umbral de z ≥ 3,5.`,
    indicadores: indicadores.deAtipicos(m, c),
    resultado:
      m.totalAtipicos === 0
        ? "No se detectaron valores atípicos."
        : `${plural(m.totalAtipicos, "valor atípico", "valores atípicos")} de ${m.dias.toLocaleString("es-CO")} registros.${m.totalAtipicos > m.atipicos.length ? ` Se listan los ${m.atipicos.length} más alejados.` : ""}`,
    interpretacion:
      m.totalAtipicos === 0
        ? "Todos los registros están dentro de lo habitual del periodo."
        : `Son valores muy distintos de lo habitual. Pueden corresponder a un evento real o a ${c.continua ? "una falla del equipo" : "un error de muestreo o de laboratorio"}; el cálculo no los distingue.${m.totalAtipicos / m.dias > 0.05 ? " Son más del 5 % de los registros: en este parámetro los valores altos son frecuentes y no indican datos errados." : ""}`,
  };
}

export function lecturaComparacion(comparadas: Comparada[], estacionId: string | null, c: Contexto): Lectura {
  const propia = comparadas.find((e) => e.estacionId === estacionId);
  const puesto = comparadas.findIndex((e) => e.estacionId === estacionId) + 1;
  const agrupadas = comparadas.some((e) => e.grupo !== null);
  const grupos = GRUPOS_ESTACIONES.map((nombre, i) => ({ nombre, valores: comparadas.filter((e) => e.grupo === i).map((e) => e.ultimo.valor) }));
  const [alta, baja] = [comparadas[0], comparadas[comparadas.length - 1]];
  const movimiento = (["sube", "baja", "estable"] as const).map((s) => comparadas.filter((e) => e.tendencia?.sentido === s).length);
  const relativo = "El nivel solo compara las estaciones entre sí; no indica si cumplen la norma.";
  return {
    ...TECNICAS.kMedias,
    grafica: `Estaciones en orden descendente, con su nivel (alto, medio o bajo) y su tendencia.`,
    metodo: `Usa el último año de cada estación en el periodo y omite las que dejaron de medir más de cinco años antes que la más reciente. Si los valores difieren en más de 100 veces, agrupa su logaritmo. Requiere ${MINIMO_AGRUPAR} estaciones.`,
    indicadores: indicadores.deComparacion(comparadas, c),
    resultado: `${
      agrupadas
        ? `Estaciones por nivel. ${grupos.map((g) => `${g.nombre}: ${g.valores.length}`).reverse().join(". ")}.`
        : `Hay ${plural(comparadas.length, "estación", "estaciones")} para comparar; no se forman grupos.`
    } Tendencia: ${movimiento[0]} en aumento, ${movimiento[1]} en disminución, ${plural(movimiento[2], "estable", "estables")} y ${comparadas.length - movimiento[0] - movimiento[1] - movimiento[2]} sin serie suficiente.`,
    interpretacion: propia
      ? `${c.nombre(propia.estacionId)} ocupa el puesto ${puesto} de ${comparadas.length}${propia.grupo !== null ? `, en el nivel ${GRUPOS_ESTACIONES[propia.grupo].toLowerCase()}` : ""}. ${relativo}`
      : `${c.nombre(alta.estacionId)} tiene el valor más alto (${numero(alta.ultimo.valor)} ${c.unidad})${comparadas.length > 1 ? ` y ${c.nombre(baja.estacionId)}, el más bajo (${numero(baja.ultimo.valor)} ${c.unidad})` : ""}.${agrupadas ? ` ${relativo}` : ""}`,
  };
}

export function lecturaAsociaciones(m: Mineria, c: Contexto, nombre: (codigo: string) => string): Lectura {
  const as = m.asociaciones;
  const claras = as.filter((a) => a.clara);
  const [a] = as;
  const [suben, bajan] = [claras.filter((x) => x.rho > 0), claras.filter((x) => x.rho < 0)];
  return {
    ...TECNICAS.spearman,
    grafica: `Cada barra es la relación (correlación) con otro parámetro medido ${c.continua ? "el mismo día" : "en la misma muestra"} y en ${m.conjunto ? "la misma estación" : "esta estación"}. Naranja: los dos suben juntos; azul: uno sube cuando el otro baja; gris: sin relación comprobada.`,
    metodo: `Correlación sobre rangos.${c.continua ? " Las series se desestacionalizan con el promedio de cada mes." : ""}${m.conjunto ? " Se calcula por estación y se combinan los resultados." : ""}`,
    indicadores: indicadores.deAsociaciones(as, c.continua, nombre),
    resultado: `${plural(claras.length, "relación comprobada", "relaciones comprobadas")} de ${as.length}. La más fuerte es con ${nombre(a.parametro)} (ρ = ${signo(a.rho, decimales(Math.abs(a.rho)))}).`,
    interpretacion: claras.length
      ? `${[suben.length ? `Varía en el mismo sentido que ${lista(suben.map((x) => nombre(x.parametro)))}.` : "", bajan.length ? `Varía en sentido contrario a ${lista(bajan.map((x) => nombre(x.parametro)))}.` : ""].filter(Boolean).join(" ")}`
      : "Sus variaciones no coinciden con las de los demás parámetros.",
  };
}

export function lecturaEnso(m: Mineria): Lectura {
  const { fases, prueba, meses } = m.efectoEnso!;
  const cambio = (x: number) => signo(x, porcentaje(x));
  const claro = prueba !== null && prueba.p < ALFA;
  return {
    ...TECNICAS.enso,
    grafica: `Cada barra es la diferencia media frente al promedio del mismo mes: ${lista(fases.map((f) => `${cambio(f.cambio)} en ${f.fase === "neutro" ? "fase neutra" : FASES_ENSO[f.fase]} (${f.n} meses)`))}.`,
    metodo: "Clasifica cada mes con el índice ONI de la NOAA. Hay El Niño o La Niña cuando el índice pasa de +0,5 o de −0,5 °C durante cinco trimestres móviles seguidos. Requiere seis meses de cada fase.",
    indicadores: indicadores.deEnso(m.efectoEnso!),
    resultado: `${plural(meses, "mes analizado", "meses analizados")}.`,
    interpretacion: claro ? "El valor cambia según la fase, más de lo que se espera por azar." : "Las diferencias entre las fases no se distinguen de la variación normal entre meses.",
  };
}

export function lecturaAportes(m: Mineria): Lectura {
  const { ica7, muestras, variables } = m.aportes!;
  const [a, b] = variables;
  return {
    ...TECNICAS.aportesIca7,
    grafica: `Cada barra es la parte de la pérdida de calidad que corresponde a una variable. Las siete suman 100 %.`,
    metodo: "Subíndices medios de todas las muestras del periodo, frente al valor óptimo del índice (1).",
    indicadores: indicadores.deAportes(m.aportes!),
    resultado: `ICA7 medio de ${decimales(ica7)} en ${plural(muestras, "muestra", "muestras")}. ${mayuscula(indicadores.VARIABLES[a.variable])} y ${indicadores.VARIABLES[b.variable]} suman el ${porcentaje(a.parte + b.parte)} de la pérdida.`,
    interpretacion: "Las variables con más pérdida son las que determinan la categoría. Una variable con pérdida cercana a cero está en condición favorable y mejorarla no cambia el índice.",
  };
}
