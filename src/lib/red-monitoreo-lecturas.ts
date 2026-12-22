import { categoriaIca, calcularIca, CATEGORIAS_ICA, parametroDe, tramoIca, type Parametro } from "@/lib/red-monitoreo";
import type { Comparada, Mineria } from "@/lib/red-monitoreo-analisis";
import { PESOS_ICA7, subindicesIca7 } from "@/lib/red-monitoreo-ica7";
import { ANIOS_HISTORICO, ANIOS_TENDENCIA, categoriaAgua, CATEGORIAS_AGUA, DIAS_SEMANA, GRUPOS_ESTACIONES, leerTendencia, MESES, MINIMO_AGRUPAR, numero, Z_ATIPICO, type Dia } from "@/lib/red-monitoreo-estadistica";
import { TECNICAS, type Tecnica } from "@/lib/red-monitoreo-tecnicas";

/**
 * `grafica` dice cómo se lee la gráfica y qué se ve en ella; `metodo`, cómo se aplicó la técnica; `ejemplo`, la fórmula
 * con los datos de la pantalla; `resultado`, las cifras; `interpretacion`, qué significan.
 */
export type Lectura = Tecnica & { grafica: string; metodo: string; ejemplo?: { texto: string; formula: string }; resultado: string; interpretacion: string };

