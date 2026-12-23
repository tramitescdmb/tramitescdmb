import type { Parametro } from "@/lib/red-monitoreo";
import { sustancia, type Comparada, type Mineria } from "@/lib/red-monitoreo-analisis";
import { concentracion, temporadas, type Asociacion, type VariableIca7 } from "@/lib/red-monitoreo-asociacion";
import { media, MESES, numero } from "@/lib/red-monitoreo-estadistica";
import { decimales, lista, mayuscula, plural, porcentaje, signo, type Contexto } from "@/lib/red-monitoreo-formato";
import * as graficas from "@/lib/red-monitoreo-inferencias-graficas";
import { desviacion, VARIABLES } from "@/lib/red-monitoreo-indicadores";
import type { Grafica } from "@/lib/red-monitoreo-inferencias-graficas";
import { claveMes, type Enso, type FaseEnso } from "@/lib/red-monitoreo-oni";

/**
 * Explicación técnica más probable de un resultado, elegida con las cifras del análisis y no con una regla fija por
 * parámetro. Es una hipótesis: por eso se redacta como compatibilidad y se citan las fuentes. `sintesis` va al comienzo del informe.
 */
export type Inferencia = { sintesis: string; texto: string; fuentes?: string[] };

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
/** Contaminantes que se reparten entre el fondo común de la ciudad y el aporte de cada sitio. */
const CON_FONDO = new Set<Familia>(["particulas", "gas"]);
/** Concentraciones: su distribución tiene una cola hacia los valores altos. */
const ASIMETRICA = new Set<Familia>(["particulas", "gas", "ozono", "organica", "solidos", "sales", "caudal"]);

const nombreMes = (x: { anio: number; mes: number }) => `${MESES[x.mes]} de ${x.anio}`;
const faseDe = (enso: Enso, x: { anio: number; mes: number }) => enso.get(claveMes(x.anio, x.mes));
const enFase: Record<FaseEnso, string> = { nino: "bajo El Niño", nina: "bajo La Niña", neutro: "en fase neutra" };

export function deTendencia(m: Mineria, c: Contexto): Inferencia | undefined {
  const t = m.tendencia;
  if (!t) return undefined;
  const nivel = media(m.anios.map((a) => a.valor));
  const relativo = `${numero(Math.round(Math.abs(t.porAnio / nivel) * 1000) / 10)} %`;
  const dominados = (fase: FaseEnso) => m.anios.filter((a) => MESES.filter((_, mes) => faseDe(m.enso, { anio: a.anio, mes })?.fase === fase).length >= 6).map((a) => a.anio);
  const [ninos, ninas] = [dominados("nino"), dominados("nina")];
  const clima =
    c.continua && ninos.length + ninas.length > 0 && m.anios.length <= 12
      ? ` En la serie hay ${[ninos.length ? `años con predominio de El Niño (${lista(ninos.map(String))})` : "", ninas.length ? `años con predominio de La Niña (${lista(ninas.map(String))})` : ""].filter(Boolean).join(" y ")}: una parte del cambio entre años puede ser climática${FUENTE_HUMANA.has(familia(c.p)) ? " y no de las fuentes" : ""}.`
      : "";
  const fuentes = clima ? [FUENTES.oni] : undefined;
  if (t.sentido === "estable") {
    const [menor, mayor] = t.entre;
    return {
      sintesis: "La serie anual no tiene un cambio sostenido.",
      texto: `Los datos admiten cambios entre ${signo(menor, numero(Math.abs(menor)))} y ${signo(mayor, numero(Math.abs(mayor)))} ${c.unidad} por año. ${t.anios < 10 ? `Con ${t.anios} años, la prueba solo detecta cambios grandes frente a la variación entre años: la ausencia de tendencia no equivale a estabilidad demostrada.` : `Con ${t.anios} años de serie, la variación entre años pesa más que cualquier cambio de fondo.`}${clima}`,
      fuentes,
    };
  }
  const sube = t.sentido === "sube";
  const ultimo = m.anios[m.anios.length - 1];
  const meta = c.p.limiteAnual2030;
  const falta = meta !== undefined && !sube && !m.conjunto && ultimo.valor > meta ? Math.ceil((ultimo.valor - meta) / -t.porAnio) : null;
  return {
    sintesis: `${sube ? "Aumento" : "Disminución"} sostenid${sube ? "o" : "a"} de ${relativo} anual.`,
    texto: `El cambio es compatible con ${TENDENCIA[familia(c.p)][sube ? "sube" : "baja"]}.${clima}${falta === null ? "" : ` Si la pendiente se mantuviera, el promedio llegaría a ${meta} ${c.unidad}, nivel exigible desde 2030, hacia ${ultimo.anio + falta}. Es una extrapolación lineal.`}`,
    fuentes,
  };
}

