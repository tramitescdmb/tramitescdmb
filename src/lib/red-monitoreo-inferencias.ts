import { FRACCION_MES, calcularIca, notaVigencia, type Parametro } from "@/lib/red-monitoreo";
import { sustancia, type Comparada, type Mineria } from "@/lib/red-monitoreo-analisis";
import { AZAR_MAXIMO, concentracion, EVENTOS_POR_FASE, temporadas, type AportesIca7, type Asociacion, type VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { ANIOS_COMPOSICION, categoriaAgua, CATEGORIAS_AGUA, losDias, media, MESES, mesAltoPorAnio, numero, proporcionMismosMeses, PUNTOS_COMPOSICION } from "@/lib/red-monitoreo-estadistica";
import { pulirIndices, decimales, deNombre, enEstacion, fechaTexto, lista, mayuscula, notaAnioParcial, plural, porcentaje, signo, valorP, type Contexto } from "@/lib/red-monitoreo-formato";
import * as graficas from "@/lib/red-monitoreo-inferencias-graficas";
import { desviacion, VARIABLES } from "@/lib/red-monitoreo-indicadores";
import type { Grafica } from "@/lib/red-monitoreo-inferencias-graficas";
import historico from "@/lib/red-monitoreo-incendios-historico.json";
import { claveMes, type Enso, type FaseEnso } from "@/lib/red-monitoreo-oni";

export type Cifra = { nombre: string; valor: string };

/**
 * Inferencia técnica de un resultado, elegida con las cifras del análisis y no con una regla fija por parámetro.
 * Se lee en tres partes encadenadas: `sintesis` es el resultado; `significado`, lo que implica («Por lo anterior…»), y
 * `seguimiento`, lo que corresponde hacer («En consecuencia…»). `evidencia` son los hechos medidos que la sustentan;
 * `texto`, el razonamiento; `pruebas`, los estadísticos; `alcance`, hasta dónde permiten llegar los datos. Las tres
 * últimas se muestran plegadas. La causa es una hipótesis y se redacta como tal.
 */
export type Inferencia = { sintesis: string; significado: string; seguimiento: string; evidencia: string[]; pruebas?: Cifra[]; texto: string; alcance: string; fuentes?: string[] };

/** Significado y seguimiento de un resultado, encadenados con él. */
const sigue = (significado: string, seguimiento: string) => ({ significado: `Por lo anterior, ${significado}`, seguimiento: `En consecuencia, ${seguimiento}` });

/** Los hechos que aplican, en orden. */
const hechos = (...xs: (string | false | null | undefined)[]): string[] => xs.filter((x): x is string => Boolean(x));
/** Los pares que aplican, en orden. */
const cifras = (...xs: ([string, string] | false | null | undefined)[]): Cifra[] => xs.flatMap((x) => (x ? [{ nombre: x[0], valor: x[1] }] : []));
const unir = (...frases: (string | false | null | undefined)[]) => frases.filter(Boolean).join(" ");
const conSigno = (n: number, d = 2) => signo(n, decimales(Math.abs(n), d));
const enPorcentaje = (n: number) => signo(n, porcentaje(n));
const NOTA_SERIE_CORTA = "Con una serie corta, uno o dos eventos bastan para modificar el resultado.";

const FUENTES = {
  quemas: "Mendez-Espinosa et al. (2019), Atmospheric Environment 203, 131-140",
  transporte: "Velásquez-García et al. (2024), Atmospheric Chemistry and Physics 24, 11497-11520",
  eca: "CDMB, plan de contingencia para episodios críticos de contaminación del aire",
  oni: "NOAA, Índice Oceánico de El Niño (ONI)",
  poveda: "Poveda y Mesa (1995), Energética 16",
  oliver: "Oliver (1980), The Professional Geographer 32, 300-309",
  aerosol: "Seinfeld y Pandis (2016), Atmospheric Chemistry and Physics, Wiley",
  metcalf: "Metcalf & Eddy, Ingeniería de aguas residuales",
  ica7: "IDEAM, hoja metodológica del Índice de calidad del agua en corrientes superficiales (ICA)",
  streeter: "Streeter y Phelps (1925), modelo de oxígeno disuelto",
};

/** «La lluvia» o «El promedio de …»: así la frase concuerda con cualquier parámetro. */
const sujeto = (p: Parametro, periodo: "anual" | "mensual" | "" = "") =>
  p.acumulado ? (periodo === "anual" ? "La lluvia de cada año" : periodo === "mensual" ? "La lluvia de cada mes" : "La lluvia") : `El promedio ${periodo ? `${periodo} ` : ""}de ${deNombre(p)}`;
/** El mismo sujeto en mitad de la frase. */
const enFrase = (t: string) => t[0].toLowerCase() + t.slice(1);
/** Los años que cubre el análisis: «de 2022 a 2026» o «en 2026». */
const enPeriodo = (m: Mineria) => {
  const [a, b] = [m.desde?.slice(0, 4), m.hasta?.slice(0, 4)];
  return !a || !b ? "" : a === b ? ` en ${a}` : ` de ${a} a ${b}`;
};

/** «De 2022 a 2026, el PM2.5…». */
const desdeElPeriodo = (m: Mineria, frase: string) => (enPeriodo(m) ? `${mayuscula(enPeriodo(m).trim())}, ${frase[0].toLowerCase()}${frase.slice(1)}` : frase);

/** «viernes», «sábados»: cada valor semanal es el promedio de todos esos días del periodo. */

type Familia = "particulas" | "gas" | "ozono" | "lluvia" | "temperatura" | "humedad" | "organica" | "solidos" | "sales" | "oxigeno" | "indiceAgua" | "ph" | "temperaturaAgua" | "caudal";

const FAMILIAS: Record<string, Familia> = {
  PM25: "particulas", PM10: "particulas", NO2: "gas", SO2: "gas", CO: "gas", O3: "ozono",
  PRECIP: "lluvia", PRECIPITACION: "lluvia", TEMP: "temperatura", TEMPERATURA: "temperatura", HUMR: "humedad", HUMEDAD: "humedad", CAUDAL: "caudal", NIVEL: "caudal",
  DBO5: "organica", DQO: "organica", COLIFORMESFECALES: "organica", COLIFORMESTOTALES: "organica", NITRATOS: "organica", NITROGENOTOTAL: "organica", FOSFOROTOTAL: "organica", ICOMO: "organica",
  SOLIDOSSUSPENDIDOS: "solidos", TURBIEDAD: "solidos", ICOSUS: "solidos", CONDUCTIVIDAD: "sales", DUREZA: "sales", ALCALINIDAD: "sales", ICOMI: "sales",
  OD: "oxigeno", SATURACION: "oxigeno", ICA7: "indiceAgua", PH: "ph", TEMPERATURAAGUA: "temperaturaAgua",
};
export const familia = (p: Parametro): Familia => FAMILIAS[sustancia(p.codigo)];

/** Condiciones compatibles con un aumento o una disminución sostenidos. La medición no dice cuál fue. */
const TENDENCIA: Record<Familia, { sube: string; baja: string }> = {
  particulas: {
    sube: "más emisión de vehículos, obras e industrias, o más partículas formadas en el aire a partir de gases",
    baja: "menos emisión de combustión (vehículos más nuevos, combustibles con menos azufre, control de industrias) o años más lluviosos y ventilados",
  },
  gas: { sube: "más actividad de vehículos o industrias cerca de la estación", baja: "menos emisión de los vehículos y de las industrias cercanas" },
  ozono: {
    sube: "años con más radiación solar, o menos óxido nítrico del tránsito, el gas que consume ozono en las vías",
    baja: "menos gases que lo forman (óxidos de nitrógeno y compuestos orgánicos volátiles) o años más nublados",
  },
  lluvia: { sube: "la variabilidad climática de varios años, en la que influyen El Niño y La Niña", baja: "la variabilidad climática de varios años, en la que influyen El Niño y La Niña" },
  temperatura: { sube: "el calentamiento de la región, sumado al de las superficies construidas si el entorno de la estación se urbanizó", baja: "un cambio en el entorno o en el instrumento, porque el calentamiento de la región actúa en sentido contrario" },
  humedad: { sube: "años más lluviosos", baja: "años más secos o más cálidos: con la misma cantidad de vapor de agua, el aire caliente tiene menos humedad relativa" },
  organica: { sube: "más aguas residuales sin tratamiento o caudales más bajos, que las diluyen menos", baja: "menos vertimientos (interceptores, tratamiento) o caudales más altos, que los diluyen más" },
  solidos: { sube: "más erosión, movimiento de tierras, extracción de material o minería aguas arriba", baja: "caudales más bajos, que arrastran menos sedimento, o control de la erosión" },
  sales: { sube: "caudales más bajos, que diluyen menos las sales del suelo, o vertimientos con sales disueltas", baja: "más lluvia, que diluye las sales" },
  oxigeno: { sube: "menos materia orgánica en el agua o una corriente con más turbulencia, que incorpora oxígeno del aire", baja: "más materia orgánica, que consume oxígeno, o agua más cálida, que retiene menos" },
  indiceAgua: { sube: "menos carga contaminante o caudales más altos, que la diluyen", baja: "más carga contaminante o caudales más bajos, que la diluyen menos" },
  ph: { sube: "crecimiento de algas o aportes alcalinos", baja: "descomposición de materia orgánica o drenaje ácido" },
  temperaturaAgua: { sube: "aire más cálido, menos sombra en la ribera o caudales más bajos", baja: "caudales más altos o muestreos a horas más frescas" },
  caudal: { sube: "años más lluviosos", baja: "años más secos o mayor captación de agua aguas arriba" },
};

/** Familias en las que el valor depende de una emisión o de un vertimiento, y no solo del clima. */
const ARCHIVO_INCENDIOS = `${historico.desde.slice(0, 4)} a ${historico.hasta.slice(0, 4)}`;
/** Parte de los incendios del archivo de la NASA (a 300 km o menos de la jurisdicción) que cae de febrero a abril. */
const QUEMAS = (() => {
  let [temporada, total] = [0, 0];
  for (const [dia, celdas] of Object.entries(historico.dias)) {
    const n = celdas.split(" ").reduce((s, x) => s + Number(x.split(":")[1]), 0);
    total += n;
    if (["02", "03", "04"].includes(dia.slice(5, 7))) temporada += n;
  }
  return temporada / total;
})();

export const FUENTE_HUMANA = new Set<Familia>(["particulas", "gas", "ozono"]);
/** En las concentraciones y en los índices de contaminación un valor mayor es menos favorable; en el oxígeno y el ICA7, más favorable. El clima, el caudal y el pH no tienen un sentido favorable. */
const esFavorable = (f: Familia, aumenta: boolean) => (ASIMETRICA.has(f) && f !== "caudal" ? !aumenta : f === "oxigeno" || f === "indiceAgua" ? aumenta : null);
/** Contaminantes que se comparan con la estación de menor valor. La diferencia no identifica la fuente. */
export const FRENTE_A_LA_MENOR = new Set<Familia>(["particulas", "gas"]);
/** Concentraciones: su distribución tiene una cola hacia los valores altos. */
const ASIMETRICA = new Set<Familia>(["particulas", "gas", "ozono", "organica", "solidos", "sales", "caudal"]);

const nombreMes = (x: { anio: number; mes: number }) => `${MESES[x.mes]} de ${x.anio}`;
/** «Las dos miden…» pasa a «las dos miden…»; las siglas se conservan. */
const minuscula = (t: string) => (/^[A-ZÁÉÍÓÚ]([a-záéíóú]|$| )/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const faseDe = (enso: Enso, x: { anio: number; mes: number }) => enso.get(claveMes(x.anio, x.mes));
const FENOMENO = { nino: "El Niño", nina: "La Niña" };
/** «16 % por encima», «3 % por debajo». */
const respectoA = (n: number) => `${porcentaje(n)} por ${n < 0 ? "debajo" : "encima"}`;

/** Criterio con que la NOAA fecha los episodios. */
const CRITERIO_ONI = "El Niño y La Niña son el calentamiento y el enfriamiento del océano Pacífico ecuatorial. La NOAA los fecha con el índice ONI: hay El Niño con 0,5 °C o más por encima de lo normal durante cinco trimestres móviles seguidos, y La Niña con 0,5 °C o más por debajo.";

/** Fechas de los episodios de El Niño o de La Niña dentro de los meses de la serie: «mayo de 2023 a abril de 2024». */
export function episodios(enso: Enso, fase: "nino" | "nina", desde: number, hasta: number): string[] {
  const salida: [number, number][] = [];
  for (let k = desde; k <= hasta; k++) {
    if (enso.get(k)?.fase !== fase) continue;
    const ultimo = salida[salida.length - 1];
    if (ultimo?.[1] === k - 1) ultimo[1] = k;
    else salida.push([k, k]);
  }
  const mes = (k: number) => nombreMes({ anio: Math.floor(k / 12), mes: k % 12 });
  const mismoAnio = (a: number, b: number) => Math.floor(a / 12) === Math.floor(b / 12);
  return salida.map(([a, b]) => (a === b ? mes(a) : `${mismoAnio(a, b) ? MESES[a % 12] : mes(a)} a ${mes(b)}`));
}

/** Las fechas de cada fenómeno en la serie. Con muchos episodios se nombra el último. */
function fechasEnso(m: Mineria, meses: { anio: number; mes: number }[]): [string, string][] {
  const claves = meses.map((x) => claveMes(x.anio, x.mes));
  return (["nino", "nina"] as const).map((fase) => {
    const xs = episodios(m.enso, fase, Math.min(...claves), Math.max(...claves));
    return [`${FENOMENO[fase]} en la serie`, xs.length === 0 ? "ningún episodio" : xs.length <= 2 ? xs.join("; ") : `${xs.length} episodios; el último, ${xs[xs.length - 1]}`];
  });
}

export function deTendencia(m: Mineria, c: Contexto): Inferencia | undefined {
  const t = m.tendencia;
  if (!t) return undefined;
  // Solo los años que entraron en la prueba: los siguientes pueden ser de estaciones de serie corta.
  const probados = m.anios.filter((a) => a.anio >= t.desde && a.anio <= t.hasta);
  const valores = probados.map((a) => a.valor);
  const nivel = media(valores);
  const [primero, ultimo] = [probados[0], probados[probados.length - 1]];
  const cambio = (n: number) => signo(n, numero(Math.abs(n)));
  const relativo = `${numero(Math.round(Math.abs(t.porAnio / nivel) * 1000) / 10)} %`;
  const dominados = (fase: FaseEnso) => m.anios.filter((a) => MESES.filter((_, mes) => faseDe(m.enso, { anio: a.anio, mes })?.fase === fase).length >= 6).map((a) => a.anio);
  const [ninos, ninas] = [dominados("nino"), dominados("nina")];
  const clima =
    c.continua && ninos.length + ninas.length > 0 && m.anios.length <= 12
      ? `La serie incluye ${[ninos.length ? `años en que predominó El Niño (${lista(ninos.map(String))})` : "", ninas.length ? `años en que predominó La Niña (${lista(ninas.map(String))})` : ""].filter(Boolean).join(" y ")}: una parte de la diferencia entre años puede corresponder al clima${FUENTE_HUMANA.has(familia(c.p)) ? " y no a la emisión" : ""}.`
      : "";
  // Con muestras de campo, el valor de cada año es la mediana y no el promedio.
  const anual = c.continua ? sujeto(c.p, "anual") : `La mediana anual de ${deNombre(c.p)}`;
  const sube = t.sentido === "sube";
  const comun = {
    evidencia: hechos(
      `${anual} fue de ${numero(primero.valor)} ${c.unidad} en ${primero.anio} y de ${numero(ultimo.valor)} ${c.unidad} en ${ultimo.anio}. En el periodo estuvo entre ${numero(Math.min(...valores))} y ${numero(Math.max(...valores))} ${c.unidad}.`,
      c.continua && notaAnioParcial(m.anios, m.hasta),
      `El cambio promedio calculado con los ${t.anios} años es de ${cambio(t.porAnio)} ${c.unidad} por año, con un margen de ${cambio(t.entre[0])} a ${cambio(t.entre[1])}.`,
      t.sentido === "estable" ? "La prueba estadística no demuestra una tendencia en esos valores." : "La prueba estadística encuentra una tendencia en esos valores.",
      !m.conjunto && c.p.limiteAnual !== undefined && `En ${ultimo.anio} el valor fue de ${numero(ultimo.valor)} ${c.unidad} y el límite anual es de ${c.p.limiteAnual} ${c.unidad}.`,
    ),
    pruebas: cifras([m.conjunto ? "Kendall regional" : "Mann-Kendall", `Z = ${conSigno(t.z)}; ${valorP(t.p)}`], ["Pendiente de Sen, intervalo de confianza del 95 %", `${cambio(t.entre[0])} a ${cambio(t.entre[1])} ${c.unidad} por año`]),
    fuentes: clima ? [FUENTES.oni] : undefined,
  };
  if (t.sentido === "estable")
    return {
      ...comun,
      sintesis: `${anual} no muestra aumento ni disminución sostenidos entre ${t.desde} y ${t.hasta}.`,
      ...sigue("no es posible afirmar que la condición de este parámetro haya mejorado o desmejorado en el periodo.", t.anios < 10 ? "se recomienda mantener la medición y repetir la prueba cuando la serie reúna más años." : "se recomienda mantener el seguimiento anual."),
      texto: unir(`Los años alternan aumentos y disminuciones, y la variación entre un año y otro, de ${porcentaje(desviacion(valores) / nivel)}, es mayor que cualquier cambio de largo plazo.`, clima),
      alcance: t.anios < 10 ? `Con ${t.anios} valores anuales, la prueba solo detecta cambios grandes: no demuestra que la serie sea estable.` : `Con ${t.anios} valores anuales, un cambio sostenido mayor que el intervalo de confianza habría sido detectado.`,
    };
  const meta = c.p.limiteAnual2030;
  const falta = meta !== undefined && !sube && !m.conjunto && ultimo.valor > meta ? Math.ceil((ultimo.valor - meta) / -t.porAnio) : null;
  const favorable = esFavorable(familia(c.p), sube);
  return {
    ...comun,
    sintesis: `${anual} ${sube ? "aumentó" : "disminuyó"} de forma sostenida entre ${t.desde} y ${t.hasta}: ${relativo} por año.`,
    ...(favorable === null
      ? sigue("el cambio corresponde a una tendencia y no a un año aislado.", "se recomienda continuar el registro y confirmar la tendencia con más años.")
      : favorable
        ? sigue("la condición de este parámetro mejoró de forma sostenida en el periodo.", "se recomienda mantener las medidas vigentes y el seguimiento anual.")
        : sigue("la condición de este parámetro desmejoró de forma sostenida en el periodo.", FUENTE_HUMANA.has(familia(c.p)) ? "se recomienda revisar las fuentes de emisión del sector y mantener el seguimiento anual." : "se recomienda revisar los vertimientos y los usos del tramo y mantener el muestreo.")),
    texto: unir(`Como el cambio se repite a lo largo de la serie y supera la variación normal entre un año y otro, se trata de una tendencia y no de un año aislado. Es compatible con ${TENDENCIA[familia(c.p)][sube ? "sube" : "baja"]}.`, clima, falta !== null && `Con ese ritmo, el promedio alcanzaría hacia ${ultimo.anio + falta} el valor de ${meta} ${c.unidad}, límite que será obligatorio a partir de 2030.`),
    alcance: unir("La prueba establece el cambio y su magnitud, no la causa.", falta !== null && "La fecha supone que se mantienen el ritmo y las condiciones del periodo.", FUENTE_HUMANA.has(familia(c.p)) && "Para atribuirlo a una fuente se requiere el inventario de emisiones y la meteorología."),
  };
}

export function deMeses(m: Mineria, c: Contexto): Inferencia | undefined {
  const xs = m.mes!;
  const f = familia(c.p);
  const [alto, bajo] = [xs.indexOf(Math.max(...xs)), xs.indexOf(Math.min(...xs))];
  const razon = xs[bajo] > 0 ? xs[alto] / xs[bajo] : null;
  const anios = m.meses.length;
  const epsilon = m.pMes ? m.pMes.valor / (m.pMes.n - 1) : null;
  const pci = f === "lluvia" ? concentracion(xs) : null;
  const total = xs.reduce((s, x) => s + x, 0);
  const claro = m.pMes !== null && m.pMes.p < 0.05;
  const anual = mesAltoPorAnio(m.meses, alto);
  // La temporada de quemas y de menor ventilación va de febrero a abril.
  const quemas = f === "particulas" && alto >= 1 && alto <= 3;
  const resto = xs.filter((_, i) => i < 1 || i > 3);
  const temporada = media(xs.slice(1, 4)) / media(resto) - 1;
  const comun = {
    evidencia: hechos(
      `${mayuscula(MESES[alto])} tiene el promedio más alto, ${numero(xs[alto])} ${c.unidad}, y ${MESES[bajo]} el más bajo, ${numero(xs[bajo])} ${c.unidad}${pci === null && razon !== null && razon < 100 ? `: ${numero(razon)} veces de diferencia` : ""}.`,
      pci !== null && `El año promedio suma ${numero(total)} ${c.unidad}.`,
      claro && quemas && `Febrero, marzo y abril promedian ${numero(media(xs.slice(1, 4)))} ${c.unidad} y los otros nueve meses ${numero(media(resto))} ${c.unidad}: ${porcentaje(temporada)} de diferencia.`,
      claro && quemas && `En esos tres meses se concentra el ${porcentaje(QUEMAS)} de los incendios que detectó el satélite a 300 km o menos de la jurisdicción (NASA, ${ARCHIVO_INCENDIOS}).`,
      m.pMes && (claro ? `La prueba estadística encuentra diferencias entre los meses${epsilon !== null ? `: el ${porcentaje(epsilon)} de la variación del orden de los datos corresponde al mes` : ""}.` : "La prueba estadística no encuentra diferencias entre los meses."),
      claro && anual.de >= 3 && `${mayuscula(MESES[alto])} estuvo entre los tres meses más altos en ${anual.veces} de ${anual.de} años.`,
    ),
    pruebas: cifras(
      m.pMes && ["Kruskal-Wallis", `H = ${decimales(m.pMes.valor, 1)}; ${valorP(m.pMes.p)}`],
      epsilon !== null && ["Variación del orden que corresponde al mes (ε²)", porcentaje(epsilon)],
      pci !== null && ["Índice de concentración de Oliver", decimales(pci, 1)],
    ),
    alcance: unir(`Cada mes es el promedio de ${plural(anios, "año", "años")}, con los meses que tienen dato válido en el 75 % de los días o más.`, anios < 5 ? NOTA_SERIE_CORTA : epsilon !== null && `El ${porcentaje(1 - epsilon)} restante corresponde a otras diferencias, entre ellas las de un año a otro.`),
  };
  if (!claro)
    return { ...comun, sintesis: `${sujeto(c.p, "mensual")} no tiene una temporada alta comprobada.`, ...sigue("no es posible programar el seguimiento según la época del año.", "se recomienda mantener la medición durante todo el año y repetir la comparación con más años."), texto: "La prueba estadística no demuestra diferencias entre los meses; las variaciones observadas pueden corresponder a la diferencia entre un año y otro." };
  const picos = temporadas(xs);
  if (pci !== null) {
    const reparto = pci <= 10 ? "La lluvia se reparte de manera uniforme en el año." : pci <= 15 ? "La lluvia se concentra de forma moderada en esos meses." : pci <= 20 ? "La lluvia se reparte de manera irregular en el año." : "La mayor parte de la precipitación se concentra en pocos meses.";
    const bimodalAndino = picos.length === 2 && picos[0] >= 2 && picos[0] <= 5 && picos[1] >= 8 && picos[1] <= 10;
    return {
      ...comun,
      sintesis: `La lluvia ${picos.length === 2 ? "tiene dos temporadas al año (régimen bimodal)" : picos.length === 1 ? "tiene una temporada al año" : "no tiene temporadas definidas"}${picos.length ? `, con máximo en ${lista(picos.map((i) => MESES[i]))}` : ""}.`,
      ...(picos.length
        ? sigue("la disponibilidad de agua y el riesgo de crecientes cambian según la época del año.", "se recomienda reforzar la vigilancia de los niveles en los meses de mayor lluvia y de los caudales en los meses secos.")
        : sigue("la serie no permite anticipar en qué meses se concentra la lluvia.", "se recomienda mantener el registro diario y revisar la distribución con más años.")),
      texto: `${bimodalAndino ? "Las dos temporadas corresponden al paso de la Zona de Confluencia Intertropical (ZCIT), la franja de nubes y lluvia que cruza la región Andina dos veces al año: hacia el norte en el primer semestre y hacia el sur en el segundo. Los meses secos son aquellos en que está más lejos." : "En la región Andina lo usual son dos temporadas de lluvia, de marzo a junio y de septiembre a noviembre. Esta serie no las reproduce, lo que es compatible con un efecto del relieve: altitud, orientación de la ladera y vientos del valle."} ${reparto}`,
      fuentes: [FUENTES.oliver],
    };
  }
  if (f === "particulas")
    return {
      ...comun,
      sintesis: `El máximo mensual de ${deNombre(c.p)}, en ${MESES[alto]}, ${quemas ? "coincide con la temporada de quemas y de menor ventilación" : "se presenta fuera de la temporada de quemas (febrero a abril)"}.`,
      ...(quemas
        ? sigue("los primeros meses del año presentan la condición menos favorable para este contaminante.", "se recomienda activar antes de febrero las medidas de vigilancia y de información a la comunidad.")
        : sigue("la condición menos favorable del año no se explica por la temporada de quemas.", `se recomienda revisar en ${MESES[alto]} las fuentes cercanas a la estación.`)),
      texto: quemas
        ? "El máximo coincide con dos condiciones frecuentes en esos meses: disminuye la mezcla vertical del aire, por la inversión térmica, y aumentan las quemas, cuyo humo puede transportarse desde la Orinoquía hacia la jurisdicción de la CDMB, según el viento. Esta comparación no cuantifica la influencia de cada una."
        : `El máximo no coincide con los meses de más quemas. Puede tener relación con fuentes cercanas a la estación o con el polvo de los meses secos${alto >= 5 && alto <= 7 ? " y del Sahara, frecuente a mitad de año" : ""}. La medición de la concentración no permite establecer cuál.`,
      alcance: unir(comun.alcance, quemas && "La medición no diferencia el humo procedente de otras zonas de la emisión local. Para separarlos se requiere la trayectoria de las masas de aire o la composición química de las partículas."),
      fuentes: quemas ? [FUENTES.quemas, FUENTES.transporte, FUENTES.eca] : [FUENTES.transporte],
    };
  const explicacion: Partial<Record<Familia, string>> = {
    ozono: "El ozono no es emitido directamente por una fuente: se forma en el aire cuando la radiación solar actúa sobre los gases de vehículos e industrias. Su concentración es mayor en los meses de mayor radiación solar y menor en los nublados y lluviosos.",
    gas: "Los vehículos emiten una cantidad similar durante todo el año. La diferencia entre meses es compatible con la ventilación: cuando el aire se mezcla en una capa de menor altura, la misma emisión produce una concentración más alta.",
    temperatura: "Cerca del ecuador la radiación solar cambia poco durante el año. La diferencia depende de las nubes y la lluvia: los meses secos son los más cálidos.",
    humedad: "La humedad aumenta en los meses de lluvia y disminuye en los más cálidos.",
    caudal: "El caudal sigue a la temporada de lluvias con un retraso, porque una parte del agua se infiltra en el suelo y alcanza el cauce después.",
  };
  return { ...comun, sintesis: `${sujeto(c.p, "mensual")} es más alt${c.p.acumulado ? "a" : "o"} en ${MESES[alto]}${anual.repite ? ", y el patrón se repite de un año a otro" : ""}.`, ...sigue("el valor de cada mes se debe comparar con el del mismo mes de otros años y no solo con el promedio anual.", `se recomienda programar el seguimiento de ${MESES[alto]} como la época de mayor valor.`), texto: explicacion[f] ?? (anual.repite ? "Como el patrón se repite, es compatible con un efecto de la época del año y no con un evento aislado." : "La diferencia aparece al reunir los años, pero no en todos: puede haber años que no la sigan.") };
}

export function deSemana(m: Mineria, c: Contexto): Inferencia {
  const xs = m.semana!;
  const f = familia(c.p);
  const habiles = media(xs.slice(0, 5));
  const domingo = xs[6] / habiles - 1;
  const significativa = m.pSemana !== null && m.pSemana.p < 0.05;
  const claro = significativa && Math.abs(domingo) >= 0.03;
  const meteorologica = f === "temperatura" || f === "humedad";
  const semanas = m.pSemana?.n;
  const [alto, bajo] = [xs.indexOf(Math.max(...xs)), xs.indexOf(Math.min(...xs))];
  const comun = {
    evidencia: hechos(
      `De lunes a viernes el promedio es de ${numero(habiles)} ${c.unidad}; los sábados, ${numero(xs[5])} ${c.unidad} (${enPorcentaje(xs[5] / habiles - 1)}); los domingos, ${numero(xs[6])} ${c.unidad} (${enPorcentaje(domingo)}).`,
      desdeElPeriodo(m, `Los ${losDias(alto)} son los más altos, ${numero(xs[alto])} ${c.unidad}, y los ${losDias(bajo)} los más bajos, ${numero(xs[bajo])} ${c.unidad}.`),
      semanas === undefined
        ? "No hay semanas completas suficientes para probar si hay diferencias entre los días."
        : `En ${semanas.toLocaleString("es-CO")} semanas completas, la prueba estadística ${significativa ? "encuentra" : "no encuentra"} diferencias entre los días.`,
    ),
    pruebas: cifras(
      m.pSemana && ["Friedman", `Q = ${decimales(m.pSemana.valor, 1)}; ${valorP(m.pSemana.p)}`],
      semanas !== undefined && ["Semanas completas", semanas.toLocaleString("es-CO")],
    ),
    alcance: semanas === undefined ? "La serie no reúne semanas completas suficientes para la prueba de Friedman: el resultado es descriptivo." : `Se comparan los siete días de una misma semana, de modo que la época del año no influye.${m.pSemana!.valor / (semanas * 6) < 0.1 && claro ? " La diferencia aparece en el promedio, pero no se presenta en muchas de las semanas." : ""}`,
  };
  if (!claro && significativa && !meteorologica && (xs[alto] - xs[bajo]) / habiles >= 0.1)
    return {
      ...comun,
      sintesis: `El promedio de ${deNombre(c.p)} de los domingos es similar al de lunes a viernes: no se observa un efecto de fin de semana.`,
      ...sigue("la menor actividad de los domingos no modifica de forma apreciable la concentración.", "se recomienda orientar el seguimiento a las fuentes que operan todos los días y a la contaminación procedente de otras zonas."),
      texto: "La concentración no disminuye los domingos, cuando hay menos tránsito y menos actividad industrial. Es compatible con contaminación que se acumula durante varios días y con fuentes que no siguen la jornada laboral.",
    };
  if (!claro)
    return {
      ...comun,
      sintesis: `${sujeto(c.p)} ${significativa ? "es similar los siete días de la semana" : "no presenta diferencias comprobadas entre los días de la semana"}${meteorologica ? ", como se espera en una variable del clima" : ""}.`,
      ...sigue("el día de la semana no es un factor que se deba considerar en el seguimiento.", "no se requiere una medida por este resultado; se recomienda mantener el monitoreo."),
      texto: meteorologica
        ? "El estado del tiempo no depende del calendario de actividades, y los datos lo confirman."
        : "La concentración no disminuye los fines de semana, cuando hay menos tránsito y menos actividad industrial. Es compatible con contaminación procedente de otras zonas o de fuentes que operan todos los días.",
    };
  if (f === "ozono")
    return domingo > 0
      ? { ...comun, sintesis: `El promedio de ozono de los domingos es ${porcentaje(domingo)} mayor que el de lunes a viernes.`, ...sigue("la reducción del tránsito no disminuye el ozono en esta estación.", "se recomienda medir óxidos de nitrógeno y compuestos orgánicos volátiles antes de definir medidas."), texto: "Es compatible con un efecto conocido: los domingos circulan menos vehículos y hay menos óxido nítrico, el gas que consume ozono en las vías. Para confirmarlo en este sitio se requieren mediciones de óxidos de nitrógeno y de compuestos orgánicos volátiles.", fuentes: [FUENTES.aerosol] }
      : { ...comun, sintesis: `El promedio de ozono de los domingos es ${porcentaje(domingo)} menor que el de lunes a viernes.`, ...sigue("la actividad de los días hábiles es compatible con una mayor formación de ozono.", "se recomienda medir óxidos de nitrógeno y compuestos orgánicos volátiles antes de definir medidas."), texto: "Es compatible con la menor cantidad de gases del tránsito los domingos, porque una parte del ozono se forma a partir de ellos. Para confirmarlo en este sitio se requieren mediciones de óxidos de nitrógeno y de compuestos orgánicos volátiles.", fuentes: [FUENTES.aerosol] };
  if (meteorologica) return { ...comun, sintesis: `${sujeto(c.p)} cambia según el día de la semana sin una causa atmosférica conocida.`, ...sigue("la diferencia no tiene una explicación en el estado del tiempo.", "se recomienda verificar el instrumento y las condiciones del sitio de medición."), texto: "El estado del tiempo no depende del calendario. La diferencia es compatible con el calor que generan las actividades cercanas o con una condición del instrumento o del sitio." };
  return domingo < 0
    ? {
        ...comun,
        sintesis: `El promedio de ${deNombre(c.p)} de los domingos es ${porcentaje(domingo)} menor que el de lunes a viernes.`,
        ...sigue("la actividad de los días hábiles es un factor de la concentración en la estación.", "se recomienda orientar las medidas a las fuentes que operan en días hábiles."),
        texto: `La diferencia es de ${numero(habiles - xs[6])} ${c.unidad} y es compatible con la menor actividad de los domingos en el tránsito, la industria y las obras. La medición no cuantifica el aporte de cada fuente; para ello se requiere el inventario de emisiones.`,
        fuentes: f === "particulas" ? [FUENTES.eca] : undefined,
      }
    : { ...comun, sintesis: `El promedio de ${deNombre(c.p)} de los domingos es ${porcentaje(domingo)} mayor que el de lunes a viernes.`, ...sigue("existen fuentes activas los domingos que requieren revisión.", "se recomienda identificar las fuentes cercanas a la estación durante el fin de semana."), texto: "Es lo contrario de lo que se espera con menos tránsito y menos actividad industrial. Es compatible con fuentes cercanas a la estación, como asados, quemas a cielo abierto o eventos." };
}

export function deLluvia(m: Mineria, c: Contexto): Inferencia {
  const l = m.lluvia!;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const fina = c.p.codigo === "PM25";
  const k = m.conjunto?.lluvia;
  const nulo = k ? k.igual >= k.baja + k.sube : l.p >= 0.05 || Math.abs(cambio) < 0.05;
  const dias = (n: number) => (k ? "" : ` (${plural(n, "día", "días")})`);
  const comun = {
    evidencia: hechos(
      `En los días con 1 mm de lluvia o más${dias(l.diasCon)} el promedio fue de ${numero(l.conLluvia)} ${c.unidad}.`,
      `En los días sin lluvia o con menos de 1 mm${dias(l.diasSin)} fue de ${numero(l.sinLluvia)} ${c.unidad}.`,
      `La diferencia es de ${signo(l.conLluvia - l.sinLluvia, numero(Math.abs(l.conLluvia - l.sinLluvia)))} ${c.unidad} (${enPorcentaje(cambio)}).${k ? "" : ` La prueba estadística ${l.p < 0.05 ? "encuentra" : "no encuentra"} una diferencia entre los dos grupos de días.`}`,
      k && `Por estación: en ${k.baja} el valor disminuye con lluvia, en ${k.sube} aumenta y en ${k.igual} no cambia.`,
    ),
    pruebas: cifras(!k && ["Mann-Whitney", valorP(l.p)], !k && ["Probabilidad de superioridad", decimales(l.superioridad)]),
    fuentes: [FUENTES.aerosol],
    alcance: `La concentración y la lluvia son de la misma estación y de la misma fecha. La prueba descuenta que un día se parece al anterior. El promedio de 24 horas reúne horas con lluvia y sin ella, lo que atenúa la diferencia${nulo ? "" : ", y la comparación no descuenta la época del año"}.`,
  };
  if (nulo)
    return {
      ...comun,
      sintesis: desdeElPeriodo(m, `el promedio de ${deNombre(c.p)} fue similar en los días con lluvia y en los días sin lluvia.`),
      ...sigue("la lluvia no reduce de forma apreciable la concentración en esta estación.", "se recomienda mantener el control de las fuentes también en la época de lluvia."),
      texto: unir(
        "Los días con lluvia no presentaron una concentración claramente menor.",
        fina ? "Es compatible con dos efectos conocidos: las gotas tienen baja capacidad de captura de las partículas más pequeñas y la emisión del mismo día repone las que se retiran." : "Es compatible con que el polvo se resuspenda cuando se secan las vías, dentro del mismo día.",
      ),
    };
  const sintesis = desdeElPeriodo(m, `El promedio de ${deNombre(c.p)} es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} los días con 1 mm de lluvia o más que en los demás días.`);
  return cambio < 0
    ? { ...comun, sintesis, ...sigue("los días sin lluvia presentan la condición menos favorable.", "se recomienda reforzar la vigilancia durante los periodos sin lluvia."), texto: `Es compatible con efectos conocidos de la lluvia: las gotas arrastran partículas, las vías mojadas generan menos polvo resuspendido y el aire se mezcla mejor. ${fina ? "Las gotas de lluvia tienen baja capacidad de captura de las partículas más pequeñas, como el PM2.5." : ""} La comparación no demuestra que la lluvia sea la causa, porque esos días también cambian el viento y la temperatura.`.replace(/ {2,}/g, " ") }
    : { ...comun, sintesis, ...sigue("los días con lluvia presentan la condición menos favorable.", "se recomienda revisar la ventilación y la humedad de esos días antes de relacionar el resultado con la lluvia."), texto: "El resultado es contrario al efecto esperado de la lluvia. Es compatible con días húmedos y de poca ventilación: las partículas absorben agua y aumentan de masa, y la mezcla vertical del aire disminuye bajo el cielo cubierto. También es compatible con la coincidencia de la lluvia y las concentraciones altas en la misma época." };
}

export function deExcedencias(m: Mineria, c: Contexto): Inferencia | undefined {
  const { anios, porMes, repite, racha } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const base = dias / validos;
  const conDias = anios.filter((a) => a.dias > 0);
  const persiste = repite.de >= 5 ? repite.dias / repite.de : 0;
  const limite = c.p.limite!;
  const trimestre = MESES.map((_, i) => porMes[i] + porMes[(i + 1) % 12] + porMes[(i + 2) % 12]);
  const i = trimestre.indexOf(Math.max(...trimestre));
  const parte = dias ? trimestre[i] / dias : 0;
  const agrupadas = dias >= 10 && persiste > base * 1.5;
  const estacional = parte >= 0.5 && dias >= 10;
  const meses = lista(MESES.filter((_, j) => porMes[j] > 0));
  const comun = {
    evidencia: hechos(
      `El nivel máximo permisible es de ${limite.valor.toLocaleString("es-CO")} ${c.unidad} en ${c.p.exposicion ?? "24 horas"} (Resolución 2254 de 2017).${notaVigencia(c.p.codigo, m.desde) && ` ${notaVigencia(c.p.codigo, m.desde)}`}`,
      `${dias.toLocaleString("es-CO")} de ${validos.toLocaleString("es-CO")} días medidos (${decimales(base * 100, 1)} %) superaron ese nivel.`,
      dias > 0 && `Por año: ${conDias.length <= 4 ? lista(conDias.map((a) => `${plural(a.dias, "día", "días")} en ${a.anio}`)) : `el máximo fue de ${Math.max(...anios.map((a) => a.dias))} días, en ${conDias.reduce((x, a) => (a.dias > x.dias ? a : x)).anio}`}${racha && racha.dias > 1 ? `. La racha más larga fue de ${racha.dias} días seguidos, desde el ${fechaTexto(racha.desde)}` : ""}.`,
      estacional && `De esos días, ${trimestre[i].toLocaleString("es-CO")} se presentaron entre ${MESES[i]} y ${MESES[(i + 2) % 12]} (${porcentaje(parte)}).`,
      agrupadas && `Después de un día sobre el límite, el siguiente también lo superó en el ${porcentaje(persiste)} de los casos, frente a ${decimales(base * 100, 1)} % en un día cualquiera.`,
    ),
    alcance: `${m.conjunto ? "Cada día se contabiliza una sola vez, cuando al menos una estación supera el límite. " : ""}Se comparan días con 18 horas válidas o más. El límite aplica a cada punto de medición (Resolución 2254 de 2017, artículo 2).`,
  };
  if (dias === 0) return { ...comun, sintesis: `El ${deNombre(c.p)} no superó el límite diario ningún día${enPeriodo(m)}.`, ...sigue("se cumple la norma diaria de calidad del aire en el periodo.", "no se requiere una medida; se recomienda mantener el monitoreo."), texto: "Ningún día medido superó el nivel máximo permisible; los días sin dato válido no se contabilizan." };
  return {
    ...comun,
    sintesis: estacional
      ? `El ${porcentaje(parte)} de los ${dias.toLocaleString("es-CO")} días en que el ${deNombre(c.p)} superó el límite diario${enPeriodo(m)} ocurrió entre ${MESES[i]} y ${MESES[(i + 2) % 12]}.`
      : `El ${deNombre(c.p)} superó el límite diario ${plural(dias, "día", "días")}${enPeriodo(m)}, en ${meses}${dias < 10 ? ": son eventos puntuales" : ""}.`,
    ...(estacional
      ? sigue("el incumplimiento de la norma diaria tiene una época definida.", `se recomienda activar antes de ${MESES[i]} las medidas de prevención y de aviso a la comunidad.`)
      : dias < 10
        ? sigue("la norma diaria se incumplió en pocos días y no de forma permanente.", "se recomienda revisar las condiciones de cada uno de esos días.")
        : sigue("el incumplimiento de la norma diaria no se limita a una época del año.", "se recomienda mantener el control de las fuentes durante todo el año.")),
    texto: unir(
      estacional
        ? `Los días sobre el límite se concentran en un trimestre. Es compatible con las condiciones de esa época: el clima y la contaminación que puede transportarse desde otras zonas.${i <= 2 ? " Coincide con la temporada de quemas y de menor ventilación." : ""} El conteo no permite establecer la fuente.`
        : dias < 10
          ? `Con ${plural(dias, "día", "días")} sobre el límite entre ${validos.toLocaleString("es-CO")} medidos no hay casos suficientes para hablar de una temporada ni de una condición permanente.`
          : "Los días sobre el límite se reparten durante el año y no se concentran en una temporada. El conteo no permite establecer la fuente.",
      agrupadas && "Su ocurrencia en días consecutivos es característica de periodos de varios días con baja ventilación.",
    ),
    fuentes: estacional && i <= 2 ? [FUENTES.quemas, FUENTES.eca] : undefined,
  };
}

/** Meses mostrados según la fase de El Niño y La Niña. */
function clima(m: Mineria, meses: { anio: number; mes: number }[]) {
  const fases = meses.flatMap((x) => faseDe(m.enso, x) ?? []);
  const de = (fase: FaseEnso) => fases.filter((f) => f.fase === fase);
  const fase = (["nino", "nina"] as const).find((f) => de(f).length >= meses.length / 2);
  return fase ? { fase, n: de(fase).length } : null;
}

/** Signo esperado de la anomalía durante El Niño en la región Andina de Colombia. */
const CON_EL_NINO: Partial<Record<Familia, 1 | -1>> = { lluvia: -1, humedad: -1, caudal: -1, temperatura: 1, particulas: 1, ozono: 1 };
const PORQUE_EL_NINO: Partial<Record<Familia, string>> = {
  lluvia: "En la región Andina, El Niño reduce la lluvia y La Niña la aumenta",
  humedad: "El Niño se asocia con menos lluvia y aire más cálido y seco; La Niña, lo contrario",
  caudal: "El Niño reduce los caudales, con un retraso de tres a cuatro meses; La Niña los aumenta",
  temperatura: "El Niño aumenta la temperatura porque hay menos nubes y menos lluvia; La Niña la reduce",
  particulas: "El Niño favorece las partículas en el aire: llueve menos, el suelo está más seco, hay más incendios y disminuye la ventilación. La Niña hace lo contrario",
  ozono: "El Niño favorece el ozono porque hay más sol y más humo de incendios; La Niña, lo contrario",
};

export function deDesviaciones(m: Mineria, c: Contexto): Inferencia {
  const ds = m.desviaciones;
  const promedio = media(ds.map((d) => d.cambio));
  const dispersion = desviacion(ds.map((d) => d.cambio));
  const f = familia(c.p);
  const e = clima(m, ds);
  const esperado = CON_EL_NINO[f];
  const extremo = ds.reduce((x, d) => (Math.abs(d.cambio) > Math.abs(x.cambio) ? d : x));
  const oni = ds.flatMap((d) => faseDe(m.enso, d)?.oni ?? []);
  const comun = {
    evidencia: hechos(
      `Se compararon ${ds.length} meses, de ${nombreMes(ds[0])} a ${nombreMes(ds[ds.length - 1])}, cada uno con el mismo mes de los años anteriores.`,
      `${ds.filter((d) => d.cambio > 0).length} de ${ds.length} estuvieron por encima de lo habitual; en promedio, la diferencia fue de ${enPorcentaje(promedio)}.`,
      `La mayor diferencia se presentó en ${nombreMes(extremo)}: ${enPorcentaje(extremo.cambio)}.`,
      e && esperado !== undefined && `${e.n} de esos meses fueron de ${FENOMENO[e.fase]} (${episodios(m.enso, e.fase, claveMes(ds[0].anio, ds[0].mes), claveMes(ds[ds.length - 1].anio, ds[ds.length - 1].mes)).join("; ")}), según la NOAA.`,
    ),
    pruebas: cifras(
      ["Anomalía media", enPorcentaje(promedio)],
      ["Desviación entre meses", `${numero(Math.round(dispersion * 100))} puntos`],
      oni.length > 0 && ["ONI medio", `${conSigno(media(oni), 1)} °C`],
    ),
    alcance: unir("Lo habitual es el promedio del mismo mes en los años anteriores de la serie, con tres años como mínimo. No es la normal climatológica de 30 años.", e && esperado !== undefined && CRITERIO_ONI),
  };
  const tramo = `De ${nombreMes(ds[0])} a ${nombreMes(ds[ds.length - 1])}`;
  const mensual = enFrase(sujeto(c.p, "mensual"));
  if (Math.abs(promedio) < 0.05) return { ...comun, sintesis: `${tramo}, ${mensual} estuvo en su nivel habitual.`, ...sigue("el periodo reciente no se apartó de las condiciones usuales.", "se recomienda continuar el seguimiento mensual."), texto: "Las diferencias positivas y negativas se compensan: el periodo no se apartó de lo habitual." };
  const sintesis = `${tramo}, ${mensual} estuvo en promedio ${respectoA(promedio)} de lo habitual`;
  const favorable = esFavorable(f, promedio > 0);
  const lectura =
    favorable === null
      ? sigue("el periodo reciente se apartó de las condiciones usuales.", "se recomienda continuar el seguimiento mensual y revisar si la diferencia se mantiene.")
      : favorable
        ? sigue("el periodo reciente fue más favorable que lo usual.", "se recomienda continuar el seguimiento para confirmar si la mejora se mantiene.")
        : sigue("el periodo reciente fue menos favorable que lo usual.", "se recomienda revisar si la diferencia se mantiene en los próximos meses y, en ese caso, las fuentes asociadas.");
  if (!e || !esperado) return { ...comun, ...lectura, sintesis: `${sintesis}.`, texto: `${esperado ? "Menos de la mitad de los meses transcurrió bajo El Niño o La Niña, de modo que la diferencia no se puede relacionar con el fenómeno. " : ""}Es compatible con ${TENDENCIA[f][promedio > 0 ? "sube" : "baja"]}.` };
  const fenomeno = FENOMENO[e.fase];
  const fuentes = [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : [])];
  if (Math.abs(promedio) <= dispersion) return { ...comun, sintesis: `${sintesis}, con meses muy distintos entre sí.`, ...sigue("no es posible relacionar la diferencia con el fenómeno.", "se recomienda reunir más meses antes de concluir."), texto: `${PORQUE_EL_NINO[f]}. En este periodo la variación entre meses es alta; por esta razón, el efecto del fenómeno no se distingue.`, fuentes };
  const concuerda = Math.sign(promedio) === esperado * (e.fase === "nino" ? 1 : -1);
  return {
    ...comun,
    sintesis: `${sintesis}, ${concuerda ? "como se espera con" : "al contrario de lo que se espera con"} ${fenomeno}.`,
    ...(concuerda
      ? sigue("la diferencia es compatible con la influencia del fenómeno y no necesariamente con un cambio en las fuentes.", "se recomienda seguir el índice ONI de la NOAA para anticipar los próximos meses.")
      : sigue("el fenómeno no explica la diferencia observada.", "se recomienda revisar las condiciones locales del periodo.")),
    texto: `${PORQUE_EL_NINO[f]}. ${
      concuerda ? "La diferencia observada concuerda con ese comportamiento, lo que es compatible con una influencia del fenómeno." : `La diferencia observada es contraria a ese comportamiento; por esta razón, el fenómeno no la explica. ${f === "particulas" || f === "ozono" ? "Es compatible con una menor emisión o con mejor ventilación local." : f === "caudal" ? "Puede deberse al retraso con que responde la cuenca." : "Es compatible con la variabilidad local, que en montaña cambia de una ladera a otra."}`
    }`,
    fuentes,
  };
}

export function deEnso(m: Mineria, c: Contexto): Inferencia {
  const e = m.efectoEnso!;
  const f = familia(c.p);
  const [fNino, fNina] = (["nino", "nina"] as const).map((x) => e.fases.find((y) => y.fase === x)!);
  const [nino, nina] = [fNino.cambio, fNina.cambio];
  const claro = e.prueba !== null && e.prueba.p < 0.05;
  const esperado = CON_EL_NINO[f];
  const concuerda = esperado !== undefined && Math.sign(nino - nina) === esperado;
  const [primero, ultimo] = [m.meses[0], m.meses[m.meses.length - 1]];
  return {
    sintesis: !claro ? `${sujeto(c.p)} no cambia de forma demostrada con El Niño ni con La Niña.` : `Con El Niño, ${enFrase(sujeto(c.p))} está ${respectoA(nino)} de lo habitual; con La Niña, ${respectoA(nina)}.`,
    ...(!claro
      ? sigue("la fase de El Niño o La Niña no permite anticipar el comportamiento de este parámetro.", "se recomienda basar el seguimiento en las mediciones y no en la fase del fenómeno.")
      : esperado !== undefined && !concuerda
        ? sigue("la relación observada no coincide con la esperada y se debe interpretar con cautela.", "se recomienda confirmar el resultado con más episodios.")
        : sigue("la fase anunciada por la NOAA permite anticipar el comportamiento del parámetro.", "se recomienda preparar el seguimiento según la fase anunciada.")),
    evidencia: hechos(
      `En los ${plural(fNino.n, "mes", "meses")} de El Niño el valor estuvo ${respectoA(nino)} de lo habitual del mismo mes.`,
      `En los ${plural(fNina.n, "mes", "meses")} de La Niña estuvo ${respectoA(nina)}.`,
      e.prueba === null
        ? `La serie reúne ${plural(e.eventos.nino, "episodio", "episodios")} de El Niño y ${e.eventos.nina} de La Niña. Se requieren ${EVENTOS_POR_FASE} de cada uno para compararlos.`
        : `La comparación entre ${e.eventos.nino} episodios de El Niño y ${e.eventos.nina} de La Niña ${claro ? "encuentra" : "no encuentra"} una diferencia.`,
      primero && `Episodios fechados por la NOAA dentro de la serie: ${fechasEnso(m, [{ anio: primero.anio, mes: 0 }, { anio: ultimo.anio, mes: 11 }]).map(([nombre, fechas]) => `${nombre.replace(" en la serie", "")}, ${fechas}`).join(". ")}.`,
    ),
    pruebas: cifras(e.prueba && ["Kruskal-Wallis", `H = ${decimales(e.prueba.valor, 1)}; ${valorP(e.prueba.p)}`], ["Correlación con el ONI (ρ)", conSigno(e.rho)]),
    texto: unir(
      PORQUE_EL_NINO[f] && `${PORQUE_EL_NINO[f]}.`,
      !claro ? "En esta serie no se demuestra una diferencia entre uno y otro." : esperado === undefined ? "En esta serie, el valor de los episodios es distinto entre uno y otro." : concuerda ? "Esta serie es compatible con ese comportamiento." : "Esta serie muestra lo contrario: puede haber coincidido otra condición con los episodios.",
    ),
    alcance: unir("Cada mes se compara con el promedio del mismo mes, de modo que la época del año no influye.", m.meses.length < 15 && `La serie de ${m.meses.length} años contiene pocos episodios: el efecto puede confundirse con la tendencia${FUENTE_HUMANA.has(f) ? " o con cambios de la emisión" : ""}.`, CRITERIO_ONI),
    fuentes: [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : f === "particulas" ? [FUENTES.quemas] : [])],
  };
}

