import { FRACCION_MES, calcularIca, type Parametro } from "@/lib/red-monitoreo";
import { sustancia, type Comparada, type Mineria } from "@/lib/red-monitoreo-analisis";
import { concentracion, temporadas, type Asociacion, type VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { categoriaAgua, CATEGORIAS_AGUA, losDias, media, MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, enEstacion, fechaTexto, lista, mayuscula, plural, porcentaje, signo, valorP, type Contexto } from "@/lib/red-monitoreo-formato";
import * as graficas from "@/lib/red-monitoreo-inferencias-graficas";
import { desviacion, VARIABLES } from "@/lib/red-monitoreo-indicadores";
import type { Grafica } from "@/lib/red-monitoreo-inferencias-graficas";
import historico from "@/lib/red-monitoreo-incendios-historico.json";
import { claveMes, type Enso, type FaseEnso } from "@/lib/red-monitoreo-oni";

export type Cifra = { nombre: string; valor: string };

/**
 * Explicación técnica más probable de un resultado, elegida con las cifras del análisis y no con una regla fija por
 * parámetro. Es una hipótesis: por eso se redacta como compatibilidad y se citan las fuentes. `sintesis` es la conclusión;
 * `cifras`, los valores que la sustentan, legibles sin estadística; `texto`, la explicación en lenguaje directo; `pruebas`,
 * los estadísticos; `alcance`, hasta dónde permiten llegar los datos. Las dos últimas se muestran plegadas.
 */
export type Inferencia = { sintesis: string; cifras: Cifra[]; pruebas?: Cifra[]; texto: string; alcance: string; fuentes?: string[] };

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
  lenschow: "Lenschow et al. (2001), Atmospheric Environment 35, S23-S33",
  aerosol: "Seinfeld y Pandis (2016), Atmospheric Chemistry and Physics, Wiley",
  metcalf: "Metcalf & Eddy, Ingeniería de aguas residuales",
  ica7: "IDEAM, hoja metodológica del Índice de calidad del agua en corrientes superficiales (ICA)",
  streeter: "Streeter y Phelps (1925), modelo de oxígeno disuelto",
};

/** «El PM2.5», «El dióxido de nitrógeno». */
const elParametro = (p: Parametro) => {
  const nombre = p.nombre.replace(/^Material particulado /, "").replace(/,.*$/, "");
  return `El ${/^PM/.test(nombre) ? nombre : nombre[0].toLowerCase() + nombre.slice(1)}`;
};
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
const familia = (p: Parametro): Familia => FAMILIAS[sustancia(p.codigo)];

/** Causas que explican un aumento o una disminución sostenidos. */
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
  lluvia: { sube: "la variabilidad climática de varios años, en la que pesan El Niño y La Niña", baja: "la variabilidad climática de varios años, en la que pesan El Niño y La Niña" },
  temperatura: { sube: "el calentamiento de la región, sumado al de las superficies construidas si el entorno de la estación se urbanizó", baja: "un cambio en el entorno o en el instrumento, porque el calentamiento de la región actúa en sentido contrario" },
  humedad: { sube: "años más lluviosos", baja: "años más secos o más cálidos: con la misma cantidad de vapor de agua, el aire caliente tiene menos humedad relativa" },
  organica: { sube: "más aguas residuales sin tratamiento o caudales más bajos, que las diluyen menos", baja: "menos vertimientos (interceptores, tratamiento) o caudales más altos, que los diluyen más" },
  solidos: { sube: "más erosión, movimiento de tierras, extracción de material o minería aguas arriba", baja: "caudales más bajos, que arrastran menos sedimento, o control de la erosión" },
  sales: { sube: "caudales más bajos, que diluyen menos las sales del suelo, o vertimientos con sales disueltas", baja: "más lluvia, que diluye las sales" },
  oxigeno: { sube: "menos materia orgánica en el agua o una corriente con más turbulencia, que toma oxígeno del aire", baja: "más materia orgánica, que consume oxígeno, o agua más cálida, que retiene menos" },
  indiceAgua: { sube: "menos carga contaminante o caudales más altos, que la diluyen", baja: "más carga contaminante o caudales más bajos, que la diluyen menos" },
  ph: { sube: "crecimiento de algas o aportes alcalinos", baja: "descomposición de materia orgánica o drenaje ácido" },
  temperaturaAgua: { sube: "aire más cálido, menos sombra en la ribera o caudales más bajos", baja: "caudales más altos o muestreos a horas más frescas" },
  caudal: { sube: "años más lluviosos", baja: "años más secos o más captación de agua aguas arriba" },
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

const FUENTE_HUMANA = new Set<Familia>(["particulas", "gas", "ozono"]);
/** Contaminantes que se reparten entre el fondo común de la jurisdicción y el aporte de cada sitio. */
const CON_FONDO = new Set<Familia>(["particulas", "gas"]);
/** Concentraciones: su distribución tiene una cola hacia los valores altos. */
const ASIMETRICA = new Set<Familia>(["particulas", "gas", "ozono", "organica", "solidos", "sales", "caudal"]);