const porcentaje = (n: number) => `${numero(Math.round(Math.abs(n) * 100))} %`;
const valorP = (p: number) => (p < 0.001 ? "p < 0,001" : `p = ${p.toLocaleString("es-CO", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`);
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString("es-CO")} ${n === 1 ? uno : varios}`;
export const fechaTexto = (f: string) => new Date(f).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const intervalo = (desde: string, hasta: string) => `${fechaTexto(desde)} a ${fechaTexto(hasta)}`;

const RELEVANTE = 0.05;
const ALFA = 0.05;
const COBERTURA = "Se usan los meses con datos en al menos el 75 % de los días.";

function extremos(xs: number[], nombres: string[], unidad: string): string {
  const mayor = Math.max(...xs);
  const menor = Math.min(...xs);
  if (mayor <= 0 || 1 - menor / mayor < RELEVANTE) return "Las diferencias son menores del 5 %.";
  const diferencia = menor > 0 && mayor / menor < 10 ? ` La diferencia es del ${porcentaje(mayor / menor - 1)}.` : "";
  return `Valor más alto: ${nombres[xs.indexOf(mayor)]} (${numero(mayor)} ${unidad}). Valor más bajo: ${nombres[xs.indexOf(menor)]} (${numero(menor)} ${unidad}).${diferencia}`;
}

/** Qué significa que el valor sea más alto, para no dejar la gráfica en una cifra. */
const MAS_ALTO: Record<string, string> = {
  PM25: "más partículas finas en el aire, que provienen sobre todo de la combustión y llegan a los pulmones",
  PM10: "más partículas en el aire, como polvo de vías, obras y suelo, además de la fracción fina",
  O3: "más ozono, que se forma con la radiación solar a partir de óxidos de nitrógeno y compuestos orgánicos volátiles",
  NO2: "más dióxido de nitrógeno, asociado con la combustión, en especial la de vehículos",
  SO2: "más dióxido de azufre, asociado con combustibles y procesos que contienen azufre",
  CO: "más monóxido de carbono, producto de la combustión incompleta",
  TEMP: "aire más cálido",
  HUMR: "aire más húmedo",
  PRECIP: "más lluvia",
  ICA7: "mejor calidad del agua",
  ICOMI: "más contaminación por sales disueltas, medida con la conductividad, la dureza y la alcalinidad",
  ICOMO: "más contaminación por materia orgánica, medida con la DBO5, los coliformes totales y la saturación de oxígeno",
  ICOSUS: "más contaminación por sólidos suspendidos, asociada con erosión, extracción de material o vertimientos",
  OD: "más oxígeno disponible para la vida acuática",
  SATURACION: "agua mejor oxigenada; por encima del 100 % hay sobresaturación",
  DBO5: "más materia orgánica biodegradable, propia de las aguas residuales domésticas",
  DQO: "más materia oxidable, biodegradable o no, de origen doméstico o industrial",
  PH: "agua más alcalina; por debajo de 7 el agua es ácida",
  CONDUCTIVIDAD: "más sales disueltas en el agua",
  TEMPERATURAAGUA: "agua más cálida, que retiene menos oxígeno",
  TURBIEDAD: "agua menos transparente, con más partículas en suspensión",
  SOLIDOSSUSPENDIDOS: "más sedimentos arrastrados o vertidos",
  COLIFORMESFECALES: "más contaminación fecal, de origen humano o animal",
  COLIFORMESTOTALES: "más bacterias del grupo coliforme, de origen fecal o del suelo",
  DUREZA: "más calcio y magnesio disueltos",
  ALCALINIDAD: "mayor capacidad del agua para neutralizar ácidos",
  NITRATOS: "más nitrógeno oxidado, asociado con fertilizantes y con aguas residuales ya descompuestas",
  NITROGENOTOTAL: "más nitrógeno, nutriente presente en aguas residuales y fertilizantes",
  FOSFOROTOTAL: "más fósforo, nutriente que favorece el crecimiento excesivo de algas",
  PRECIPITACION: "más lluvia",
  TEMPERATURA: "aire más cálido",
  HUMEDAD: "aire más húmedo",
  CAUDAL: "más agua en la corriente",
  NIVEL: "una lámina de agua más alta",
};
const significado = (p: Parametro) => MAS_ALTO[p.codigo] ?? MAS_ALTO[p.codigo.replace(/[18]H$/, "")];

/** Lo que comparten las lecturas de una misma pantalla. `nombre` traduce el código de una estación. */
export type Contexto = { p: Parametro; unidad: string; continua: boolean; nombre: (estacionId: string) => string };

const decimales = (n: number, d = 2) => n.toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d });
/** La coma decimal entre llaves: sin ellas LaTeX deja un espacio, como en una lista. */
const tex = (t: string) => t.replaceAll(",", "{,}").replaceAll("−", "-");
const signo = (n: number, texto: string) => `${n === 0 || /^0( |$)/.test(texto) ? "" : n < 0 ? "−" : "+"}${texto}`;
const lista = (xs: string[]) => new Intl.ListFormat("es", { type: "conjunction" }).format(xs);
/** «Bucaramanga, »: el nombre de la estación solo hace falta cuando hay varias. */
const enEstacion = (m: Mineria, id: string, c: Contexto) => (m.conjunto ? `, en ${c.nombre(id)}` : "");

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
  const alcance = significado(p) ? ` Un valor más alto indica ${significado(p)}.` : "";
  const comun = {
    ...(k ? TECNICAS.kendallRegional : TECNICAS.mannKendall),
    grafica,
    metodo: k
      ? `Usa las estaciones con ${ANIOS_TENDENCIA} o más ${base}. Cada una se compara solo consigo misma.`
      : `La prueba indica si hay tendencia, con 95 % de confianza; la pendiente mide cuánto cambia el valor cada año. Requiere ${ANIOS_TENDENCIA} o más ${base}.`,
  };
  if (!t)
    return {
      ...comun,
      resultado: `${k ? `Ninguna estación tiene ${ANIOS_TENDENCIA} años con datos suficientes` : `El periodo tiene ${plural(m.anios.length, "año con datos suficientes", "años con datos suficientes")}`}; no se calcula tendencia.${limite}`,
      interpretacion: `Con esta cantidad de años no es posible distinguir una tendencia de la variación normal entre un año y otro. Un periodo más amplio puede permitirlo.${alcance}`,
    };
  const ejemplo = {
    texto: `${plural(t.pares, "comparación", "comparaciones")} entre años: S = ${t.s.toLocaleString("es-CO")} y Var(S) = ${decimales(t.varianza, 1)}. El cambio central es de ${signo(t.porAnio, numero(Math.abs(t.porAnio)))} ${unidad} por año.`,
    formula: tex(`Z = \\frac{${t.s.toLocaleString("es-CO")} ${t.s > 0 ? "- 1" : t.s < 0 ? "+ 1" : ""}}{\\sqrt{${decimales(t.varianza, 1)}}} = ${decimales(t.z)} \\qquad |Z| ${Math.abs(t.z) >= 1.96 ? "\\ge" : "<"} 1,96`),
  };
  if (t.sentido === "estable")
    return {
      ...comun,
      ejemplo,
      resultado: `Sin tendencia estadísticamente significativa entre ${t.desde} y ${t.hasta} (${valorP(t.p)}).${limite}`,
      interpretacion: `Los cambios entre años corresponden a la variación propia de la serie. No hay evidencia de un aumento ni de una disminución sostenidos.${alcance}`,
    };
  const sube = t.sentido === "sube";
  const { texto } = leerTendencia(t, p);
  // Las barras promedian estaciones distintas cada año: pueden ir en sentido contrario a la tendencia.
  const contrario = k && (ultimo!.valor - primero.valor) * t.porAnio < 0 ? " Las barras no muestran ese cambio porque cada año promedian un grupo distinto de estaciones; la prueba compara cada estación consigo misma." : "";
  return {
    ...comun,
    ejemplo,
    resultado: `${sube ? "Aumento" : "Disminución"} de ${numero(Math.abs(t.porAnio))} ${unidad} por año entre ${t.desde} y ${t.hasta} (${valorP(t.p)}).${limite}`,
    interpretacion: `El ${sube ? "aumento" : "descenso"} es sostenido${k ? " en el conjunto de estaciones" : ""} y difícilmente se explica por azar.${
      texto === "Mejora" ? " Para este parámetro representa una mejora de la condición ambiental." : texto === "Empeora" ? " Para este parámetro representa un deterioro de la condición ambiental." : ""
    }${contrario}${alcance} La prueba no identifica la causa del cambio.`,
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
    ...(m.pMes && {
      ejemplo: {
        texto: `N = ${m.pMes.n.toLocaleString("es-CO")} datos mensuales, con 11 grados de libertad (${valorP(m.pMes.p)}).`,
        formula: tex(`H = ${decimales(m.pMes.valor, 1)} ${claro ? ">" : "\\le"} 19,68`),
      },
    }),
    resultado: `Meses por encima del promedio: ${lista(altos)}.${p.acumulado ? ` Reúnen el ${porcentaje(parte)} de la lluvia del año.` : ""}${m.pMes === null ? "" : ` Prueba: ${valorP(m.pMes.p)}.`}`,
    interpretacion:
      m.pMes === null
        ? "El perfil es descriptivo: faltan años para comprobar si el comportamiento se repite."
        : claro
          ? `El valor depende de la época del año. El patrón se repite entre años, con los niveles más altos en ${MESES[xs.indexOf(Math.max(...xs))]} y los más bajos en ${MESES[xs.indexOf(Math.min(...xs))]}.${p.acumulado ? " Los meses por encima del promedio corresponden a la época de lluvias, y los demás, a la época seca." : ""}`
          : "Las diferencias entre meses no se repiten de forma consistente de un año a otro, por lo que no se puede afirmar que exista una temporada definida.",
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
    grafica: `Cada barra promedia todos los lunes, martes y demás días entre el ${fechaTexto(m.desde!)} y el ${fechaTexto(m.hasta!)}${m.conjunto ? ", con el promedio diario de las estaciones" : ""}. ${extremos(xs, DIAS_SEMANA, unidad)}`,
    metodo: "La prueba compara los siete días dentro de cada semana completa y requiere diez semanas.",
    ...(m.pSemana && {
      ejemplo: {
        texto: `${plural(m.pSemana.n, "semana completa", "semanas completas")}, con 6 grados de libertad (${valorP(m.pSemana.p)}).`,
        formula: tex(`Q = ${decimales(m.pSemana.valor, 1)} ${claro ? ">" : "\\le"} 12,59`),
      },
    }),
    resultado: `Promedio de lunes a viernes: ${numero(habiles)} ${unidad}. Sábado y domingo: ${numero(descanso)} ${unidad}.${m.pSemana === null ? "" : ` Prueba: ${valorP(m.pSemana.p)}.`}`,
    interpretacion:
      m.pSemana === null
        ? "El perfil es descriptivo: faltan semanas completas para comprobar si el comportamiento se repite."
        : !claro
          ? "Las diferencias entre los días no son consistentes; no se identifica un ciclo semanal."
          : !relevante
            ? "El ciclo semanal existe, pero la diferencia entre los días es pequeña y tiene poco efecto práctico."
            : `Hay un ciclo semanal definido.${finDeSemana ? " El valor más bajo se presenta en fin de semana, lo que es compatible con una influencia de la actividad laboral y del tránsito." : ""}`,
  };
}

export function lecturaLluvia(m: Mineria, c: Contexto): Lectura {
  const l = m.lluvia!;
  const k = m.conjunto?.lluvia;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const leve = Math.abs(cambio) < RELEVANTE;
  const diferencia = leve ? "La diferencia entre días con lluvia y sin lluvia es menor del 5 %" : `El promedio de los días con lluvia es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} que el de los días sin lluvia`;
  return {
    ...TECNICAS.mannWhitney,
    grafica: `La barra azul es el promedio de los días con lluvia y la naranja, el de los días sin lluvia${k ? ", promediados entre estaciones" : ""}: ${numero(l.conLluvia)} y ${numero(l.sinLluvia)} ${c.unidad}.`,
    metodo: `Un día con lluvia registra 1 mm o más en la misma estación; solo se usan los días con ambas mediciones.${k ? " La prueba se hace en cada estación por separado." : ""}`,
    ejemplo: {
      texto: `${k ? `En ${c.nombre(k.ejemplo)}, la estación con la diferencia más marcada: ` : ""}U = ${Math.round(l.u).toLocaleString("es-CO")} (${valorP(l.p)}).`,
      formula: tex(`z = ${decimales(Math.abs(l.z))} ${Math.abs(l.z) >= 1.96 ? "\\ge" : "<"} 1,96`),
    },
    resultado: k
      ? `${diferencia}. La concentración baja de forma significativa con la lluvia en ${plural(k.baja, "estación", "estaciones")}, sube en ${k.sube} y no cambia de forma apreciable en ${k.igual}.`
      : `${diferencia} (${valorP(l.p)}).`,
    interpretacion: k
      ? k.baja > k.sube + k.igual
        ? "En la mayoría de las estaciones la concentración es menor cuando llueve, lo que es compatible con el lavado de las partículas por la lluvia."
        : k.sube > k.baja + k.igual
          ? "En la mayoría de las estaciones la concentración es mayor cuando llueve. No es el efecto esperado de la lluvia y puede deberse a otras condiciones de esos días."
          : k.igual > k.baja + k.sube
            ? "En la mayoría de las estaciones la lluvia no muestra un efecto apreciable sobre la concentración."
            : "El efecto de la lluvia no es el mismo en todas las estaciones: depende del sitio."
      : l.p >= ALFA || leve
        ? "La lluvia no muestra un efecto apreciable sobre la concentración en esta estación."
        : cambio < 0
          ? "La concentración es menor cuando llueve, lo que es compatible con el lavado de las partículas por la lluvia."
          : "La concentración es mayor cuando llueve. No es el efecto esperado de la lluvia y puede deberse a otras condiciones de esos días.",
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
    grafica: `Cada barra es el número de días del año con ${mas ? "al menos una estación" : `${medidaDiaria(p)}`} por encima de ${limite}. ${dias === 0 ? "Todas están en cero." : `El año con más días es ${maximo.anio}, con ${maximo.dias} de ${maximo.validos} medidos.`}${mas ? " Un año con más estaciones tiene más posibilidades de superar el límite." : ""}`,
    metodo: `Compara el ${medidaDiaria(p)} con el nivel máximo permisible de la Resolución 2254 de 2017 y busca la secuencia más larga de días seguidos. Solo días con 18 horas válidas o más.`,
    ejemplo: { texto: `Días sobre el límite, como parte de los días medidos en el periodo.`, formula: tex(`\\frac{E}{n} = \\frac{${dias}}{${validos}} \\times 100 = ${proporcion}\\ \\%`) },
    resultado:
      dias === 0 || !racha
        ? `Ningún día superó el límite en ${plural(validos, "día medido", "días medidos")}.`
        : `${plural(dias, "día", "días")} sobre el límite de ${plural(validos, "día medido", "días medidos")}. Secuencia más larga: ${plural(racha.dias, "día", "días")} desde el ${fechaTexto(racha.desde)}.${mas && mas.dias > 0 ? ` La estación con más días es ${c.nombre(mas.estacionId)}: ${mas.dias} de ${mas.validos.toLocaleString("es-CO")}.` : ""}`,
    interpretacion:
      dias === 0 || !racha
        ? `${mas ? "Las estaciones cumplieron" : "La estación cumplió"} el límite diario en todos los días medidos del periodo.`
        : `${mas ? `En el ${proporcion} % de los días medidos, al menos una estación superó el límite.` : `El límite se superó en el ${proporcion} % de los días medidos.`} ${
            racha.dias >= 3 ? "Hubo días seguidos sobre el límite, lo que corresponde a un episodio y no a un hecho aislado." : "Las excedencias fueron aisladas, sin episodios de tres o más días seguidos."
          }`,
  };
}

function ejemploIca(d: Dia, parametro: string): Lectura["ejemplo"] {
  const t = tramoIca(parametro, d.valor);
  const ica = calcularIca(parametro, d.valor);
  if (!t || ica === null) return undefined;
  return {
    texto: `${fechaTexto(d.fecha)}, con ${numero(d.valor)} µg/m³ (${t.c} al redondear): categoría ${categoriaIca(ica).nombre}.`,
    formula: `ICA_{aire} = \\frac{${t.ia} - ${t.ib}}{${t.ca} - ${t.cb}}\\,(${t.c} - ${t.cb}) + ${t.ib} \\approx ${ica}`,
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
    grafica: `Cada fila es un mes y cada celda, un día con su ICA del aire${conjunto ? " en la estación con el valor más alto" : ""}. El color es la categoría y el gris, un día sin dato válido. El día más alto fue el ${fechaTexto(mayor.fecha)}, con ICA del aire de ${calcularIca(parametro, mayor.valor)}.`,
    metodo: `Ubica el ${medidaDiaria(parametroDe("AIRE", parametro)!)} en su tramo de concentración, calcula el índice y le asigna la categoría de ese tramo, según la Resolución 2254 de 2017.`,
    ejemplo: ejemploIca(dias[dias.length - 1], parametro),
    resultado: `${conteo.map((c) => `${c.nombre}: ${plural(c.n, "día", "días")}`).join(". ")}.`,
    interpretacion: `La condición más frecuente fue ${frecuente.nombre} (${porcentaje(frecuente.n / dias.length)} de los días). ${
      daninos ? `En ${plural(daninos, "día", "días")} el aire pudo afectar la salud, al menos de los grupos sensibles.` : "Ningún día alcanzó una categoría dañina para la salud."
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
    grafica: `Cada barra compara un mes con su promedio histórico. Hacia la derecha, en naranja, el mes estuvo por encima; hacia la izquierda, en azul, por debajo. El último, ${MESES[ultimo.mes]} de ${ultimo.anio}, fue de ${numero(ultimo.valor)} ${unidad} (${contra(ultimo)}).`,
    metodo: `Compara cada mes con el promedio del mismo mes en los años anteriores, incluidos los previos al periodo, con un mínimo de ${ANIOS_HISTORICO} años.${m.conjunto ? " En los dos lados están las mismas estaciones." : ""} ${COBERTURA}`,
    ejemplo: {
      texto: `${MESES[mayor.mes][0].toUpperCase()}${MESES[mayor.mes].slice(1)} de ${mayor.anio}, el mes con mayor desviación: ${numero(mayor.valor)} ${unidad} frente a ${numero(mayor.historico)}.`,
      formula: tex(`A = \\frac{${numero(mayor.valor)} - ${numero(mayor.historico)}}{${numero(mayor.historico)}} \\times 100 = ${contra(mayor).replace(" %", "")}\\ \\%`),
    },
    resultado: `Meses por encima del promedio histórico: ${encima} de ${ds.length}. Mayor desviación: ${MESES[mayor.mes]} de ${mayor.anio} (${contra(mayor)}).`,
    interpretacion:
      encima >= ds.length * 0.75
        ? "La mayoría de los meses estuvo por encima de lo habitual para su época."
        : encima <= ds.length * 0.25
          ? "La mayoría de los meses estuvo por debajo de lo habitual para su época."
          : "Los meses se reparten por encima y por debajo de lo habitual, sin un cambio general de nivel.",
  };
}