export function deProporcion(m: Mineria): Inferencia {
  const filas = m.proporcion;
  const [primero, ultimo] = [filas[0], filas[filas.length - 1]];
  const iguales = proporcionMismosMeses(filas);
  const [antes, ahora] = [iguales?.anios[0], iguales?.anios.at(-1)];
  const cambio = antes && ahora ? ahora.valor - antes.valor : null;
  const cambia = cambio !== null && ultimo.anio - primero.anio + 1 >= ANIOS_COMPOSICION && Math.abs(cambio) >= PUNTOS_COMPOSICION;
  return {
    sintesis: `En ${ultimo.anio} ${ultimo.valor >= 60 ? "predomina la fracción fina de las partículas" : ultimo.valor <= 40 ? "predomina la fracción gruesa de las partículas" : "la fracción fina y la fracción gruesa de las partículas tienen un peso similar"}, sin identificación concluyente de sus fuentes.`,
    ...(ultimo.valor >= 60
      ? sigue("predominan las partículas que penetran más en el sistema respiratorio.", "se recomienda mantener la vigilancia del PM2.5 y realizar el análisis químico del filtro antes de priorizar fuentes.")
      : ultimo.valor <= 40
        ? sigue("predomina el material de mayor tamaño, que por lo general corresponde a polvo y suelo.", "se recomienda revisar las vías, las obras y los suelos descubiertos cercanos y confirmar con el análisis químico del filtro.")
        : sigue("no es posible priorizar una fracción sobre la otra.", "se recomienda vigilar las dos fracciones.")),
    evidencia: hechos(
      `En ${ultimo.anio}, en ${ultimo.n.toLocaleString("es-CO")} días con las dos mediciones, el PM2.5 promedió ${decimales(ultimo.fina, 1)} µg/m³ y el PM10, ${decimales(ultimo.total, 1)} µg/m³.`,
      `El PM2.5 es el ${decimales(ultimo.valor, 1)} % del PM10; los otros ${decimales(ultimo.total - ultimo.fina, 1)} µg/m³ son partículas gruesas.`,
      antes && ahora && cambio !== null && `Con los mismos ${plural(iguales!.meses.length, "mes", "meses")} del año, la proporción fue del ${decimales(antes.valor, 1)} % en ${antes.anio} y del ${decimales(ahora.valor, 1)} % en ${ahora.anio}: ${conSigno(cambio, 1)} puntos.`,
      filas.length > 1 && !iguales && `${primero.anio} y ${ultimo.anio} no tienen meses comunes con datos suficientes, por lo que no se comparan.`,
    ),
    texto: unir(
      "Por lo general, las partículas finas provienen de los motores, la industria y las quemas, o se forman en el aire a partir de gases. Las gruesas suelen ser polvo de vías, frenos, llantas, obras y suelo descubierto. El tamaño de las partículas no es suficiente para determinar su origen.",
      ultimo.valor >= 60 && "Las partículas finas permanecen varios días en el aire y pueden transportarse desde otras zonas.",
      cambia && `Desde ${primero.anio} aumentó la fracción ${cambio! > 0 ? "fina" : "gruesa"}.`,
    ),
    alcance: `${notaAnioParcial(filas, m.hasta)} Se calcula con los días de ${ultimo.anio} que tienen PM2.5 y PM10 válidos, y con años de 90 días comunes o más. La proporción no identifica la fuente que las emitió: para eso se requieren el análisis químico del filtro y el inventario de emisiones.`.trim(),
    fuentes: [FUENTES.aerosol, FUENTES.eca],
  };
}