export function deMeses(m: Mineria, c: Contexto): Inferencia | undefined {
  const xs = m.mes!;
  if (!m.pMes || m.pMes.p >= 0.05)
    return { sintesis: "No se comprueba una temporada definida.", texto: `Sin un ciclo anual comprobado, la variación entre meses responde a eventos de cada año${FUENTE_HUMANA.has(familia(c.p)) ? " y a la emisión local" : ""} más que a la época climática. Una serie corta también puede ocultar el ciclo.` };
  const alto = xs.indexOf(Math.max(...xs));
  const picos = temporadas(xs);
  const f = familia(c.p);
  if (f === "lluvia") {
    const pci = concentracion(xs);
    const reparto = pci <= 10 ? "una distribución uniforme" : pci <= 15 ? "una concentración moderada" : pci <= 20 ? "una distribución irregular" : "una concentración fuerte en pocos meses";
    return {
      sintesis: `Régimen de lluvias ${picos.length === 2 ? "bimodal" : picos.length === 1 ? "de un solo máximo" : "sin máximos definidos"}${picos.length ? `, con máximo en ${lista(picos.map((i) => MESES[i]))}` : ""}.`,
      texto: `${picos.length === 2 && picos[0] >= 2 && picos[0] <= 5 && picos[1] >= 8 && picos[1] <= 10 ? "Los dos máximos son propios de la región Andina y corresponden al paso de la Zona de Confluencia Intertropical hacia el norte y hacia el sur." : "La región Andina suele tener dos máximos, por el doble paso de la Zona de Confluencia Intertropical: de marzo a junio y de septiembre a noviembre. Aquí no se reproduce ese patrón, lo que puede deberse al relieve local, a la altitud o a una serie corta."} El índice de concentración de Oliver es de ${decimales(pci, 1)}, que indica ${reparto}.`,
      fuentes: [FUENTES.oliver],
    };
  }
  if (f === "particulas") {
    const primeros = alto >= 1 && alto <= 3;
    return {
      sintesis: `Máximo estacional en ${MESES[alto]}${primeros ? ", en la temporada de mayor estabilidad atmosférica y de quemas" : ""}.`,
      texto: primeros
        ? "Entre febrero y abril coinciden dos mecanismos: mayor estabilidad atmosférica, con una capa de mezcla más delgada que acumula las emisiones locales, y el transporte de humo de las quemas de la Orinoquía, documentado para Bucaramanga. El aumento no exige que crezcan las fuentes locales. Para separar los dos aportes se requieren trayectorias de masas de aire o trazadores como el levoglucosano."
        : `El máximo no cae entre febrero y abril, que es la temporada regional de estabilidad y quemas. Es compatible con un control local: actividad de las fuentes cercanas, resuspensión en meses secos${alto >= 5 && alto <= 7 ? " o transporte de polvo del Sahara, frecuente a mitad de año" : ""}.`,
      fuentes: primeros ? [FUENTES.quemas, FUENTES.transporte, FUENTES.eca] : [FUENTES.transporte],
    };
  }
  const explicacion: Partial<Record<Familia, string>> = {
    ozono: "La formación de ozono depende de la radiación ultravioleta y de los precursores. El máximo señala los meses con menos nubosidad y mayor estabilidad; los mínimos, los de más nubes y lluvia, que reducen la fotólisis del NO₂.",
    gas: "Como la emisión vehicular cambia poco durante el año, el ciclo es compatible con el espesor de la capa de mezcla: con la misma emisión, una capa más delgada produce concentraciones más altas.",
    temperatura: "Cerca del ecuador la temperatura varía poco en el año. El ciclo responde a la nubosidad y a la lluvia más que a la posición del sol: los meses secos son los más cálidos.",
    humedad: "El ciclo sigue al de la lluvia y es inverso al de la temperatura.",
    caudal: "El ciclo sigue al de la lluvia con el retraso propio de la cuenca, que almacena agua en el suelo y en el subsuelo.",
  };
  return { sintesis: `Ciclo anual definido, con máximo en ${MESES[alto]}.`, texto: explicacion[f] ?? "El ciclo se repite cada año y responde a la época climática." };
}

