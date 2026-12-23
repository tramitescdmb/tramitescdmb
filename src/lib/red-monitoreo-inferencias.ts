import { calcularIca, type Parametro } from "@/lib/red-monitoreo";
import { sustancia, type Comparada, type Mineria } from "@/lib/red-monitoreo-analisis";
import { concentracion, temporadas, type Asociacion, type VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { categoriaAgua, CATEGORIAS_AGUA, DIAS_SEMANA, media, MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, enEstacion, fechaTexto, lista, mayuscula, plural, porcentaje, signo, valorP, type Contexto } from "@/lib/red-monitoreo-formato";
import * as graficas from "@/lib/red-monitoreo-inferencias-graficas";
import { desviacion, VARIABLES } from "@/lib/red-monitoreo-indicadores";
import type { Grafica } from "@/lib/red-monitoreo-inferencias-graficas";
import { claveMes, type Enso, type FaseEnso } from "@/lib/red-monitoreo-oni";

export type Cifra = { nombre: string; valor: string };

/**
 * Explicación técnica más probable de un resultado, elegida con las cifras del análisis y no con una regla fija por
 * parámetro. Es una hipótesis: por eso se redacta como compatibilidad y se citan las fuentes. `sintesis` es la conclusión;
 * `cifras`, los estadísticos que la sustentan; `texto`, el mecanismo; `alcance`, hasta dónde permiten llegar los datos.
 */
export type Inferencia = { sintesis: string; cifras: Cifra[]; texto: string; alcance: string; fuentes?: string[] };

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
const losDias = (i: number) => (i < 5 ? DIAS_SEMANA[i] : `${DIAS_SEMANA[i]}s`);

type Familia = "particulas" | "gas" | "ozono" | "lluvia" | "temperatura" | "humedad" | "organica" | "solidos" | "sales" | "oxigeno" | "indiceAgua" | "ph" | "temperaturaAgua" | "caudal";

const FAMILIAS: Record<string, Familia> = {
  PM25: "particulas", PM10: "particulas", NO2: "gas", SO2: "gas", CO: "gas", O3: "ozono",
  PRECIP: "lluvia", PRECIPITACION: "lluvia", TEMP: "temperatura", TEMPERATURA: "temperatura", HUMR: "humedad", HUMEDAD: "humedad", CAUDAL: "caudal", NIVEL: "caudal",
  DBO5: "organica", DQO: "organica", COLIFORMESFECALES: "organica", COLIFORMESTOTALES: "organica", NITRATOS: "organica", NITROGENOTOTAL: "organica", FOSFOROTOTAL: "organica", ICOMO: "organica",
  SOLIDOSSUSPENDIDOS: "solidos", TURBIEDAD: "solidos", ICOSUS: "solidos", CONDUCTIVIDAD: "sales", DUREZA: "sales", ALCALINIDAD: "sales", ICOMI: "sales",
  OD: "oxigeno", SATURACION: "oxigeno", ICA7: "indiceAgua", PH: "ph", TEMPERATURAAGUA: "temperaturaAgua",
};
const familia = (p: Parametro): Familia => FAMILIAS[sustancia(p.codigo)];

/** Mecanismos que explican un aumento o una disminución sostenidos. */
const TENDENCIA: Record<Familia, { sube: string; baja: string }> = {
  particulas: {
    sube: "un aumento de la emisión primaria (parque automotor, obras, industria) o de la formación de aerosol secundario a partir de NO₂, SO₂ y compuestos orgánicos volátiles",
    baja: "una menor emisión de combustión (renovación del parque automotor, combustibles con menos azufre, control de fuentes fijas) o años con mejor ventilación y más lluvia",
  },
  gas: { sube: "una mayor actividad de fuentes de combustión cercanas a la estación", baja: "menores factores de emisión de los vehículos y de las fuentes fijas cercanas" },
  ozono: {
    sube: "una menor titulación por NO cuando bajan los óxidos de nitrógeno en un régimen limitado por compuestos orgánicos volátiles, o años con más radiación",
    baja: "una menor disponibilidad de precursores o años con más nubosidad",
  },
  lluvia: { sube: "la variabilidad climática de varios años, dominada por las fases de El Niño y La Niña", baja: "la variabilidad climática de varios años, dominada por las fases de El Niño y La Niña" },
  temperatura: { sube: "el calentamiento regional sumado al efecto de isla de calor urbana, si el entorno de la estación se urbanizó", baja: "un cambio en el entorno o en el instrumento, porque el calentamiento regional actúa en sentido contrario" },
  humedad: { sube: "años más lluviosos", baja: "el aumento de la temperatura, que reduce la humedad relativa aunque el vapor de agua no cambie, o años más secos" },
  organica: { sube: "un aumento de la carga de aguas residuales sin tratamiento o una menor dilución por caudales más bajos", baja: "una menor carga vertida (interceptores, tratamiento) o una mayor dilución por caudales más altos" },
  solidos: { sube: "mayor erosión de la cuenca, movimiento de tierras, extracción de material o minería aguas arriba", baja: "menor arrastre de sedimentos por caudales más bajos o por control de la erosión" },
  sales: { sube: "menor dilución de los aportes del suelo y del subsuelo, o vertimientos con sales disueltas", baja: "mayor dilución por escorrentía superficial" },
  oxigeno: { sube: "una menor demanda de oxígeno por materia orgánica o una mayor reaireación", baja: "una mayor demanda de oxígeno por materia orgánica o agua más cálida, que retiene menos oxígeno" },
  indiceAgua: { sube: "la reducción de cargas contaminantes o una mayor dilución", baja: "el aumento de cargas contaminantes o una menor dilución" },
  ph: { sube: "mayor actividad fotosintética, que consume CO₂, o aportes alcalinos", baja: "descomposición de materia orgánica, que libera CO₂, o drenaje ácido" },
  temperaturaAgua: { sube: "aire más cálido, pérdida de cobertura en la ribera o caudales más bajos", baja: "mayor caudal o muestreos a horas más frescas" },
  caudal: { sube: "años más lluviosos", baja: "años más secos o mayor captación aguas arriba" },
};

/** Familias en las que el valor depende de una emisión o de un vertimiento, y no solo del clima. */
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
const enFase: Record<FaseEnso, string> = { nino: "bajo El Niño", nina: "bajo La Niña", neutro: "en fase neutra" };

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
      ? `La serie incluye ${[ninos.length ? `años con predominio de El Niño (${lista(ninos.map(String))})` : "", ninas.length ? `años con predominio de La Niña (${lista(ninas.map(String))})` : ""].filter(Boolean).join(" y ")}, de modo que una parte de la diferencia entre años puede ser climática${FUENTE_HUMANA.has(familia(c.p)) ? " y no de la emisión" : ""}.`
      : "";
  const comun = {
    cifras: cifras(
      ["Pendiente de Sen", `${cambio(t.porAnio)} ${c.unidad} por año`],
      ["Intervalo de confianza del 95 %", `${cambio(t.entre[0])} a ${cambio(t.entre[1])}`],
      [m.conjunto ? "Kendall regional" : "Mann-Kendall", `Z = ${conSigno(t.z)}; ${valorP(t.p)}`],
      ["Años evaluados", `${t.anios} (${t.desde} a ${t.hasta})`],
      ["Media de la serie", `${numero(nivel)} ${c.unidad}`],
      !m.conjunto && c.p.limiteAnual !== undefined && [`Año ${ultimo.anio} y límite anual`, `${numero(ultimo.valor)} y ${c.p.limiteAnual} ${c.unidad}`],
    ),
    fuentes: clima ? [FUENTES.oni] : undefined,
  };
  if (t.sentido === "estable")
    return {
      ...comun,
      sintesis: "La serie anual no tiene un cambio sostenido.",
      texto: unir(`El intervalo de confianza de la pendiente contiene el cero: el sentido del cambio no está definido. La variación entre años, con un coeficiente de ${porcentaje(desviacion(valores) / nivel)}, pesa más que cualquier cambio de fondo.`, clima),
      alcance: t.anios < 10 ? `Con ${t.anios} valores anuales, la prueba solo detecta cambios grandes. La ausencia de tendencia significativa no equivale a estabilidad demostrada.` : `Con ${t.anios} valores anuales, un cambio sostenido mayor que el intervalo de confianza habría sido detectado.`,
    };
  const sube = t.sentido === "sube";
  const meta = c.p.limiteAnual2030;
  const falta = meta !== undefined && !sube && !m.conjunto && ultimo.valor > meta ? Math.ceil((ultimo.valor - meta) / -t.porAnio) : null;
  return {
    ...comun,
    sintesis: `${sube ? "Aumento" : "Disminución"} sostenid${sube ? "o" : "a"} de ${relativo} anual.`,
    texto: unir(`El intervalo de confianza de la pendiente excluye el cero. El cambio es compatible con ${TENDENCIA[familia(c.p)][sube ? "sube" : "baja"]}.`, clima, falta !== null && `Con esa pendiente, el promedio alcanzaría ${meta} ${c.unidad}, nivel máximo permisible desde 2030, hacia ${ultimo.anio + falta}.`),
    alcance: unir("La prueba establece el cambio y su magnitud, no la causa.", falta !== null && "La fecha es una extrapolación lineal y supone que se mantienen las condiciones del periodo.", FUENTE_HUMANA.has(familia(c.p)) && "La atribución a una fuente exige contrastar la serie con el inventario de emisiones y con la meteorología."),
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
      pci !== null ? ["Total anual medio", `${numero(total)} ${c.unidad}`] : razon !== null && razon < 100 && ["Razón entre ambos", numero(razon)],
      m.pMes && ["Kruskal-Wallis", `H = ${decimales(m.pMes.valor, 1)}; ${valorP(m.pMes.p)}`],
      epsilon !== null && ["Variación debida al mes (ε²)", porcentaje(epsilon)],
      pci !== null && ["Índice de concentración de Oliver", decimales(pci, 1)],
    ),
    alcance: unir(`El perfil promedia ${plural(anios, "año", "años")}, con los meses que tienen dato válido en el 75 % de los días o más.`, anios < 5 ? NOTA_SERIE_CORTA : epsilon !== null && `El ${porcentaje(1 - epsilon)} de la variación corresponde a diferencias entre un año y otro.`),
  };
  if (!m.pMes || m.pMes.p >= 0.05)
    return { ...comun, sintesis: "No se comprueba una temporada definida.", texto: `La diferencia entre los meses no se separa de la variación entre años. El valor responde a eventos de cada año${FUENTE_HUMANA.has(f) ? " y a la emisión local" : ""} más que a la época climática.` };
  const picos = temporadas(xs);
  if (pci !== null) {
    const reparto = pci <= 10 ? "una distribución uniforme" : pci <= 15 ? "una concentración moderada" : pci <= 20 ? "una distribución irregular" : "una concentración fuerte en pocos meses";
    const bimodalAndino = picos.length === 2 && picos[0] >= 2 && picos[0] <= 5 && picos[1] >= 8 && picos[1] <= 10;
    return {
      ...comun,
      sintesis: `Régimen de lluvias ${picos.length === 2 ? "bimodal" : picos.length === 1 ? "de un solo máximo" : "sin máximos definidos"}${picos.length ? `, con máximo en ${lista(picos.map((i) => MESES[i]))}` : ""}.`,
      texto: `${bimodalAndino ? "Los dos máximos corresponden al doble paso de la Zona de Confluencia Intertropical (ZCIT) sobre la región Andina: hacia el norte en el primer semestre y hacia el sur en el segundo. Los mínimos coinciden con su posición extrema." : "El doble paso de la Zona de Confluencia Intertropical (ZCIT) produce en la región Andina dos máximos, de marzo a junio y de septiembre a noviembre. La serie no reproduce ese patrón, lo que es compatible con un control orográfico local: altitud, exposición de la ladera y vientos de valle."} El índice de Oliver indica ${reparto} a lo largo del año.`,
      fuentes: [FUENTES.oliver],
    };
  }
  if (f === "particulas") {
    const primeros = alto >= 1 && alto <= 3;
    const temporada = media(xs.slice(1, 4)) / media(xs.filter((_, i) => i < 1 || i > 3)) - 1;
    return {
      ...comun,
      sintesis: `Máximo estacional en ${MESES[alto]}${primeros ? ", en la temporada de mayor estabilidad atmosférica y de quemas" : ""}.`,
      texto: primeros
        ? `${desdeElPeriodo(m, `El promedio de febrero a abril es ${porcentaje(temporada)} ${temporada > 0 ? "mayor" : "menor"} que el del resto del año.`)} Coinciden dos mecanismos: la inversión térmica y una capa de mezcla de menor espesor, que acumulan la emisión local, y el transporte de aerosol de quema de biomasa desde la Orinoquía hacia la jurisdicción de la CDMB. El aumento puede presentarse sin que crezca la emisión de las fuentes locales.`
        : `El máximo queda fuera de febrero a abril, temporada regional de estabilidad atmosférica y quema de biomasa. Es compatible con un control local: actividad de fuentes próximas a la estación, resuspensión en meses secos${alto >= 5 && alto <= 7 ? " o transporte de polvo del Sahara, frecuente a mitad de año" : ""}.`,
      alcance: unir(comun.alcance, primeros && "La serie de concentración no separa el aporte local del transportado: esa asignación requiere retrotrayectorias de masas de aire o trazadores de quema como el levoglucosano."),
      fuentes: primeros ? [FUENTES.quemas, FUENTES.transporte, FUENTES.eca] : [FUENTES.transporte],
    };
  }
  const explicacion: Partial<Record<Familia, string>> = {
    ozono: "El ozono troposférico es un contaminante secundario: se forma por fotólisis del NO₂ y oxidación de compuestos orgánicos volátiles. El máximo corresponde a los meses de mayor radiación ultravioleta y menor nubosidad; el mínimo, a los de mayor cobertura nubosa y lluvia, que limitan la fotólisis.",
    gas: "La emisión vehicular varía poco a lo largo del año, de modo que el ciclo es compatible con el espesor de la capa de mezcla: a igual emisión, una capa de menor altura produce concentraciones más altas.",
    temperatura: "En latitud ecuatorial la radiación en el tope de la atmósfera varía poco durante el año. El ciclo responde a la nubosidad y a la evaporación: los meses secos son los más cálidos.",
    humedad: "El ciclo sigue al régimen de lluvias y es inverso al de la temperatura, que fija la presión de vapor de saturación.",
    caudal: "El ciclo sigue al régimen de lluvias con el retardo de la cuenca, por el almacenamiento en el suelo y el flujo base del acuífero.",
  };
  return { ...comun, sintesis: `Ciclo anual definido, con máximo en ${MESES[alto]}.`, texto: explicacion[f] ?? "El ciclo se repite cada año y responde a la época climática." };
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
  const comun = {
    cifras: cifras(
      ["Promedio de lunes a viernes", `${numero(habiles)} ${c.unidad}`],
      ["Promedio de los sábados", `${numero(xs[5])} ${c.unidad} (${enPorcentaje(xs[5] / habiles - 1)})`],
      ["Promedio de los domingos", `${numero(xs[6])} ${c.unidad} (${enPorcentaje(domingo)})`],
      m.pSemana && ["Friedman", `Q = ${decimales(m.pSemana.valor, 1)}; ${valorP(m.pSemana.p)}`],
      semanas !== undefined && ["Semanas completas", semanas.toLocaleString("es-CO")],
    ),
    alcance: semanas === undefined ? "La serie no reúne semanas completas suficientes para la prueba de Friedman: el perfil es descriptivo." : `Cada semana se compara consigo misma, con los siete días medidos, de modo que la temporada no interviene en el contraste.${m.pSemana!.valor / (semanas * 6) < 0.1 && claro ? " La concordancia entre semanas es baja: el ciclo existe en el promedio y muchas semanas no lo siguen." : ""}`,
  };
  const [alto, bajo] = [xs.indexOf(Math.max(...xs)), xs.indexOf(Math.min(...xs))];
  if (!claro && significativa && !meteorologica && (xs[alto] - xs[bajo]) / habiles >= 0.1)
    return {
      ...comun,
      sintesis: `Ciclo semanal sin reducción los domingos: el promedio más alto es el de los ${losDias(alto)} y el más bajo, el de los ${losDias(bajo)}.`,
      texto: `${desdeElPeriodo(m, `El promedio de los ${losDias(alto)} es ${porcentaje(xs[alto] / xs[bajo] - 1)} más alto que el de los ${losDias(bajo)}.`)} El de los domingos se aparta solo ${porcentaje(domingo)} del promedio de lunes a viernes, sin la reducción propia de una emisión dominada por el tránsito y la industria. Es compatible con la acumulación de varios días y con fuentes que no siguen la jornada laboral.`,
    };
  if (!claro)
    return {
      ...comun,
      sintesis: "Sin ciclo semanal apreciable.",
      texto: meteorologica
        ? "Es el resultado esperado de una variable atmosférica, que no depende del calendario de actividades."
        : `${significativa ? `La prueba distingue algún día de los demás, pero el promedio de los domingos se aparta solo ${porcentaje(domingo)} del de lunes a viernes, sin la reducción propia del tránsito y la industria.` : "La diferencia entre los días no se separa de la variación entre semanas."} Predomina un aporte independiente de la actividad semanal: fondo regional, transporte desde otras zonas o fuentes de operación continua.`,
    };
  if (f === "ozono")
    return domingo > 0
      ? { ...comun, sintesis: `Efecto fin de semana: el ozono sube ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "La menor emisión vehicular de NO reduce la titulación del ozono. El aumento con menos óxidos de nitrógeno es propio de un régimen fotoquímico limitado por compuestos orgánicos volátiles (COV): en ese régimen, una reducción solo de NOₓ puede elevar el ozono en este sitio.", fuentes: [FUENTES.aerosol] }
      : { ...comun, sintesis: `El ozono baja ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "La disminución simultánea del ozono y de sus precursores es propia de un régimen fotoquímico limitado por óxidos de nitrógeno (NOₓ): la producción de ozono responde a la emisión de NOₓ.", fuentes: [FUENTES.aerosol] };
  if (meteorologica) return { ...comun, sintesis: "Ciclo semanal sin causa atmosférica conocida.", texto: "Una variable atmosférica no depende del calendario de actividades. La diferencia es compatible con calor antropogénico o con una condición del instrumento o de su emplazamiento." };
  return domingo < 0
    ? {
        ...comun,
        sintesis: `${elParametro(c.p)} baja ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`,
        texto: `La meteorología media es igual en los siete días, por lo que la diferencia de ${numero(habiles - xs[6])} ${c.unidad} se atribuye a la emisión local. Es una cota inferior del aporte de tránsito, industria y obras, porque los domingos esa actividad se reduce sin cesar. El remanente combina la emisión continua y el fondo regional.`,
        fuentes: f === "particulas" ? [FUENTES.eca] : undefined,
      }
    : { ...comun, sintesis: `${elParametro(c.p)} sube ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "El perfil es contrario al del tránsito y la industria. Es compatible con fuentes de fin de semana próximas a la estación, como cocción a la brasa, quemas a cielo abierto o eventos." };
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
      k ? ["Estaciones donde baja, sube o no cambia", `${k.baja}, ${k.sube} y ${k.igual}`] : ["Mann-Whitney", valorP(l.p)],
      !k && ["Probabilidad de superioridad", decimales(l.superioridad)],
    ),
    fuentes: [FUENTES.aerosol],
    alcance: `La concentración y la lluvia son de la misma estación y de la misma fecha. El promedio de 24 horas reúne horas con lluvia y sin ella, lo que atenúa la diferencia${nulo ? "" : ", y la comparación no descuenta la temporada"}.`,
  };
  if (nulo)
    return {
      ...comun,
      sintesis: desdeElPeriodo(m, `${elParametro(c.p)} no baja de forma apreciable los días con 1 mm de lluvia o más.`),
      texto: fina
        ? "El resultado es coherente con la física de la deposición húmeda: las partículas de 0,1 a 1 µm, intervalo que concentra la masa del PM2.5, tienen la menor eficiencia de captura por las gotas. La emisión del mismo día repone además la fracción removida."
        : "La deposición húmeda es eficiente en la fracción gruesa, pero la emisión y la resuspensión se restablecen al secarse las vías, dentro del mismo día.",
    };
  const sintesis = desdeElPeriodo(m, `${elParametro(c.p)} es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} los días con 1 mm de lluvia o más.`);
  return cambio < 0
    ? { ...comun, sintesis, texto: `Actúan de forma simultánea la deposición húmeda, la supresión de la resuspensión en vías mojadas y la mezcla vertical de la convección. ${fina ? "En la fracción fina la captura por gotas es poco eficiente, de modo que la mezcla vertical explica la mayor parte de la reducción." : "En la fracción gruesa domina la supresión de la resuspensión."}` }
    : { ...comun, sintesis, texto: "Es compatible con humedad relativa alta y ventilación reducida: las partículas higroscópicas absorben agua y aumentan de masa, y la capa de mezcla es de menor altura bajo cielo cubierto. También puede deberse a que la lluvia y las concentraciones altas comparten temporada." };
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
      racha && racha.dias > 1 && ["Racha más larga", `${racha.dias} días, desde el ${fechaTexto(racha.desde)}`],
      dias >= 5 && repite.de >= 5 && ["Persistencia al día siguiente", porcentaje(sigue)],
    ),
    alcance: `${m.conjunto ? "Un día cuenta una sola vez, cuando al menos una estación supera el límite. " : ""}Se comparan días con 18 horas válidas o más. El límite aplica a cada punto de medición (Resolución 2254 de 2017, artículo 2).`,
  };
  if (dias === 0) return { ...comun, sintesis: `Ningún día superó el límite diario${enPeriodo(m)}.`, texto: "Las condiciones de acumulación del periodo no bastaron para superar el nivel máximo permisible, incluida la temporada desfavorable." };
  const trimestre = MESES.map((_, i) => porMes[i] + porMes[(i + 1) % 12] + porMes[(i + 2) % 12]);
  const i = trimestre.indexOf(Math.max(...trimestre));
  const parte = trimestre[i] / dias;
  const agrupadas = dias >= 5 && sigue > base * 1.5;
  const estacional = parte >= 0.5 && dias >= 10;
  return {
    ...comun,
    sintesis: estacional ? `De los ${dias.toLocaleString("es-CO")} días sobre el límite${enPeriodo(m)}, el ${porcentaje(parte)} ocurrió entre ${MESES[i]} y ${MESES[(i + 2) % 12]}.` : `${elParametro(c.p)} superó el límite diario ${plural(dias, "día", "días")}${enPeriodo(m)}: en ${lista(MESES.filter((_, j) => porMes[j] > 0))}.`,
    texto: unir(
      estacional
        ? `La emisión local es similar durante el año, por lo que la concentración en un trimestre señala a la meteorología y al transporte regional como factores determinantes.${i <= 2 ? " El trimestre coincide con la temporada de quema de biomasa y de mayor estabilidad atmosférica." : ""}`
        : dias < 10
          ? "El número de días no permite establecer una temporada: es compatible con eventos puntuales de emisión o de acumulación."
          : "Ningún trimestre reúne la mitad de los días, lo que es compatible con eventos de origen local más que con una temporada.",
      agrupadas && `Tras un día sobre el límite, la frecuencia de otro es de ${porcentaje(sigue)}, frente a ${porcentaje(base)} en general. Esa persistencia es propia de episodios de varios días con capa de mezcla baja y escasa renovación del aire.`,
    ),
    fuentes: estacional && i <= 2 ? [FUENTES.quemas, FUENTES.eca] : undefined,
  };
}

/** Meses mostrados según la fase de El Niño y La Niña. */
function clima(m: Mineria, meses: { anio: number; mes: number }[]) {
  const fases = meses.flatMap((x) => faseDe(m.enso, x) ?? []);
  const de = (fase: FaseEnso) => fases.filter((f) => f.fase === fase);
  const fase = (["nino", "nina"] as const).find((f) => de(f).length >= meses.length / 2);
  return fase ? { fase, n: de(fase).length, oni: media(de(fase).map((f) => f.oni)) } : null;
}

/** Signo esperado de la anomalía durante El Niño en la región Andina de Colombia. */
const CON_EL_NINO: Partial<Record<Familia, 1 | -1>> = { lluvia: -1, humedad: -1, caudal: -1, temperatura: 1, particulas: 1, ozono: 1 };
const PORQUE_EL_NINO: Partial<Record<Familia, string>> = {
  lluvia: "El Niño reduce la lluvia en la región Andina, porque desplaza la convección hacia el Pacífico; La Niña la aumenta",
  humedad: "El Niño trae menos lluvia y aire más cálido, y con ellos menor humedad relativa; La Niña, lo contrario",
  caudal: "El Niño reduce los caudales con un retraso de tres a cuatro meses; La Niña los aumenta",
  temperatura: "El Niño aumenta la temperatura por menor nubosidad y menor evaporación; La Niña la reduce",
  particulas: "El Niño favorece la acumulación de partículas: menos lluvia, suelo más seco, más incendios y mayor estabilidad; La Niña, lo contrario",
  ozono: "El Niño favorece el ozono por mayor radiación y más humo de incendios; La Niña, lo contrario",
};

export function deDesviaciones(m: Mineria, c: Contexto): Inferencia {
  const ds = m.desviaciones;
  const promedio = media(ds.map((d) => d.cambio));
  const dispersion = desviacion(ds.map((d) => d.cambio));
  const f = familia(c.p);
  const e = clima(m, ds);
  const esperado = CON_EL_NINO[f];
  const nivel = `${enPorcentaje(promedio)} en promedio`;
  const extremo = ds.reduce((x, d) => (Math.abs(d.cambio) > Math.abs(x.cambio) ? d : x));
  const oni = ds.flatMap((d) => faseDe(m.enso, d)?.oni ?? []);
  const comun = {
    cifras: cifras(
      ["Meses comparados", `${ds.length} (${mesCorto(ds[0])} a ${mesCorto(ds[ds.length - 1])})`],
      ["Anomalía media", enPorcentaje(promedio)],
      ["Meses por encima de lo habitual", `${ds.filter((d) => d.cambio > 0).length} de ${ds.length}`],
      ["Mayor anomalía", `${nombreMes(extremo)}, ${enPorcentaje(extremo.cambio)}`],
      ["Desviación entre meses", `${numero(Math.round(dispersion * 100))} puntos`],
      oni.length > 0 && ["ONI medio", `${conSigno(media(oni), 1)} °C`],
    ),
    alcance: "Cada mes se compara con el promedio del mismo mes en los años anteriores de la serie, con tres años como mínimo. La referencia no es la normal climatológica de 30 años.",
  };
  if (Math.abs(promedio) < 0.05) return { ...comun, sintesis: "Los últimos meses están en su nivel habitual.", texto: "Las anomalías positivas y negativas se compensan. No hay evidencia de un cambio reciente en las fuentes ni en la condición climática." };
  if (!e || !esperado) {
    const mecanismo = TENDENCIA[f][promedio > 0 ? "sube" : "baja"];
    return { ...comun, sintesis: `Los últimos meses están ${promedio > 0 ? "por encima" : "por debajo"} de lo habitual (${nivel}).`, texto: `${esperado ? "Menos de la mitad de los meses transcurrió bajo El Niño o La Niña, de modo que el fenómeno no explica el desvío. " : ""}La anomalía es compatible con ${mecanismo}.` };
  }
  const fenomeno = e.fase === "nino" ? "El Niño" : "La Niña";
  const contexto = `${e.n} de los ${ds.length} meses transcurrieron bajo ${fenomeno}, con un ONI medio de ${conSigno(e.oni, 1)} °C. ${PORQUE_EL_NINO[f]}.`;
  const fuentes = [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : [])];
  if (Math.abs(promedio) <= dispersion) return { ...comun, sintesis: `Desvío de ${nivel}, sin un sentido definido.`, texto: `${contexto} La desviación entre meses supera la anomalía media, por lo que el efecto del fenómeno no se distingue en este periodo.`, fuentes };
  const concuerda = Math.sign(promedio) === esperado * (e.fase === "nino" ? 1 : -1);
  return {
    ...comun,
    sintesis: `Desvío de ${nivel}, ${concuerda ? "concordante con" : "contrario al esperado para"} ${fenomeno}.`,
    texto: `${contexto} ${
      concuerda ? "La anomalía tiene el signo esperado: la condición climática explica al menos una parte." : `La anomalía tiene el signo opuesto: otro factor pesa más que el fenómeno. ${f === "particulas" || f === "ozono" ? "Es compatible con una reducción de la emisión o con mejor ventilación local." : f === "caudal" ? "Puede corresponder al retardo de la cuenca." : "Es compatible con la variabilidad local, que en montaña cambia de una ladera a otra."}`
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
  return {
    sintesis: !claro ? "El Niño y La Niña no producen un cambio comprobado." : `Con El Niño el valor cambia ${enPorcentaje(nino)}; con La Niña, ${enPorcentaje(nina)}.`,
    cifras: cifras(
      ["Anomalía bajo El Niño", `${enPorcentaje(nino)} (${plural(fNino.n, "mes", "meses")})`],
      ["Anomalía bajo La Niña", `${enPorcentaje(nina)} (${plural(fNina.n, "mes", "meses")})`],
      e.prueba && ["Kruskal-Wallis", `H = ${decimales(e.prueba.valor, 1)}; ${valorP(e.prueba.p)}`],
      ["Correlación con el ONI (ρ)", conSigno(e.rho)],
    ),
    texto: unir(
      PORQUE_EL_NINO[f] && `${PORQUE_EL_NINO[f]}.`,
      !claro ? "En la serie, la diferencia entre fases no se separa de la variación normal entre meses." : esperado === undefined ? "En la serie, las fases difieren de forma significativa." : concuerda ? "La serie reproduce ese sentido, de modo que la fase del fenómeno es un predictor de la condición de los meses siguientes." : "La serie muestra el sentido contrario: otro factor coincidió con los episodios.",
    ),
    alcance: unir("Las anomalías descuentan el promedio de cada mes, de modo que la temporada no interviene.", m.meses.length < 15 && `La serie de ${m.meses.length} años contiene uno o dos episodios de cada fase: el contraste puede confundirse con la tendencia${FUENTE_HUMANA.has(f) ? " o con cambios de la emisión" : ""}.`),
    fuentes: [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : f === "particulas" ? [FUENTES.quemas] : [])],
  };
}