/** Promedio de los meses del calendario con dato en el 75 % de sus días o más, como en el resto de los cálculos. */
function mesesDelCalendario(m: Mineria) {
  const meses = new Map<string, number[]>();
  for (const d of m.calendario) meses.set(d.fecha.slice(0, 7), [...(meses.get(d.fecha.slice(0, 7)) ?? []), d.valor]);
  const diasDe = (k: string) => new Date(Date.UTC(Number(k.slice(0, 4)), Number(k.slice(5)), 0)).getUTCDate();
  return [...meses].filter(([k, xs]) => xs.length >= diasDe(k) * FRACCION_MES).map(([k, xs]) => ({ anio: Number(k.slice(0, 4)), mes: Number(k.slice(5)) - 1, valor: media(xs) }));
}

export function deCalendario(m: Mineria, c: Contexto): Inferencia {
  const filas = mesesDelCalendario(m);
  const alcance = `Meses con dato en el 75 % de sus días o más, de los últimos doce del periodo${m.conjunto ? ", con la estación más alta de cada día" : ""}.`;
  if (filas.length < 2) return { sintesis: `No hay meses suficientes para comparar el ${deNombre(c.p)} de los últimos doce.`, ...sigue("no es posible identificar un mes crítico.", "se recomienda completar la serie mensual."), evidencia: [`Meses con datos suficientes: ${filas.length}.`], texto: "Con menos de dos meses válidos no se distingue un episodio de la condición habitual.", alcance };
  const [alto, bajo] = [filas.reduce((x, f) => (f.valor > x.valor ? f : x)), filas.reduce((x, f) => (f.valor < x.valor ? f : x))];
  const veces = alto.valor / bajo.valor;
  const indices = m.calendario.map((d) => calcularIca(c.p.codigo, d.valor)!);
  const buenos = indices.filter((x) => x <= 50).length;
  return {
    sintesis: `El ${deNombre(c.p)} tuvo su promedio más alto de los últimos doce meses en ${nombreMes(alto)}.`,
    ...(veces >= 1.5
      ? sigue("la concentración presenta una diferencia apreciable entre los meses.", `se recomienda programar las medidas de control antes de ${MESES[alto.mes]}.`)
      : sigue("los meses presentan una condición similar.", "se recomienda mantener el monitoreo durante todo el año.")),
    evidencia: hechos(
      `${mayuscula(nombreMes(alto))} promedió ${numero(alto.valor)} ${c.unidad}, el más alto; ${nombreMes(bajo)}, ${numero(bajo.valor)} ${c.unidad}, el más bajo.`,
      `De ${indices.length} días medidos, ${buenos} (${porcentaje(buenos / indices.length)}) estuvieron en categoría Buena.`,
      `El ICA del aire más alto de un día fue de ${numero(Math.max(...indices))}.`,
    ),
    texto: veces >= 1.5 ? `El mes más alto tuvo ${numero(veces)} veces la concentración del más bajo. Una diferencia de ese tamaño es compatible con cambios en la ventilación, en la emisión o en la contaminación procedente de otras zonas. La medición no separa esos efectos.` : "La diferencia entre el mes más alto y el más bajo es moderada.",
    alcance,
  };
}