export function deSemana(m: Mineria, c: Contexto): Inferencia {
  const xs = m.semana!;
  const f = familia(c.p);
  const habiles = media(xs.slice(0, 5));
  const domingo = xs[6] / habiles - 1;
  const claro = m.pSemana !== null && m.pSemana.p < 0.05 && Math.abs(domingo) >= 0.03;
  const meteorologica = f === "temperatura" || f === "humedad";
  if (!claro)
    return {
      sintesis: "Sin ciclo semanal apreciable.",
      texto: meteorologica
        ? "Es lo esperado: la atmósfera no distingue los días de la semana."
        : "La actividad humana cambia los domingos y la meteorología no. Sin diferencia entre días, predomina un aporte que no depende de la actividad semanal: fondo regional, transporte de otras zonas o fuentes que operan todos los días.",
    };
  if (f === "ozono")
    return domingo > 0
      ? { sintesis: `Efecto fin de semana: el ozono sube ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "Con menos tránsito hay menos NO que consuma el ozono. Que suba cuando bajan los óxidos de nitrógeno es propio de un régimen limitado por compuestos orgánicos volátiles: reducir solo los NOₓ podría aumentar el ozono en este sitio.", fuentes: [FUENTES.aerosol] }
      : { sintesis: `El ozono baja ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "Que el ozono baje junto con sus precursores es propio de un régimen limitado por óxidos de nitrógeno: reducir los NOₓ reduciría el ozono en este sitio.", fuentes: [FUENTES.aerosol] };
  if (meteorologica) return { sintesis: "Ciclo semanal sin causa atmosférica conocida.", texto: "La atmósfera no distingue los días de la semana. Una diferencia de este tipo sugiere calor de origen urbano o una condición del instrumento, y conviene verificarla." };
  return domingo < 0
    ? {
        sintesis: `${elParametro(c.p)} baja ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`,
        texto: `La meteorología es igual en promedio todos los días, de modo que la diferencia se atribuye a la emisión local. El ${porcentaje(domingo)} es una cota inferior del aporte de tránsito, industria y obras: los domingos ese aporte se reduce, no desaparece. El resto combina la emisión que no para y el fondo regional.`,
        fuentes: f === "particulas" ? [FUENTES.eca] : undefined,
      }
    : { sintesis: `${elParametro(c.p)} sube ${porcentaje(domingo)} los domingos frente al promedio de lunes a viernes.`, texto: "No es el patrón del tránsito ni de la industria. Es compatible con fuentes de fin de semana cercanas a la estación, como asaderos, quemas o eventos." };
}

export function deLluvia(m: Mineria, c: Contexto): Inferencia {
  const l = m.lluvia!;
  const cambio = l.conLluvia / l.sinLluvia - 1;
  const fina = c.p.codigo === "PM25";
  const k = m.conjunto?.lluvia;
  const nulo = k ? k.igual >= k.baja + k.sube : l.p >= 0.05 || Math.abs(cambio) < 0.05;
  if (nulo)
    return {
      sintesis: `${elParametro(c.p)} no baja de forma apreciable los días con 1 mm de lluvia o más.`,
      texto: fina
        ? "Es compatible con la física del lavado: las partículas de 0,1 a 1 µm, donde se concentra la masa del PM2.5, son las que las gotas capturan con menor eficiencia. Además, la emisión se repone el mismo día, y el promedio de 24 horas mezcla las horas de lluvia con las secas."
        : "La lluvia captura bien las partículas gruesas, pero la emisión y la resuspensión se reponen al secarse las vías, y el promedio de 24 horas mezcla las horas de lluvia con las secas.",
      fuentes: [FUENTES.aerosol],
    };
  const sintesis = `${elParametro(c.p)} es ${porcentaje(cambio)} ${cambio < 0 ? "menor" : "mayor"} los días con 1 mm de lluvia o más.`;
  const promedios = `${mayuscula(`${enPeriodo(m).trim()}, el promedio fue`.replace(/^, /, ""))} de ${numero(l.conLluvia)} ${c.unidad} en ${k ? "los días con lluvia" : plural(l.diasCon, "día con lluvia", "días con lluvia")} y de ${numero(l.sinLluvia)} en ${k ? "los demás" : `los otros ${l.diasSin.toLocaleString("es-CO")}`}.`;
  return cambio < 0
    ? { sintesis, texto: `${promedios} Actúan a la vez el lavado por las gotas, la supresión de la resuspensión en vías húmedas y la mayor mezcla vertical durante la convección.${fina ? " En la fracción fina el lavado es poco eficiente, de modo que la mezcla vertical explica buena parte de la reducción." : " En la fracción gruesa domina la supresión de la resuspensión."}`, fuentes: [FUENTES.aerosol] }
    : { sintesis, texto: `${promedios} Es compatible con humedad alta y poca ventilación: las partículas higroscópicas absorben agua y aumentan de masa, y la capa de mezcla es más delgada bajo cielo cubierto. También puede ocurrir que la lluvia y las concentraciones altas compartan temporada.`, fuentes: [FUENTES.aerosol] };
}