export function deProporcion(m: Mineria): Inferencia {
  const filas = m.proporcion;
  const [primero, ultimo] = [filas[0], filas[filas.length - 1]];
  const cambio = ultimo.valor - primero.valor;
  return {
    sintesis: ultimo.valor >= 60 ? "Predominan las partículas de combustión y secundarias." : ultimo.valor <= 40 ? "Predomina el material particulado de origen mecánico." : "Mezcla de aerosol de combustión y polvo resuspendido.",
    cifras: cifras(
      [`Razón PM2.5/PM10 en ${ultimo.anio}`, `${decimales(ultimo.valor, 1)} %`],
      ["Fracción fina", `${decimales(ultimo.fina, 1)} µg/m³`],
      ["Fracción gruesa", `${decimales(ultimo.total - ultimo.fina, 1)} µg/m³`],
      filas.length > 1 && [`Cambio desde ${primero.anio}`, `${conSigno(cambio, 1)} puntos`],
      ["Días con ambas mediciones", ultimo.n.toLocaleString("es-CO")],
    ),
    texto: unir(
      ultimo.valor >= 60
        ? "La fracción fina procede del escape vehicular, de la quema de biomasa y de la conversión de gases en sulfatos, nitratos y aerosol orgánico secundario. Su tiempo de residencia es de días, por lo que incluye un aporte regional."
        : ultimo.valor <= 40
          ? "La fracción gruesa se genera por abrasión y resuspensión: vías, frenos, llantas, obras y suelo descubierto. Su velocidad de sedimentación es mayor y se deposita cerca de la fuente, lo que indica un origen predominantemente local."
          : "Ninguna fracción domina, condición propia de un sitio con emisión vehicular y resuspensión de polvo de vías.",
      filas.length > 1 && Math.abs(cambio) >= 5 && `La fracción ${cambio > 0 ? "fina" : "gruesa"} aumentó su participación desde ${primero.anio}: cambió la mezcla de fuentes y no solo la magnitud.`,
    ),
    alcance: "La razón se calcula con los días que tienen PM2.5 y PM10 válidos y con años de 90 días comunes o más. Identifica el proceso de formación, no la fuente: la asignación requiere caracterización química del filtro.",
    fuentes: [FUENTES.aerosol, FUENTES.eca],
  };
}