export function lecturaProporcion(m: Mineria): Lectura {
  const ultimo = m.proporcion[m.proporcion.length - 1];
  const primero = m.proporcion[0];
  return {
    ...TECNICAS.razon,
    grafica: `Cada barra es la parte del PM10 que corresponde a PM2.5 en un año. ${primero.anio === ultimo.anio ? `En ${ultimo.anio} fue del ${numero(Math.round(ultimo.valor))} %.` : `Pasó del ${numero(Math.round(primero.valor))} % en ${primero.anio} al ${numero(Math.round(ultimo.valor))} % en ${ultimo.anio}.`}`,
    metodo: `Usa los días con ambas mediciones${m.conjunto ? " en la misma estación" : ""}, con un mínimo de 90 por año.`,
    ejemplo: {
      texto: `Año ${ultimo.anio}, ${plural(ultimo.n, "día", "días")} con las dos mediciones: promedios de ${decimales(ultimo.fina, 1)} y ${decimales(ultimo.total, 1)} µg/m³.`,
      formula: tex(`P = \\frac{${decimales(ultimo.fina, 1)}}{${decimales(ultimo.total, 1)}} \\times 100 \\approx ${numero(Math.round(ultimo.valor))}\\ \\%`),
    },
    resultado: `En ${ultimo.anio}, el PM2.5 representó el ${numero(Math.round(ultimo.valor))} % del PM10.`,
    interpretacion: `${
      ultimo.valor >= 60 ? "Predomina la fracción fina, asociada con procesos de combustión." : ultimo.valor <= 40 ? "Predomina la fracción gruesa, asociada con polvo y resuspensión." : "Las fracciones fina y gruesa tienen un peso similar."
    } La proporción orienta sobre el tipo de fuente, pero no la identifica.`,
  };
}