export function deExcedencias(m: Mineria, c: Contexto): Inferencia | undefined {
  const { anios, porMes, repite } = m.excedencias!;
  const dias = anios.reduce((s, a) => s + a.dias, 0);
  if (dias === 0) return { sintesis: `Ningún día superó el límite diario${enPeriodo(m)}.`, texto: "Las condiciones de acumulación del periodo no alcanzaron para superar el límite, incluso en la temporada desfavorable." };
  const trimestre = MESES.map((_, i) => porMes[i] + porMes[(i + 1) % 12] + porMes[(i + 2) % 12]);
  const i = trimestre.indexOf(Math.max(...trimestre));
  const parte = trimestre[i] / dias;
  const base = dias / anios.reduce((s, a) => s + a.validos, 0);
  const sigue = repite.de >= 5 ? repite.dias / repite.de : 0;
  const agrupadas = dias >= 5 && sigue > base * 1.5;
  const conDias = MESES.filter((_, j) => porMes[j] > 0);
  const rango = `${MESES[i]} y ${MESES[(i + 2) % 12]}`;
  return {
    sintesis: parte >= 0.5 && dias >= 10 ? `De los ${dias.toLocaleString("es-CO")} días sobre el límite${enPeriodo(m)}, el ${porcentaje(parte)} ocurrió entre ${rango}.` : `${elParametro(c.p)} superó el límite diario ${plural(dias, "día", "días")}${enPeriodo(m)}: en ${lista(conDias)}.`,
    texto: `${
      parte >= 0.5 && dias >= 10
        ? `Una concentración así en tres meses, cuando la emisión urbana es parecida todo el año, apunta a la meteorología y al transporte regional como disparadores.${i <= 2 ? " El trimestre coincide con la temporada de quemas y de mayor estabilidad atmosférica." : ""}`
        : dias < 10
          ? "Son pocos días para reconocer una temporada: es compatible con eventos puntuales."
          : "Se suman los días de todos los años según su mes. Ningún trimestre reúne la mitad, lo que apunta a eventos locales más que a una temporada."
    }${agrupadas ? ` Después de un día sobre el límite, la probabilidad de otro es de ${porcentaje(sigue)}, frente a ${porcentaje(base)} en general. Esa persistencia es propia de episodios de varios días en los que la capa de mezcla baja impide renovar el aire.` : ""}`,
    fuentes: parte >= 0.5 && dias >= 10 && i <= 2 ? [FUENTES.quemas, FUENTES.eca] : undefined,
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
  const f = familia(c.p);
  const e = clima(m, ds);
  const esperado = CON_EL_NINO[f];
  const nivel = `${signo(promedio, porcentaje(promedio))} en promedio`;
  if (Math.abs(promedio) < 0.05) return { sintesis: "Los últimos meses están en su nivel habitual.", texto: "Las anomalías se compensan: no hay evidencia de un cambio reciente en las fuentes ni en el clima." };
  if (!e || !esperado) {
    const mecanismo = TENDENCIA[f][promedio > 0 ? "sube" : "baja"];
    return { sintesis: `Los últimos meses están ${promedio > 0 ? "por encima" : "por debajo"} de lo habitual (${nivel}).`, texto: `La mitad o más de los meses no estuvo bajo El Niño ni bajo La Niña, de modo que el fenómeno no explica el desvío. Es compatible con ${mecanismo}.` };
  }
  const fenomeno = e.fase === "nino" ? "El Niño" : "La Niña";
  const contexto = `${e.n} de los ${ds.length} meses transcurrieron bajo ${fenomeno}, con un ONI medio de ${signo(e.oni, decimales(Math.abs(e.oni), 1))} °C. ${PORQUE_EL_NINO[f]}.`;
  const fuentes = [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : [])];
  if (Math.abs(promedio) <= desviacion(ds.map((d) => d.cambio)))
    return { sintesis: `Desvío de ${nivel}, sin un sentido definido.`, texto: `${contexto} En estos meses el efecto no se distingue: la variación entre un mes y otro es mayor que el desvío medio.`, fuentes };
  const concuerda = Math.sign(promedio) === esperado * (e.fase === "nino" ? 1 : -1);
  return {
    sintesis: `Desvío de ${nivel}, ${concuerda ? "concordante con" : "contrario al esperado para"} ${fenomeno}.`,
    texto: `${contexto} ${
      concuerda ? "La anomalía tiene el signo esperado, por lo que el clima explica al menos una parte." : `La anomalía tiene el signo opuesto: otro factor pesa más que el fenómeno. ${f === "particulas" || f === "ozono" ? "Es compatible con una reducción de la emisión o con mejor ventilación local." : f === "caudal" ? "Puede ser el retraso propio de la cuenca." : "Es compatible con la variabilidad local, que en montaña cambia de una ladera a otra."}`
    }`,
    fuentes,
  };
}