const nombreMes = (x: { anio: number; mes: number }) => `${MESES[x.mes]} de ${x.anio}`;
/** «Las dos miden…» pasa a «las dos miden…»; las siglas se conservan. */
const minuscula = (t: string) => (/^[A-ZÁÉÍÓÚ]([a-záéíóú]|$| )/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const mesCorto = (x: { anio: number; mes: number }) => `${MESES[x.mes].slice(0, 3)}. ${x.anio}`;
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
  const valores = m.anios.map((a) => a.valor);
  const nivel = media(valores);
  const ultimo = m.anios[m.anios.length - 1];
  const cambio = (n: number) => signo(n, numero(Math.abs(n)));
  const relativo = `${numero(Math.round(Math.abs(t.porAnio / nivel) * 1000) / 10)} %`;
  const dominados = (fase: FaseEnso) => m.anios.filter((a) => MESES.filter((_, mes) => faseDe(m.enso, { anio: a.anio, mes })?.fase === fase).length >= 6).map((a) => a.anio);
  const [ninos, ninas] = [dominados("nino"), dominados("nina")];
  const clima =
    c.continua && ninos.length + ninas.length > 0 && m.anios.length <= 12
      ? `La serie incluye ${[ninos.length ? `años en que predominó El Niño (${lista(ninos.map(String))})` : "", ninas.length ? `años en que predominó La Niña (${lista(ninas.map(String))})` : ""].filter(Boolean).join(" y ")}: una parte de la diferencia entre años puede ser del clima${FUENTE_HUMANA.has(familia(c.p)) ? " y no de la emisión" : ""}.`
      : "";
  const comun = {
    cifras: cifras(
      ["Cambio promedio por año", `${cambio(t.porAnio)} ${c.unidad}`],
      ["Promedio de la serie", `${numero(nivel)} ${c.unidad}`],
      ["Años evaluados", `${t.anios} (${t.desde} a ${t.hasta})`],
      !m.conjunto && c.p.limiteAnual !== undefined && [`Año ${ultimo.anio} y límite anual`, `${numero(ultimo.valor)} y ${c.p.limiteAnual} ${c.unidad}`],
    ),
    pruebas: cifras(
      ["Pendiente de Sen, intervalo de confianza del 95 %", `${cambio(t.entre[0])} a ${cambio(t.entre[1])} ${c.unidad} por año`],
      [m.conjunto ? "Kendall regional" : "Mann-Kendall", `Z = ${conSigno(t.z)}; ${valorP(t.p)}`],
    ),
    fuentes: clima ? [FUENTES.oni] : undefined,
  };
  if (t.sentido === "estable")
    return {
      ...comun,
      sintesis: `Entre ${t.desde} y ${t.hasta} no hay un aumento ni una disminución sostenidos.`,
      texto: unir(`Unos años suben y otros bajan, sin una dirección que se mantenga. La variación entre un año y otro, de ${porcentaje(desviacion(valores) / nivel)}, pesa más que cualquier cambio de fondo.`, clima),
      alcance: t.anios < 10 ? `Con ${t.anios} valores anuales, la prueba solo detecta cambios grandes: no demuestra que la serie sea estable.` : `Con ${t.anios} valores anuales, un cambio sostenido mayor que el intervalo de confianza habría sido detectado.`,
    };
  const sube = t.sentido === "sube";
  const meta = c.p.limiteAnual2030;
  const falta = meta !== undefined && !sube && !m.conjunto && ultimo.valor > meta ? Math.ceil((ultimo.valor - meta) / -t.porAnio) : null;
  return {
    ...comun,
    sintesis: `${sube ? "Aumento" : "Disminución"} sostenid${sube ? "o" : "a"} de ${relativo} anual entre ${t.desde} y ${t.hasta}.`,
    texto: unir(`El cambio se mantiene a lo largo de la serie y no se explica por la variación normal entre un año y otro. Es compatible con ${TENDENCIA[familia(c.p)][sube ? "sube" : "baja"]}.`, clima, falta !== null && `Con ese ritmo, el promedio llegaría hacia ${ultimo.anio + falta} a ${meta} ${c.unidad}, nivel máximo permisible desde 2030.`),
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
  const comun = {
    cifras: cifras(
      ["Mes con el promedio más alto", `${MESES[alto]}, ${numero(xs[alto])} ${c.unidad}`],
      ["Mes con el promedio más bajo", `${MESES[bajo]}, ${numero(xs[bajo])} ${c.unidad}`],
      pci !== null ? ["Total anual medio", `${numero(total)} ${c.unidad}`] : razon !== null && razon < 100 && ["El más alto frente al más bajo", `${numero(razon)} veces`],
    ),
    pruebas: cifras(
      m.pMes && ["Kruskal-Wallis", `H = ${decimales(m.pMes.valor, 1)}; ${valorP(m.pMes.p)}`],
      epsilon !== null && ["Variación debida al mes (ε²)", porcentaje(epsilon)],
      pci !== null && ["Índice de concentración de Oliver", decimales(pci, 1)],
    ),
    alcance: unir(`Cada mes es el promedio de ${plural(anios, "año", "años")}, con los meses que tienen dato válido en el 75 % de los días o más.`, anios < 5 ? NOTA_SERIE_CORTA : epsilon !== null && `El ${porcentaje(1 - epsilon)} de la variación corresponde a diferencias entre un año y otro.`),
  };
  if (!m.pMes || m.pMes.p >= 0.05)
    return { ...comun, sintesis: "No hay una temporada que se repita cada año.", texto: `La diferencia entre los meses no supera la que hay entre un año y otro. Los valores altos responden a eventos de cada año${FUENTE_HUMANA.has(f) ? " y a la emisión local" : ""}, más que a la época.` };
  const picos = temporadas(xs);
  if (pci !== null) {
    const reparto = pci <= 10 ? "La lluvia se reparte de manera uniforme en el año." : pci <= 15 ? "La lluvia se concentra de forma moderada en esos meses." : pci <= 20 ? "La lluvia se reparte de manera irregular en el año." : "La mayor parte de la lluvia cae en pocos meses.";
    const bimodalAndino = picos.length === 2 && picos[0] >= 2 && picos[0] <= 5 && picos[1] >= 8 && picos[1] <= 10;
    return {
      ...comun,
      sintesis: `${picos.length === 2 ? "Dos temporadas de lluvia al año (régimen bimodal)" : picos.length === 1 ? "Una temporada de lluvia al año" : "Lluvia sin temporadas definidas"}${picos.length ? `, con máximo en ${lista(picos.map((i) => MESES[i]))}` : ""}.`,
      texto: `${bimodalAndino ? "Las dos temporadas corresponden al paso de la Zona de Confluencia Intertropical (ZCIT), la franja de nubes y lluvia que cruza la región Andina dos veces al año: hacia el norte en el primer semestre y hacia el sur en el segundo. Los meses secos son aquellos en que está más lejos." : "En la región Andina lo usual son dos temporadas de lluvia, de marzo a junio y de septiembre a noviembre. Esta serie no las reproduce, lo que es compatible con un efecto del relieve: altitud, orientación de la ladera y vientos del valle."} ${reparto}`,
      fuentes: [FUENTES.oliver],
    };
  }
  if (f === "particulas") {
    const primeros = alto >= 1 && alto <= 3;
    const temporada = media(xs.slice(1, 4)) / media(xs.filter((_, i) => i < 1 || i > 3)) - 1;
    return {
      ...comun,
      sintesis: primeros ? `El máximo de ${MESES[alto]} coincide con la temporada de quemas y de menor ventilación.` : `El máximo de ${MESES[alto]} está fuera de la temporada de quemas: apunta a una causa local.`,
      texto: primeros
        ? `${desdeElPeriodo(m, `El promedio de febrero a abril es ${porcentaje(temporada)} ${temporada > 0 ? "mayor" : "menor"} que el del resto del año.`)} Dos causas probables: menor ventilación (inversión térmica) y humo de las quemas de la Orinoquía que el viento trae hacia la jurisdicción de la CDMB. En esos tres meses cae el ${porcentaje(QUEMAS)} de los incendios que detectó el satélite a 300 km o menos, de ${ARCHIVO_INCENDIOS}.`
        : `Entre las causas probables están fuentes cercanas a la estación y el polvo de los meses secos${alto >= 5 && alto <= 7 ? ", además del polvo del Sahara, frecuente a mitad de año" : ""}.`,
      alcance: unir(comun.alcance, primeros && "La medición no separa el humo que llega de otras zonas de la emisión local. Para separarlos se requiere la trayectoria de las masas de aire o la composición química de las partículas."),
      fuentes: primeros ? [FUENTES.quemas, FUENTES.transporte, FUENTES.eca] : [FUENTES.transporte],
    };
  }
  const explicacion: Partial<Record<Familia, string>> = {
    ozono: "El ozono no sale directamente de una fuente: se forma en el aire cuando la radiación solar actúa sobre los gases de vehículos e industrias. Es más alto en los meses con más sol y más bajo en los nublados y lluviosos.",
    gas: "Los vehículos emiten una cantidad similar durante todo el año. La diferencia entre meses es compatible con la ventilación: cuando el aire se mezcla en una capa de menor altura, la misma emisión produce una concentración más alta.",
    temperatura: "Cerca del ecuador la radiación solar cambia poco durante el año. La diferencia depende de las nubes y la lluvia: los meses secos son los más cálidos.",
    humedad: "La humedad sube en los meses de lluvia y baja en los más cálidos.",
    caudal: "El caudal sigue a la temporada de lluvias con un retraso, porque una parte del agua se infiltra en el suelo y llega después al cauce.",
  };
  return { ...comun, sintesis: `Temporada definida, con máximo en ${MESES[alto]}.`, texto: explicacion[f] ?? "El comportamiento se repite cada año y responde a la época climática." };
}

export function deSemana(m: Mineria, c: Contexto): Inferencia {
  const xs = m.semana!;
  const f = familia(c.p);
  const habiles = media(xs.slice(0, 5));
  const domingo = xs[6] / habiles - 1;
  const significativa = m.pSemana !== null && m.pSemana.p < 0.05;
  const claro = significativa && Math.abs(domingo) >= 0.03;
  const casiIgual = Math.abs(domingo) < 0.005 ? "es igual al" : `se aparta solo ${porcentaje(domingo)} del`;
  const meteorologica = f === "temperatura" || f === "humedad";
  const semanas = m.pSemana?.n;
  const comun = {
    cifras: cifras(
      ["Promedio de lunes a viernes", `${numero(habiles)} ${c.unidad}`],
      ["Promedio de los sábados", `${numero(xs[5])} ${c.unidad} (${enPorcentaje(xs[5] / habiles - 1)})`],
      ["Promedio de los domingos", `${numero(xs[6])} ${c.unidad} (${enPorcentaje(domingo)})`],
    ),
    pruebas: cifras(
      m.pSemana && ["Friedman", `Q = ${decimales(m.pSemana.valor, 1)}; ${valorP(m.pSemana.p)}`],
      semanas !== undefined && ["Semanas completas", semanas.toLocaleString("es-CO")],
    ),
    alcance: semanas === undefined ? "La serie no reúne semanas completas suficientes para la prueba de Friedman: el resultado es descriptivo." : `Se comparan los siete días de una misma semana, de modo que la época del año no influye.${m.pSemana!.valor / (semanas * 6) < 0.1 && claro ? " El ciclo existe en el promedio y muchas semanas no lo siguen." : ""}`,
  };
  const [alto, bajo] = [xs.indexOf(Math.max(...xs)), xs.indexOf(Math.min(...xs))];
  if (!claro && significativa && !meteorologica && (xs[alto] - xs[bajo]) / habiles >= 0.1)
    return {
      ...comun,
      sintesis: "Los domingos no bajan: no se observa el efecto de los días hábiles.",
      texto: `${desdeElPeriodo(m, `El promedio de los ${losDias(alto)} es ${porcentaje(xs[alto] / xs[bajo] - 1)} más alto que el de los ${losDias(bajo)}.`)} Es compatible con contaminación que se acumula varios días y con fuentes que no siguen la jornada laboral.`,
    };
  if (!claro)
    return {
      ...comun,
      sintesis: meteorologica ? "Los siete días son similares, como se espera en una variable del clima." : "Los siete días son similares: no se observa el efecto de los días hábiles.",
      texto: meteorologica
        ? "El estado del tiempo no depende del calendario de actividades."
        : `${significativa ? `El promedio de los domingos ${casiIgual} de lunes a viernes. ` : ""}Es compatible con que pese más la contaminación que llega de otras zonas, o de fuentes que operan todos los días, que la de los días hábiles.`,
    };
  if (f === "ozono")
    return domingo > 0
      ? { ...comun, sintesis: `El ozono sube ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "Los domingos circulan menos vehículos y hay menos óxido nítrico, el gas que consume ozono en las vías. Por eso el ozono sube aunque el tránsito baje. En estas condiciones, reducir solo los óxidos de nitrógeno puede aumentar el ozono en este sitio: también se deben reducir los compuestos orgánicos volátiles.", fuentes: [FUENTES.aerosol] }
      : { ...comun, sintesis: `El ozono baja ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "Los domingos hay menos gases del tránsito, que son los que forman el ozono. En estas condiciones, reducir los óxidos de nitrógeno también reduce el ozono.", fuentes: [FUENTES.aerosol] };
  if (meteorologica) return { ...comun, sintesis: "Diferencia entre días sin causa atmosférica conocida.", texto: "El estado del tiempo no depende del calendario. La diferencia es compatible con el calor que generan las actividades cercanas o con una condición del instrumento o del sitio." };
  return domingo < 0
    ? {
        ...comun,
        sintesis: `${elParametro(c.p)} baja ${porcentaje(domingo)} los domingos: pesan el tránsito y la industria.`,
        texto: `El clima es en promedio igual los siete días, así que la diferencia de ${numero(habiles - xs[6])} ${c.unidad} se atribuye al tránsito, la industria y las obras. El aporte de esas fuentes es mayor que esa diferencia, porque los domingos disminuyen sin detenerse.`,
        fuentes: f === "particulas" ? [FUENTES.eca] : undefined,
      }
    : { ...comun, sintesis: `${elParametro(c.p)} sube ${porcentaje(domingo)} los domingos: apunta a fuentes de fin de semana.`, texto: "Es lo contrario de lo que producen el tránsito y la industria. Es compatible con fuentes cercanas a la estación, como asados, quemas a cielo abierto o eventos." };
}

export function deLluvia(m: Mineria, c: Contexto): Inferencia {
  const l = m.lluvia!;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const fina = c.p.codigo === "PM25";
  const k = m.conjunto?.lluvia;
  const nulo = k ? k.igual >= k.baja + k.sube : l.p >= 0.05 || Math.abs(cambio) < 0.05;
  const comun = {
    cifras: cifras(
      ["Días con 1 mm o más", k ? `${numero(l.conLluvia)} ${c.unidad}` : `${numero(l.conLluvia)} ${c.unidad} (${plural(l.diasCon, "día", "días")})`],
      ["Días con menos de 1 mm", k ? `${numero(l.sinLluvia)} ${c.unidad}` : `${numero(l.sinLluvia)} ${c.unidad} (${plural(l.diasSin, "día", "días")})`],
      ["Diferencia", `${signo(l.conLluvia - l.sinLluvia, numero(Math.abs(l.conLluvia - l.sinLluvia)))} ${c.unidad} (${enPorcentaje(cambio)})`],
      k && ["Estaciones donde baja, sube o no cambia", `${k.baja}, ${k.sube} y ${k.igual}`],
    ),
    pruebas: cifras(!k && ["Mann-Whitney", valorP(l.p)], !k && ["Probabilidad de superioridad", decimales(l.superioridad)]),
    fuentes: [FUENTES.aerosol],
    alcance: `La concentración y la lluvia son de la misma estación y de la misma fecha. El promedio de 24 horas reúne horas con lluvia y sin ella, lo que atenúa la diferencia${nulo ? "" : ", y la comparación no descuenta la época del año"}.`,
  };
  if (nulo)
    return {
      ...comun,
      sintesis: desdeElPeriodo(m, `la lluvia no redujo de forma apreciable ${elParametro(c.p).replace(/^El /, "el ")}.`),
      texto: fina
        ? "La lluvia limpia poco las partículas más pequeñas: son tan livianas que el aire las desvía alrededor de las gotas. La emisión del mismo día repone además las que se retiran."
        : "La lluvia sí arrastra las partículas gruesas, pero el polvo vuelve a levantarse cuando se secan las vías, dentro del mismo día.",
    };
  const sintesis = desdeElPeriodo(m, `${elParametro(c.p)} es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} los días con 1 mm de lluvia o más.`);
  return cambio < 0
    ? { ...comun, sintesis, texto: `Con lluvia, las vías mojadas no levantan polvo, las gotas arrastran partículas y el aire se mezcla mejor. ${fina ? "En el PM2.5 pesa más la mezcla del aire, porque las gotas capturan poco las partículas pequeñas." : "En las partículas gruesas pesa más que las vías mojadas no levanten polvo."}` }
    : { ...comun, sintesis, texto: "Es compatible con días húmedos y de poca ventilación: las partículas absorben agua y aumentan de masa, y el aire se mezcla menos bajo el cielo cubierto. También puede deberse a que la lluvia y las concentraciones altas coinciden en la misma época." };
}

export function deExcedencias(m: Mineria, c: Contexto): Inferencia | undefined {
  const { anios, porMes, repite, racha } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  const validos = anios.reduce((s, a) => s + a.validos, 0);
  const base = dias / validos;
  const conDias = anios.filter((a) => a.dias > 0);
  const sigue = repite.de >= 5 ? repite.dias / repite.de : 0;
  const limite = c.p.limite!;
  const comun = {
    cifras: cifras(
      ["Nivel máximo permisible", `${limite.valor.toLocaleString("es-CO")} ${c.unidad} en ${c.p.exposicion ?? "24 horas"}`],
      ["Días sobre el límite", `${dias.toLocaleString("es-CO")} de ${validos.toLocaleString("es-CO")} (${decimales(base * 100, 1)} %)`],
      dias > 0 && ["Por año", conDias.length <= 4 ? conDias.map((a) => `${a.anio}: ${a.dias}`).join(" · ") : `máximo ${Math.max(...anios.map((a) => a.dias))} en ${conDias.reduce((x, a) => (a.dias > x.dias ? a : x)).anio}`],
      racha && racha.dias > 1 && ["Días seguidos sobre el límite", `${racha.dias}, desde el ${fechaTexto(racha.desde)}`],
    ),
    alcance: `${m.conjunto ? "Un día cuenta una sola vez, cuando al menos una estación supera el límite. " : ""}Se comparan días con 18 horas válidas o más. El límite aplica a cada punto de medición (Resolución 2254 de 2017, artículo 2).`,
  };
  if (dias === 0) return { ...comun, sintesis: `Ningún día superó el límite diario${enPeriodo(m)}.`, texto: "En ninguna época del año con datos la acumulación de contaminantes alcanzó el nivel máximo permisible." };
  const trimestre = MESES.map((_, i) => porMes[i] + porMes[(i + 1) % 12] + porMes[(i + 2) % 12]);
  const i = trimestre.indexOf(Math.max(...trimestre));
  const parte = trimestre[i] / dias;
  const agrupadas = dias >= 10 && sigue > base * 1.5;
  const estacional = parte >= 0.5 && dias >= 10;
  const meses = lista(MESES.filter((_, j) => porMes[j] > 0));
  return {
    ...comun,
    sintesis: estacional
      ? `El ${porcentaje(parte)} de los ${dias.toLocaleString("es-CO")} días sobre el límite${enPeriodo(m)} ocurrió entre ${MESES[i]} y ${MESES[(i + 2) % 12]}: es un problema de temporada.`
      : `${elParametro(c.p)} superó el límite diario ${plural(dias, "día", "días")}${enPeriodo(m)}, en ${meses}${dias < 10 ? ": son eventos puntuales" : ""}.`,
    texto: unir(
      estacional
        ? `Las fuentes locales emiten una cantidad similar durante el año. Que los días sobre el límite se concentren en un trimestre indica que pesan más el clima y la contaminación que llega de otras zonas.${i <= 2 ? " Es la temporada de quemas y de menor ventilación." : ""}`
        : dias < 10
          ? `${plural(dias, "día", "días")} no ${dias === 1 ? "alcanza" : "alcanzan"} para definir una temporada.`
          : "Los días se reparten durante el año, lo que es compatible con causas locales más que con una temporada.",
      agrupadas && `Los días sobre el límite tienden a venir seguidos: después de uno, la probabilidad de otro es de ${porcentaje(sigue)}, frente a ${decimales(base * 100, 1)} % en general. Es propio de periodos de varios días en que el aire se renueva poco.`,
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
  humedad: "El Niño trae menos lluvia y aire más cálido y seco; La Niña, lo contrario",
  caudal: "El Niño reduce los caudales, con un retraso de tres a cuatro meses; La Niña los aumenta",
  temperatura: "El Niño aumenta la temperatura porque hay menos nubes y menos lluvia; La Niña la reduce",
  particulas: "El Niño favorece las partículas en el aire: llueve menos, el suelo está más seco, hay más incendios y el aire se renueva menos. La Niña hace lo contrario",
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
    cifras: cifras(
      ["Meses comparados", `${ds.length} (${mesCorto(ds[0])} a ${mesCorto(ds[ds.length - 1])})`],
      ["Meses por encima de lo habitual", `${ds.filter((d) => d.cambio > 0).length} de ${ds.length}`],
      ["Mayor diferencia", `${nombreMes(extremo)}, ${enPorcentaje(extremo.cambio)}`],
      e && esperado !== undefined && [`Meses con ${FENOMENO[e.fase]}`, `${e.n} de ${ds.length}: ${episodios(m.enso, e.fase, claveMes(ds[0].anio, ds[0].mes), claveMes(ds[ds.length - 1].anio, ds[ds.length - 1].mes)).join("; ")}`],
    ),
    pruebas: cifras(
      ["Anomalía media", enPorcentaje(promedio)],
      ["Desviación entre meses", `${numero(Math.round(dispersion * 100))} puntos`],
      oni.length > 0 && ["ONI medio", `${conSigno(media(oni), 1)} °C`],
    ),
    alcance: unir("Lo habitual es el promedio del mismo mes en los años anteriores de la serie, con tres años como mínimo. No es la normal climatológica de 30 años.", e && esperado !== undefined && CRITERIO_ONI),
  };
  const tramo = `De ${nombreMes(ds[0])} a ${nombreMes(ds[ds.length - 1])}`;
  if (Math.abs(promedio) < 0.05) return { ...comun, sintesis: `${tramo}, el valor estuvo en su nivel habitual.`, texto: "Las diferencias hacia arriba y hacia abajo se compensan. No hay señal de un cambio reciente en las fuentes ni en el clima." };
  const sintesis = `${tramo}, el valor estuvo en promedio ${respectoA(promedio)} de lo habitual`;
  if (!e || !esperado) return { ...comun, sintesis: `${sintesis}.`, texto: `${esperado ? "Menos de la mitad de los meses transcurrió bajo El Niño o La Niña, de modo que el fenómeno no explica la diferencia. " : ""}Es compatible con ${TENDENCIA[f][promedio > 0 ? "sube" : "baja"]}.` };
  const fenomeno = FENOMENO[e.fase];
  const fuentes = [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : [])];
  if (Math.abs(promedio) <= dispersion) return { ...comun, sintesis: `${sintesis}, con meses muy distintos entre sí.`, texto: `${PORQUE_EL_NINO[f]}. En este periodo los meses difieren mucho entre sí, por lo que el efecto del fenómeno no se distingue.`, fuentes };
  const concuerda = Math.sign(promedio) === esperado * (e.fase === "nino" ? 1 : -1);
  return {
    ...comun,
    sintesis: `${sintesis}, ${concuerda ? "como se espera con" : "al contrario de lo que se espera con"} ${fenomeno}.`,
    texto: `${PORQUE_EL_NINO[f]}. ${
      concuerda ? "La diferencia va en el sentido esperado: el clima explica al menos una parte." : `La diferencia va en sentido contrario: otro factor pesa más que el fenómeno. ${f === "particulas" || f === "ozono" ? "Es compatible con una menor emisión o con mejor ventilación local." : f === "caudal" ? "Puede deberse al retraso con que responde la cuenca." : "Es compatible con la variabilidad local, que en montaña cambia de una ladera a otra."}`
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
    sintesis: !claro ? "El Niño y La Niña no producen un cambio comprobado." : `Con El Niño el valor está ${respectoA(nino)} de lo habitual; con La Niña, ${respectoA(nina)}.`,
    cifras: cifras(
      ["Diferencia con El Niño", `${enPorcentaje(nino)} (${plural(fNino.n, "mes", "meses")})`],
      ["Diferencia con La Niña", `${enPorcentaje(nina)} (${plural(fNina.n, "mes", "meses")})`],
      ...(primero ? fechasEnso(m, [{ anio: primero.anio, mes: 0 }, { anio: ultimo.anio, mes: 11 }]) : []),
    ),
    pruebas: cifras(e.prueba && ["Kruskal-Wallis", `H = ${decimales(e.prueba.valor, 1)}; ${valorP(e.prueba.p)}`], ["Correlación con el ONI (ρ)", conSigno(e.rho)]),
    texto: unir(
      PORQUE_EL_NINO[f] && `${PORQUE_EL_NINO[f]}.`,
      !claro ? "En esta serie, la diferencia entre uno y otro no supera la variación normal entre meses." : esperado === undefined ? "En esta serie, el valor cambia de forma comprobada entre uno y otro." : concuerda ? "Esta serie sigue ese comportamiento, de modo que el fenómeno ayuda a anticipar los meses siguientes." : "Esta serie muestra lo contrario: otro factor coincidió con los episodios.",
    ),
    alcance: unir("Cada mes se compara con el promedio del mismo mes, de modo que la época del año no influye.", m.meses.length < 15 && `La serie de ${m.meses.length} años contiene pocos episodios: el efecto puede confundirse con la tendencia${FUENTE_HUMANA.has(f) ? " o con cambios de la emisión" : ""}.`, CRITERIO_ONI),
    fuentes: [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : f === "particulas" ? [FUENTES.quemas] : [])],
  };
}

export function deProporcion(m: Mineria): Inferencia {
  const filas = m.proporcion;
  const [primero, ultimo] = [filas[0], filas[filas.length - 1]];
  const cambio = ultimo.valor - primero.valor;
  return {
    sintesis: `En ${ultimo.anio} ${ultimo.valor >= 60 ? "predominan las partículas finas, propias de la combustión" : ultimo.valor <= 40 ? "predominan las partículas gruesas, propias del polvo" : "hay mezcla de partículas de combustión y de polvo de vías"}.`,
    cifras: cifras(
      [`Parte fina en ${ultimo.anio} (PM2.5 en el PM10)`, `${decimales(ultimo.valor, 1)} %`],
      ["Partículas finas", `${decimales(ultimo.fina, 1)} µg/m³`],
      ["Partículas gruesas", `${decimales(ultimo.total - ultimo.fina, 1)} µg/m³`],
      filas.length > 1 && [`Cambio desde ${primero.anio}`, `${conSigno(cambio, 1)} puntos`],
    ),
    texto: unir(
      ultimo.valor >= 60
        ? "Las partículas finas salen de los motores y de las quemas, o se forman en el aire a partir de gases. Permanecen varios días en el aire, por lo que una parte llega de otras zonas."
        : ultimo.valor <= 40
          ? "Las partículas gruesas son polvo de vías, frenos, llantas, obras y suelo descubierto. Caen cerca de donde se levantan: el origen es sobre todo local."
          : "Ni las finas ni las gruesas dominan, condición propia de un sitio con tránsito y polvo de vías.",
      filas.length > 1 && Math.abs(cambio) >= 5 && `Desde ${primero.anio} aumentó la parte ${cambio > 0 ? "fina" : "gruesa"}: cambió la mezcla de fuentes.`,
    ),
    alcance: `Se calcula con los ${ultimo.n.toLocaleString("es-CO")} días de ${ultimo.anio} que tienen PM2.5 y PM10 válidos, y con años de 90 días comunes o más. Indica cómo se formaron las partículas, no qué fuente las emitió: para eso se requiere el análisis químico del filtro.`,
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
  if (filas.length < 2) return { sintesis: "Serie reciente sin meses suficientes para comparar.", cifras: [], texto: "Con menos de dos meses válidos no se distingue un episodio de la condición habitual.", alcance };
  const [alto, bajo] = [filas.reduce((x, f) => (f.valor > x.valor ? f : x)), filas.reduce((x, f) => (f.valor < x.valor ? f : x))];
  const veces = alto.valor / bajo.valor;
  const indices = m.calendario.map((d) => calcularIca(c.p.codigo, d.valor)!);
  const buenos = indices.filter((x) => x <= 50).length;
  return {
    sintesis: `El mes más desfavorable de los últimos doce fue ${nombreMes(alto)}.`,
    cifras: cifras(
      ["Mes más alto", `${nombreMes(alto)}, ${numero(alto.valor)} ${c.unidad}`],
      ["Mes más bajo", `${nombreMes(bajo)}, ${numero(bajo.valor)} ${c.unidad}`],
      ["Días en categoría Buena", `${buenos} de ${indices.length} (${porcentaje(buenos / indices.length)})`],
      ["ICA del aire máximo", numero(Math.max(...indices))],
    ),
    texto: veces >= 1.5 ? `Tuvo ${numero(veces)} veces la concentración del mes más bajo. Las fuentes locales cambian poco entre meses, así que la diferencia viene de la ventilación y de lo que llega de otras zonas.` : "La diferencia entre meses es moderada: es compatible con fuentes locales estables y sin episodios largos.",
    alcance,
  };
}

const ORIGEN: Record<VariableIca7, string> = {
  oxigeno: "consumo de oxígeno por materia orgánica o poca turbulencia, propio de tramos lentos con vertimientos",
  sst: "erosión, movimiento de tierras, extracción de material o minería",
  dqo: "vertimientos domésticos e industriales",
  conductividad: "sales disueltas del suelo, de vertimientos o de drenaje minero",
  nitrogenoFosforo: "exceso de nutrientes por detergentes, excretas o fertilizantes",
  ph: "drenaje ácido, vertimientos industriales o crecimiento de algas",
  coliformes: "aguas residuales domésticas sin desinfección o residuos de ganadería",
};

/** «la DQO», «los coliformes fecales». */
const conArticulo = (v: VariableIca7) => `${({ oxigeno: "el", ph: "el", sst: "los", coliformes: "los", dqo: "la", conductividad: "la", nitrogenoFosforo: "la" } satisfies Record<VariableIca7, string>)[v]} ${VARIABLES[v]}`;

const categoriaDe = (ica7: number) => CATEGORIAS_AGUA[categoriaAgua(ica7)].nombre;

export function deCategorias(m: Mineria): Inferencia | undefined {
  const a = m.aportes;
  if (!a) return undefined;
  const favorable = (f: Mineria["categorias"][number]) => (f.cuentas[3] + f.cuentas[4]) / f.cuentas.reduce((s, x) => s + x, 0);
  const [primero, ultimo] = [m.categorias[0], m.categorias[m.categorias.length - 1]];
  const cambio = favorable(ultimo) - favorable(primero);
  const [v] = a.variables;
  const muestras = m.categorias.flatMap((f) => f.cuentas).reduce((s, x) => s + x, 0);
  const criticas = m.categorias.reduce((s, f) => s + f.cuentas[0] + f.cuentas[1], 0);
  const u = m.ultimaMuestra;
  return {
    sintesis: `${mayuscula(conArticulo(v.variable))} ${v.variable === "sst" || v.variable === "coliformes" ? "son" : "es"} lo que más reduce la calidad del agua.`,
    cifras: cifras(
      ["ICA7 medio", `${decimales(a.ica7)} (${categoriaDe(a.ica7)})`],
      ["Muestras en Mala o Muy mala", `${criticas.toLocaleString("es-CO")} de ${muestras.toLocaleString("es-CO")} (${porcentaje(criticas / muestras)})`],
      [`Buena o Aceptable en ${primero.anio}`, porcentaje(favorable(primero))],
      primero.anio !== ultimo.anio && [`Buena o Aceptable en ${ultimo.anio}`, porcentaje(favorable(ultimo))],
      u && !m.conjunto && ["Última muestra", `${decimales(u.valor)} (${categoriaDe(u.valor)}), ${fechaTexto(u.fecha)}`],
    ),
    texto: unir(
      `Se asocia con ${ORIGEN[v.variable]}.`,
      primero.anio !== ultimo.anio && `Entre ${primero.anio} y ${ultimo.anio}, ${Math.abs(cambio) < 0.05 ? "la proporción de muestras en Buena o Aceptable se mantiene, y con ella la presión sobre la corriente." : `las muestras en Buena o Aceptable ${cambio > 0 ? "aumentaron" : "disminuyeron"} ${numero(Math.round(Math.abs(cambio) * 100))} puntos: ${cambio > 0 ? "menos contaminación o más caudal que la diluye." : "más contaminación o menos caudal que la diluya."}`}`,
    ),
    alcance: `El ICA7 se calcula con siete variables medidas en la misma muestra. Cada muestra representa la condición del momento en que se tomó${m.conjunto ? "; los puntos muestreados cambian de un año a otro" : ""}.`,
    fuentes: [FUENTES.ica7],
  };
}

export function deAportes(m: Mineria): Inferencia {
  const [a, b, c] = m.aportes!.variables;
  const { ica7, muestras } = m.aportes!;
  const claves = new Set([a, b, c].map((v) => v.variable));
  const domestica = (["dqo", "coliformes", "nitrogenoFosforo", "oxigeno"] as const).filter((v) => claves.has(v));
  return {
    sintesis: `El ${porcentaje(a.parte + b.parte + c.parte)} de la pérdida de calidad se debe a ${lista([a, b, c].map((v) => conArticulo(v.variable)))}.`,
    cifras: cifras(
      ["ICA7 medio, de 0 a 1", `${decimales(ica7)} (${categoriaDe(ica7)})`],
      ...[a, b, c].map((v): [string, string] => [mayuscula(VARIABLES[v.variable]), `le resta ${decimales(v.perdida)}`]),
    ),
    pruebas: cifras(
      ["Pérdida total (1 − ICA7)", decimales(1 - ica7)],
      ...[a, b, c].map((v): [string, string] => [`Subíndice de ${VARIABLES[v.variable]}`, decimales(v.subindice)]),
      ["Muestras evaluadas", muestras.toLocaleString("es-CO")],
    ),
    texto: `${
      domestica.length >= 2
        ? `${mayuscula(lista(domestica.map((v) => VARIABLES[v])))} son en conjunto la huella de las aguas residuales domésticas.`
        : claves.has("sst") && claves.has("conductividad")
          ? "La combinación de sólidos y sales disueltas es propia de un aporte del suelo: erosión, extracción de material o minería."
          : `Las variables señalan orígenes distintos: ${lista([a, b].map((v) => ORIGEN[v.variable]))}.`
    } Con ${conArticulo(a.variable)} en su mejor condición, y lo demás igual, el ICA7 medio pasaría de ${decimales(ica7)} a ${decimales(ica7 + a.perdida)}.`,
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
  const cuales = n <= 6 ? `Los meses más altos son ${lista(extremos.map(nombreMes))}.` : `Los ${n} meses más altos (el 10 %) superan ${numero(extremos[n - 1].valor)} ${c.unidad}${meses.length <= 4 ? ` y ocurren solo en ${lista(meses.map((x) => MESES[x]))}` : ""}.`;
  return {
    sintesis: fase ? `Los meses más altos coinciden en su mayoría con ${FENOMENO[fase]}.` : "Los meses más altos no dependen de El Niño ni de La Niña.",
    cifras: cifras(["Mes más alto", `${nombreMes(alto)}, ${numero(alto.valor)} ${c.unidad}`], ["Mes más bajo", `${nombreMes(bajo)}, ${numero(bajo.valor)} ${c.unidad}`], ...fechasEnso(m, celdas)),
    pruebas: cifras(
      ["Meses con dato válido", celdas.length.toLocaleString("es-CO")],
      ["Coeficiente de variación", porcentaje(desviacion(valores) / media(valores))],
      f1 && ["ONI en el mes más alto", `${conSigno(f1.oni, 1)} °C`],
    ),
    texto: unir(
      cuales,
      fase
        ? `${contar(extremos, fase)} de ${n} ocurrieron durante ${FENOMENO[fase]} (${porcentaje(parte(extremos, fase))}), frente a ${porcentaje(parte(celdas, fase))} en toda la serie. ${CON_EL_NINO[familia(c.p)] === (fase === "nino" ? 1 : -1) ? `${PORQUE_EL_NINO[familia(c.p)]}.` : "No es lo que se espera para esta variable: apunta a otra causa que coincidió."}`
        : "La proporción con El Niño o con La Niña es similar a la de toda la serie: los valores altos responden a la época del año y a eventos de cada año.",
    ),
    alcance: unir("Solo se incluyen los meses con dato válido en el 75 % de los días o más.", n < 10 && `Con ${n} meses, la proporción es indicativa.`, CRITERIO_ONI),
    fuentes: [FUENTES.oni],
  };
}

export function deAtipicos(m: Mineria, c: Contexto): Inferencia | undefined {
  if (c.p.acumulado) {
    const r = m.retorno;
    const convectiva = "Las lluvias más fuertes caen en poco tiempo y sobre áreas pequeñas, por lo que cambian entre estaciones cercanas. Son las que pueden causar crecientes súbitas y deslizamientos.";
    const [mayor, octavo] = [m.atipicos[0], m.atipicos[7]];
    if (!r)
      return {
        sintesis: mayor ? `El día más lluvioso del periodo dejó ${numero(mayor.valor)} ${c.unidad}, el ${fechaTexto(mayor.fecha)}.` : "Lluvias extremas de corta duración.",
        cifras: cifras(mayor && ["Día más lluvioso", `${numero(mayor.valor)} ${c.unidad}, ${fechaTexto(mayor.fecha)}`], mayor && m.conjunto && ["Estación", c.nombre(mayor.estacionId)], octavo && ["Octavo día más lluvioso", `${numero(octavo.valor)} ${c.unidad}, ${fechaTexto(octavo.fecha)}`], mayor && m.anios.length > 0 && ["Ese día frente a la lluvia de un año", `${decimales((100 * mayor.valor) / media(m.anios.map((a) => a.valor)), 1)} %`]),
        texto: convectiva,
        alcance: `La frecuencia con que se repite una lluvia (periodo de retorno) se calcula por estación, con diez años completos o más${m.conjunto ? "; con todas las estaciones reunidas no aplica" : ""}.`,
      };
    return {
      sintesis: `Una lluvia como la máxima registrada se espera una vez cada ${numero(Math.round(r.periodo))} años en promedio.`,
      cifras: cifras(
        ["Día más lluvioso", `${numero(r.maximo)} ${c.unidad}${mayor ? `, ${fechaTexto(mayor.fecha)}` : ""}`],
        ["Probabilidad de superarla en un año", `${decimales(100 / r.periodo, 1)} %`],
        ["Lluvia esperada una vez cada 10 años", `${numero(r.diez)} ${c.unidad}`],
        ["Lluvia esperada una vez cada 25 años", `${numero(r.veinticinco)} ${c.unidad}`],
      ),
      pruebas: cifras(["Media de los máximos anuales", `${numero(r.media)} ${c.unidad} (s = ${numero(r.desviacion)})`], ["Años completos", String(r.anios)]),
      texto: `${r.periodo > r.anios * 1.5 ? `Es poco frecuente para una serie de ${r.anios} años: corresponde a un evento excepcional o a un registro por verificar.` : `Es lo esperado para una serie de ${r.anios} años.`} ${convectiva}`,
      alcance: `Ajuste de la distribución de Gumbel por el método de los momentos a los máximos anuales.${r.periodo > 2 * r.anios ? " El periodo de retorno supera el doble de la serie: es una extrapolación." : ""} Corresponde a lluvia acumulada en un día, no a intensidades de menor duración.`,
    };
  }
  const { total, simultaneos } = m.diasAtipicos;
  const l = m.masLejano;
  const parte = total ? simultaneos / total : 0;
  const comun = {
    cifras: cifras(
      ["Registros atípicos", `${m.totalAtipicos.toLocaleString("es-CO")} de ${m.dias.toLocaleString("es-CO")} (${decimales((100 * m.totalAtipicos) / m.dias, 1)} %)`],
      l && ["Registro más alejado de lo usual", `${numero(l.valor)} ${c.unidad}, ${fechaTexto(l.fecha)}${enEstacion(m, l.estacionId, c)}`],
      l && [m.conjunto ? "Valor usual en esa estación" : "Valor usual", `${numero(l.mediana)} ${c.unidad}`],
      m.conjunto && total > 0 && ["Días en dos estaciones o más", `${simultaneos.toLocaleString("es-CO")} de ${total.toLocaleString("es-CO")}`],
    ),
    pruebas: cifras(l && ["z modificado (umbral 3,5)", decimales(l.z, 1)], l && ["Desviación absoluta mediana (MAD)", `${numero(l.mad)} ${c.unidad}`]),
    alcance: `Un registro es atípico cuando se aleja mucho de la mediana, el valor central de la serie. No es un dato inválido: ya superó la validación de rango${c.continua ? " y de horas mínimas de medición" : ""}.`,
  };
  if (total === 0) return { ...comun, sintesis: "Sin registros atípicos.", texto: "Todos los registros están dentro de la variación usual de la serie." };
  const sesgo = !ASIMETRICA.has(familia(c.p)) ? "" : "En esta variable es normal que haya unos pocos valores muy altos, sin que correspondan a errores. ";
  if (!m.conjunto) {
    const porMes = m.diasAtipicos.porMes.map((x) => x.una + x.varias);
    const altos = MESES.map((mes, i) => ({ mes, n: porMes[i] })).sort((a, b) => b.n - a.n);
    return {
      ...comun,
      sintesis: total >= 5 && altos[0].n / total >= 0.4
        ? `El ${porcentaje(altos[0].n / total)} de los días atípicos${enPeriodo(m)} cae en ${altos[0].mes}: apunta más a una condición de esa época que a fallas del equipo.`
        : `${plural(m.totalAtipicos, "registro atípico", "registros atípicos")}${enPeriodo(m)}, repartidos en el año: son eventos puntuales.`,
      texto: `${sesgo}${total >= 5 && altos[0].n / total >= 0.4 ? "Cuando se concentran en un mes, suelen responder a una condición que se repite en esa época." : "No se concentran en ninguna época."}`,
      alcance: `${comun.alcance} Para saber si ocurrieron a la vez en otras estaciones se usa la opción «Todas las estaciones».`,
    };
  }
  return {
    ...comun,
    sintesis: parte >= 0.3 ? `El ${porcentaje(parte)} de los días atípicos afectó dos estaciones o más.` : "La mayoría de los atípicos ocurre en una sola estación.",
    texto: `${sesgo}${
      parte >= 0.3
        ? "Cuando varias estaciones se apartan el mismo día, lo más probable es una causa común (humo, poca ventilación o una creciente) y no la falla de un instrumento."
        : "Un valor extremo en una sola estación apunta a una causa local: una fuente o un vertimiento cercano, o una condición de la medición."
    }`,
  };
}

export function deComparacion(comparadas: Comparada[], c: Contexto): Inferencia | undefined {
  if (comparadas.length < 2) return undefined;
  const xs = comparadas.map((e) => e.ultimo.valor);
  const [alta, baja] = [comparadas[0], comparadas[comparadas.length - 1]];
  const f = familia(c.p);
  const de = (e: Comparada) => `${c.nombre(e.estacionId)}, ${numero(e.ultimo.valor)} ${c.unidad} (${e.ultimo.anio})`;
  const razon = Math.max(...xs) / Math.max(Math.min(...xs), 1e-9);
  const anios = new Set(comparadas.map((e) => e.ultimo.anio));
  const comun = {
    cifras: cifras(["Estaciones comparadas", String(comparadas.length)], ["Valor más alto", de(alta)], ["Valor más bajo", de(baja)]),
    pruebas: cifras(razon < 100 && ["Razón entre ambos", numero(razon)], ["Coeficiente de variación espacial", porcentaje(desviacion(xs) / media(xs))]),
    alcance: `Se compara el último año ${c.continua ? "con datos suficientes" : "con muestras"} de cada estación.${anios.size > 1 ? " No es el mismo año en todas: una parte de la diferencia puede deberse a eso." : ""}`,
  };
  if (CON_FONDO.has(f)) {
    const fondo = baja.ultimo.valor / alta.ultimo.valor;
    return {
      ...comun,
      sintesis: `En ${c.nombre(alta.estacionId)}, el ${porcentaje(1 - fondo)} de la concentración excede la de la estación más baja: se atribuye a su entorno.`,
      cifras: [...comun.cifras, ...cifras(["Aporte local estimado", `${numero(alta.ultimo.valor - baja.ultimo.valor)} ${c.unidad}`])],
      texto: `${fondo >= 0.6 ? `La parte común a todas es el ${porcentaje(fondo)} del valor más alto: pesan más las emisiones repartidas en la jurisdicción y lo que llega de fuera que una fuente cercana.` : "En la estación más alta, el aporte local supera el 40 %: pesan las fuentes de su entorno."} Método de Lenschow.`,
      alcance: `${comun.alcance} El aporte local real puede ser mayor, porque ninguna de las estaciones está libre de fuentes cercanas.`,
      fuentes: [FUENTES.lenschow],
    };
  }
  const texto: Partial<Record<Familia, string>> = {
    ozono: "El ozono es menor junto a vías de mucho tránsito, porque el óxido nítrico de los vehículos lo consume, y mayor en los sitios alejados de ellas.",
    lluvia: "En la montaña la lluvia cambia en pocos kilómetros, según la altitud y la orientación de la ladera frente a los vientos húmedos.",
    temperatura: "El aire es cerca de 6 °C más frío por cada 1.000 m de altitud. La diferencia entre estaciones corresponde sobre todo a su altura.",
    organica: "Cerca del nacimiento el agua tiene poca materia orgánica; después recibe alcantarillado y la carga sube. La diferencia muestra en qué tramos ingresa.",
    solidos: "La diferencia muestra las cuencas que producen más sedimento, por erosión, extracción de material o minería.",
    sales: "El tipo de roca de cada cuenca fija un valor natural. Los puntos muy por encima de sus vecinos indican vertimientos o drenaje minero.",
    oxigeno: "El agua toma oxígeno del aire en los tramos con pendiente y turbulencia. Los valores bajos corresponden a tramos lentos o con mucha materia orgánica.",
    indiceAgua: "La diferencia corresponde a la contaminación que recibe cada corriente en su recorrido: menor cerca del nacimiento y mayor después de los centros poblados.",
  };
  const sintesis = razon < 1.3
    ? `Las estaciones miden valores parecidos: el más alto es ${numero(razon)} veces el más bajo.`
    : `${razon < 100 ? `El valor más alto es ${numero(razon)} veces el más bajo` : "El valor más alto es más de cien veces el más bajo"}: hay diferencias propias de cada sitio.`;
  return { ...comun, sintesis, texto: texto[f] ?? "La diferencia corresponde a las condiciones de cada sitio." };
}

/** Qué fenómeno explica que dos parámetros varíen juntos (`directa`) o en sentido contrario (`inversa`). La clave va en orden alfabético. */
const PAREJAS: Record<string, { directa?: string; inversa?: string }> = {
  "PM10|PM25": { directa: "El PM2.5 forma parte del PM10, por lo que suben a la vez." },
  "CO|PM25": { directa: "El CO sale de la combustión incompleta: una parte del PM2.5 procede del tránsito." },
  "CO|PM10": { directa: "El CO sale de la combustión incompleta: el tránsito aporta partículas por el escape y por el polvo que levanta." },
  "NO2|PM25": { directa: "El NO₂ sale de los vehículos y forma partículas en el aire: apunta al tránsito." },
  "NO2|PM10": { directa: "El NO₂ sale de los vehículos: apunta al escape y al polvo que levanta el tránsito." },
  "PM25|SO2": { directa: "El SO₂ proviene de combustibles con azufre y forma sulfatos: apunta a diésel, carbón o industria." },
  "PM10|SO2": { directa: "El SO₂ proviene de combustibles con azufre: apunta a diésel, carbón o industria." },
  "O3|PM25": { directa: "Los dos crecen con mucho sol y aire que se renueva poco: apunta a contaminantes que se forman en el aire o a humo de quemas.", inversa: "El ozono crece con el sol, cuando el aire se mezcla en una capa más alta y las partículas se diluyen." },
  "O3|PM10": { directa: "Los días secos y con sol favorecen a la vez el ozono y el polvo.", inversa: "El ozono crece con el sol, cuando el aire se mezcla en una capa más alta y las partículas se diluyen." },
  "NO2|O3": { directa: "Los dos se acumulan cuando el aire se renueva poco.", inversa: "El óxido nítrico de los vehículos consume ozono y produce NO₂ (titulación)." },
  "CO|O3": { directa: "El CO ayuda a formar ozono en aire que lleva varios días en circulación: apunta a contaminación que llega de otras zonas.", inversa: "Los vehículos emiten CO y también óxido nítrico, que consume el ozono." },
  "CO|NO2": { directa: "Comparten la fuente: motores de combustión." },
  "CO|SO2": { directa: "Comparten procesos de combustión." },
  "NO2|SO2": { directa: "Comparten fuentes de combustión con azufre, como el diésel." },
  "O3|TEMP": { directa: "El sol que calienta el aire también forma ozono." },
  "HUMR|O3": { inversa: "La humedad alta viene con nubes, que reducen el sol y la formación de ozono." },
  "O3|PRECIP": { inversa: "Las nubes de los días de lluvia reducen el sol y la formación de ozono." },
  "PM25|PRECIP": { inversa: "La lluvia arrastra partículas y el aire se mezcla mejor." },
  "PM10|PRECIP": { inversa: "La lluvia arrastra partículas y las vías mojadas no levantan polvo." },
  "PM25|TEMP": { directa: "Los días cálidos y secos favorecen las quemas y la formación de partículas en el aire.", inversa: "Con el calor el aire se mezcla en una capa más alta y las partículas se diluyen." },
  "PM10|TEMP": { directa: "Los días cálidos y secos levantan más polvo.", inversa: "Con el calor el aire se mezcla en una capa más alta y las partículas se diluyen." },
  "HUMR|PM25": { directa: "Las partículas absorben agua y aumentan de masa, y el aire húmedo se renueva menos.", inversa: "Los días secos favorecen las quemas y el polvo." },
  "HUMR|PM10": { directa: "El aire húmedo se renueva menos.", inversa: "El suelo seco libera más polvo." },
  "HUMR|TEMP": { inversa: "Con el mismo vapor de agua, el aire más cálido tiene menor humedad relativa." },
  "HUMR|PRECIP": { directa: "La lluvia humedece el aire por evaporación." },
  "PRECIP|TEMP": { inversa: "La nubosidad y la evaporación enfrían el aire en los días de lluvia." },
  "HUMEDAD|TEMPERATURA": { inversa: "Con el mismo vapor de agua, el aire más cálido tiene menor humedad relativa." },
  "HUMEDAD|PRECIPITACION": { directa: "La lluvia humedece el aire por evaporación." },
  "PRECIPITACION|TEMPERATURA": { inversa: "La nubosidad y la evaporación enfrían el aire en los días de lluvia." },
  "NIVEL|PRECIPITACION": { directa: "La lluvia del día escurre por la cuenca y llega al cauce." },
  "CAUDAL|PRECIPITACION": { directa: "La lluvia del día escurre por la cuenca y llega al cauce." },
  "CAUDAL|NIVEL": { directa: "El caudal crece con la altura del agua en el cauce." },
  "DBO5|DQO": { directa: "Las dos miden materia orgánica: crecen juntas con las aguas residuales." },
  "COLIFORMESFECALES|DBO5": { directa: "Materia orgánica y bacterias fecales juntas identifican aguas residuales domésticas." },
  "COLIFORMESFECALES|DQO": { directa: "Materia oxidable y bacterias fecales juntas identifican aguas residuales domésticas." },
  "COLIFORMESFECALES|COLIFORMESTOTALES": { directa: "Los fecales forman parte de los totales, por lo que suben a la vez." },
  "COLIFORMESTOTALES|DBO5": { directa: "Apunta a aguas residuales domésticas." },
  "DBO5|FOSFOROTOTAL": { directa: "El fósforo de excretas y detergentes llega con la materia orgánica: aguas residuales domésticas." },
  "DBO5|NITROGENOTOTAL": { directa: "El nitrógeno orgánico y amoniacal llega con la materia orgánica: aguas residuales domésticas." },
  "DQO|FOSFOROTOTAL": { directa: "El fósforo llega con la materia oxidable: aguas residuales." },
  "DQO|NITROGENOTOTAL": { directa: "El nitrógeno llega con la materia oxidable: aguas residuales." },
  "FOSFOROTOTAL|NITROGENOTOTAL": { directa: "Los nutrientes comparten origen: aguas residuales o escorrentía agropecuaria." },
  "DBO5|OD": { inversa: "Las bacterias consumen oxígeno al degradar la materia orgánica." },
  "DBO5|SATURACION": { inversa: "Las bacterias consumen oxígeno al degradar la materia orgánica." },
  "DQO|OD": { inversa: "La descomposición de lo vertido consume el oxígeno del agua." },
  "DQO|SATURACION": { inversa: "La descomposición de lo vertido consume el oxígeno del agua." },
  "COLIFORMESFECALES|OD": { inversa: "El oxígeno baja donde llegan aguas residuales." },
  "COLIFORMESFECALES|SATURACION": { inversa: "El oxígeno baja donde llegan aguas residuales." },
  "OD|TEMPERATURAAGUA": { inversa: "El agua cálida retiene menos oxígeno." },
  "PH|SATURACION": { directa: "Las algas producen oxígeno y consumen CO₂, lo que eleva el pH." },
  "OD|PH": { directa: "Las algas producen oxígeno y consumen CO₂, lo que eleva el pH." },
  "SOLIDOSSUSPENDIDOS|TURBIEDAD": { directa: "Las dos miden partículas en suspensión: la turbiedad puede servir para estimar los sólidos." },
  "FOSFOROTOTAL|SOLIDOSSUSPENDIDOS": { directa: "El fósforo viaja adherido al sedimento: apunta a erosión del suelo." },
  "FOSFOROTOTAL|TURBIEDAD": { directa: "El fósforo viaja adherido al sedimento: apunta a erosión del suelo." },
  "COLIFORMESFECALES|SOLIDOSSUSPENDIDOS": { directa: "La escorrentía arrastra sedimento y bacterias, o las crecientes remueven el lecho." },
  "COLIFORMESFECALES|TURBIEDAD": { directa: "La escorrentía arrastra sedimento y bacterias, o las crecientes remueven el lecho." },
  "DQO|SOLIDOSSUSPENDIDOS": { directa: "Una parte de la materia oxidable viaja en partículas." },
  "CONDUCTIVIDAD|DUREZA": { directa: "La mayor parte de las sales disueltas son de calcio y magnesio, que aporta la roca." },
  "ALCALINIDAD|CONDUCTIVIDAD": { directa: "La mayor parte de las sales disueltas son bicarbonatos, que aportan las rocas calizas o el agua subterránea." },
  "ALCALINIDAD|DUREZA": { directa: "Las dos dependen del calcio y el magnesio que aporta la roca." },
  "CONDUCTIVIDAD|SOLIDOSSUSPENDIDOS": { directa: "Sales y sedimento llegan juntos: apunta a vertimientos o a minería.", inversa: "En aguas altas la escorrentía diluye las sales y arrastra sedimento." },
  "CONDUCTIVIDAD|TURBIEDAD": { directa: "Sales y sedimento llegan juntos: apunta a vertimientos o a minería.", inversa: "En aguas altas la escorrentía diluye las sales y arrastra sedimento." },
  "CONDUCTIVIDAD|DBO5": { directa: "Las aguas residuales aportan sales además de materia orgánica." },
  "CONDUCTIVIDAD|DQO": { directa: "Las aguas residuales aportan sales además de materia oxidable." },
  "COLIFORMESFECALES|CONDUCTIVIDAD": { directa: "Las aguas residuales aportan sales además de bacterias." },
  "CONDUCTIVIDAD|NITROGENOTOTAL": { directa: "El amonio y los nitratos de las aguas residuales aumentan la conductividad." },
  "DBO5|NITRATOS": { inversa: "Con mucha materia orgánica y poco oxígeno, el nitrógeno permanece como amonio y no pasa a nitrato." },
  "NITRATOS|OD": { directa: "El nitrato se forma con oxígeno: aparece donde el agua se recupera.", inversa: "El nitrato llega con vertimientos que también consumen oxígeno." },
};

const INDICES = new Set(["ICA7", "ICOMI", "ICOMO", "ICOSUS"]);

export function deAsociaciones(as: Asociacion[], c: Contexto, nombre: (codigo: string) => string): Inferencia {
  const propio = sustancia(c.p.codigo);
  const claras = as.filter((a) => a.clara);
  const [primera] = as;
  const fuerza = (rho: number) => (Math.abs(rho) >= 0.7 ? "fuerte" : Math.abs(rho) >= 0.4 ? "moderada" : "débil");
  const sentido = (rho: number) => (rho > 0 ? "suben y bajan juntos" : "cuando uno sube, el otro baja");
  const comun = {
    cifras: cifras(
      ["Parámetros con relación comprobada", `${claras.length} de ${as.length}`],
      ...claras.slice(0, 4).map((a): [string, string] => [mayuscula(nombre(a.parametro)), `Relación ${fuerza(a.rho)}: ${sentido(a.rho)}`]),
    ),
    pruebas: cifras(...(claras.length ? claras.slice(0, 4) : [primera]).map((a): [string, string] => [`Spearman, ${nombre(a.parametro)}`, `ρ = ${conSigno(a.rho)}; n = ${a.n.toLocaleString("es-CO")}`])),
    alcance: "Una relación se da por comprobada con ρ de ±0,20 o más y p menor de 0,05 tras la corrección de Bonferroni. Que dos parámetros cambien juntos no prueba que uno cause el otro.",
  };
  if (claras.length === 0) return { ...comun, sintesis: "No varía junto con ningún otro parámetro medido.", texto: "Sus cambios no coinciden con los de los demás parámetros de la estación. Es compatible con varias fuentes de peso similar, con una causa local o con pocos datos para comprobar la relación." };
  if (INDICES.has(propio))
    return {
      ...comun,
      sintesis: `El índice cambia sobre todo con ${lista(claras.slice(0, 2).map((a) => nombre(a.parametro)))}.`,
      texto: "El índice se calcula con varias de estas variables, de modo que una parte de la relación es propia de la fórmula. Las de relación más fuerte son las que explican sus cambios de una muestra a otra.",
      fuentes: undefined,
    };
  const frases = claras.slice(0, 4).map((a) => {
    const causa = PAREJAS[[propio, a.parametro].sort().join("|")]?.[a.rho > 0 ? "directa" : "inversa"];
    return `${mayuscula(nombre(a.parametro))}: ${causa ? minuscula(causa) : (a.rho > 0 ? "cambia en el mismo sentido, por una fuente o una condición común." : "cambia en sentido contrario, relación no usual entre estos parámetros.")}`;
  });
  const oxigeno = familia(c.p) === "organica" || familia(c.p) === "oxigeno";
  return { ...comun, sintesis: `La relación más fuerte es con ${nombre(claras[0].parametro)}: ${sentido(claras[0].rho)}.`, texto: frases.join(" "), fuentes: c.p.red === "AIRE" ? [FUENTES.aerosol] : oxigeno ? [FUENTES.metcalf, FUENTES.streeter] : undefined };
}

/** `cruce`: los datos que se relacionan para llegar a la inferencia; `calculo`, lo que se hace con ellos. */
export type InferenciaDe = Inferencia & { titulo: string; cruce: string; calculo: string; grafica?: Grafica };

/** Por título de cada resultado: los datos que se relacionan y qué se calcula con ellos para llegar a la inferencia. */
function datosCruzados(m: Mineria, c: Contexto): Record<string, [cruce: string, calculo: string]> {
  const x = elParametro(c.p).replace(/^El /, "");
  const X = mayuscula(x);
  const dato = mayuscula(c.continua ? (c.p.acumulado ? `${x} del día` : `${x} diario`) : `${x} de cada muestra`);
  const f = familia(c.p);
  return {
    "Evolución anual": [`${X} de cada año × los años del periodo`, "Se revisa si los años suben o bajan de forma sostenida, más allá de los cambios normales."],
    "Comportamiento mensual": [
      `${dato} × mes del año`,
      f === "lluvia" ? "Se comparan los doce meses para ubicar las temporadas de lluvia y las secas." : f === "particulas" ? "Se comparan los doce meses para ubicar la temporada más alta y relacionarla con lluvia, ventilación y quemas." : "Se comparan los doce meses para ver si hay una temporada que se repite.",
    ],
    "Comportamiento semanal": [
      `${dato} × día de la semana`,
      FUENTE_HUMANA.has(f) ? "Se comparan los días hábiles con sábados y domingos: si bajan el fin de semana, pesan el tránsito y la industria." : "Se comparan los siete días: en una variable del clima deberían ser iguales.",
    ],
    "Contraste entre días con y sin precipitación": [`${dato} × lluvia del mismo día en la misma estación`, "Se separan los días con lluvia y sin ella para saber si la lluvia cambia la concentración."],
    "Excedencias del límite diario": [`${dato} × límite de la Resolución 2254 de 2017`, "Se cuentan los días sobre el límite y en qué meses caen: si se agrupan en una temporada, pesa el clima o el humo."],
    "Proporción de PM2.5 en el PM10": ["PM2.5 × PM10 del mismo día", "Se divide el PM2.5 entre el PM10: una parte fina alta señala combustión, y una baja, polvo."],
    "Anomalía mensual frente a los años anteriores": ["Cada mes × el mismo mes de años anteriores y El Niño o La Niña (NOAA)", "Se compara cada mes con lo usual de ese mes y se revisa si coincide con El Niño o La Niña."],
    "Muestras por categoría del ICA7": ["Siete variables del agua de cada muestra × categorías del ICA7 (IDEAM)", "Se clasifica cada muestra con el ICA7 y se busca la variable que más baja la calidad."],
    "Variables que determinan el ICA7": ["ICA7 × subíndice de cada una de sus siete variables", "Se calcula cuánto le resta cada variable al índice."],
    "Calendario del ICA del aire": [`${dato} × categorías del ICA del aire (Resolución 2254 de 2017)`, "Se clasifica cada día de los últimos doce meses y se busca el mes más desfavorable."],
    "Serie mensual": [`${X} de cada mes × fechas de El Niño y La Niña (NOAA)`, "Se toman los meses más altos de la serie y se revisa si ocurrieron durante El Niño o La Niña."],
    "Valores atípicos": [`${dato} × el valor usual de la serie${m.conjunto ? " × las demás estaciones" : ""}`, `Se identifican los valores muy alejados de lo usual y se revisa si se concentran en ${m.conjunto ? "varias estaciones a la vez" : "algún mes"}.`],
    "Días de mayor precipitación": ["Lluvia máxima diaria de cada año × frecuencia con que se repite", "Se toma el día más lluvioso de cada año y se estima cada cuántos años se repite."],
    "Comparación de estaciones": [
      `${X} del último año × las demás estaciones`,
      CON_FONDO.has(f) ? "Se toma la estación más baja como fondo común: lo que las demás tienen por encima se atribuye a fuentes cercanas." : "Se ordenan las estaciones y se revisa a qué se debe la diferencia.",
    ],
    "Asociación con otros parámetros": [`${dato} × otros parámetros ${c.continua ? "el mismo día y en la misma estación" : "en la misma muestra"}`, "Se compara con los demás parámetros: si suben juntos, comparten fuente o condición."],
    "El Niño y La Niña": [`${X} de cada mes × índice ONI de El Niño y La Niña (NOAA)`, "Se comparan los meses de El Niño, de La Niña y neutros frente a lo usual de cada mes."],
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
    ["Comparación de estaciones", deComparacion(comparadas, c), () => graficas.comparacion(comparadas, c, CON_FONDO.has(familia(c.p)))],
    ["Asociación con otros parámetros", m.asociaciones.length > 0 && deAsociaciones(m.asociaciones, c, nombre), () => graficas.asociacion(m, nombre)],
    ["El Niño y La Niña", m.efectoEnso && deEnso(m, c), () => graficas.enso(m)],
  ];
  const cruces = datosCruzados(m, c);
  return filas.flatMap(([titulo, i, grafica]) => (i ? [{ titulo, cruce: cruces[titulo][0], calculo: cruces[titulo][1], ...i, grafica: grafica() }] : []));
}