/** Qué es cada variable y por qué cambia: el paso de la calificación al origen probable. */
const MECANISMO: Record<VariableIca7, string> = {
  coliformes: "Los coliformes fecales provienen del intestino de personas y animales: su presencia en el agua indica descarga de excretas sin tratamiento o escorrentía de ganadería.",
  dqo: "La DQO mide la materia que consume oxígeno al oxidarse: la elevan los vertimientos domésticos e industriales.",
  sst: "Los sólidos suspendidos son partículas de suelo y material arrastrado: provienen de la erosión, movimiento de tierras, extracción de material o minería.",
  conductividad: "La conductividad mide las sales disueltas: las aportan el suelo, los vertimientos o el drenaje minero.",
  nitrogenoFosforo: "La relación entre nitrógeno y fósforo se aparta del equilibrio con el aporte de detergentes, excretas o fertilizantes.",
  ph: "Un pH alejado del neutro aparece con drenaje ácido, vertimientos industriales o crecimiento de algas.",
  oxigeno: "El oxígeno disuelto disminuye cuando las bacterias degradan materia orgánica o cuando la corriente es lenta y tiene baja aireación.",
};
/** La mediana medida de cada variable, en palabras. */
const MEDIDA: Record<VariableIca7, (v: number) => string> = {
  coliformes: (v) => `La mitad de las muestras tiene ${numero(v)} NMP/100 mL de coliformes fecales o más.`,
  dqo: (v) => `La mediana de la DQO es de ${numero(v)} mg O₂/L.`,
  sst: (v) => `La mediana de los sólidos suspendidos es de ${numero(v)} mg/L.`,
  conductividad: (v) => `La mediana de la conductividad es de ${numero(v)} µS/cm.`,
  nitrogenoFosforo: (v) => `La mediana de la relación entre nitrógeno y fósforo es de ${numero(v)}.`,
  ph: (v) => `La mediana del pH es de ${numero(v)}.`,
  oxigeno: (v) => `La mediana de la saturación de oxígeno es del ${numero(v)} %.`,
};
/** Lo que significa la peor calificación de cada variable. */
const PEOR: Record<VariableIca7, string> = {
  coliformes: "hubo 1.600 NMP/100 mL o más, nivel en el que el índice asigna la calificación mínima",
  dqo: "superó 80 mg O₂/L, nivel en el que el índice asigna la calificación mínima",
  sst: "la calificación fue de 0,25 o menos",
  conductividad: "la calificación fue de 0,25 o menos",
  nitrogenoFosforo: "la relación fue de 5 o menos, o de más de 20, que reciben la calificación mínima",
  ph: "la calificación fue de 0,25 o menos",
  oxigeno: "la calificación fue de 0,25 o menos",
};
const PLURAL = new Set<VariableIca7>(["sst", "coliformes"]);