export function deEnso(m: Mineria, c: Contexto): Inferencia {
  const e = m.efectoEnso!;
  const f = familia(c.p);
  const [nino, nina] = (["nino", "nina"] as const).map((x) => e.fases.find((y) => y.fase === x)!.cambio);
  const claro = e.prueba !== null && e.prueba.p < 0.05;
  const esperado = CON_EL_NINO[f];
  const concuerda = esperado !== undefined && Math.sign(nino - nina) === esperado;
  const corta = m.meses.length < 15 ? " Con una serie de pocos años hay uno o dos episodios de cada tipo, de modo que el contraste puede confundirse con la tendencia o con cambios de la emisión." : "";
  return {
    sintesis: !claro ? "El Niño y La Niña no producen un cambio comprobado." : `Con El Niño el valor cambia ${signo(nino, porcentaje(nino))}; con La Niña, ${signo(nina, porcentaje(nina))}.`,
    texto: `${PORQUE_EL_NINO[f] ? `${PORQUE_EL_NINO[f]}. ` : ""}${
      !claro ? "En estos datos la diferencia entre fases no se distingue de la variación normal entre meses." : esperado === undefined ? "En estos datos las fases difieren." : concuerda ? "Los datos muestran ese mismo sentido, de modo que el fenómeno sirve como predictor de la condición de los meses siguientes." : "Los datos muestran el sentido contrario, lo que apunta a que otro factor coincidió con los episodios."
    }${corta}`,
    fuentes: [FUENTES.oni, ...(f === "lluvia" || f === "caudal" ? [FUENTES.poveda] : f === "particulas" ? [FUENTES.quemas] : [])],
  };
}

export function deProporcion(m: Mineria): Inferencia {
  const filas = m.proporcion;
  const ultimo = filas[filas.length - 1];
  const cambio = ultimo.valor - filas[0].valor;
  return {
    sintesis: ultimo.valor >= 60 ? "Predominan las partículas de combustión y secundarias." : ultimo.valor <= 40 ? "Predomina el polvo de origen mecánico." : "Mezcla de combustión y de polvo resuspendido.",
    texto: `${
      ultimo.valor >= 60
        ? "Las partículas finas provienen del escape de vehículos, de las quemas y de la conversión de gases en sulfatos, nitratos y compuestos orgánicos. El control de los combustibles y de los motores diésel tiene más efecto que el de polvo."
        : ultimo.valor <= 40
          ? "La fracción gruesa se genera por abrasión: vías, frenos, llantas, obras y suelo descubierto. Se deposita cerca de la fuente, lo que apunta a un origen local."
          : "Ninguna fracción domina, propio de una estación urbana con tránsito y vías que resuspenden polvo."
    }${filas.length > 1 && Math.abs(cambio) >= 5 ? ` La fracción ${cambio > 0 ? "fina" : "gruesa"} ganó ${decimales(Math.abs(cambio), 1)} puntos desde ${filas[0].anio}: cambió la mezcla de fuentes, no solo su magnitud.` : ""}`,
    fuentes: [FUENTES.aerosol, FUENTES.eca],
  };
}

/** Promedio de los meses del calendario que tienen diez días medidos o más. */
function mesesDelCalendario(m: Mineria) {
  const meses = new Map<string, number[]>();
  for (const d of m.calendario) meses.set(d.fecha.slice(0, 7), [...(meses.get(d.fecha.slice(0, 7)) ?? []), d.valor]);
  return [...meses].filter(([, xs]) => xs.length >= 10).map(([k, xs]) => ({ anio: Number(k.slice(0, 4)), mes: Number(k.slice(5)) - 1, valor: media(xs) }));
}