const VARIABLES: Record<keyof typeof PESOS_ICA7, string> = {
  oxigeno: "oxígeno",
  sst: "sólidos suspendidos",
  dqo: "DQO",
  conductividad: "conductividad",
  nitrogenoFosforo: "relación nitrógeno/fósforo",
  ph: "pH",
  coliformes: "coliformes fecales",
};

function ejemploIca7(m: Mineria, c: Contexto): Lectura["ejemplo"] {
  const u = m.ultimaMuestra;
  if (!u) return undefined;
  const s = subindicesIca7(u.variables);
  const claves = Object.keys(PESOS_ICA7) as (keyof typeof PESOS_ICA7)[];
  const peor = claves.reduce((x, k) => (s[k] < s[x] ? k : x));
  return {
    texto: `Muestra del ${fechaTexto(u.fecha)}${enEstacion(m, u.estacionId, c)}. En orden: ${lista(claves.map((k) => VARIABLES[k]))}. El subíndice más bajo es el de ${VARIABLES[peor]} (${decimales(s[peor])}). Categoría: ${CATEGORIAS_AGUA[categoriaAgua(u.valor)].nombre}.`,
    formula: tex(`\\begin{aligned} ICA7 &= ${decimales(PESOS_ICA7.oxigeno)}(${decimales(s.oxigeno)}) + 0,14(${claves.slice(1).map((k) => decimales(s[k])).join(" + ")}) \\\\ &= ${decimales(u.valor)} \\end{aligned}`),
  };
}