/** Promedio de los meses del calendario que tienen diez días medidos o más. */
function mesesDelCalendario(m: Mineria) {
  const meses = new Map<string, number[]>();
  for (const d of m.calendario) meses.set(d.fecha.slice(0, 7), [...(meses.get(d.fecha.slice(0, 7)) ?? []), d.valor]);
  return [...meses].filter(([, xs]) => xs.length >= 10).map(([k, xs]) => ({ anio: Number(k.slice(0, 4)), mes: Number(k.slice(5)) - 1, valor: media(xs) }));
}

export function deCalendario(m: Mineria, c: Contexto): Inferencia {
  const filas = mesesDelCalendario(m);
  const alcance = `Meses con diez días válidos o más de los últimos doce del periodo${m.conjunto ? ", con la estación más alta de cada día" : ""}.`;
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
      ["Razón entre ambos", numero(veces)],
      ["Días en categoría Buena", `${buenos} de ${indices.length} (${porcentaje(buenos / indices.length)})`],
      ["ICA del aire máximo", numero(Math.max(...indices))],
    ),
    texto: veces >= 1.5 ? "Con una emisión local similar entre meses, una razón de esta magnitud indica que la dispersión atmosférica y el transporte regional modulan la concentración más que la variación de las fuentes." : "La diferencia entre meses es moderada, condición compatible con una emisión local estable y sin episodios regionales prolongados.",
    alcance,
  };
}