export function deCalendario(m: Mineria): Inferencia {
  const filas = mesesDelCalendario(m);
  if (filas.length < 2) return { sintesis: "Serie reciente sin meses suficientes para comparar.", texto: "Con menos de dos meses completos no se distingue un episodio de la condición habitual." };
  const [alto, bajo] = [filas.reduce((x, f) => (f.valor > x.valor ? f : x)), filas.reduce((x, f) => (f.valor < x.valor ? f : x))];
  const veces = alto.valor / bajo.valor;
  return {
    sintesis: `El último año tuvo su mes más desfavorable en ${nombreMes(alto)}.`,
    texto: `La concentración de ${nombreMes(alto)} fue ${numero(veces)} veces la de ${nombreMes(bajo)}. ${veces >= 1.5 ? "Una diferencia así entre meses, con una emisión urbana similar, indica que la dispersión atmosférica y el transporte regional modulan la calidad del aire más que las variaciones de las fuentes." : "La diferencia entre meses es moderada: domina una emisión local constante."}`,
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

export function deCategorias(m: Mineria): Inferencia | undefined {
  const a = m.aportes;
  if (!a) return undefined;
  const favorable = (f: Mineria["categorias"][number]) => (f.cuentas[3] + f.cuentas[4]) / f.cuentas.reduce((s, x) => s + x, 0);
  const [primero, ultimo] = [m.categorias[0], m.categorias[m.categorias.length - 1]];
  const cambio = favorable(ultimo) - favorable(primero);
  const [v] = a.variables;
  return {
    sintesis: `La calidad del agua está limitada por ${VARIABLES[v.variable]}.`,
    texto: `La variable que más resta al índice se asocia con ${ORIGEN[v.variable]}.${primero.anio === ultimo.anio ? "" : ` Las muestras en condición Buena o Aceptable pasaron de ${porcentaje(favorable(primero))} en ${primero.anio} a ${porcentaje(favorable(ultimo))} en ${ultimo.anio}: ${Math.abs(cambio) < 0.05 ? "la presión sobre la corriente se mantiene." : cambio > 0 ? "la presión sobre la corriente disminuyó o hubo mayor dilución." : "la presión sobre la corriente aumentó o hubo menor dilución."}`}`,
  };
}

export function deAportes(m: Mineria): Inferencia {
  const [a, b, c] = m.aportes!.variables;
  const claves = new Set([a, b, c].map((v) => v.variable));
  const domestica = (["dqo", "coliformes", "nitrogenoFosforo", "oxigeno"] as const).filter((v) => claves.has(v));
  return {
    sintesis: `El ${porcentaje(a.parte + b.parte + c.parte)} de la pérdida de calidad se debe a ${lista([a, b, c].map((v) => VARIABLES[v.variable]))}.`,
    texto: `${
      domestica.length >= 2
        ? `${mayuscula(lista(domestica.map((v) => VARIABLES[v])))} son en conjunto la huella de las aguas residuales domésticas, que llevan a la vez materia orgánica, bacterias fecales y nutrientes.`
        : claves.has("sst") && claves.has("conductividad")
          ? "Los sólidos y las sales juntos apuntan a un origen en el suelo: erosión, extracción de material o minería."
          : `Cada variable señala un origen distinto: ${lista([a, b].map((v) => ORIGEN[v.variable]))}.`
    } Como el índice es una suma ponderada, llevar la primera variable a su condición óptima subiría el ICA7 medio de ${decimales(m.aportes!.ica7)} a ${decimales(m.aportes!.ica7 + a.perdida)}.`,
  };
}

export function deHistorico(m: Mineria, c: Contexto): Inferencia {
  const celdas = m.meses.flatMap((f) => f.valores.flatMap((valor, mes) => (valor === null ? [] : [{ anio: f.anio, mes, valor }]))).sort((a, b) => b.valor - a.valor);
  const n = Math.max(3, Math.round(celdas.length * 0.1));
  const contar = (xs: typeof celdas, fase: FaseEnso) => xs.filter((x) => faseDe(m.enso, x)?.fase === fase).length / xs.length;
  const extremos = celdas.slice(0, n);
  const fase = (["nino", "nina"] as const).find((f) => contar(extremos, f) >= 0.5 && contar(extremos, f) * n >= 3 && contar(extremos, f) > 1.3 * contar(celdas, f));
  const [alto] = celdas;
  const [f1, meses] = [faseDe(m.enso, alto), [...new Set(extremos.map((x) => x.mes))].sort((a, b) => a - b)];
  return {
    sintesis: fase ? `Los meses más altos se concentran ${enFase[fase]}.` : `Los meses más altos no dependen de El Niño ni de La Niña.`,
    texto: `El 10 % más alto de la serie son ${n} meses${meses.length <= 4 ? `, todos en ${lista(meses.map((x) => MESES[x]))}` : ""}. ${
      fase
        ? `El ${porcentaje(contar(extremos, fase))} ocurrió ${enFase[fase]}, frente al ${porcentaje(contar(celdas, fase))} del total de meses. ${CON_EL_NINO[familia(c.p)] === (fase === "nino" ? 1 : -1) ? "Es el sentido esperado para esta variable." : "No es el sentido esperado para esta variable, lo que apunta a otra causa coincidente."}`
        : "Su reparto entre las fases es similar al de toda la serie: los extremos responden a la temporada y a eventos de cada año."
    }${f1 ? ` El máximo, ${nombreMes(alto)}, ocurrió ${enFase[f1.fase]} (ONI de ${signo(f1.oni, decimales(Math.abs(f1.oni), 1))} °C).` : ""}`,
    fuentes: [FUENTES.oni],
  };
}

export function deAtipicos(m: Mineria, c: Contexto): Inferencia | undefined {
  if (c.p.acumulado) {
    const r = m.retorno;
    if (!r) return { sintesis: "Lluvias extremas de corta duración.", texto: "Los máximos diarios en la región Andina son producto de convección local: afectan áreas pequeñas y cambian mucho entre estaciones cercanas. Son los que activan crecientes súbitas y movimientos en masa." };
    return {
      sintesis: `La lluvia máxima diaria tiene un periodo de retorno de ${numero(Math.round(r.periodo))} años.`,
      texto: `La distribución de Gumbel describe los máximos de cada año. ${r.periodo > r.anios * 1.5 ? "El evento mayor es raro para la longitud de la serie: puede ser un evento excepcional o un dato por verificar." : "El evento mayor es el esperado para la longitud de la serie."}`,
    };
  }
  const { total, simultaneos } = m.diasAtipicos;
  if (total === 0) return { sintesis: "Sin registros atípicos.", texto: "La serie no tiene eventos que se aparten de la dispersión habitual: no hay indicios de fallas del instrumento ni de emisiones excepcionales." };
  const sesgo = !ASIMETRICA.has(familia(c.p)) ? "" : "Las concentraciones en el ambiente siguen una distribución asimétrica, cercana a la lognormal, por lo que se esperan algunos valores altos sin que sean errores. ";
  if (!m.conjunto) return { sintesis: `${plural(m.totalAtipicos, "registro atípico", "registros atípicos")}.`, texto: `${sesgo}Para distinguir un evento real de una falla se compara la misma fecha en las demás estaciones, con la opción «Todas las estaciones».` };
  const parte = simultaneos / total;
  return {
    sintesis: parte >= 0.3 ? `El ${porcentaje(parte)} de los días atípicos afectó dos estaciones o más.` : "La mayoría de los atípicos ocurre en una sola estación.",
    texto: `${sesgo}${
      parte >= 0.3
        ? "Cuando varias estaciones se apartan el mismo día, la causa es regional (episodio de transporte, estabilidad o creciente) y se descarta una falla de un instrumento."
        : "Cuando una estación se aparta y las demás no, la causa es local: una fuente o vertimiento cercano, o una falla de medición por verificar."
    }`,
  };
}

export function deComparacion(comparadas: Comparada[], c: Contexto): Inferencia | undefined {
  if (comparadas.length < 2) return undefined;
  const xs = comparadas.map((e) => e.ultimo.valor);
  const [alta, baja] = [comparadas[0], comparadas[comparadas.length - 1]];
  const f = familia(c.p);
  if (CON_FONDO.has(f)) {
    const fondo = baja.ultimo.valor / alta.ultimo.valor;
    return {
      sintesis: `Al menos el ${porcentaje(1 - fondo)} de la concentración en ${c.nombre(alta.estacionId)} es de origen local.`,
      texto: `El método de Lenschow toma la estación más baja como aproximación del fondo común de la ciudad (${numero(baja.ultimo.valor)} ${c.unidad}) y atribuye el exceso a fuentes cercanas. ${fondo >= 0.6 ? "El fondo domina: las medidas en un solo sector tienen un efecto limitado y se requieren medidas de toda el área metropolitana." : "El aporte local domina: las medidas en el entorno de la estación más alta tienen mayor efecto."} El fondo real puede ser menor, porque ninguna estación está libre de influencia urbana.`,
      fuentes: [FUENTES.lenschow],
    };
  }
  const razon = Math.max(...xs) / Math.max(Math.min(...xs), 1e-9);
  const texto: Partial<Record<Familia, string>> = {
    ozono: "El ozono suele ser más alto donde hay menos tránsito, porque el NO de los vehículos lo consume. Las estaciones altas representan zonas a sotavento o periféricas; las bajas, zonas de tránsito intenso.",
    lluvia: "En montaña la lluvia cambia en pocos kilómetros por la altitud y la exposición de las laderas a los vientos. Los contrastes entre estaciones son orográficos antes que un error.",
    temperatura: "La temperatura baja cerca de 6 °C por cada 1.000 m de altitud. Las diferencias entre estaciones reflejan sobre todo su altura.",
    organica: "Las corrientes de cabecera conservan valores bajos y los tramos que reciben alcantarillado concentran la carga. El contraste ubica dónde entra la materia orgánica.",
    solidos: "El contraste ubica las subcuencas con más erosión, extracción de material o minería.",
    sales: "La geología de cada subcuenca fija un nivel de base. Los puntos muy por encima de sus vecinos señalan vertimientos o drenaje minero.",
    oxigeno: "Las corrientes de montaña se airean por la turbulencia; los puntos bajos corresponden a tramos lentos o con carga orgánica.",
    indiceAgua: "El contraste entre cabeceras y tramos urbanos refleja la carga que recibe cada corriente en su recorrido.",
  };
  return { sintesis: razon < 100 ? `El valor más alto es ${numero(razon)} veces el más bajo.` : "Los valores difieren en más de dos órdenes de magnitud entre estaciones.", texto: texto[f] ?? "El contraste refleja las condiciones de cada sitio." };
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
  if (claras.length === 0) return { sintesis: "Sin asociación comprobada con otros parámetros.", texto: "Las variaciones no coinciden con las de los demás parámetros. Es compatible con varias fuentes de peso similar, con un control local o con una muestra pequeña para comprobar la relación." };
  const de = (a: Asociacion) => `${nombre(a.parametro)} (ρ = ${signo(a.rho, decimales(Math.abs(a.rho)))})`;
  if (INDICES.has(propio))
    return {
      sintesis: `El índice varía sobre todo con ${lista(claras.slice(0, 2).map((a) => nombre(a.parametro)))}.`,
      texto: `El índice se calcula con varias de estas variables, de modo que la correlación no prueba una causa: muestra cuáles acompañan sus cambios. Las más asociadas son ${lista(claras.slice(0, 3).map(de))}. Una medición fuera de lo habitual en ellas suele coincidir con un cambio del índice.`,
    };
  const frases = claras.slice(0, 4).map((a) => {
    const par = PAREJAS[[propio, a.parametro].sort().join("|")];
    const causa = par?.[a.rho > 0 ? "directa" : "inversa"];
    return `Con ${de(a)}: ${causa ?? (a.rho > 0 ? "varían en el mismo sentido, por una fuente o una condición común." : "varían en sentido contrario; no es una relación usual y conviene revisarla.")}`;
  });
  const oxigeno = familia(c.p) === "organica" || familia(c.p) === "oxigeno";
  return {
    sintesis: `La asociación más fuerte es con ${de(claras[0])}.`,
    texto: `${frases.join(" ")} La correlación indica variación conjunta, no causa.`,
    fuentes: c.p.red === "AIRE" ? [FUENTES.aerosol] : oxigeno ? [FUENTES.metcalf, FUENTES.streeter] : undefined,
  };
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
    ["Calendario del ICA del aire", m.calendario.length > 0 && deCalendario(m), () => graficas.calendario(mesesDelCalendario(m), c)],
    ["Histórico mensual", m.meses.length > 0 && deHistorico(m, c), () => graficas.historico(m, c)],
    [c.p.acumulado ? "Días de mayor precipitación" : "Valores atípicos", m.dias > 0 && deAtipicos(m, c), () => (c.p.acumulado ? graficas.maximos(m, c) : graficas.atipicos(m))],
    ["Comparación de estaciones", deComparacion(comparadas, c), () => graficas.comparacion(comparadas, c, CON_FONDO.has(familia(c.p)))],
    ["Asociación con otros parámetros", m.asociaciones.length > 0 && deAsociaciones(m.asociaciones, c, nombre), () => graficas.asociacion(m, nombre)],
    ["El Niño y La Niña", m.efectoEnso && deEnso(m, c), () => graficas.enso(m)],
  ];
  return filas.flatMap(([titulo, i, grafica]) => (i ? [{ titulo, ...i, grafica: grafica() }] : []));
}