export function lecturaCategorias(m: Mineria, c: Contexto): Lectura {
  const sumar = (filas: Mineria["categorias"], cuales: number[]) => filas.reduce((s, a) => s + cuales.reduce((x, i) => x + a.cuentas[i], 0), 0);
  const total = sumar(m.categorias, [0, 1, 2, 3, 4]);
  const buenas = sumar(m.categorias, [3, 4]);
  const malas = sumar(m.categorias, [0, 1]);
  const ultimo = m.categorias[m.categorias.length - 1];
  const lugar = m.conjunto ? "El conjunto de puntos" : "El punto";
  return {
    ...TECNICAS.categoriasAgua,
    grafica: `El alto de cada columna es el número de muestras del año, y cada color, las que quedaron en esa categoría. En ${ultimo.anio}, ${lista(CATEGORIAS_AGUA.flatMap((k, i) => (ultimo.cuentas[i] ? [`${ultimo.cuentas[i]} en ${k.nombre}`] : [])))}.`,
    metodo: "Calcula el ICA7 de cada muestra con siete variables medidas el mismo día y le asigna la categoría de la escala del IDEAM. Sin las siete variables no se calcula.",
    ejemplo: ejemploIca7(m, c),
    resultado: `${plural(buenas, "muestra", "muestras")} de ${total.toLocaleString("es-CO")} con ICA7 en categoría Buena o Aceptable y ${malas.toLocaleString("es-CO")} en Mala o Muy mala.`,
    interpretacion:
      buenas >= total / 2
        ? `${lugar} presenta con mayor frecuencia una condición favorable.`
        : malas >= total / 2
          ? `${lugar} presenta con mayor frecuencia una condición desfavorable.`
          : `${lugar} se mantiene con mayor frecuencia en condiciones intermedias o variables.`,
  };
}