const ORIGEN: Record<VariableIca7, string> = {
  oxigeno: "consumo de oxígeno por materia orgánica o poca reaireación, propio de tramos lentos con vertimientos",
  sst: "erosión, movimiento de tierras, extracción de material o minería",
  dqo: "vertimientos domésticos e industriales con materia oxidable",
  conductividad: "sales disueltas del suelo, de vertimientos o de drenaje minero",
  nitrogenoFosforo: "desbalance de nutrientes por detergentes, excretas o fertilizantes",
  ph: "drenaje ácido, vertimientos industriales o exceso de actividad fotosintética",
  coliformes: "aguas residuales domésticas sin desinfección o residuos de ganadería",
};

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
    sintesis: `La calidad del agua está limitada por ${VARIABLES[v.variable]}.`,
    cifras: cifras(
      ["ICA7 medio", `${decimales(a.ica7)} (${categoriaDe(a.ica7)})`],
      ["Muestras en Mala o Muy mala", `${criticas.toLocaleString("es-CO")} de ${muestras.toLocaleString("es-CO")} (${porcentaje(criticas / muestras)})`],
      [`Buena o Aceptable en ${primero.anio}`, porcentaje(favorable(primero))],
      primero.anio !== ultimo.anio && [`Buena o Aceptable en ${ultimo.anio}`, porcentaje(favorable(ultimo))],
      u && !m.conjunto && ["Última muestra", `${decimales(u.valor)} (${categoriaDe(u.valor)}), ${fechaTexto(u.fecha)}`],
    ),
    texto: unir(
      `La variable de mayor aporte a la pérdida del índice se asocia con ${ORIGEN[v.variable]}.`,
      primero.anio !== ultimo.anio && `Entre ${primero.anio} y ${ultimo.anio}, ${Math.abs(cambio) < 0.05 ? "la proporción de muestras en condición favorable se mantiene, y con ella la presión sobre la corriente." : `la proporción de muestras en condición favorable ${cambio > 0 ? "aumentó" : "disminuyó"} ${numero(Math.round(Math.abs(cambio) * 100))} puntos: ${cambio > 0 ? "menor carga contaminante o mayor dilución." : "mayor carga contaminante o menor dilución."}`}`,
    ),
    alcance: `El ICA7 se calcula con las siete variables medidas en la misma muestra. Cada muestra es puntual y representa la condición del momento del muestreo${m.conjunto ? "; los puntos muestreados cambian de un año a otro" : ""}.`,
    fuentes: [FUENTES.ica7],
  };
}