/** «la DQO», «los coliformes fecales». */
const conArticulo = (v: VariableIca7) => `${({ oxigeno: "el", ph: "el", sst: "los", coliformes: "los", dqo: "la", conductividad: "la", nitrogenoFosforo: "la" } satisfies Record<VariableIca7, string>)[v]} ${VARIABLES[v]}`;

const categoriaDe = (ica7: number) => CATEGORIAS_AGUA[categoriaAgua(ica7)].nombre;

export function deCategorias(m: Mineria): Inferencia | undefined {
  const a = m.aportes;
  if (!a) return undefined;
  const total = (f: Mineria["categorias"][number]) => f.cuentas.reduce((s, x) => s + x, 0);
  const favorables = (f: Mineria["categorias"][number]) => f.cuentas[3] + f.cuentas[4];
  const favorable = (f: Mineria["categorias"][number]) => favorables(f) / total(f);
  const [primero, ultimo] = [m.categorias[0], m.categorias[m.categorias.length - 1]];
  const varios = primero.anio !== ultimo.anio;
  const [antes, despues] = [primero, ultimo].map((f) => m.aportesAnio.find((x) => x.anio === f.anio));
  // El ICA7 es una suma ponderada: su cambio se reparte exactamente entre las variables. Van primero las que más lo movieron.
  const cambios =
    varios && antes && despues
      ? despues.variables
          .map((v) => {
            const previo = antes.variables.find((x) => x.variable === v.variable)!;
            return { variable: v.variable, antes: previo.subindice, despues: v.subindice, puntos: previo.perdida - v.perdida };
          })
          .sort((x, y) => Math.abs(y.puntos) - Math.abs(x.puntos))
      : [];
  const delta = antes && despues ? despues.ica7 - antes.ica7 : 0;
  // Se compara el ICA7 medio, que usa todas las muestras y no solo las que cambian de categoría.
  const estable = Math.abs(delta) < 0.05;
  const pocas = antes !== undefined && despues !== undefined && Math.min(antes.muestras, despues.muestras) < 10;
  const principal = cambios.find((x) => Math.sign(x.puntos) === Math.sign(delta) && Math.abs(x.puntos) >= 0.01);
  const muestras = m.categorias.reduce((s, f) => s + total(f), 0);
  const criticas = m.categorias.reduce((s, f) => s + f.cuentas[0] + f.cuentas[1], 0);
  const anio = (f: Mineria["categorias"][number], x: AportesIca7 | undefined) => {
    const enBuena = `${favorables(f)} de ${plural(total(f), "muestra", "muestras")} (${porcentaje(favorable(f))}) ${favorables(f) === 1 ? "se clasificó" : "se clasificaron"} en Buena o Aceptable`;
    return x ? `En ${f.anio}, el ICA7 medio fue de ${decimales(x.ica7)} (${categoriaDe(x.ica7)}); ${enBuena}.` : `En ${f.anio}, ${enBuena}.`;
  };
  return {
    sintesis: !varios || !antes || !despues
      ? favorables(ultimo) === 0
        ? `En ${ultimo.anio}, ${total(ultimo) === 1 ? "la única muestra de agua no se clasificó" : `ninguna de las ${total(ultimo).toLocaleString("es-CO")} muestras de agua se clasificó`} en categoría Buena o Aceptable.`
        : `En ${ultimo.anio}, el ${porcentaje(favorable(ultimo))} de las muestras de agua se clasificó en categoría Buena o Aceptable.`
      : `${estable ? `La calidad del agua en ${ultimo.anio} fue similar a la de ${primero.anio}` : `La calidad del agua en ${ultimo.anio} fue ${delta > 0 ? "más" : "menos"} favorable que en ${primero.anio}`}: el ICA7 medio fue de ${decimales(despues.ica7)}, frente a ${decimales(antes.ica7)}${pocas ? " (indicio, con pocas muestras)" : ""}.`,
    evidencia: hechos(
      varios && anio(primero, antes),
      anio(ultimo, despues),
      principal && `La calificación de ${conArticulo(principal.variable)}, en una escala de 0 a 1, ${principal.despues < principal.antes ? "disminuyó" : "aumentó"} de ${decimales(principal.antes)} a ${decimales(principal.despues)}. Ese cambio equivale a ${decimales(Math.abs(principal.puntos))} de los ${decimales(Math.abs(delta))} puntos en que ${delta < 0 ? "disminuyó" : "aumentó"} el ICA7.`,
      criticas === 0
        ? `En todo el periodo, ninguna de las ${muestras.toLocaleString("es-CO")} muestras se clasificó en Mala o Muy mala.`
        : `En todo el periodo, ${criticas.toLocaleString("es-CO")} de ${muestras.toLocaleString("es-CO")} muestras (${porcentaje(criticas / muestras)}) se clasificaron en Mala o Muy mala.`,
      varios && m.tendencia?.sentido === "estable" && "En la serie completa no hay una tendencia sostenida: la diferencia es entre esos dos años.",
    ),
    ...(!varios || !antes || !despues
      ? sigue(favorable(ultimo) >= 0.5 ? "la mayor parte de las muestras presenta una condición favorable." : "la mayor parte de las muestras no presenta una condición favorable.", "se recomienda continuar el muestreo para establecer la evolución.")
      : estable
        ? sigue("la condición del agua no presenta un cambio apreciable entre los dos años.", `se recomienda mantener el muestreo y vigilar ${conArticulo(a.variables[0].variable)}, la variable que más limita el índice.`)
        : delta < 0
          ? sigue("la calidad del agua desmejoró entre los dos años comparados.", principal ? `se recomienda revisar en el tramo las fuentes relacionadas con ${conArticulo(principal.variable)}.` : "se recomienda revisar en el tramo los vertimientos y los usos del suelo.")
          : sigue("la calidad del agua mejoró entre los dos años comparados.", "se recomienda mantener las medidas vigentes y el muestreo.")),
    texto: principal && !estable
      ? `El ICA7 es una suma ponderada de siete variables, por lo que su cambio se reparte exactamente entre ellas. La que más explica ${delta < 0 ? "la disminución" : "el aumento"} ${PLURAL.has(principal.variable) ? "son" : "es"} ${conArticulo(principal.variable)}. ${MECANISMO[principal.variable]}`
      : varios && !estable
        ? "Ninguna variable explica por sí sola el cambio: se reparte entre varias de las siete que forman el índice."
        : `El cambio entre los dos años es muy pequeño. La variable que más la limita es ${conArticulo(a.variables[0].variable)}. ${MECANISMO[a.variables[0].variable]}`,
    alcance: `El ICA7 se calcula con siete variables medidas en la misma muestra. Se comparan el primer y el último año con muestras; cada una representa la condición del momento en que se tomó${m.conjunto ? ", y los puntos muestreados cambian de un año a otro" : ""}.`,
    fuentes: [FUENTES.ica7],
  };
}

export function deAportes(m: Mineria): Inferencia {
  const [a, b, c] = m.aportes!.variables;
  const { ica7, muestras } = m.aportes!;
  const claves = new Set([a, b, c].map((v) => v.variable));
  const domestica = (["dqo", "coliformes", "nitrogenoFosforo", "oxigeno"] as const).filter((v) => claves.has(v));
  const de = (n: number) => `${n.toLocaleString("es-CO")} de ${muestras.toLocaleString("es-CO")} muestras (${porcentaje(n / muestras)})`;
  const resta = (v: typeof a) => `${conArticulo(v.variable)} (resta ${decimales(v.perdida)}; calificación ${decimales(v.subindice)})`;
  // En la conclusión se suman los porcentajes ya redondeados, para que coincidan con los de las barras.
  return {
    sintesis: `${mayuscula(conArticulo(a.variable))} ${PLURAL.has(a.variable) ? "son" : "es"} la variable que más reduce la calidad del agua; con ${conArticulo(b.variable)} y ${conArticulo(c.variable)} suma el ${porcentaje([a, b, c].reduce((s, v) => s + Math.round(v.parte * 100), 0) / 100)} de la pérdida.`,
    ...sigue("el control de esas tres variables es el que más puede mejorar el índice.", `se recomienda priorizar en el tramo el control de ${conArticulo(a.variable)} y verificar en campo sus fuentes.`),
    evidencia: hechos(
      `En ${plural(muestras, "muestra", "muestras")}, el ICA7 promedió ${decimales(ica7)} (${categoriaDe(ica7)}): se perdieron ${decimales(1 - ica7)} puntos del máximo de 1,00.`,
      `${mayuscula(conArticulo(a.variable))} ${PLURAL.has(a.variable) ? "restan" : "resta"} ${decimales(a.perdida)} puntos, el ${porcentaje(a.parte)} de la pérdida. Su calificación media es ${decimales(a.subindice)} de 1,00 y fue la más baja de las siete en ${de(a.limitante)}.`,
      Number.isFinite(a.medido) && `${MEDIDA[a.variable](a.medido)} En ${de(a.criticas)} ${PEOR[a.variable]}.`,
      `Le siguen ${resta(b)} y ${resta(c)}.`,
    ),
    pruebas: cifras(
      ["Pérdida total (1 − ICA7)", decimales(1 - ica7)],
      ...[a, b, c].map((v): [string, string] => [`Subíndice de ${VARIABLES[v.variable]}`, decimales(v.subindice)]),
      ["Muestras evaluadas", muestras.toLocaleString("es-CO")],
    ),
    texto: unir(
      MECANISMO[a.variable],
      "Como el ICA7 pondera las siete variables con pesos similares, la de menor calificación es la que más reduce el índice; por esta razón, limita la categoría del agua.",
      domestica.length >= 2
        ? `${mayuscula(lista(domestica.map((v) => VARIABLES[v])))} en conjunto son compatibles con aguas residuales domésticas.`
        : claves.has("sst") && claves.has("conductividad") && "La combinación de sólidos y sales disueltas es compatible con un aporte del suelo por erosión, extracción de material o minería.",
      `Con ${conArticulo(a.variable)} en su mejor condición, y lo demás igual, el ICA7 medio aumentaría de ${decimales(ica7)} a ${decimales(ica7 + a.perdida)}.`,
    ),
    alcance: "El aporte de cada variable es exacto, porque el índice es una suma ponderada. El origen es una hipótesis: para confirmarlo se requiere el inventario de usuarios y vertimientos del tramo.",
    fuentes: [FUENTES.ica7],
  };
}