export function lecturaHistorico(m: Mineria, { unidad }: Contexto): Lectura {
  const celdas = m.meses.flatMap((f) => f.valores.flatMap((valor, mes) => (valor === null ? [] : [{ anio: f.anio, mes, valor }])));
  const alto = celdas.reduce((x, d) => (d.valor > x.valor ? d : x));
  const bajo = celdas.reduce((x, d) => (d.valor < x.valor ? d : x));
  const ultimo = celdas[celdas.length - 1];
  const mes = (d: (typeof celdas)[number]) => `${MESES[d.mes]} de ${d.anio}`;
  // El mes que más veces fue el más alto de su año, entre los años casi completos.
  const picos = m.meses.filter((f) => f.valores.filter((v) => v !== null).length >= 10).map((f) => f.valores.indexOf(Math.max(...f.valores.filter((v): v is number => v !== null))));
  const veces = MESES.map((_, i) => picos.filter((x) => x === i).length);
  const comun = Math.max(...veces);
  return {
    ...TECNICAS.escalaColor,
    grafica: `Cada fila es un año y cada columna, un mes. Cuanto más oscuro el color, más alto el valor. El más alto fue ${mes(alto)} (${numero(alto.valor)} ${unidad}) y el más bajo, ${mes(bajo)} (${numero(bajo.valor)} ${unidad}).`,
    metodo: `${COBERTURA} La celda vacía no tiene datos suficientes.${m.conjunto ? " El valor es el promedio de las estaciones con dato ese mes." : ""}`,
    ...(alto.valor > bajo.valor && {
      ejemplo: {
        texto: `${mes(ultimo)[0].toUpperCase()}${mes(ultimo).slice(1)}, el último mes de la tabla: ${numero(ultimo.valor)} ${unidad}.`,
        formula: tex(`t = \\frac{${numero(ultimo.valor)} - ${numero(bajo.valor)}}{${numero(alto.valor)} - ${numero(bajo.valor)}} \\approx ${decimales((ultimo.valor - bajo.valor) / (alto.valor - bajo.valor))}`),
      },
    }),
    resultado: `${plural(celdas.length, "mes", "meses")} con datos suficientes entre ${m.meses[0].anio} y ${m.meses[m.meses.length - 1].anio}.${picos.length > 1 && comun > 1 ? ` ${MESES[veces.indexOf(comun)][0].toUpperCase()}${MESES[veces.indexOf(comun)].slice(1)} fue el mes más alto del año en ${comun} de ${picos.length} años.` : ""}`,
    interpretacion: "Una columna oscura en casi todos los años señala una temporada que se repite. Una fila más oscura que las demás señala un año con valores altos, y una celda aislada, un evento puntual.",
  };
}