export function deAportes(m: Mineria): Inferencia {
  const [a, b, c] = m.aportes!.variables;
  const { ica7, muestras } = m.aportes!;
  const claves = new Set([a, b, c].map((v) => v.variable));
  const domestica = (["dqo", "coliformes", "nitrogenoFosforo", "oxigeno"] as const).filter((v) => claves.has(v));
  return {
    sintesis: `El ${porcentaje(a.parte + b.parte + c.parte)} de la pérdida de calidad se debe a ${lista([a, b, c].map((v) => VARIABLES[v.variable]))}.`,
    cifras: cifras(
      ...[a, b, c].map((v): [string, string] => [mayuscula(VARIABLES[v.variable]), `resta ${decimales(v.perdida)}; subíndice ${decimales(v.subindice)}`]),
      ["Pérdida total (1 − ICA7)", decimales(1 - ica7)],
      ["Muestras evaluadas", muestras.toLocaleString("es-CO")],
    ),
    texto: `${
      domestica.length >= 2
        ? `${mayuscula(lista(domestica.map((v) => VARIABLES[v])))} son en conjunto la huella de las aguas residuales domésticas, que aportan materia orgánica, bacterias de origen fecal y nutrientes.`
        : claves.has("sst") && claves.has("conductividad")
          ? "La combinación de sólidos y sales disueltas es propia de un aporte del suelo: erosión, extracción de material o minería."
          : `Las variables señalan orígenes distintos: ${lista([a, b].map((v) => ORIGEN[v.variable]))}.`
    } Con ${VARIABLES[a.variable]} en su condición óptima, y las demás sin cambio, el ICA7 medio pasaría de ${decimales(ica7)} a ${decimales(ica7 + a.perdida)}.`,
    alcance: "El índice es una suma ponderada, de modo que el aporte de cada variable es exacto. La asignación a un tipo de vertimiento es una hipótesis y requiere el inventario de usuarios y vertimientos del tramo.",
    fuentes: [FUENTES.ica7],
  };
}

export function deHistorico(m: Mineria, c: Contexto): Inferencia {
  const celdas = m.meses.flatMap((f) => f.valores.flatMap((valor, mes) => (valor === null ? [] : [{ anio: f.anio, mes, valor }]))).sort((a, b) => b.valor - a.valor);
  const n = Math.min(celdas.length, Math.max(3, Math.round(celdas.length * 0.1)));
  const contar = (xs: typeof celdas, fase: FaseEnso) => xs.filter((x) => faseDe(m.enso, x)?.fase === fase).length / xs.length;
  const extremos = celdas.slice(0, n);
  const fase = (["nino", "nina"] as const).find((f) => contar(extremos, f) >= 0.5 && contar(extremos, f) * n >= 3 && contar(extremos, f) > 1.3 * contar(celdas, f));
  const [alto, bajo] = [celdas[0], celdas[celdas.length - 1]];
  const [f1, meses] = [faseDe(m.enso, alto), [...new Set(extremos.map((x) => x.mes))].sort((a, b) => a - b)];
  const valores = celdas.map((x) => x.valor);
  return {
    sintesis: fase ? `Los meses más altos se concentran ${enFase[fase]}.` : `Los meses más altos no dependen de El Niño ni de La Niña.`,
    cifras: cifras(
      ["Meses con dato válido", celdas.length.toLocaleString("es-CO")],
      ["Máximo", `${nombreMes(alto)}, ${numero(alto.valor)} ${c.unidad}`],
      ["Mínimo", `${nombreMes(bajo)}, ${numero(bajo.valor)} ${c.unidad}`],
      [`Decil superior (${n} meses)`, `desde ${numero(extremos[n - 1].valor)} ${c.unidad}`],
      ["Coeficiente de variación", porcentaje(desviacion(valores) / media(valores))],
      f1 && ["ONI en el máximo", `${conSigno(f1.oni, 1)} °C`],
    ),
    texto: unir(
      meses.length <= 4 && `El decil superior de la serie ocurre solo en ${lista(meses.map((x) => MESES[x]))}.`,
      fase
        ? `El ${porcentaje(contar(extremos, fase))} de esos meses transcurrió ${enFase[fase]}, frente al ${porcentaje(contar(celdas, fase))} del total de la serie. ${CON_EL_NINO[familia(c.p)] === (fase === "nino" ? 1 : -1) ? "Es el sentido esperado para esta variable." : "No es el sentido esperado para esta variable, lo que señala otra causa coincidente."}`
        : `${meses.length <= 4 ? "Su" : "En el decil superior de la serie, el"} reparto entre las fases es similar al de todos los meses: los extremos responden a la temporada y a eventos de cada año.`,
    ),
    alcance: `Solo se incluyen los meses con dato válido en el 75 % de los días o más. ${n < 10 ? `El decil superior son ${n} meses: la proporción por fase es indicativa.` : "La fase de cada mes sigue el criterio de la NOAA: cinco trimestres móviles seguidos con ONI de ±0,5 °C o más."}`,
    fuentes: [FUENTES.oni],
  };
}