export function deHistorico(m: Mineria, c: Contexto): Inferencia {
  const celdas = m.meses.flatMap((f) => f.valores.flatMap((valor, mes) => (valor === null ? [] : [{ anio: f.anio, mes, valor }]))).sort((a, b) => b.valor - a.valor);
  const n = Math.min(celdas.length, Math.max(3, Math.round(celdas.length * 0.1)));
  const contar = (xs: typeof celdas, fase: FaseEnso) => xs.filter((x) => faseDe(m.enso, x)?.fase === fase).length;
  const extremos = celdas.slice(0, n);
  const parte = (xs: typeof celdas, f: FaseEnso) => contar(xs, f) / xs.length;
  const fase = (["nino", "nina"] as const).find((f) => parte(extremos, f) >= 0.5 && contar(extremos, f) >= 3 && parte(extremos, f) > 1.3 * parte(celdas, f));
  const [alto, bajo] = [celdas[0], celdas[celdas.length - 1]];
  const f1 = faseDe(m.enso, alto);
  const meses = [...new Set(extremos.map((x) => x.mes))].sort((a, b) => a - b);
  const valores = celdas.map((x) => x.valor);
  const cuales = n <= 6 ? `Los meses más altos son ${lista(extremos.map(nombreMes))}.` : `Los ${n} meses más altos (el 10 %) superan ${numero(extremos[n - 1].valor)} ${c.unidad}${meses.length <= 4 ? ` y se presentan solo en ${lista(meses.map((x) => MESES[x]))}` : ""}.`;
  return {
    sintesis: `Los meses con los valores más altos de ${deNombre(c.p)} ${fase ? `coinciden en su mayoría con ${FENOMENO[fase]}` : "no se concentran en El Niño ni en La Niña"}.`,
    ...(!fase
      ? sigue("la fase del fenómeno no permite anticipar los meses de valores altos.", "se recomienda mantener la vigilancia en cualquier fase.")
      : CON_EL_NINO[familia(c.p)] === (fase === "nino" ? 1 : -1)
        ? sigue(`los valores altos coinciden con la fase en que se esperan, de modo que el anuncio de ${FENOMENO[fase]} permite anticiparlos${n < 10 ? `; con ${n} meses, el resultado es indicativo` : ""}.`, `se recomienda reforzar la vigilancia cuando la NOAA anuncie ${FENOMENO[fase]}.`)
        : sigue("la coincidencia no es la esperada para este parámetro y se debe interpretar con cautela.", "se recomienda confirmarla con más episodios.")),
    evidencia: hechos(
      `En ${plural(celdas.length, "mes", "meses")} con datos, el valor más alto fue de ${numero(alto.valor)} ${c.unidad} en ${nombreMes(alto)} y el más bajo, de ${numero(bajo.valor)} ${c.unidad} en ${nombreMes(bajo)}.`,
      cuales,
      fase
        ? `De esos ${n} meses, ${contar(extremos, fase)} fueron de ${FENOMENO[fase]} (${porcentaje(parte(extremos, fase))}), un fenómeno presente en el ${porcentaje(parte(celdas, fase))} de toda la serie.`
        : `Entre esos ${n} meses, El Niño estuvo en ${contar(extremos, "nino")} y La Niña en ${contar(extremos, "nina")}.`,
    ),
    pruebas: cifras(
      ["Meses con dato válido", celdas.length.toLocaleString("es-CO")],
      ["Coeficiente de variación", porcentaje(desviacion(valores) / media(valores))],
      f1 && ["ONI en el mes más alto", `${conSigno(f1.oni, 1)} °C`],
    ),
    texto: fase
      ? `Si los meses altos no dependieran de ${FENOMENO[fase]}, su proporción entre ellos sería similar a la de toda la serie. Es claramente mayor, lo que es compatible con una influencia del fenómeno. ${CON_EL_NINO[familia(c.p)] === (fase === "nino" ? 1 : -1) ? `${PORQUE_EL_NINO[familia(c.p)]}.` : "No es lo que se espera para esta variable: puede haber coincidido otra condición."}`
      : "La proporción de meses de El Niño y de La Niña entre los más altos es similar a la de toda la serie. No se observa relación entre los valores altos y el fenómeno.",
    alcance: unir("Solo se incluyen los meses con dato válido en el 75 % de los días o más.", n < 10 && `Con ${n} meses, la proporción es indicativa.`, CRITERIO_ONI),
    fuentes: [FUENTES.oni],
  };
}

/** Un valor alejado no se interpreta como problema ni como falla hasta revisarlo. */
const VERIFICAR = "Un registro atípico no indica por sí solo un problema ambiental ni una falla del equipo: se debe verificar la medición de ese día.";

export function deAtipicos(m: Mineria, c: Contexto): Inferencia | undefined {
  if (c.p.acumulado) {
    const r = m.retorno;
    const convectiva = "Las lluvias de mayor intensidad ocurren en periodos cortos y sobre áreas pequeñas; por esta razón, varían entre estaciones cercanas. Son las que pueden causar crecientes súbitas y deslizamientos.";
    const [mayor, octavo] = [m.atipicos[0], m.atipicos[7]];
    if (!r)
      return {
        sintesis: mayor ? `El día de mayor lluvia del periodo registró ${numero(mayor.valor)} ${c.unidad}, el ${fechaTexto(mayor.fecha)}.` : "No hay registros de lluvia para estimar extremos.",
        ...(mayor
          ? sigue("ese registro es la referencia de lluvia extrema de la serie disponible.", "se recomienda completar diez años de registro para estimar la frecuencia de lluvias de esa magnitud.")
          : sigue("no es posible establecer una referencia de lluvia extrema.", "se recomienda mantener el registro diario.")),
        evidencia: hechos(
          mayor && `El máximo fue de ${numero(mayor.valor)} ${c.unidad} el ${fechaTexto(mayor.fecha)}${enEstacion(m, mayor.estacionId, c)}.`,
          octavo && `El octavo día de mayor lluvia registró ${numero(octavo.valor)} ${c.unidad}, el ${fechaTexto(octavo.fecha)}.`,
          mayor && m.anios.length > 0 && `Ese día equivale al ${decimales((100 * mayor.valor) / media(m.anios.map((a) => a.valor)), 1)} % de la lluvia media de un año.`,
        ),
        texto: convectiva,
        alcance: `La frecuencia con que se repite una lluvia (periodo de retorno) se calcula por estación, con diez años completos o más${m.conjunto ? "; con todas las estaciones reunidas no aplica" : ""}.`,
      };
    return {
      sintesis: `Una lluvia diaria de ${numero(r.maximo)} ${c.unidad}, la máxima de los años completos, se espera una vez cada ${numero(Math.round(r.periodo))} años en promedio.`,
      ...sigue("una lluvia de esa magnitud es poco frecuente, pero puede presentarse en cualquier año.", "se recomienda considerar ese valor en la gestión del riesgo por crecientes súbitas y deslizamientos."),
      evidencia: hechos(
        mayor && mayor.valor !== r.maximo
          ? `El máximo del periodo fue de ${numero(mayor.valor)} ${c.unidad}, el ${fechaTexto(mayor.fecha)}, en un año sin datos completos. El de los años completos fue de ${numero(r.maximo)} ${c.unidad}.`
          : `El máximo en un día fue de ${numero(r.maximo)} ${c.unidad}${mayor ? `, el ${fechaTexto(mayor.fecha)}` : ""}.`,
        `En ${r.anios} años completos, el día de mayor lluvia de cada año promedió ${numero(r.media)} ${c.unidad}.`,
        `Se estima una lluvia diaria de ${numero(r.diez)} ${c.unidad} una vez cada 10 años y de ${numero(r.veinticinco)} ${c.unidad} una vez cada 25.`,
        `La probabilidad de superar ese máximo en un año cualquiera es de ${decimales(100 / r.periodo, 1)} %. La de que se presente al menos una vez en ${r.anios} años es de ${porcentaje(r.azar)}.`,
      ),
      pruebas: cifras(["Media de los máximos anuales", `${numero(r.media)} ${c.unidad} (s = ${numero(r.desviacion)})`], ["Años completos", String(r.anios)]),
      texto: `${r.azar < AZAR_MAXIMO ? `Es poco frecuente para una serie de ${r.anios} años: corresponde a un evento excepcional o a un registro por verificar.` : `Es lo esperado para una serie de ${r.anios} años.`} ${convectiva}`,
      alcance: `Ajuste de la distribución de Gumbel por el método de los momentos a los máximos anuales.${r.periodo > 2 * r.anios ? " El periodo de retorno supera el doble de la serie: es una extrapolación." : ""} Corresponde a lluvia acumulada en un día, no a intensidades de menor duración.`,
    };
  }
  const { total, simultaneos } = m.diasAtipicos;
  const l = m.masLejano;
  const parte = total ? simultaneos / total : 0;
  const porMes = MESES.map((mes, i) => ({ mes, n: (m.diasAtipicos.porMes[i]?.una ?? 0) + (m.diasAtipicos.porMes[i]?.varias ?? 0) })).sort((a, b) => b.n - a.n);
  const concentrados = total >= 5 && porMes[0].n / total >= 0.4;
  const comun = {
    evidencia: hechos(
      m.totalAtipicos === 0
        ? `Ninguno de los ${plural(m.dias, "registro", "registros")} se aleja considerablemente de lo usual.`
        : `${m.totalAtipicos.toLocaleString("es-CO")} de ${m.dias.toLocaleString("es-CO")} registros (${decimales((100 * m.totalAtipicos) / m.dias, 1)} %) se alejan considerablemente de lo usual.`,
      l && `El más alejado fue de ${numero(l.valor)} ${c.unidad} el ${fechaTexto(l.fecha)}${enEstacion(m, l.estacionId, c)}, frente a un valor usual de ${numero(l.mediana)} ${c.unidad}${total === 0 ? ": no alcanza el umbral para considerarlo atípico" : ""}.`,
      !m.conjunto && total > 0 && `${porMes[0].n} de ${total.toLocaleString("es-CO")} días atípicos se presentaron en ${porMes[0].mes}.`,
      m.conjunto && total > 0 && `${simultaneos.toLocaleString("es-CO")} de ${total.toLocaleString("es-CO")} días atípicos se presentaron en dos estaciones o más a la vez.`,
    ),
    pruebas: cifras(l && ["z modificado (umbral 3,5)", decimales(l.z, 1)], l && ["Desviación absoluta mediana (MAD)", `${numero(l.mad)} ${c.unidad}`]),
    alcance: `Un registro es atípico cuando se aleja considerablemente de la mediana, el valor central de la serie. No es un dato inválido: ya superó la validación de rango${c.continua ? " y de horas mínimas de medición" : ""}.`,
  };
  if (total === 0) return { ...comun, sintesis: `La serie de ${deNombre(c.p)} no tiene registros atípicos.`, ...sigue("no hay mediciones que se aparten de forma considerable de lo usual.", "no se requiere una verificación adicional; se recomienda mantener la validación de los datos."), texto: "Todos los registros están dentro de la variación usual de la serie." };
  const sesgo = !ASIMETRICA.has(familia(c.p)) ? "" : "En esta variable son frecuentes algunos valores muy altos, sin que correspondan a errores. ";
  if (!m.conjunto)
    return {
      ...comun,
      sintesis: concentrados
        ? `El ${porcentaje(porMes[0].n / total)} de los días atípicos de ${deNombre(c.p)}${enPeriodo(m)} se concentra en ${porMes[0].mes}.`
        : `${plural(m.totalAtipicos, "registro atípico", "registros atípicos")} de ${deNombre(c.p)}${enPeriodo(m)}, distribuidos durante el año.`,
      ...(concentrados
        ? sigue("los valores extremos tienen una época definida.", "se recomienda verificar la medición de esos días y revisar las condiciones de esa época.")
        : sigue("los valores extremos no corresponden a una época del año.", "se recomienda verificar la medición de cada día atípico antes de concluir.")),
      texto: `${sesgo}${concentrados ? "Que se concentren en un mes es compatible con una condición que se repite en esa época." : "Los registros no se concentran en ninguna época."} ${VERIFICAR}`,
      alcance: `${comun.alcance} Para establecer si ocurrieron a la vez en otras estaciones se usa la opción «Todas las estaciones».`,
    };
  return {
    ...comun,
    sintesis: parte >= 0.3 ? `El ${porcentaje(parte)} de los días atípicos de ${deNombre(c.p)} se presentó en dos estaciones o más.` : `De ${plural(total, "día atípico", "días atípicos")} de ${deNombre(c.p)}, ${total - simultaneos} ${total - simultaneos === 1 ? "se presentó" : "se presentaron"} en una sola estación.`,
    ...(parte >= 0.3
      ? sigue("una parte de los valores extremos es compatible con una condición común a varias estaciones.", "se recomienda revisar las condiciones de la zona en esas fechas y verificar las mediciones.")
      : sigue("la mayor parte de los valores extremos es compatible con condiciones locales.", "se recomienda verificar la medición y el entorno de cada estación.")),
    texto: `${sesgo}${
      parte >= 0.3
        ? "La ocurrencia el mismo día en varias estaciones es compatible con una condición común, como humo, baja ventilación o una creciente."
        : "Un valor extremo en una sola estación es compatible con una condición local o con una condición de la medición."
    } ${VERIFICAR}`,
  };
}