export function lecturaAtipicos(m: Mineria, c: Contexto): Lectura {
  const { p, unidad } = c;
  const primero = m.atipicos[0];
  if (p.acumulado) {
    const anual = m.anios.length ? m.anios.reduce((s, a) => s + a.valor, 0) / m.anios.length : 0;
    return {
      ...TECNICAS.maximos,
      grafica: `La lista va del día más lluvioso al menos lluvioso de los ocho primeros. Al tocar uno se abre la consulta de esos días.`,
      metodo: `Toma el total diario de ${m.conjunto ? "todas las estaciones" : "la estación"}, en ${unidad}.`,
      ...(primero && {
        ejemplo: {
          texto: `${fechaTexto(primero.fecha)}${enEstacion(m, primero.estacionId, c)}.`,
          formula: tex(`x_{(1)} = ${numero(primero.valor)}\\ \\text{${unidad}}`),
        },
      }),
      resultado: primero ? `Máximo del periodo: ${numero(primero.valor)} ${unidad} el ${fechaTexto(primero.fecha)}${enEstacion(m, primero.estacionId, c)}.` : "",
      interpretacion: primero ? `Son los eventos de lluvia más intensos del periodo en un solo día.${anual > 0 ? ` El mayor equivale al ${porcentaje(primero.valor / anual)} de la lluvia media de un año.` : ""}` : "",
    };
  }
  const lejano = m.masLejano;
  return {
    ...TECNICAS.puntajeZ,
    grafica: primero
      ? `La lista ordena los registros por su distancia a la mediana${m.conjunto ? " de su estación" : ""} y dice cuántas veces la superan. Al tocar uno se abre la consulta de esas fechas.`
      : "La lista está vacía porque ningún registro llega al umbral de 3,5.",
    metodo: `Mide qué tan lejos está cada registro de la mediana${m.conjunto ? " de su propia estación" : ""}. Se marca como atípico cuando z es 3,5 o más.`,
    ...(lejano && {
      ejemplo: {
        texto: `${fechaTexto(lejano.fecha)}${enEstacion(m, lejano.estacionId, c)}, el registro más alejado: ${numero(lejano.valor)} ${unidad}, con mediana de ${numero(lejano.mediana)} y MAD de ${numero(lejano.mad)}.`,
        formula: tex(`z = \\frac{0,6745 \\times |${numero(lejano.valor)} - ${numero(lejano.mediana)}|}{${numero(lejano.mad)}} \\approx ${decimales(lejano.z, 1)} ${lejano.z >= Z_ATIPICO ? "\\ge" : "<"} 3,5`),
      },
    }),
    resultado:
      m.totalAtipicos === 0
        ? "No se detectaron valores atípicos."
        : `${plural(m.totalAtipicos, "valor atípico", "valores atípicos")} de ${m.dias.toLocaleString("es-CO")} registros.${m.totalAtipicos > m.atipicos.length ? ` Se listan los ${m.atipicos.length} más alejados.` : ""}`,
    interpretacion:
      m.totalAtipicos === 0
        ? "Los registros se mantienen dentro del comportamiento habitual del periodo."
        : `Un valor atípico puede ser un evento real o una falla de medición; la prueba no distingue entre los dos.${m.totalAtipicos / m.dias > 0.05 ? " Aquí son más del 5 % de los registros, propio de un parámetro con picos frecuentes y no de datos errados." : ""}`,
  };
}