export function deAtipicos(m: Mineria, c: Contexto): Inferencia | undefined {
  if (c.p.acumulado) {
    const r = m.retorno;
    const convectiva = "Los máximos diarios en la región Andina proceden de convección local de corta duración: afectan áreas reducidas y difieren entre estaciones próximas. Son los que activan crecientes súbitas y movimientos en masa.";
    const [mayor, octavo] = [m.atipicos[0], m.atipicos[7]];
    if (!r)
      return {
        sintesis: "Lluvias extremas de corta duración.",
        cifras: cifras(mayor && ["Máximo diario", `${numero(mayor.valor)} ${c.unidad}, ${fechaTexto(mayor.fecha)}`], mayor && m.conjunto && ["Estación", c.nombre(mayor.estacionId)], octavo && ["Octavo máximo", `${numero(octavo.valor)} ${c.unidad}, ${fechaTexto(octavo.fecha)}`], mayor && m.anios.length > 0 && ["Máximo frente al total anual medio", `${decimales((100 * mayor.valor) / media(m.anios.map((a) => a.valor)), 1)} %`]),
        texto: convectiva,
        alcance: `El periodo de retorno se calcula por estación, con diez años completos o más${m.conjunto ? "; con todas las estaciones reunidas no aplica" : ""}.`,
      };
    return {
      sintesis: `La lluvia máxima diaria tiene un periodo de retorno de ${numero(Math.round(r.periodo))} años.`,
      cifras: cifras(
        ["Máximo diario", `${numero(r.maximo)} ${c.unidad}${mayor ? `, ${fechaTexto(mayor.fecha)}` : ""}`],
        ["Media de los máximos anuales", `${numero(r.media)} ${c.unidad} (s = ${numero(r.desviacion)})`],
        ["Probabilidad anual de excedencia", `${decimales(100 / r.periodo, 1)} %`],
        ["Lluvia de 10 años", `${numero(r.diez)} ${c.unidad}`],
        ["Lluvia de 25 años", `${numero(r.veinticinco)} ${c.unidad}`],
        ["Años completos", String(r.anios)],
      ),
      texto: `${r.periodo > r.anios * 1.5 ? "El evento mayor es poco frecuente para la longitud de la serie: corresponde a un evento excepcional o a un registro por verificar." : "El evento mayor corresponde a lo esperado para la longitud de la serie."} ${convectiva}`,
      alcance: `Ajuste de la distribución de Gumbel por el método de los momentos a los máximos anuales.${r.periodo > 2 * r.anios ? " El periodo de retorno supera el doble de la serie: es una extrapolación." : ""} Corresponde a lluvia acumulada en un día, no a intensidades de menor duración.`,
    };
  }
  const { total, simultaneos } = m.diasAtipicos;
  const l = m.masLejano;
  const parte = total ? simultaneos / total : 0;
  const comun = {
    cifras: cifras(
      ["Registros atípicos", `${m.totalAtipicos.toLocaleString("es-CO")} de ${m.dias.toLocaleString("es-CO")} (${decimales((100 * m.totalAtipicos) / m.dias, 1)} %)`],
      l && ["Registro más alejado", `${numero(l.valor)} ${c.unidad}, ${fechaTexto(l.fecha)}${enEstacion(m, l.estacionId, c)}`],
      l && ["z modificado (umbral 3,5)", decimales(l.z, 1)],
      l && [m.conjunto ? "Mediana y MAD de esa estación" : "Mediana y MAD", `${numero(l.mediana)} y ${numero(l.mad)} ${c.unidad}`],
      m.conjunto && total > 0 && ["Días en dos estaciones o más", `${simultaneos.toLocaleString("es-CO")} de ${total.toLocaleString("es-CO")}`],
    ),
    alcance: `El criterio es estadístico: un registro atípico no es un dato inválido. Los valores ya superaron la validación de rango${c.continua ? " y de horas mínimas de medición" : ""}.`,
  };
  if (total === 0) return { ...comun, sintesis: "Sin registros atípicos.", texto: "Ningún registro se aparta de la dispersión habitual de la serie: no hay indicios de fallas del instrumento ni de eventos excepcionales." };
  const sesgo = !ASIMETRICA.has(familia(c.p)) ? "" : "Las concentraciones ambientales siguen una distribución asimétrica, próxima a la lognormal, en la que son esperables valores altos sin que correspondan a errores. ";
  if (!m.conjunto) {
    const porMes = m.diasAtipicos.porMes.map((x) => x.una + x.varias);
    const altos = MESES.map((mes, i) => ({ mes, n: porMes[i] })).sort((a, b) => b.n - a.n);
    return {
      ...comun,
      sintesis: `${plural(m.totalAtipicos, "registro atípico", "registros atípicos")}${enPeriodo(m)}${total >= 5 && altos[0].n / total >= 0.4 ? `, el ${porcentaje(altos[0].n / total)} en ${altos[0].mes}` : ""}.`,
      texto: `${sesgo}${total >= 5 && altos[0].n / total >= 0.4 ? "La concentración en un mes es propia de episodios estacionales y no de fallas aleatorias del instrumento." : "Su distribución entre meses no señala una temporada: es compatible con eventos puntuales."}`,
      alcance: `${comun.alcance} La simultaneidad con otras estaciones se evalúa con la opción «Todas las estaciones».`,
    };
  }
  return {
    ...comun,
    sintesis: parte >= 0.3 ? `El ${porcentaje(parte)} de los días atípicos afectó dos estaciones o más.` : "La mayoría de los atípicos ocurre en una sola estación.",
    texto: `${sesgo}${
      parte >= 0.3
        ? "La simultaneidad señala una causa regional (episodio de transporte, estabilidad atmosférica o creciente) y descarta la falla de un instrumento."
        : "Un valor extremo aislado señala una causa local: una fuente o un vertimiento próximo, o una condición de la medición."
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
    cifras: cifras(
      ["Estaciones comparadas", String(comparadas.length)],
      ["Valor más alto", de(alta)],
      ["Valor más bajo", de(baja)],
      razon < 100 && ["Razón entre ambos", numero(razon)],
      ["Coeficiente de variación espacial", porcentaje(desviacion(xs) / media(xs))],
    ),
    alcance: `Se compara el último año ${c.continua ? "completo" : "con muestras"} de cada estación.${anios.size > 1 ? " No es el mismo año en todas: una parte del contraste puede ser temporal." : ""}`,
  };
  if (CON_FONDO.has(f)) {
    const fondo = baja.ultimo.valor / alta.ultimo.valor;
    return {
      ...comun,
      sintesis: `Al menos el ${porcentaje(1 - fondo)} de la concentración en ${c.nombre(alta.estacionId)} es de origen local.`,
      cifras: [...comun.cifras, ...cifras(["Aporte local estimado", `${numero(alta.ultimo.valor - baja.ultimo.valor)} ${c.unidad}`])],
      texto: `El método de Lenschow toma la estación de menor concentración como estimación del fondo común y atribuye el exceso a fuentes próximas. ${fondo >= 0.6 ? `El fondo representa el ${porcentaje(fondo)} de la concentración más alta: la condición responde a emisiones comunes a los municipios medidos de la jurisdicción y a transporte regional, más que a fuentes de un solo sector.` : "El aporte local supera el 40 %: la condición de la estación más alta responde a las fuentes de su entorno."}`,
      alcance: `${comun.alcance} El aporte local es una cota inferior, porque ninguna de las estaciones está libre de la influencia de fuentes de emisión.`,
      fuentes: [FUENTES.lenschow],
    };
  }
  const texto: Partial<Record<Familia, string>> = {
    ozono: "El ozono es menor junto a vías de tránsito intenso, donde el NO emitido lo consume por titulación, y mayor a sotavento y en zonas periféricas. El contraste clasifica las estaciones según su distancia a la emisión de NOₓ.",
    lluvia: "En relieve de montaña la lluvia varía en pocos kilómetros por la altitud y por la exposición de las laderas a los vientos húmedos. El contraste es de origen orográfico.",
    temperatura: "El gradiente térmico vertical es cercano a 6 °C por cada 1.000 m. La diferencia entre estaciones corresponde principalmente a su altitud.",
    organica: "Las corrientes de cabecera conservan valores bajos y los tramos receptores de alcantarillado concentran la carga. El contraste localiza el ingreso de materia orgánica en la red hídrica.",
    solidos: "El contraste localiza las subcuencas con mayor producción de sedimento, por erosión, extracción de material o minería.",
    sales: "La litología de cada subcuenca fija un nivel de base. Los puntos muy por encima de sus vecinos señalan vertimientos o drenaje minero.",
    oxigeno: "Los tramos de alta pendiente se reairean por turbulencia. Los valores bajos corresponden a tramos lénticos o con demanda de oxígeno por materia orgánica.",
    indiceAgua: "El contraste entre cabeceras y tramos urbanos corresponde a la carga que recibe cada corriente en su recorrido.",
  };
  return { ...comun, sintesis: razon < 100 ? `El valor más alto es ${numero(razon)} veces el más bajo.` : "Los valores difieren en más de dos órdenes de magnitud entre estaciones.", texto: texto[f] ?? "El contraste corresponde a las condiciones de cada sitio." };
}

/** Qué fenómeno explica que dos parámetros varíen juntos (`directa`) o en sentido contrario (`inversa`). La clave va en orden alfabético. */
const PAREJAS: Record<string, { directa?: string; inversa?: string }> = {
  "PM10|PM25": { directa: "El PM2.5 forma parte del PM10 y comparten la dispersión: una parte de la relación es aritmética." },
  "CO|PM25": { directa: "El CO es trazador de combustión incompleta: el PM2.5 tiene un componente primario del tránsito." },
  "CO|PM10": { directa: "El CO es trazador de combustión incompleta: el tránsito aporta partículas por el escape y por la resuspensión." },
  "NO2|PM25": { directa: "El NO₂ es trazador del tránsito y precursor de nitratos: apunta a emisión vehicular directa y a aerosol secundario." },
  "NO2|PM10": { directa: "El NO₂ es trazador del tránsito: apunta a emisión vehicular y resuspensión de polvo de vías." },
  "PM25|SO2": { directa: "El SO₂ proviene de combustibles con azufre y forma sulfatos: apunta a diésel, carbón o industria." },
  "PM10|SO2": { directa: "El SO₂ proviene de combustibles con azufre: apunta a diésel, carbón o industria." },
  "O3|PM25": { directa: "Los dos crecen en masas de aire envejecidas y con alta radiación: apunta a formación fotoquímica secundaria o a humo de quemas.", inversa: "El ozono crece con la radiación, cuando la capa de mezcla es más alta y diluye las partículas." },
  "O3|PM10": { directa: "Los días secos y con radiación favorecen a la vez el ozono y la resuspensión.", inversa: "El ozono crece con la radiación, cuando la capa de mezcla es más alta y diluye las partículas." },
  "NO2|O3": { directa: "Comparten las condiciones de estabilidad que acumulan contaminantes.", inversa: "Titulación: el NO de los vehículos consume ozono y produce NO₂." },
  "CO|O3": { directa: "El CO es precursor del ozono en aire envejecido: apunta a transporte y no a tránsito cercano.", inversa: "Cerca del tránsito, el NO emitido junto con el CO consume el ozono." },
  "CO|NO2": { directa: "Comparten la fuente: motores de combustión." },
  "CO|SO2": { directa: "Comparten procesos de combustión." },
  "NO2|SO2": { directa: "Comparten fuentes de combustión con azufre, como el diésel." },
  "O3|TEMP": { directa: "Fotoquímica: la radiación que calienta el aire también forma ozono." },
  "HUMR|O3": { inversa: "La humedad alta acompaña a la nubosidad, que reduce la radiación y la formación de ozono." },
  "O3|PRECIP": { inversa: "La nubosidad de los días de lluvia reduce la radiación y la formación de ozono." },
  "PM25|PRECIP": { inversa: "Deposición húmeda y mayor mezcla vertical en los días de lluvia." },
  "PM10|PRECIP": { inversa: "Deposición húmeda y supresión de la resuspensión en vías mojadas." },
  "PM25|TEMP": { directa: "Los días cálidos y secos favorecen la formación secundaria y las quemas.", inversa: "El calentamiento del suelo eleva la capa de mezcla y diluye las partículas." },
  "PM10|TEMP": { directa: "Los días cálidos y secos favorecen la resuspensión.", inversa: "El calentamiento del suelo eleva la capa de mezcla y diluye las partículas." },
  "HUMR|PM25": { directa: "Las partículas higroscópicas absorben agua, y el aire húmedo acompaña a una capa de mezcla baja.", inversa: "Los días secos favorecen las quemas y la resuspensión." },
  "HUMR|PM10": { directa: "El aire húmedo acompaña a una capa de mezcla baja.", inversa: "El suelo seco libera más polvo." },
  "HUMR|TEMP": { inversa: "Con el mismo vapor de agua, el aire más cálido tiene menor humedad relativa." },
  "HUMR|PRECIP": { directa: "La lluvia humedece el aire por evaporación." },
  "PRECIP|TEMP": { inversa: "La nubosidad y la evaporación enfrían el aire en los días de lluvia." },
  "HUMEDAD|TEMPERATURA": { inversa: "Con el mismo vapor de agua, el aire más cálido tiene menor humedad relativa." },
  "HUMEDAD|PRECIPITACION": { directa: "La lluvia humedece el aire por evaporación." },
  "PRECIPITACION|TEMPERATURA": { inversa: "La nubosidad y la evaporación enfrían el aire en los días de lluvia." },
  "NIVEL|PRECIPITACION": { directa: "Respuesta de la cuenca: la lluvia del día llega al cauce por escorrentía." },
  "CAUDAL|PRECIPITACION": { directa: "Respuesta de la cuenca: la lluvia del día llega al cauce por escorrentía." },
  "CAUDAL|NIVEL": { directa: "Es la curva de gasto: el caudal crece con la altura de la lámina de agua." },
  "DBO5|DQO": { directa: "Las dos miden materia oxidable: crecen juntas con las aguas residuales." },
  "COLIFORMESFECALES|DBO5": { directa: "Materia orgánica y bacterias fecales juntas identifican aguas residuales domésticas." },
  "COLIFORMESFECALES|DQO": { directa: "Materia oxidable y bacterias fecales juntas identifican aguas residuales domésticas." },
  "COLIFORMESFECALES|COLIFORMESTOTALES": { directa: "Los fecales forman parte de los totales: una parte de la relación es aritmética." },
  "COLIFORMESTOTALES|DBO5": { directa: "Apunta a aguas residuales domésticas." },
  "DBO5|FOSFOROTOTAL": { directa: "El fósforo de excretas y detergentes llega con la materia orgánica: aguas residuales domésticas." },
  "DBO5|NITROGENOTOTAL": { directa: "El nitrógeno orgánico y amoniacal llega con la materia orgánica: aguas residuales domésticas." },
  "DQO|FOSFOROTOTAL": { directa: "El fósforo llega con la materia oxidable: aguas residuales." },
  "DQO|NITROGENOTOTAL": { directa: "El nitrógeno llega con la materia oxidable: aguas residuales." },
  "FOSFOROTOTAL|NITROGENOTOTAL": { directa: "Los nutrientes comparten origen: aguas residuales o escorrentía agropecuaria." },
  "DBO5|OD": { inversa: "Los microorganismos consumen oxígeno al degradar la materia orgánica." },
  "DBO5|SATURACION": { inversa: "Los microorganismos consumen oxígeno al degradar la materia orgánica." },
  "DQO|OD": { inversa: "La oxidación de la carga vertida consume el oxígeno disuelto." },
  "DQO|SATURACION": { inversa: "La oxidación de la carga vertida consume el oxígeno disuelto." },
  "COLIFORMESFECALES|OD": { inversa: "El oxígeno baja donde llegan aguas residuales." },
  "COLIFORMESFECALES|SATURACION": { inversa: "El oxígeno baja donde llegan aguas residuales." },
  "OD|TEMPERATURAAGUA": { inversa: "La solubilidad del oxígeno disminuye con la temperatura del agua." },
  "PH|SATURACION": { directa: "La fotosíntesis produce oxígeno y consume CO₂, lo que eleva el pH." },
  "OD|PH": { directa: "La fotosíntesis produce oxígeno y consume CO₂, lo que eleva el pH." },
  "SOLIDOSSUSPENDIDOS|TURBIEDAD": { directa: "Las dos miden partículas en suspensión: la turbiedad puede servir para estimar los sólidos." },
  "FOSFOROTOTAL|SOLIDOSSUSPENDIDOS": { directa: "El fósforo viaja adherido al sedimento: apunta a erosión del suelo." },
  "FOSFOROTOTAL|TURBIEDAD": { directa: "El fósforo viaja adherido al sedimento: apunta a erosión del suelo." },
  "COLIFORMESFECALES|SOLIDOSSUSPENDIDOS": { directa: "La escorrentía arrastra sedimento y bacterias, o las crecientes remueven el lecho." },
  "COLIFORMESFECALES|TURBIEDAD": { directa: "La escorrentía arrastra sedimento y bacterias, o las crecientes remueven el lecho." },
  "DQO|SOLIDOSSUSPENDIDOS": { directa: "Una parte de la materia oxidable viaja en partículas." },
  "CONDUCTIVIDAD|DUREZA": { directa: "El calcio y el magnesio dominan las sales disueltas: mineralización de origen geológico." },
  "ALCALINIDAD|CONDUCTIVIDAD": { directa: "Los bicarbonatos dominan las sales disueltas: disolución de rocas carbonatadas o aporte subterráneo." },
  "ALCALINIDAD|DUREZA": { directa: "Bicarbonatos de calcio y magnesio: mineralización de origen geológico." },
  "CONDUCTIVIDAD|SOLIDOSSUSPENDIDOS": { directa: "Sales y sedimento llegan juntos: apunta a vertimientos o a minería.", inversa: "En aguas altas la escorrentía diluye las sales y arrastra sedimento." },
  "CONDUCTIVIDAD|TURBIEDAD": { directa: "Sales y sedimento llegan juntos: apunta a vertimientos o a minería.", inversa: "En aguas altas la escorrentía diluye las sales y arrastra sedimento." },
  "CONDUCTIVIDAD|DBO5": { directa: "Las aguas residuales aportan sales además de materia orgánica." },
  "CONDUCTIVIDAD|DQO": { directa: "Las aguas residuales aportan sales además de materia oxidable." },
  "COLIFORMESFECALES|CONDUCTIVIDAD": { directa: "Las aguas residuales aportan sales además de bacterias." },
  "CONDUCTIVIDAD|NITROGENOTOTAL": { directa: "El amonio y los nitratos de las aguas residuales aumentan la conductividad." },
  "DBO5|NITRATOS": { inversa: "Con mucha materia orgánica y poco oxígeno, el nitrógeno permanece como amonio y no pasa a nitrato." },
  "NITRATOS|OD": { directa: "La nitrificación requiere oxígeno: el nitrato aparece donde el agua se recupera.", inversa: "El nitrato llega con vertimientos que también consumen oxígeno." },
};

const INDICES = new Set(["ICA7", "ICOMI", "ICOMO", "ICOSUS"]);

export function deAsociaciones(as: Asociacion[], c: Contexto, nombre: (codigo: string) => string): Inferencia {
  const propio = sustancia(c.p.codigo);
  const claras = as.filter((a) => a.clara);
  const [primera] = as;
  const comun = {
    cifras: cifras(
      ["Asociaciones significativas", `${claras.length} de ${as.length}`],
      claras.length === 0 && ["Más alta", `${nombre(primera.parametro)}, ρ = ${conSigno(primera.rho)}`],
      ...claras.slice(0, 4).map((a): [string, string] => [mayuscula(nombre(a.parametro)), `ρ = ${conSigno(a.rho)}; n = ${a.n.toLocaleString("es-CO")}`]),
    ),
    alcance: "Una asociación es significativa con ρ de ±0,20 o más y p menor de 0,05 tras la corrección de Bonferroni. La correlación establece variación conjunta, no causalidad.",
  };
  if (claras.length === 0) return { ...comun, sintesis: "Sin asociación comprobada con otros parámetros.", texto: "La variación no coincide con la de los demás parámetros medidos en la estación. Es compatible con varias fuentes de peso similar, con un control local o con una muestra insuficiente para comprobar la relación." };
  const de = (a: Asociacion) => `${nombre(a.parametro)} (ρ = ${conSigno(a.rho)})`;
  if (INDICES.has(propio))
    return {
      ...comun,
      sintesis: `El índice varía sobre todo con ${lista(claras.slice(0, 2).map((a) => nombre(a.parametro)))}.`,
      texto: "El índice se calcula con varias de estas variables, de modo que una parte de la correlación es aritmética. Las de mayor ρ son las que gobiernan sus cambios de una muestra a otra.",
      fuentes: undefined,
    };
  const frases = claras.slice(0, 4).map((a) => {
    const causa = PAREJAS[[propio, a.parametro].sort().join("|")]?.[a.rho > 0 ? "directa" : "inversa"];
    return `${mayuscula(nombre(a.parametro))}: ${causa ? minuscula(causa) : (a.rho > 0 ? "varía en el mismo sentido, por una fuente o una condición común." : "varía en sentido contrario, relación no usual entre estos parámetros.")}`;
  });
  const oxigeno = familia(c.p) === "organica" || familia(c.p) === "oxigeno";
  return { ...comun, sintesis: `La asociación más fuerte es con ${de(claras[0])}.`, texto: frases.join(" "), fuentes: c.p.red === "AIRE" ? [FUENTES.aerosol] : oxigeno ? [FUENTES.metcalf, FUENTES.streeter] : undefined };
}

export type InferenciaDe = Inferencia & { titulo: string; grafica?: Grafica };

/** La inferencia de cada resultado que tiene la pantalla y la gráfica que la respalda, en el mismo orden de las tarjetas. */
export function inferenciasDe(m: Mineria, comparadas: Comparada[], c: Contexto, nombre: (codigo: string) => string): InferenciaDe[] {
  const filas: [string, Inferencia | undefined | false | null, () => Grafica | undefined][] = [
    ["Evolución anual", deTendencia(m, c), () => graficas.anual(m, c)],
    ["Comportamiento mensual", m.mes && deMeses(m, c), () => graficas.mensual(m, c, familia(c.p) === "particulas")],
    ["Comportamiento semanal", m.semana && deSemana(m, c), () => graficas.semanal(m)],
    ["Contraste entre días con y sin precipitación", m.lluvia && deLluvia(m, c), () => graficas.lluvia(m)],
    ["Excedencias del límite diario", m.excedencias !== null && m.excedencias.anios.length > 0 && deExcedencias(m, c), () => graficas.excedencias(m)],
    ["Proporción de PM2.5 en el PM10", m.proporcion.length > 0 && deProporcion(m), () => graficas.proporcion(m)],
    ["Anomalía mensual frente al promedio histórico", m.desviaciones.length > 0 && deDesviaciones(m, c), () => graficas.desviaciones(m)],
    ["Muestras por categoría del ICA7", m.categorias.length > 0 && deCategorias(m), () => graficas.categorias(m)],
    ["Variables que determinan el ICA7", m.aportes && deAportes(m), () => graficas.aportes(m)],
    ["Calendario del ICA del aire", m.calendario.length > 0 && deCalendario(m, c), () => graficas.calendario(mesesDelCalendario(m), c)],
    ["Histórico mensual", m.meses.length > 0 && deHistorico(m, c), () => graficas.historico(m, c)],
    [c.p.acumulado ? "Días de mayor precipitación" : "Valores atípicos", m.dias > 0 && deAtipicos(m, c), () => (c.p.acumulado ? graficas.maximos(m, c) : graficas.atipicos(m))],
    ["Comparación de estaciones", deComparacion(comparadas, c), () => graficas.comparacion(comparadas, c, CON_FONDO.has(familia(c.p)))],
    ["Asociación con otros parámetros", m.asociaciones.length > 0 && deAsociaciones(m.asociaciones, c, nombre), () => graficas.asociacion(m, nombre)],
    ["El Niño y La Niña", m.efectoEnso && deEnso(m, c), () => graficas.enso(m)],
  ];
  return filas.flatMap(([titulo, i, grafica]) => (i ? [{ titulo, ...i, grafica: grafica() }] : []));
}