export function deComparacion(comparadas: Comparada[], c: Contexto): Inferencia | undefined {
  if (comparadas.length < 2) return undefined;
  const xs = comparadas.map((e) => e.ultimo.valor);
  const [alta, baja] = [comparadas[0], comparadas[comparadas.length - 1]];
  const f = familia(c.p);
  const de = (e: Comparada) => `${c.nombre(e.estacionId)}, con ${numero(e.ultimo.valor)} ${c.unidad} en ${e.ultimo.anio}`;
  const razon = Math.max(...xs) / Math.max(Math.min(...xs), 1e-9);
  const anios = new Set(comparadas.map((e) => e.ultimo.anio));
  const diferencia = `${numero(alta.ultimo.valor - baja.ultimo.valor)} ${c.unidad}`;
  const comun = {
    evidencia: hechos(
      `Entre ${comparadas.length} estaciones, la de mayor valor es ${de(alta)}.`,
      `La de menor valor es ${de(baja)}.`,
      FRENTE_A_LA_MENOR.has(f)
        ? `La diferencia entre las dos es de ${diferencia}.`
        : razon < 100 ? `El valor más alto es ${numero(razon)} veces el más bajo.` : "El valor más alto es más de cien veces el más bajo.",
    ),
    pruebas: cifras(razon < 100 && ["Razón entre ambos", numero(razon)], ["Coeficiente de variación espacial", porcentaje(desviacion(xs) / media(xs))]),
    alcance: `Se compara el último año ${c.continua ? "con datos suficientes" : "con muestras"} de cada estación.${anios.size > 1 ? " No es el mismo año en todas: por esta razón, las cifras no son estrictamente comparables." : ""}`,
  };
  if (FRENTE_A_LA_MENOR.has(f))
    return {
      ...comun,
      sintesis:
        alta.ultimo.valor <= baja.ultimo.valor
          ? `Las estaciones registran el mismo valor de ${deNombre(c.p)}.`
          : `En ${c.nombre(alta.estacionId)} se observa una concentración de ${deNombre(c.p)} ${razon < 10 ? `${porcentaje(razon - 1)} mayor` : "mayor"} que la de ${c.nombre(baja.estacionId)}, la estación de menor registro.`,
      ...(alta.ultimo.valor <= baja.ultimo.valor
        ? sigue("no se identifica un punto con una condición menos favorable.", "se recomienda mantener la medición en todas las estaciones.")
        : sigue(`${c.nombre(alta.estacionId)} presenta la condición menos favorable entre las estaciones comparadas.`, "se recomienda priorizar esa estación en el seguimiento y levantar el inventario de emisiones de su entorno.")),
      texto: "Esta diferencia no permite identificar por sí sola las fuentes responsables. También es compatible con diferencias de altitud, ventilación, cercanía de vías o entorno de cada estación. Para establecer las fuentes se requieren el inventario de emisiones, la meteorología y el análisis químico de las partículas.",
    };
  const texto: Partial<Record<Familia, string>> = {
    ozono: "El ozono es menor junto a vías de alto tránsito, porque el óxido nítrico de los vehículos lo consume, y mayor en los sitios alejados de ellas.",
    lluvia: "En la montaña la lluvia cambia en pocos kilómetros, según la altitud y la orientación de la ladera frente a los vientos húmedos.",
    temperatura: "El aire es cerca de 6 °C más frío por cada 1.000 m de altitud. La diferencia entre estaciones corresponde sobre todo a su altura.",
    organica: "Cerca del nacimiento el agua tiene poca materia orgánica; después puede recibir aguas residuales y la carga aumenta. La diferencia muestra en qué puntos es mayor.",
    solidos: "La diferencia muestra los puntos con más sedimento en el agua. Es compatible con erosión, extracción de material o minería.",
    sales: "El tipo de roca de cada cuenca fija un valor natural. Los puntos con valores muy superiores a los cercanos se deben verificar: pueden recibir vertimientos o drenaje minero.",
    oxigeno: "El agua incorpora oxígeno del aire en los tramos con pendiente y turbulencia. Los valores bajos son frecuentes en tramos lentos o con alta materia orgánica.",
    indiceAgua: "La diferencia es compatible con la carga que recibe cada corriente en su recorrido, que suele ser menor cerca del nacimiento y mayor aguas abajo de los centros poblados.",
  };
  const sintesis = razon < 1.3
    ? `Las estaciones registran valores similares de ${deNombre(c.p)}: el más alto es ${numero(razon)} veces el más bajo.`
    : `Entre estaciones, ${deNombre(c.p)} varía de ${numero(baja.ultimo.valor)} ${c.unidad} en ${c.nombre(baja.estacionId)} a ${numero(alta.ultimo.valor)} ${c.unidad} en ${c.nombre(alta.estacionId)}.`;
  // En el oxígeno y el ICA7 la condición menos favorable es la del valor más bajo; en las concentraciones, la del más alto.
  const sentidoAlto = esFavorable(f, true);
  const critica = sentidoAlto === null ? null : sentidoAlto ? baja : alta;
  const lectura =
    razon < 1.3
      ? sigue("no se presentan diferencias apreciables entre las estaciones.", "se recomienda mantener la medición en todas ellas.")
      : critica
        ? sigue(`${c.nombre(critica.estacionId)} presenta la condición menos favorable entre las estaciones comparadas.`, f === "ozono" ? "se recomienda analizar esa estación con su entorno antes de definir medidas." : "se recomienda priorizar esa estación en el seguimiento y revisar los vertimientos y los usos de su entorno.")
        : sigue("la condición cambia según el sitio de medición.", "se recomienda analizar cada estación con su entorno y no solo con el promedio general.");
  return { ...comun, ...lectura, sintesis, texto: texto[f] ?? "La comparación muestra la diferencia entre sitios, no su causa." };
}

/** Qué fenómeno explica que dos parámetros varíen juntos (`directa`) o en sentido contrario (`inversa`). La clave va en orden alfabético. */
const PAREJAS: Record<string, { directa?: string; inversa?: string }> = {
  "PM10|PM25": { directa: "El PM2.5 forma parte del PM10; por esta razón, aumentan a la vez." },
  "CO|PM25": { directa: "El CO proviene de la combustión incompleta: una parte del PM2.5 puede tener el mismo origen." },
  "CO|PM10": { directa: "El CO proviene de la combustión incompleta: es compatible con las emisiones de los vehículos y el polvo resuspendido." },
  "NO2|PM25": { directa: "El NO₂ proviene de los vehículos y forma partículas en el aire: es compatible con el tránsito." },
  "NO2|PM10": { directa: "El NO₂ proviene de los vehículos: es compatible con las emisiones y el polvo resuspendido por el tránsito." },
  "PM25|SO2": { directa: "El SO₂ proviene de combustibles con azufre y forma sulfatos: es compatible con diésel, carbón o industria." },
  "PM10|SO2": { directa: "El SO₂ proviene de combustibles con azufre: es compatible con diésel, carbón o industria." },
  "O3|PM25": { directa: "Los dos aumentan con alta radiación solar y baja ventilación: es compatible con contaminantes que se forman en el aire o con humo de quemas.", inversa: "El ozono aumenta con la radiación solar, mientras las partículas se diluyen porque el aire se mezcla en una capa más alta." },
  "O3|PM10": { directa: "Los días secos y con sol favorecen a la vez el ozono y el polvo.", inversa: "El ozono aumenta con la radiación solar, mientras las partículas se diluyen porque el aire se mezcla en una capa más alta." },
  "NO2|O3": { directa: "Los dos se acumulan con baja ventilación.", inversa: "El óxido nítrico de los vehículos consume ozono y produce NO₂ (titulación)." },
  "CO|O3": { directa: "El CO contribuye a la formación de ozono en masas de aire con varios días de circulación: es compatible con contaminación procedente de otras zonas.", inversa: "Los vehículos emiten CO y también óxido nítrico, que consume el ozono." },
  "CO|NO2": { directa: "Los dos provienen de motores de combustión." },
  "CO|SO2": { directa: "Los dos provienen de procesos de combustión." },
  "NO2|SO2": { directa: "Los dos provienen de la combustión de combustibles con azufre, como el diésel." },
  "O3|TEMP": { directa: "El sol que calienta el aire también forma ozono." },
  "HUMR|O3": { inversa: "La humedad alta se asocia con nubosidad, que reduce la radiación solar y la formación de ozono." },
  "O3|PRECIP": { inversa: "Las nubes de los días de lluvia reducen el sol y la formación de ozono." },
  "PM25|PRECIP": { inversa: "La lluvia arrastra partículas y el aire se mezcla mejor." },
  "PM10|PRECIP": { inversa: "La lluvia arrastra partículas y las vías mojadas no levantan polvo." },
  "PM25|TEMP": { directa: "Los días cálidos y secos favorecen las quemas y la formación de partículas en el aire.", inversa: "Con el calor el aire se mezcla en una capa más alta y las partículas se diluyen." },
  "PM10|TEMP": { directa: "Los días cálidos y secos levantan más polvo.", inversa: "Con el calor el aire se mezcla en una capa más alta y las partículas se diluyen." },
  "HUMR|PM25": { directa: "Las partículas absorben agua y aumentan de masa, y la ventilación disminuye.", inversa: "Los días secos favorecen las quemas y el polvo." },
  "HUMR|PM10": { directa: "El aire húmedo se renueva menos.", inversa: "El suelo seco libera más polvo." },
  "HUMR|TEMP": { inversa: "Con el mismo vapor de agua, el aire más cálido tiene menor humedad relativa." },
  "HUMR|PRECIP": { directa: "La lluvia humedece el aire por evaporación." },
  "PRECIP|TEMP": { inversa: "La nubosidad y la evaporación enfrían el aire en los días de lluvia." },
  "HUMEDAD|TEMPERATURA": { inversa: "Con el mismo vapor de agua, el aire más cálido tiene menor humedad relativa." },
  "HUMEDAD|PRECIPITACION": { directa: "La lluvia humedece el aire por evaporación." },
  "PRECIPITACION|TEMPERATURA": { inversa: "La nubosidad y la evaporación enfrían el aire en los días de lluvia." },
  "NIVEL|PRECIPITACION": { directa: "La lluvia del día escurre por la cuenca hasta el cauce." },
  "CAUDAL|PRECIPITACION": { directa: "La lluvia del día escurre por la cuenca hasta el cauce." },
  "CAUDAL|NIVEL": { directa: "El caudal aumenta con la altura del agua en el cauce." },
  "DBO5|DQO": { directa: "Las dos miden materia orgánica: aumentan a la vez con las aguas residuales." },
  "COLIFORMESFECALES|DBO5": { directa: "La presencia simultánea de materia orgánica y bacterias fecales es característica de las aguas residuales domésticas." },
  "COLIFORMESFECALES|DQO": { directa: "La presencia simultánea de materia oxidable y bacterias fecales es característica de las aguas residuales domésticas." },
  "COLIFORMESFECALES|COLIFORMESTOTALES": { directa: "Los fecales forman parte de los totales; por esta razón, aumentan a la vez." },
  "COLIFORMESTOTALES|DBO5": { directa: "Es compatible con aguas residuales domésticas." },
  "DBO5|FOSFOROTOTAL": { directa: "El fósforo de excretas y detergentes se incorpora con la materia orgánica: es compatible con aguas residuales domésticas." },
  "DBO5|NITROGENOTOTAL": { directa: "El nitrógeno orgánico y amoniacal se incorpora con la materia orgánica: es compatible con aguas residuales domésticas." },
  "DQO|FOSFOROTOTAL": { directa: "El fósforo se incorpora con la materia oxidable: es compatible con aguas residuales." },
  "DQO|NITROGENOTOTAL": { directa: "El nitrógeno se incorpora con la materia oxidable: es compatible con aguas residuales." },
  "FOSFOROTOTAL|NITROGENOTOTAL": { directa: "Es compatible con aguas residuales o con escorrentía agropecuaria." },
  "DBO5|OD": { inversa: "Las bacterias consumen oxígeno al degradar la materia orgánica." },
  "DBO5|SATURACION": { inversa: "Las bacterias consumen oxígeno al degradar la materia orgánica." },
  "DQO|OD": { inversa: "La descomposición de lo vertido consume el oxígeno del agua." },
  "DQO|SATURACION": { inversa: "La descomposición de lo vertido consume el oxígeno del agua." },
  "COLIFORMESFECALES|OD": { inversa: "El oxígeno disminuye donde se reciben aguas residuales." },
  "COLIFORMESFECALES|SATURACION": { inversa: "El oxígeno disminuye donde se reciben aguas residuales." },
  "OD|TEMPERATURAAGUA": { inversa: "El agua cálida retiene menos oxígeno." },
  "PH|SATURACION": { directa: "Las algas producen oxígeno y consumen CO₂, lo que eleva el pH." },
  "OD|PH": { directa: "Las algas producen oxígeno y consumen CO₂, lo que eleva el pH." },
  "SOLIDOSSUSPENDIDOS|TURBIEDAD": { directa: "Las dos miden partículas en suspensión: la turbiedad permite estimar los sólidos." },
  "FOSFOROTOTAL|SOLIDOSSUSPENDIDOS": { directa: "El fósforo se transporta adherido al sedimento: es compatible con erosión del suelo." },
  "FOSFOROTOTAL|TURBIEDAD": { directa: "El fósforo se transporta adherido al sedimento: es compatible con erosión del suelo." },
  "COLIFORMESFECALES|SOLIDOSSUSPENDIDOS": { directa: "La escorrentía arrastra sedimento y bacterias, o las crecientes remueven el lecho." },
  "COLIFORMESFECALES|TURBIEDAD": { directa: "La escorrentía arrastra sedimento y bacterias, o las crecientes remueven el lecho." },
  "DQO|SOLIDOSSUSPENDIDOS": { directa: "Una parte de la materia oxidable se transporta en partículas." },
  "CONDUCTIVIDAD|DUREZA": { directa: "La mayor parte de las sales disueltas son de calcio y magnesio, que aporta la roca." },
  "ALCALINIDAD|CONDUCTIVIDAD": { directa: "La mayor parte de las sales disueltas son bicarbonatos, que aportan las rocas calizas o el agua subterránea." },
  "ALCALINIDAD|DUREZA": { directa: "Las dos dependen del calcio y el magnesio que aporta la roca." },
  "CONDUCTIVIDAD|SOLIDOSSUSPENDIDOS": { directa: "Las sales y el sedimento se incorporan a la vez: es compatible con vertimientos o con minería.", inversa: "En aguas altas la escorrentía diluye las sales y arrastra sedimento." },
  "CONDUCTIVIDAD|TURBIEDAD": { directa: "Las sales y el sedimento se incorporan a la vez: es compatible con vertimientos o con minería.", inversa: "En aguas altas la escorrentía diluye las sales y arrastra sedimento." },
  "CONDUCTIVIDAD|DBO5": { directa: "Las aguas residuales aportan sales además de materia orgánica." },
  "CONDUCTIVIDAD|DQO": { directa: "Las aguas residuales aportan sales además de materia oxidable." },
  "COLIFORMESFECALES|CONDUCTIVIDAD": { directa: "Las aguas residuales aportan sales además de bacterias." },
  "CONDUCTIVIDAD|NITROGENOTOTAL": { directa: "El amonio y los nitratos de las aguas residuales aumentan la conductividad." },
  "DBO5|NITRATOS": { inversa: "Con alta materia orgánica y bajo oxígeno, el nitrógeno permanece como amonio y no pasa a nitrato." },
  "NITRATOS|OD": { directa: "El nitrato se forma con oxígeno: aparece donde el agua se recupera.", inversa: "El nitrato se incorpora con vertimientos que también consumen oxígeno." },
};