export function lecturaComparacion(comparadas: Comparada[], estacionId: string | null, c: Contexto): Lectura {
  const propia = comparadas.find((e) => e.estacionId === estacionId);
  const puesto = comparadas.findIndex((e) => e.estacionId === estacionId) + 1;
  const agrupadas = comparadas.some((e) => e.grupo !== null);
  const grupos = GRUPOS_ESTACIONES.map((nombre, i) => ({ nombre, valores: comparadas.filter((e) => e.grupo === i).map((e) => e.ultimo.valor) }));
  const [alta, baja] = [comparadas[0], comparadas[comparadas.length - 1]];
  const movimiento = (["sube", "baja", "estable"] as const).map((s) => comparadas.filter((e) => e.tendencia?.sentido === s).length);
  const relativo = "El nivel es relativo a las demás estaciones y no indica cumplimiento de la norma.";
  return {
    ...TECNICAS.kMedias,
    grafica: `Cada barra es una estación, de mayor a menor. La etiqueta Alto, Medio o Bajo es su grupo y la otra, su tendencia. La más alta es ${c.nombre(alta.estacionId)} (${numero(alta.ultimo.valor)} ${c.unidad})${comparadas.length > 1 ? ` y la más baja, ${c.nombre(baja.estacionId)} (${numero(baja.ultimo.valor)} ${c.unidad})` : ""}.`,
    metodo: `Usa el último año de cada estación en el periodo y omite las que dejaron de medir más de cinco años antes que la más reciente. Si los valores difieren en más de 100 veces, agrupa su logaritmo. Requiere ${MINIMO_AGRUPAR} estaciones.`,
    ...(agrupadas && {
      ejemplo: {
        texto: `Promedio de cada grupo, en ${c.unidad}: ${grupos.map((g) => `${g.nombre} con ${plural(g.valores.length, "estación", "estaciones")}`).join(", ")}.`,
        formula: tex(grupos.map((g, i) => `\\mu_{${i + 1}} = ${numero(g.valores.reduce((s, x) => s + x, 0) / g.valores.length)}`).join(" \\qquad ")),
      },
    }),
    resultado: `${
      agrupadas
        ? `Estaciones por nivel. ${grupos.map((g) => `${g.nombre}: ${g.valores.length}`).reverse().join(". ")}.`
        : `Hay ${plural(comparadas.length, "estación", "estaciones")} para comparar; no se forman grupos.`
    } Tendencia: ${movimiento[0]} en aumento, ${movimiento[1]} en disminución, ${plural(movimiento[2], "estable", "estables")} y ${comparadas.length - movimiento[0] - movimiento[1] - movimiento[2]} sin serie suficiente.`,
    interpretacion: propia
      ? `${c.nombre(propia.estacionId)} ocupa el puesto ${puesto} de ${comparadas.length}${propia.grupo !== null ? `, en el nivel ${GRUPOS_ESTACIONES[propia.grupo].toLowerCase()}` : ""}. ${relativo}`
      : agrupadas
        ? relativo
        : "Las estaciones se muestran ordenadas de mayor a menor valor.",
  };
}