const INDICES = new Set(["ICA7", "ICOMI", "ICOMO", "ICOSUS"]);

export function deAsociaciones(as: Asociacion[], c: Contexto, nombre: (codigo: string) => string): Inferencia {
  const propio = sustancia(c.p.codigo);
  const claras = as.filter((a) => a.clara);
  const [primera] = as;
  const fuerza = (rho: number) => (Math.abs(rho) >= 0.7 ? "fuerte" : Math.abs(rho) >= 0.4 ? "moderada" : "débil");
  const sentido = (rho: number) => (rho > 0 ? "aumentan y disminuyen a la vez" : "cuando uno aumenta, el otro disminuye");
  const comun = {
    evidencia: hechos(
      `Se ${as.length === 1 ? "comparó" : "compararon"} ${plural(as.length, "parámetro", "parámetros")} ${as.length === 1 ? "medido" : "medidos"} ${c.continua ? "el mismo día y en la misma estación" : "en la misma muestra"}; ${claras.length === 0 ? "ninguno muestra una relación comprobada" : claras.length === 1 ? "uno muestra una relación comprobada" : `${claras.length} muestran una relación comprobada`}.`,
      ...claras.slice(0, 3).map((a) => `${mayuscula(nombre(a.parametro))}: relación ${fuerza(a.rho)} (${conSigno(a.rho)} en una escala de −1 a +1) en ${a.n.toLocaleString("es-CO")} pares de datos; ${sentido(a.rho)}.`),
      claras.length === 0 && `La más alta es con ${nombre(primera.parametro)} (${conSigno(primera.rho)} en una escala de −1 a +1), por debajo de lo necesario para darla por comprobada.`,
    ),
    pruebas: cifras(...(claras.length ? claras.slice(0, 4) : [primera]).map((a): [string, string] => [`Spearman, ${nombre(a.parametro)}`, `ρ = ${conSigno(a.rho)}; n = ${a.n.toLocaleString("es-CO")}`])),
    alcance: "Una relación se da por comprobada con ρ de ±0,20 o más y p menor de 0,05 tras la corrección de Bonferroni. El cambio simultáneo de dos parámetros no demuestra una relación de causa.",
  };
  if (claras.length === 0) return { ...comun, sintesis: `Los valores de ${deNombre(c.p)} no varían junto con los de ningún otro parámetro medido.`, ...sigue("los demás parámetros medidos no permiten explicar sus cambios.", "se recomienda ampliar el número de datos o incorporar otras variables a la medición."), texto: "Sus cambios no coinciden con los de los demás parámetros de la estación. Es compatible con varias fuentes de peso similar, con una causa local o con un número de datos insuficiente para comprobar la relación." };
  if (INDICES.has(propio))
    return {
      ...comun,
      sintesis: `El ${deNombre(c.p)} cambia sobre todo con ${lista(claras.slice(0, 2).map((a) => nombre(a.parametro)))}.`,
      ...sigue("esas variables son las que permiten anticipar los cambios del índice.", "se recomienda priorizar su medición en cada campaña de muestreo."),
      texto: "El índice se calcula con varias de estas variables, de modo que una parte de la relación es propia de la fórmula. Las de mayor correlación son las que explican sus cambios de una muestra a otra.",
      fuentes: undefined,
    };
  const frases = claras.slice(0, 4).map((a) => {
    const causa = PAREJAS[[propio, a.parametro].sort().join("|")]?.[a.rho > 0 ? "directa" : "inversa"];
    return `${mayuscula(nombre(a.parametro))}: ${causa ? minuscula(causa) : (a.rho > 0 ? "cambia en el mismo sentido, lo que es compatible con una fuente o una condición común." : "cambia en sentido contrario, relación no usual entre estos parámetros.")}`;
  });
  const oxigeno = familia(c.p) === "organica" || familia(c.p) === "oxigeno";
  return { ...comun, sintesis: `La correlación más alta de ${deNombre(c.p)} es con ${nombre(claras[0].parametro)}: ${sentido(claras[0].rho)}.`, ...sigue("los parámetros relacionados pueden compartir una fuente o una condición, sin que esto demuestre una causa.", "se recomienda analizarlos en conjunto y verificar la posible fuente en campo."), texto: frases.join(" "), fuentes: c.p.red === "AIRE" ? [FUENTES.aerosol] : oxigeno ? [FUENTES.metcalf, FUENTES.streeter] : undefined };
}

/** `enunciado`: el título de la inferencia; `cruce`: los datos que se relacionan; `calculo`, lo que se hace con ellos. */
export type InferenciaDe = Inferencia & { titulo: string; enunciado: string; cruce: string; calculo: string; grafica?: Grafica };

/**
 * Por título de cada resultado: el enunciado de la inferencia (qué se estima o compara, de qué variable y con qué datos),
 * los datos que se relacionan y qué se calcula con ellos.
 */
function datosCruzados(m: Mineria, c: Contexto): Record<string, [enunciado: string, cruce: string, calculo: string]> {
  const x = deNombre(c.p);
  const X = mayuscula(x);
  const dato = mayuscula(c.continua ? (c.p.acumulado ? `${x} del día` : `${x} diario`) : `${x} de cada muestra`);
  const datos = c.continua ? "datos diarios" : "muestras de campo";
  const f = familia(c.p);
  const lluvia = c.p.acumulado === true;
  return {
    "Evolución anual": [
      `Estimación de la tendencia anual de ${x} a partir de ${lluvia ? "la lluvia" : c.continua ? "los promedios" : "las medianas"} de cada año`,
      `${X} de cada año × los años del periodo`,
      "Se evalúa si los valores anuales presentan una tendencia sostenida, diferente de la variación habitual.",
    ],
    "Comportamiento mensual": [
      f === "lluvia" ? "Identificación de las temporadas de lluvia a partir del total de cada mes" : `Comparación de ${x} entre los meses del año a partir de ${datos}`,
      `${dato} × mes del año`,
      f === "lluvia" ? "Se comparan los doce meses para ubicar las temporadas de lluvia y las secas." : f === "particulas" ? "Se comparan los doce meses para ubicar la temporada más alta y relacionarla con lluvia, ventilación y quemas." : "Se comparan los doce meses para establecer si existe una temporada recurrente.",
    ],
    "Comportamiento semanal": [
      `Comparación de ${x} entre ${FUENTE_HUMANA.has(f) ? "días hábiles y fines de semana" : "los siete días de la semana"} a partir de ${datos}`,
      `${dato} × día de la semana`,
      FUENTE_HUMANA.has(f) ? "Se comparan los días hábiles con sábados y domingos para establecer si la concentración cambia cuando disminuye la actividad." : "Se comparan los siete días: en una variable del clima deberían ser iguales.",
    ],
    "Contraste entre días con y sin precipitación": [
      `Contraste de ${x} entre días con lluvia y sin lluvia medidos en la misma estación`,
      `${dato} × lluvia del mismo día en la misma estación`,
      "Se separan los días con lluvia y sin ella para establecer si la lluvia modifica la concentración.",
    ],
    "Excedencias del límite diario": [
      `Estimación de la frecuencia de días con ${x} por encima del límite de la Resolución 2254`,
      `${dato} × límite de la Resolución 2254 de 2017`,
      "Se cuentan los días sobre el límite por mes, para establecer si se concentran en una temporada.",
    ],
    "Proporción de PM2.5 en el PM10": [
      "Comparación de la fracción fina y la fracción gruesa a partir de la proporción de PM2.5 en el PM10",
      "PM2.5 × PM10 del mismo día",
      "Se divide el PM2.5 entre el PM10 para establecer la fracción predominante. El resultado no identifica las fuentes.",
    ],
    "Anomalía mensual frente a los años anteriores": [
      `Estimación de la anomalía mensual de ${x} frente al promedio de los años anteriores`,
      "Cada mes × el mismo mes de años anteriores y El Niño o La Niña (NOAA)",
      "Se compara cada mes con lo usual de ese mes y se revisa si coincide con El Niño o La Niña.",
    ],
    "Muestras por categoría del ICA7": [
      "Estimación del cambio de la calidad del agua a partir del ICA7 de cada muestra",
      "Categoría ICA7 (IDEAM) de cada muestra × año de muestreo",
      "Se clasifica cada muestra con el ICA7, se comparan el primer y el último año y se reparte el cambio entre las siete variables.",
    ],
    "Variables que determinan el ICA7": [
      "Identificación de las variables que más reducen la calidad del agua según el ICA7",
      "ICA7 × subíndice de cada una de sus siete variables",
      "Se calcula la reducción del índice que corresponde a cada variable.",
    ],
    "Calendario del ICA del aire": [
      `Identificación del mes con más ${x} de los últimos doce a partir del dato diario`,
      `${dato} × categorías del ICA del aire (Resolución 2254 de 2017)`,
      "Se clasifica cada día de los últimos doce meses y se busca el mes más desfavorable.",
    ],
    "Serie mensual": [
      `Asociación entre los meses de valores más altos de ${x} y las fases de El Niño y La Niña`,
      `${X} de cada mes × fechas de El Niño y La Niña (NOAA)`,
      "Se toman los meses más altos de la serie y se revisa si ocurrieron durante El Niño o La Niña.",
    ],
    "Valores atípicos": [
      `Identificación de registros atípicos de ${x} frente al valor central de la serie`,
      `${dato} × el valor usual de la serie${m.conjunto ? " × las demás estaciones" : ""}`,
      `Se identifican los valores muy alejados de lo usual y se revisa si se concentran en ${m.conjunto ? "varias estaciones a la vez" : "algún mes"}.`,
    ],
    // La frecuencia solo se estima con diez años completos o más en una estación.
    "Días de mayor precipitación": m.retorno
      ? [
          "Estimación de la frecuencia de las lluvias máximas diarias a partir del máximo de cada año",
          "Lluvia máxima diaria de cada año × frecuencia con que se repite",
          "Se toma el día más lluvioso de cada año y se estima su periodo de retorno, en años.",
        ]
      : ["Identificación del día de mayor lluvia a partir del total diario", "Lluvia de cada día × días del periodo", "Se toman los días con más lluvia y se compara el mayor con la lluvia de un año."],
    "Comparación de estaciones": [
      `Comparación de ${x} entre estaciones a partir del último año con datos`,
      `${X} del último año × las demás estaciones`,
      "Se ordenan las estaciones y se calcula la diferencia entre la de mayor y la de menor valor.",
    ],
    "Asociación con otros parámetros": [
      `Correlación entre ${x} y los demás parámetros medidos ${c.continua ? "el mismo día" : "en la misma muestra"}`,
      `${dato} × otros parámetros ${c.continua ? "el mismo día y en la misma estación" : "en la misma muestra"}`,
      "Se compara con los demás parámetros: si aumentan a la vez, pueden compartir una fuente o una condición.",
    ],
    "El Niño y La Niña": [
      `Comparación de ${x} entre los meses de El Niño, de La Niña y neutros`,
      `${X} de cada mes × índice ONI de El Niño y La Niña (NOAA)`,
      "Se comparan los meses de El Niño, de La Niña y neutros frente a lo usual de cada mes.",
    ],
  };
}

/** La inferencia de cada resultado que tiene la pantalla y la gráfica que la respalda, en el mismo orden de las tarjetas. */
export function inferenciasDe(m: Mineria, comparadas: Comparada[], c: Contexto, nombre: (codigo: string) => string): InferenciaDe[] {
  const filas: [string, Inferencia | undefined | false | null, () => Grafica | undefined][] = [
    ["Evolución anual", deTendencia(m, c), () => graficas.anual(m, c)],
    ["Comportamiento mensual", m.mes && deMeses(m, c), () => graficas.mensual(m, c, familia(c.p) === "particulas")],
    ["Comportamiento semanal", m.semana && deSemana(m, c), () => graficas.semanal(m)],
    ["Contraste entre días con y sin precipitación", m.lluvia && deLluvia(m, c), () => graficas.lluvia(m, c)],
    ["Excedencias del límite diario", m.excedencias !== null && m.excedencias.anios.length > 0 && deExcedencias(m, c), () => graficas.excedencias(m)],
    ["Proporción de PM2.5 en el PM10", m.proporcion.length > 0 && deProporcion(m), () => graficas.proporcion(m)],
    ["Anomalía mensual frente a los años anteriores", m.desviaciones.length > 0 && deDesviaciones(m, c), () => graficas.desviaciones(m)],
    ["Muestras por categoría del ICA7", m.categorias.length > 0 && deCategorias(m), () => graficas.categorias(m)],
    ["Variables que determinan el ICA7", m.aportes && deAportes(m), () => graficas.aportes(m)],
    ["Calendario del ICA del aire", m.calendario.length > 0 && deCalendario(m, c), () => graficas.calendario(mesesDelCalendario(m), c)],
    ["Serie mensual", m.meses.length > 0 && deHistorico(m, c), () => graficas.historico(m, c)],
    [c.p.acumulado ? "Días de mayor precipitación" : "Valores atípicos", m.dias > 0 && deAtipicos(m, c), () => (c.p.acumulado ? graficas.maximos(m, c) : graficas.atipicos(m))],
    ["Comparación de estaciones", deComparacion(comparadas, c), () => graficas.comparacion(comparadas, c, FRENTE_A_LA_MENOR.has(familia(c.p)))],
    ["Asociación con otros parámetros", m.asociaciones.length > 0 && deAsociaciones(m.asociaciones, c, nombre), () => graficas.asociacion(m, nombre)],
    ["El Niño y La Niña", m.efectoEnso && deEnso(m, c), () => graficas.enso(m)],
  ];
  const cruces = datosCruzados(m, c);
  return filas.flatMap(([titulo, i, grafica]) => {
    if (!i) return [];
    const [enunciado, cruce, calculo] = cruces[titulo];
    return [{ titulo, cruce, calculo, ...i, enunciado: pulirIndices(enunciado), sintesis: pulirIndices(i.sintesis), significado: pulirIndices(i.significado), seguimiento: pulirIndices(i.seguimiento), evidencia: i.evidencia.map(pulirIndices), texto: pulirIndices(i.texto), grafica: grafica() }];
  });
}
