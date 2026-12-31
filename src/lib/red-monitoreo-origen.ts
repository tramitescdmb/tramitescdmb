import { HORAS_MINIMAS, type Parametro, type Red } from "@/lib/red-monitoreo";
import { ANIOS_HISTORICO } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { ARCHIVO } from "@/lib/red-monitoreo-incendios";
import { EXPLICACION_ICO } from "@/lib/red-monitoreo-ico";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { TECNICAS, type FormulaExplicada } from "@/lib/red-monitoreo-tecnicas";

/**
 * Lo que va en el único desplegable del final de cada pantalla: tablas y campos de la base institucional, qué registros se usaron, las
 * fórmulas y, si hay datos de otra entidad, cuál es y dónde consultarla. Las tablas y los campos son los que lee
 * scripts/red-monitoreo/extraer-red-monitoreo.sh: si cambia uno, cambia el otro.
 */
export type TablaBase = { tabla: string; campo: string; que: string };
export type FuenteExterna = { entidad: string; que: string; actualiza: string; enlace: string };
export type Origen = { usa: string; tablas: TablaBase[]; formulas: FormulaExplicada[]; externas?: FuenteExterna[] };

/** Lo que se lee del observatorio sismológico. */
export const TABLAS_OBSERVATORIO: TablaBase[] = [
  { tabla: "Station", campo: "code, latitude, longitude, description, end", que: "Código, ubicación y vigencia de cada estación" },
  { tabla: "Network", campo: "code", que: "Red a la que pertenece: OS, del observatorio, o CM, la nacional" },
  { tabla: "SensorLocation y Stream", campo: "code, gain, gainUnit, start, end", que: "Sensibilidad de cada canal en cada época, para pasar la señal a aceleración" },
  { tabla: "Archivo de señales (miniSEED)", campo: "canales HNE y HNN", que: "Registro continuo del movimiento del suelo en cada estación" },
];

const tex = String.raw;
type P = Pick<Parametro, "red" | "codigo" | "exposicion" | "acumulado">;

const ESTACION_AIRE: TablaBase = { tabla: "cai_estaciones_v2", campo: "codigo_est, nombre_est, munici_mun, latitud_est, longitud_est", que: "Nombre, municipio y coordenadas de la estación" };
const PUNTO_AGUA: TablaBase = { tabla: "mdc_puntos", campo: "codigo_pun, nombre_pun, coordx_pun, coordy_pun", que: "Nombre y coordenadas del punto de monitoreo" };
const MUESTRA: TablaBase = { tabla: "mdc_muestras", campo: "codigo_mue, codigo_pun, fechatoma_mue", que: "Punto y fecha de cada muestra. Une los resultados del laboratorio con los de campo" };
const ESTACION_RHC: TablaBase = { tabla: "rhc_estacion", campo: "codigo_est, nombre_est, codmun_est, coorplax_est, coorplay_est", que: "Nombre, municipio y coordenadas de la estación" };
const HORAS: TablaBase = { tabla: "cai_depurar", campo: "porcentaje_dep", que: `Horas con dato del día. Un día es válido con ${HORAS_MINIMAS} o más` };

const laboratorio = (sigla: string, que: string): TablaBase => ({ tabla: "mdc_resultmue", campo: `valor_rem, con sigla_sus = «${sigla}»`, que });
const campo = (sigla: string, que: string): TablaBase => ({ tabla: "mdc_datoscampo", campo: `valor_dca, con sigla_sus = «${sigla}»`, que });
const aire = (sigla: string, que: string): TablaBase => ({ tabla: "cai_depurar", campo: `prom_dep y fecha_dep, con sigla_sus = «${sigla}»`, que });
const porHora = (sigla: string, que: string): TablaBase => ({ tabla: "cai_depurar", campo: `hora00_dep a hora23_dep, con sigla_sus = «${sigla}»`, que });

const SIGLA_AIRE: Record<string, [string, string]> = { PM25: ["PM2.5SVCA", "PM2.5"], PM10: ["PM10SVCA", "PM10"], O3: ["O3SVCA", "ozono"], NO2: ["NO2SVCA", "dióxido de nitrógeno"], SO2: ["SO2SVCA", "dióxido de azufre"], CO: ["COSVCA", "monóxido de carbono"], TEMP: ["TEMP", "temperatura del aire"], HUMR: ["HUMR", "humedad relativa"], PRECIP: ["PRECIP", "lluvia"] };
const OXIGENO = laboratorio("O.D", "Oxígeno disuelto, en mg/L");
const TEMPERATURA_AGUA = campo("Temperatura agua", "Temperatura del agua al tomar la muestra");
const ALTITUD: TablaBase = { tabla: "mdc_puntos", campo: "altitud_pun", que: "Altura del punto sobre el nivel del mar" };
const NITROGENO: TablaBase = { tabla: "mdc_resultmue", campo: "valor_rem, con sigla_sus = «Nitrógeno Total»; si no está, «Nitrógeno Total Kjeldahl», «Nitritos» y «Nitratos»", que: "Nitrógeno total, en mg/L" };
const SATURACION = [OXIGENO, TEMPERATURA_AGUA, ALTITUD];
const CONDUCTIVIDAD = laboratorio("Conductividad", "Conductividad eléctrica");
const DUREZA = laboratorio("Dureza", "Dureza total");
const ALCALINIDAD = laboratorio("Alcalinidad", "Alcalinidad total");
const DQO = laboratorio("DQO", "Demanda química de oxígeno");
const PH = laboratorio("pH", "pH");
const NITRATOS = laboratorio("Nitratos", "Nitratos");
const DBO5 = laboratorio("DBO5", "Demanda bioquímica de oxígeno");
const SOLIDOS = laboratorio("Sólidos Suspendidos", "Sólidos suspendidos");
const TOTALES = laboratorio("Coliformes Totales", "Coliformes totales");
const FOSFORO = laboratorio("Fósforo Total", "Fósforo total");
const FECALES = laboratorio("Coliformes Fecales", "Coliformes fecales");
const CAUDAL = campo("Caudal", "Caudal medido al tomar la muestra, en m³/s");

const AGUA: Record<string, TablaBase[]> = {
  ICA7: [OXIGENO, SOLIDOS, DQO, CONDUCTIVIDAD, NITROGENO, FOSFORO, PH, FECALES, TEMPERATURA_AGUA, ALTITUD],
  ICOMI: [CONDUCTIVIDAD, DUREZA, ALCALINIDAD],
  ICOMO: [DBO5, TOTALES, ...SATURACION],
  ICOSUS: [SOLIDOS],
  OD: [OXIGENO],
  SATURACION,
  DBO5: [DBO5],
  DQO: [DQO],
  PH: [PH],
  CONDUCTIVIDAD: [CONDUCTIVIDAD],
  TEMPERATURAAGUA: [TEMPERATURA_AGUA],
  TURBIEDAD: [laboratorio("Turbiedad", "Turbiedad")],
  SOLIDOSSUSPENDIDOS: [SOLIDOS],
  COLIFORMESFECALES: [FECALES],
  COLIFORMESTOTALES: [TOTALES],
  DUREZA: [DUREZA],
  ALCALINIDAD: [ALCALINIDAD],
  NITRATOS: [NITRATOS],
  NITROGENOTOTAL: [NITROGENO],
  FOSFOROTOTAL: [FOSFORO],
  CAUDAL: [CAUDAL],
};
const HIDRO: Record<string, TablaBase[]> = {
  PRECIPITACION: [{ tabla: "rhc_precipit", campo: "lectur_pre y fecha_pre", que: "Lluvia del día en las estaciones de lectura manual" }, { tabla: "cai_depurar", campo: "prom_dep y porcentaje_dep, con sigla_sus = «PRECIP»", que: "Lluvia de las estaciones automáticas" }],
  TEMPERATURA: [{ tabla: "rhc_cobertizo", campo: "mediats_cob y fecha_cob", que: "Temperatura media del día en las estaciones de lectura manual" }, aire("TEMP", "Temperatura de las estaciones automáticas")],
  HUMEDAD: [{ tabla: "rhc_hrelativ", campo: "media_hre y fecha_hre", que: "Humedad media del día en las estaciones de lectura manual" }, aire("HUMR", "Humedad de las estaciones automáticas")],
  CAUDAL: [{ tabla: "rhc_aforo", campo: "caudal_afo y fecha_afo", que: "Caudal de cada aforo, que es la medición del agua que pasa por un punto" }],
  NIVEL: [{ tabla: "rhc_limnimet", campo: "media_lim y fecha_lim", que: "Nivel medio del agua en el día" }],
};

/** Las tablas y los campos de un parámetro, con los de su estación o punto. */
export function tablasDe(p: P): TablaBase[] {
  if (p.red === "MDC") return [...(AGUA[p.codigo] ?? []), MUESTRA, PUNTO_AGUA];
  if (p.red === "RHC") return [...(HIDRO[p.codigo] ?? []), ESTACION_RHC];
  const [sigla, nombre] = SIGLA_AIRE[p.exposicion ? p.codigo.replace(/[18]H$/, "") : p.codigo] ?? [];
  if (!sigla) return [ESTACION_AIRE];
  return [p.exposicion ? porHora(sigla, `Concentración de ${nombre} en cada hora del día`) : aire(sigla, `Promedio del día de ${nombre}`), HORAS, ESTACION_AIRE];
}

const RED_AIRE: TablaBase[] = [{ tabla: "cai_depurar", campo: "prom_dep, hora00_dep a hora23_dep, fecha_dep y porcentaje_dep", que: "Mediciones de cada día y de cada hora, y horas con dato" }, ESTACION_AIRE];
const RED_AGUA: TablaBase[] = [{ tabla: "mdc_resultmue", campo: "valor_rem, tipvalor_rem y sigla_sus", que: "Resultado de cada análisis de laboratorio, y si es «menor que» lo que el equipo detecta" }, { tabla: "mdc_datoscampo", campo: "valor_dca y sigla_sus", que: "Caudal y temperatura del agua, medidos en campo" }, MUESTRA, PUNTO_AGUA];
const RED_HIDRO: TablaBase[] = [...Object.values(HIDRO).map(([t]) => t), ESTACION_RHC];
export const TABLAS_RED: Record<Red, TablaBase[]> = { AIRE: RED_AIRE, MDC: RED_AGUA, RHC: RED_HIDRO };
const LAS_TRES = [...RED_AIRE, ...RED_AGUA, ...RED_HIDRO];

const media = (que: string, donde: string): FormulaExplicada => ({ latex: tex`\bar{x} = \frac{1}{n}\sum_{i=1}^{n} x_i`, explica: `${que} ${donde}` });
const MEDIA_DIAS = media("Promedio del periodo en una estación.", "x: valor de cada día válido; n: número de días válidos.");
const MEDIANA: FormulaExplicada = { latex: tex`\tilde{x} = \operatorname{mediana}(x_1,\ x_2,\ \dots,\ x_n)`, explica: "Mediana: se ordenan las muestras de menor a mayor y se toma la del centro. La mitad de los datos es mayor y la otra mitad, menor; por esta razón, un valor extremo no la modifica. x: resultado de cada muestra; n: número de muestras." };
const conteo = (letra: string, condicion: string, explica: string): FormulaExplicada => ({ latex: tex`${letra} = \sum_{d=1}^{n} \mathbf{1}(${condicion})`, explica });
const ICA_AIRE: FormulaExplicada = { latex: TECNICAS.indiceAire.formulas[0].latex, explica: "Convierte la concentración a una escala de 0 a 500. C: concentración redondeada; C bajo y C alto: límites del rango al que pertenece, en la tabla 6 de la Resolución 2254 de 2017; I bajo e I alto: índices de ese rango. Cada rango es una categoría, de Buena a Peligrosa." };
const ICA7: FormulaExplicada = { latex: tex`\begin{aligned} ICA7 = {}& 0{,}16\,I_{OD} + 0{,}14\,(I_{SST} + I_{DQO} \\ & + I_{CE} + I_{N/P} + I_{pH} + I_{CF}) \end{aligned}`, explica: "Índice de calidad del agua del IDEAM, de 0 (muy mala) a 1 (buena). Cada I es la calificación de 0 a 1 de una variable: oxígeno disuelto, sólidos suspendidos, demanda química de oxígeno, conductividad, relación nitrógeno/fósforo, pH y coliformes fecales. Si falta una, no se calcula. El resultado se redondea a dos decimales antes de ubicarlo en su categoría." };
const EXCEDENCIAS = conteo("E", tex`C_d > L`, "Cuenta los días que superaron el límite. C: concentración del día d; L: límite de la norma; n: días válidos. Un valor igual al límite no lo supera.");
const REPRESENTATIVIDAD: FormulaExplicada = { latex: tex`R = \frac{n}{N} \times 100 \ge 75\ \%`, explica: "Parte del periodo que tiene dato. n: días válidos; N: días del periodo o del año. Con menos del 75 % el promedio no se compara." };
const CUMPLIMIENTO: FormulaExplicada = { latex: tex`P = \frac{n_{cumple}}{n_{evaluado}} \times 100`, explica: "Porcentaje de resultados que cumplen. n cumple: resultados dentro del objetivo de calidad del tramo; n evaluado: resultados que se pudieron comparar. No se cuenta un «menor que» cuando ese valor es más alto que el objetivo." };
const ANOMALIA: FormulaExplicada = { latex: tex`A = \left(\frac{x}{\bar{x}_m} - 1\right) \times 100`, explica: `Diferencia con lo usual. x: lluvia del mes; x̄: promedio del mismo mes en los años anteriores, con ${ANIOS_HISTORICO} años o más. Positivo: llovió más; negativo: llovió menos.` };

/** Cómo se obtiene el dato de un parámetro cuando no se toma igual a como está en la base. */
export function formulasDe(p: P): FormulaExplicada[] {
  if (p.red === "MDC") {
    if (p.codigo === "ICA7") return [ICA7];
    const ico = EXPLICACION_ICO.find((x) => x.sigla === p.codigo);
    // El ICOTRO no requiere fórmula: es una categoría según el fósforo total.
    if (ico) return ico.formulas.length ? [{ latex: tex`\begin{gathered} ${ico.formulas.join(tex` \\[0.4em] `)} \end{gathered}`, explica: `${ico.mide} ${ico.donde}` }] : [];
    if (p.codigo === "SATURACION") return [{ latex: tex`S = \frac{100\,OD}{(14{,}652 - 0{,}41022\,T + 0{,}007991\,T^2 - 0{,}000077774\,T^3)\,(1 - 0{,}0000225577\,h)^{5{,}25588}}`, explica: "Oxígeno que tiene el agua frente al máximo que admite a esa temperatura y altura. OD: oxígeno disuelto, en mg/L; T: temperatura del agua, en °C; h: altura del punto, en metros." }];
    if (p.codigo === "NITROGENOTOTAL") return [{ latex: tex`N_T = N_{Kjeldahl} + N_{nitritos} + N_{nitratos}`, explica: "Solo cuando el laboratorio no reportó el nitrógeno total. Las tres partes son de la misma muestra, en mg/L." }];
    if (p.codigo === "CAUDAL") return [{ latex: tex`Q_{L/s} = Q_{m^3/s} \times 1.000`, explica: "Cambio de unidad. Q: caudal medido en el punto." }];
    return [];
  }
  if (p.exposicion === "8 horas") return [{ latex: tex`C_{8h} = \max_{h}\left(\frac{1}{n}\sum_{k=h-7}^{h} c_k\right)`, explica: "Se promedian las ocho horas que terminan en cada hora del día y se toma el promedio más alto. c: concentración de cada hora; n: horas con dato, seis o más." }];
  if (p.exposicion === "1 hora") return [{ latex: tex`C_{1h} = \max(c_0,\ c_1,\ \dots,\ c_{23})`, explica: "La hora con la concentración más alta del día. c: concentración de cada hora." }];
  if (p.codigo === "PRECIP" || p.codigo === "PRECIPITACION") return [{ latex: tex`P_d = \bar{p} \times h`, explica: "Lluvia del día en una estación automática. p̄: promedio de las horas del día, en mm; h: horas con dato. Las estaciones de lectura manual registran el total del día y no requieren cálculo." }];
  return [];
}

/** Dónde consultar los datos que no son de la CDMB. */
export const EXTERNAS = {
  incendios: { entidad: "NASA, sistema FIRMS", que: "Puntos de calor en vegetación que detecta el sensor VIIRS del satélite NOAA-20: fecha, hora, coordenadas y confianza", actualiza: `Archivos anuales hasta el ${fechaTexto(ARCHIVO.hasta)}; desde el día siguiente, cada tres horas`, enlace: "https://firms.modaps.eosdis.nasa.gov/" },
  lluvia: { entidad: "NASA, lluvia IMERG de la misión GPM, descargada del servicio POWER", que: "Lluvia de cada mes estimada por satélite, con un valor por zona de 0,1° (unos 11 × 11 km), que es el detalle original del satélite", actualiza: "Mensual, en los primeros días del mes siguiente", enlace: "https://power.larc.nasa.gov/" },
  normales: { entidad: "IDEAM", que: "Lluvia normal de cada mes: promedio de 1991 a 2020 en las estaciones de la jurisdicción. Con ella se corrige el dato del satélite", actualiza: "Cada diez años", enlace: "https://www.datos.gov.co/d/nsz2-kzcq" },
  protegidas: { entidad: "Parques Nacionales Naturales de Colombia, registro RUNAP", que: "Límite, nombre y categoría de las áreas protegidas inscritas", actualiza: "Copia guardada en el SIC", enlace: "https://runap.parquesnacionales.gov.co/" },
  paramos: { entidad: "Ministerio de Ambiente y Desarrollo Sostenible", que: "Límite de los páramos: Almorzadero (Resolución 152 de 2018) y Jurisdicciones - Santurbán - Berlín (Resolución 2090 de 2014)", actualiza: "Copia guardada en el SIC", enlace: "https://www.minambiente.gov.co/" },
  municipios: { entidad: "OpenStreetMap", que: "Límites de los 13 municipios y fondo del mapa", actualiza: "Límites: copia guardada en el SIC. Fondo: en línea", enlace: "https://www.openstreetmap.org/copyright" },
  veredas: { entidad: "DANE, nivel de referencia de veredas", que: "Límite y nombre de cada vereda, para identificar la ubicación de un punto de calor", actualiza: "Copia guardada en el SIC", enlace: "https://geoportal.dane.gov.co/" },
  altura: { entidad: "NASA, modelo de elevación SRTM", que: "Altura del terreno, para el relieve y las alturas de cada municipio", actualiza: "Copia guardada en el SIC", enlace: "https://registry.opendata.aws/terrain-tiles/" },
  ideamIca: { entidad: "IDEAM, hoja metodológica del ICA", que: "Pesos y curvas del ICA7. Es el método de cálculo; las muestras son de la CDMB", actualiza: "Documento técnico", enlace: "https://www.ideam.gov.co/" },
  norma: { entidad: "Ministerio de Ambiente y Desarrollo Sostenible, Resolución 2254 de 2017", que: "Límites, rangos del ICA del aire y niveles de prevención, alerta y emergencia. Las mediciones son de la CDMB", actualiza: "Cuando se expide una norma nueva", enlace: "https://www.minambiente.gov.co/wp-content/uploads/2021/10/Resolucion-2254-de-2017.pdf" },
  oni: { entidad: "NOAA, Centro de Predicción Climática", que: "Índice ONI, que clasifica cada mes como El Niño, La Niña o neutro", actualiza: "Mensual; el SIC lo consulta una vez al día", enlace: "https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt" },
} satisfies Record<string, FuenteExterna>;

const E = EXTERNAS;
/** Los datos externos de cada vista de Panorama. */
export const EXTERNAS_VISTA: Record<ClaveVista, FuenteExterna[]> = {
  relieve: [E.norma, E.ideamIca, E.lluvia, E.normales, E.incendios, E.paramos, E.protegidas, E.altura, E.municipios],
  agua: [E.ideamIca, E.municipios],
  carga: [E.municipios],
  avance: [E.municipios],
  caudal: [E.municipios],
  zonas: [E.municipios],
  lluvia: [E.lluvia, E.normales, E.municipios],
  incendios: [E.incendios, E.municipios],
  territorio: [E.paramos, E.protegidas, E.altura, E.municipios],
};

const VALIDOS = `Días del periodo con ${HORAS_MINIMAS} horas o más de medición, en las estaciones elegidas.`;
const MUESTRAS = "Todas las muestras del periodo en los puntos elegidos.";
const CON_ANTERIORES = `${ANIOS_HISTORICO} años anteriores o más`;
const LLUVIA_ANUAL: FormulaExplicada = { latex: tex`P_a = \bar{p}_a \times D`, explica: "Lluvia de un año. p̄: promedio diario del año; D: días del año. Solo se incluyen los años con dato en el 75 % de los días o más." };
const LLUVIA_MES: FormulaExplicada = { latex: tex`P_m = \bar{p}_m \times D_m`, explica: "Lluvia de un mes. p̄: promedio diario del mes; D: días del mes. Así un día sin dato no cuenta como día sin lluvia." };
const OBJETIVOS = "Los objetivos de calidad de cada tramo son de los acuerdos y resoluciones de la CDMB, en «Marco normativo».";
const CON_CAUDAL = [CAUDAL, FECALES, DBO5, SOLIDOS, MUESTRA];
const EVALUADOS = [OXIGENO, DBO5, DQO, SOLIDOS, PH, FECALES, NITRATOS, MUESTRA, PUNTO_AGUA];

/** Cada resultado del Tablero, la Consulta y el Cumplimiento, según el parámetro elegido. */
const USGS: FuenteExterna = { entidad: "USGS", que: "Fecha, magnitud, lugar y profundidad de cada sismo", actualiza: "Se consulta en cada envío del observatorio", enlace: "https://earthquake.usgs.gov/earthquakes/search/" };
const SGC: FuenteExterna = { entidad: "Servicio Geológico Colombiano", que: "Equipos de la Red Sismológica Nacional en Bucaramanga, Floridablanca y Girón, cuyas señales recibe el observatorio", actualiza: "En tiempo real", enlace: "https://www.sgc.gov.co/sismos" };
const ESCALA: FuenteExterna = { entidad: "USGS, mapa de sacudida", que: "Niveles de movimiento del suelo según la aceleración (Worden y otros, 2012)", actualiza: "Escala de referencia", enlace: "https://ghsc.code-pages.usgs.gov/esi/shakemap/manual4_0/ug_intensity.html" };

export const ORIGEN = {
  icaEstacion: (p: P): Origen => ({ usa: "Último día válido de cada estación en el periodo. No entran las estaciones con más de 30 días de atraso frente al dato más reciente. El mapa y el cuadro usan el mismo valor.", tablas: tablasDe(p), formulas: [...formulasDe(p), ICA_AIRE], externas: [E.norma] }),
  icaDias: (p: P): Origen => ({ usa: `${VALIDOS} Cada día se clasifica por su ICA y se cuenta una vez por estación.`, tablas: tablasDe(p), formulas: [...formulasDe(p), ICA_AIRE, conteo("N_k", tex`k_d = k`, "Días de cada categoría. k: categoría; d: cada día válido.")], externas: [E.norma] }),
  tecnicosAire: (p: P): Origen => ({ usa: `${VALIDOS} El valor más alto es el máximo de esos días.`, tablas: tablasDe(p), formulas: [...formulasDe(p), EXCEDENCIAS, MEDIA_DIAS], externas: [E.norma] }),
  promedioAire: (p: P): Origen => ({ usa: `${VALIDOS} Solo se comparan las estaciones con dato en el 75 % de los días o más.`, tablas: tablasDe(p), formulas: [...formulasDe(p), MEDIA_DIAS, REPRESENTATIVIDAD], externas: [E.norma] }),
  gases: (): Origen => ({ usa: `${VALIDOS} El «máx.» es el promedio diario más alto.`, tablas: [{ tabla: "cai_depurar", campo: "prom_dep y fecha_dep, con sigla_sus = «O3SVCA», «NO2SVCA», «SO2SVCA» y «COSVCA»", que: "Promedio del día de cada gas" }, HORAS, ESTACION_AIRE], formulas: [MEDIA_DIAS] }),
  ica7Mapa: (): Origen => ({ usa: `${MUESTRAS} Cada punto se clasifica con su valor central.`, tablas: tablasDe({ red: "MDC", codigo: "ICA7" }), formulas: [ICA7, MEDIANA], externas: [E.ideamIca] }),
  ica7Ultimo: (): Origen => ({ usa: "Las dos muestras más recientes de cada punto en el periodo.", tablas: tablasDe({ red: "MDC", codigo: "ICA7" }), formulas: [ICA7, { latex: tex`D = ICA7_{última} - ICA7_{anterior}`, explica: "Diferencia entre las dos muestras. Positiva: el agua mejoró; negativa: desmejoró." }], externas: [E.ideamIca] }),
  ica7Anio: (): Origen => ({ usa: "Muestras de cada año. Un punto cuenta una vez por año, con el valor central de sus muestras de ese año.", tablas: tablasDe({ red: "MDC", codigo: "ICA7" }), formulas: [ICA7, MEDIANA, { latex: tex`N_k = \sum_{p} \mathbf{1}(k_p = k)`, explica: "Puntos de cada categoría. k: categoría; p: cada punto con muestras en el año." }], externas: [E.ideamIca] }),
  lluviaMeses: (): Origen => ({ usa: `Los doce últimos meses con datos, en las mismas estaciones que tienen ${CON_ANTERIORES}. Un mes entra con dato en el 75 % de los días o más.`, tablas: tablasDe({ red: "RHC", codigo: "PRECIPITACION" }), formulas: [LLUVIA_MES, ANOMALIA] }),
  lluviaRegimen: (): Origen => ({ usa: "Días con dato del periodo. Primero se promedia en cada estación y después entre estaciones.", tablas: tablasDe({ red: "RHC", codigo: "PRECIPITACION" }), formulas: [LLUVIA_MES, media("Promedio entre estaciones.", "x: lluvia del mes en cada estación; n: número de estaciones.")] }),
  lluviaTecnicos: (): Origen => ({ usa: "Las lluvias mensuales y anuales de las estaciones elegidas, las mismas de los demás resultados del tablero.", tablas: tablasDe({ red: "RHC", codigo: "PRECIPITACION" }), formulas: [LLUVIA_MES, ANOMALIA, LLUVIA_ANUAL] }),
  lluviaEstacion: (porAnio: boolean): Origen => porAnio
    ? { usa: "Años completos del periodo en cada estación.", tablas: tablasDe({ red: "RHC", codigo: "PRECIPITACION" }), formulas: [LLUVIA_ANUAL, media("Lluvia media anual de la estación.", "x: lluvia de cada año completo; n: número de años.")] }
    : { usa: "El periodo no tiene años completos: se suma lo que llovió, en las estaciones con dato en el 75 % de los días o más.", tablas: tablasDe({ red: "RHC", codigo: "PRECIPITACION" }), formulas: [{ latex: tex`P = \sum_{d=1}^{n} p_d`, explica: "Lluvia total del periodo. p: lluvia de cada día; n: días con dato." }] },
  lluviaAnio: (): Origen => ({ usa: "Estaciones con el año completo. Su número cambia de un año a otro.", tablas: tablasDe({ red: "RHC", codigo: "PRECIPITACION" }), formulas: [LLUVIA_ANUAL, media("Promedio entre estaciones.", "x: lluvia del año en cada estación; n: número de estaciones.")] }),

  grafica: (p: P, porMes: boolean): Origen => ({
    usa: porMes ? `${p.red === "AIRE" ? `Días con ${HORAS_MINIMAS} horas o más de medición. ` : ""}Se agrupan por mes, y un mes entra con dato en el 75 % de los días o más.` : "Los datos del parámetro elegido en las estaciones y fechas de la consulta, uno por uno.",
    tablas: tablasDe(p),
    formulas: [...formulasDe(p), ...(porMes ? [p.acumulado ? { latex: tex`P_m = \sum_{d=1}^{n} p_d`, explica: "Total del mes. p: valor de cada día; n: días con dato." } : media("Promedio del mes.", "x: valor de cada día; n: días con dato.")] : [])],
  }),
  tecnicosConsulta: (p: P, muestreo: boolean): Origen => ({ usa: muestreo ? "Las muestras de la consulta." : `Los días de la consulta${p.red === "AIRE" ? ` con ${HORAS_MINIMAS} horas o más de medición` : ""}. La comparación con el año anterior usa las mismas estaciones.`, tablas: tablasDe(p), formulas: [...formulasDe(p), ...(muestreo ? [MEDIANA] : [p.acumulado ? { latex: tex`P = \sum_{d=1}^{n} p_d`, explica: "Total del periodo. p: valor de cada día; n: días con dato." } : media("Promedio del periodo.", "x: valor de cada día; n: días con dato."), ...(p.red === "AIRE" ? [EXCEDENCIAS] : [])])] }),
  icaDiario: (p: P): Origen => ({ usa: `Cada día consultado. Con menos de ${HORAS_MINIMAS} horas de medición no se calcula el ICA.`, tablas: tablasDe(p), formulas: [...formulasDe(p), { ...ICA_AIRE, explica: `${ICA_AIRE.explica} La concentración se redondea al entero antes de calcular el índice, como indica la norma; el límite se compara con el valor medido. Por esta razón, un día de 37,4 µg/m³ de PM2.5 queda en Aceptable y a la vez supera el límite de 37.` }], externas: [E.norma] }),
  estaciones: (red: Red): Origen => ({ usa: "Datos de registro de la estación o del punto, y la primera y la última fecha con dato de cada parámetro.", tablas: TABLAS_RED[red], formulas: [] }),
  ubicacion: (red: Red): Origen => ({ usa: "Coordenadas registradas de cada estación o punto.", tablas: red === "AIRE" ? [ESTACION_AIRE] : red === "MDC" ? [PUNTO_AGUA] : [ESTACION_RHC, ESTACION_AIRE], formulas: [], externas: [E.municipios] }),

  episodios: (): Origen => ({
    usa: "Datos de cada hora en las estaciones, los contaminantes y el periodo elegidos. Los días seguidos en prevención o más forman un episodio.",
    tablas: [{ tabla: "cai_depurar", campo: "hora00_dep a hora23_dep y fecha_dep, con sigla_sus = «PM10SVCA», «PM2.5SVCA», «O3SVCA», «SO2SVCA», «NO2SVCA» y «COSVCA»", que: "Concentración de cada hora" }, ESTACION_AIRE],
    formulas: [
      { latex: tex`M_h = \frac{1}{n}\sum_{k=h-T+1}^{h} c_k`, explica: "Promedio de las últimas T horas, calculado en cada hora. c: concentración de la hora; T: 24 horas en PM10 y PM2.5, 8 en ozono y monóxido de carbono, 1 en los demás; n: horas con dato, con un mínimo de 18 en 24 y de 6 en 8. El nivel del día es el de su promedio más alto, según la tabla 4 de la Resolución 2254 de 2017." },
      { latex: tex`\frac{H_{48}}{48} > 0{,}75`, explica: "Condición del artículo 11 para declarar el nivel. H: horas, de las 48 siguientes, en que el promedio sigue en ese nivel o en uno mayor." },
    ],
    externas: [E.norma],
  }),
  episodiosDias: (): Origen => ({ ...ORIGEN.episodios(), usa: "Los días de los episodios del periodo. Cada día cuenta una vez por estación y contaminante, en el nivel más alto que alcanzó.", formulas: [ORIGEN.episodios().formulas[0], conteo("N_v", tex`v_d = v`, "Días de cada nivel. v: nivel (prevención, alerta o emergencia); d: cada día.")] }),

  limites: (): Origen => ({ usa: `Días del año con ${HORAS_MINIMAS} horas o más de medición, estación por estación. Los límites de 1, 8 y 24 horas se comparan con cada día y el anual, con el promedio del año.`, tablas: [{ tabla: "cai_depurar", campo: "prom_dep, hora00_dep a hora23_dep y fecha_dep, con sigla_sus = «PM10SVCA», «PM2.5SVCA», «O3SVCA», «SO2SVCA», «NO2SVCA» y «COSVCA»", que: "Promedio del día en 24 horas y datos de cada hora para los límites de 1 y 8 horas" }, HORAS, ESTACION_AIRE], formulas: [EXCEDENCIAS, MEDIA_DIAS, REPRESENTATIVIDAD], externas: [E.norma] }),
  limitesAnio: (): Origen => ({ ...ORIGEN.limites(), usa: "Todos los años desde 2018, cuando entró en vigencia la norma. Las estaciones con datos insuficientes no se cuentan.", formulas: [{ latex: tex`\frac{E_{cumplen}}{E_{evaluadas}}`, explica: "Estaciones que cumplen el límite sobre las que tienen datos suficientes en el año." }, REPRESENTATIVIDAD] }),
  limitesExcedencias: (): Origen => ({ ...ORIGEN.limites(), usa: "Todos los años desde 2018. Se suman los días de todas las estaciones. En el primer semestre de 2018 el límite de 24 horas era de 100 µg/m³ para PM10 y de 50 µg/m³ para PM2.5.", formulas: [EXCEDENCIAS] }),

  objetivos: (): Origen => ({ usa: `${MUESTRAS} ${OBJETIVOS}`, tablas: EVALUADOS, formulas: [CUMPLIMIENTO] }),
  perfil: (p: P): Origen => ({ usa: `${MUESTRAS} Los puntos se ordenan de aguas arriba a aguas abajo, según el orden definido en el SIC. ${OBJETIVOS}`, tablas: tablasDe(p), formulas: [...formulasDe(p), MEDIANA, { latex: tex`D = \tilde{x}_{abajo} - \tilde{x}_{arriba}`, explica: "Cambio entre dos puntos seguidos. El mayor deterioro corresponde al tramo con el cambio más desfavorable del parámetro." }] }),
  medianaAnio: (p: P): Origen => ({ usa: "Muestras de cada punto, agrupadas por año. Una casilla vacía es un año sin muestras.", tablas: tablasDe(p), formulas: [...formulasDe(p), MEDIANA] }),

  estado: (p: P): Origen => ({
    usa: `Se cuentan los días con ${HORAS_MINIMAS} horas o más de medición. Los días se exigen desde el primer dato de cada estación.`,
    tablas: tablasDe(p),
    formulas: [{ latex: tex`V = \frac{n}{N} \times 100`, explica: "Porcentaje de días con dato válido. n: días válidos; N: días transcurridos desde el inicio del periodo o desde el primer dato de la estación, si es posterior." }],
  }),
  detenidas: (dias: number): Origen => ({ usa: `Última fecha con dato de cada parámetro en cada estación. Se incluyen las que tienen más de ${dias} días de atraso y hasta un año.`, tablas: RED_AIRE, formulas: [{ latex: tex`A = F_{red} - F_{estación}`, explica: "Días de atraso. F red: fecha del dato más reciente de toda la red; F estación: fecha del último dato de esa medición." }] }),
  repetidas: (dias: number): Origen => ({ usa: `Valores diarios de contaminantes, temperatura y humedad de las estaciones automáticas. Se comparan todas las parejas, día por día; se incluyen los tramos de ${dias} días seguidos o más con al menos tres valores distintos.`, tablas: RED_AIRE, formulas: [{ latex: tex`x_{A,d} = x_{B,d}`, explica: "Coincidencia exacta. x: valor del día d en las estaciones A y B." }] }),

  informeAire: (p: P): Origen => ({ usa: `${VALIDOS} El promedio de los gases es el de sus valores diarios.`, tablas: tablasDe(p), formulas: [...formulasDe(p), MEDIA_DIAS, { latex: tex`E_{\%} = \frac{E}{n} \times 100`, explica: "Excedencias. E: días sobre el límite; n: días válidos." }, REPRESENTATIVIDAD], externas: [E.norma] }),
  informeIca7: (): Origen => ({ usa: "Muestras del periodo y del mismo periodo en los años anteriores.", tablas: tablasDe({ red: "MDC", codigo: "ICA7" }), formulas: [ICA7, media("Promedio del punto.", "x: ICA7 de cada muestra; n: número de muestras.")], externas: [E.ideamIca] }),
  informeIcos: (): Origen => ({ usa: "Muestras del periodo que tienen todas las variables del índice. El ICOTRO no requiere fórmula: es la categoría que corresponde al fósforo total medio.", tablas: [CONDUCTIVIDAD, DUREZA, ALCALINIDAD, DBO5, TOTALES, ...SATURACION, SOLIDOS, FOSFORO, MUESTRA], formulas: [...INDICES(), media("Promedio del punto.", "x: índice de cada muestra; n: número de muestras.")] }),
  semanal: (p: P): Origen => ({ usa: `Los siete días de la semana elegida, de lunes a domingo, con ${HORAS_MINIMAS} horas o más de medición.`, tablas: tablasDe(p), formulas: [...formulasDe(p), ICA_AIRE], externas: [E.norma] }),

  mineria: (p: P): Origen => ({ usa: `Datos del parámetro en la estación y el periodo elegidos${p.red === "AIRE" ? `, solo de días con ${HORAS_MINIMAS} horas o más de medición` : ""}.`, tablas: tablasDe(p), formulas: formulasDe(p) }),
  mineriaLluvia: (p: P): Origen => ({ ...ORIGEN.mineria(p), usa: "Los mismos días del parámetro, separados según llovió o no en la misma estación.", tablas: [...tablasDe(p), { tabla: "cai_depurar", campo: "prom_dep y porcentaje_dep, con sigla_sus = «PRECIP»", que: "Lluvia del día en la estación" }] }),
  mineriaProporcion: (p: P): Origen => ({ usa: "Días en que la estación midió PM2.5 y PM10.", tablas: [aire("PM2.5SVCA", "Promedio del día de PM2.5"), aire("PM10SVCA", "Promedio del día de PM10"), ...tablasDe(p).slice(-2)], formulas: [] }),
  mineriaAsociaciones: (p: P): Origen => ({ usa: "Fechas en que se midieron el parámetro y cada uno de los demás de la misma red.", tablas: TABLAS_RED[p.red], formulas: [] }),
  mineriaEnso: (p: P): Origen => ({ ...ORIGEN.mineria(p), usa: "Promedios mensuales del parámetro, separados según el estado de El Niño y La Niña en cada mes.", externas: [E.oni] }),
  visor: (): Origen => ({ usa: "Último dato de cada estación o punto dentro del periodo elegido. El color es la categoría de su índice.", tablas: LAS_TRES, formulas: [ICA_AIRE, ICA7], externas: [E.municipios, E.protegidas, E.paramos, E.veredas, { entidad: "IDEAM", que: "Ríos, cuerpos de agua y subzonas hidrográficas", actualiza: "Copia guardada en el SIC", enlace: "https://www.ideam.gov.co/" }, E.norma, E.ideamIca] }),
  sismos: (): Origen => ({ usa: "Catálogo del USGS desde 2024: sismos de magnitud 3,5 o más a menos de 200 km de Bucaramanga, de 5 o más a menos de 500 km y de 6 o más a menos de 900 km. Se muestran los que dos estaciones de la jurisdicción o más distinguieron del ruido y los que tuvieron el epicentro en ella.", tablas: [], formulas: [], externas: [USGS] }),
  sismosMovimiento: (): Origen => ({
    usa: "Señal de los acelerógrafos de las estaciones de la jurisdicción, en sus dos direcciones horizontales, desde un minuto antes del sismo. El valor medido en cada estación está en «Descargar CSV».",
    tablas: [],
    formulas: [
      { latex: tex`a = \frac{\max \lvert x - \bar{x} \rvert}{S} \times 100`, explica: "Aceleración máxima a, en cm/s²: la mayor desviación de la señal x frente a su promedio antes del sismo, dividida por la sensibilidad S del equipo (cuentas por m/s²). Se toma la mayor de las dos direcciones." },
      { latex: tex`g = \frac{a}{980{,}665} \times 100`, explica: "La misma aceleración como porcentaje de la gravedad, que es la medida de la escala de movimiento." },
      { latex: tex`a > 3\, r`, explica: "Un sismo se distingue en una estación cuando su pico a supera tres veces el ruido r del minuto anterior. Se da por registrado cuando lo distinguen dos estaciones o más, para descartar vibraciones locales, como el paso de un vehículo cerca de un equipo." },
    ],
    externas: [SGC, ESCALA],
  }),
  sismosAnalisis: (): Origen => ({
    usa: "Los mismos sismos y registros de la pantalla «Sismos», agrupados por profundidad, magnitud, movimiento del suelo, municipio del epicentro y año.",
    tablas: [],
    formulas: [
      { latex: tex`v_{e} = \operatorname{med}_{s}\left(\frac{a_{e,s}}{\operatorname{med}_{i}(a_{i,s})}\right)`, explica: "Comparación entre estaciones. a: aceleración máxima del sismo s en la estación e. En cada sismo se divide por el valor central de las estaciones i que lo distinguieron, y de todos los sismos se toma el valor central. Solo se incluyen sismos originados a 70 km o más, para que la distancia a cada estación sea similar, distinguidos por tres estaciones o más, y estaciones con cinco sismos o más." },
    ],
    externas: [USGS, SGC],
  }),
  sismosEstaciones: (): Origen => ({ usa: "Posición y sensibilidad de cada equipo en el inventario del observatorio, y hora de la última muestra recibida.", tablas: [], formulas: [] }),
  cargados: (): Origen => ({ usa: "Todo lo cargado en el SIC desde la base institucional. Se cuenta un registro por estación, parámetro y día.", tablas: LAS_TRES, formulas: [], externas: [E.incendios, E.oni] }),
  sincronizacion: (): Origen => ({ usa: "Copia diaria de los últimos 120 días. Un registro sin estación, sin fecha válida o con un valor imposible no se carga y queda en «Datos rechazados».", tablas: LAS_TRES, formulas: [] }),
} satisfies Record<string, (...a: never[]) => Origen>;

function INDICES(): FormulaExplicada[] {
  return EXPLICACION_ICO.flatMap((x) => formulasDe({ red: "MDC", codigo: x.sigla }));
}

const cumple = [CUMPLIMIENTO];
/** Cada análisis de un municipio o una corriente, por su nombre en la lista. */
export const ORIGEN_DETALLE: Record<string, () => Origen> = {
  "Cumplimiento por parámetro": () => ({ usa: `Todas las muestras del periodo en los puntos del lugar elegido. ${OBJETIVOS}`, tablas: EVALUADOS, formulas: [...cumple, { latex: tex`v = \frac{\tilde{x}}{O}`, explica: "Veces que el valor central se aleja del objetivo; con ella se escoge el punto más alejado. x̃: mediana de las muestras del punto; O: objetivo de calidad. Si el objetivo es un mínimo, como en el oxígeno, se divide al contrario." }] }),
  "Tipo de contaminación": () => ({ usa: "Muestras del periodo que tienen todas las variables de cada índice. Por punto se toma el valor central.", tablas: [DBO5, TOTALES, ...SATURACION, SOLIDOS, CONDUCTIVIDAD, DUREZA, ALCALINIDAD, MUESTRA], formulas: [...INDICES(), MEDIANA] }),
  "Caudal y calidad del agua": () => ({ usa: "Las dos últimas muestras con caudal de cada punto.", tablas: CON_CAUDAL, formulas: [{ latex: tex`v = \frac{Q_2}{Q_1}`, explica: "Veces que cambió el caudal. Q₂: caudal de la última muestra; Q₁: caudal de la anterior. Los demás valores se muestran como los reportó el laboratorio." }] }),
  "Carga de sólidos, nitrógeno y fósforo": () => ({ usa: `La última muestra con caudal de cada punto. ${OBJETIVOS}`, tablas: [CAUDAL, DBO5, SOLIDOS, NITROGENO, FOSFORO, MUESTRA], formulas: [{ latex: tex`C_c = Q \times C \times 0{,}0036 \times 24`, explica: "Carga en kilogramos por día, según el Decreto 1553 de 2024. Q: caudal, en L/s; C: concentración, en mg/L; 0,0036: cambio de unidades a kg por hora; 24: horas del día." }, { latex: tex`C_{máx} = Q \times C_{obj} \times 0{,}0036 \times 24`, explica: "Carga máxima. C obj: concentración que fija el objetivo de calidad. Si la carga es mayor, el punto supera su carga máxima." }] }),
  "Avance por parámetro": () => ({ usa: `Muestras de los dos años comparados. Solo se incluyen los puntos y parámetros medidos en los dos. ${OBJETIVOS}`, tablas: EVALUADOS, formulas: [{ latex: tex`\Delta P = \left(\frac{n_2}{N_2} - \frac{n_1}{N_1}\right) \times 100`, explica: "Diferencia en puntos porcentuales. n: resultados que cumplen; N: resultados evaluados; 1: año anterior; 2: año reciente. Positiva: mejoró." }] }),
  "Diferencia acumulada de lluvia": () => ({ usa: "Hasta doce meses de lluvia estimada por satélite, que terminan en el último mes del periodo. No usa las estaciones de la CDMB.", tablas: [], formulas: [{ latex: tex`D_m = \sum_{i=1}^{m} (L_i - N_i)`, explica: "Diferencia acumulada hasta el mes m. L: lluvia estimada del mes; N: lluvia normal de ese mes. Negativa: ha llovido menos de lo normal." }, { latex: tex`P = \frac{L_i}{N_i} \times 100`, explica: "Parte de lo normal que llovió en el mes." }], externas: [E.lluvia, E.normales, E.municipios] }),
  "Puntos de calor por vereda": () => ({ usa: "Todos los puntos detectados en el archivo dentro del municipio, sin los de confianza baja. No usa tablas de la base institucional.", tablas: [], formulas: [{ latex: tex`F_{v,a} = \sum_{i=1}^{n} \mathbf{1}\left[(lat_i,\ lon_i) \in v,\ \text{año}_i = a\right]`, explica: "Suma uno por cada punto ubicado en la vereda v en el año a. lat y lon: coordenadas del punto." }], externas: [E.incendios, E.veredas, E.municipios] }),
  "Conservación del territorio": () => ({ usa: "Superficie de cada capa dentro de cada municipio, medida sobre una malla de 330 m. No usa tablas de la base institucional.", tablas: [], formulas: [{ latex: tex`P = \frac{H_{capa}}{H_{mun}} \times 100`, explica: "Parte del municipio que ocupa la capa. H capa: hectáreas de páramo o de área protegida en el municipio; H mun: hectáreas del municipio." }], externas: [E.paramos, E.protegidas, E.municipios] }),
  "Parámetros por verificar en cada punto": () => ({ usa: `Todas las muestras del periodo. ${OBJETIVOS}`, tablas: EVALUADOS, formulas: [{ latex: tex`\begin{cases} \text{Incumple siempre} & n_{cumple} = 0 \\ \text{Algunas veces} & 0 < n_{cumple} < n_{evaluado} \end{cases}`, explica: "n cumple: muestras del punto que cumplen el objetivo del parámetro; n evaluado: muestras que se pudieron comparar." }] }),
  "Comparación entre municipios": () => ({ usa: "Las mismas cifras de las demás vistas de Panorama, para el municipio y para los 13 en conjunto.", tablas: tablasDe({ red: "MDC", codigo: "ICA7" }), formulas: [...cumple, { latex: tex`I = \frac{F}{H} \times 10.000`, explica: "Puntos de calor por 10.000 hectáreas, para comparar municipios de distinto tamaño. F: puntos detectados; H: hectáreas del municipio." }, { latex: tex`P = \frac{L}{N} \times 100`, explica: "Lluvia estimada como parte de la normal. L: lluvia estimada; N: lluvia normal de esos meses." }], externas: [E.ideamIca, E.lluvia, E.normales, E.incendios, E.paramos] }),
};

/** Un resultado de la pantalla, con el nombre que lleva en su lista. */
export type Parte = [nombre: string, origen: Origen];

/** Los análisis de un lugar, sin repetir nombre. */
export const partesDetalle = (bloques: { nombre: string }[]): Parte[] =>
  [...new Set(bloques.map((b) => b.nombre))].flatMap((n) => (ORIGEN_DETALLE[n] ? [[n, ORIGEN_DETALLE[n]()] satisfies Parte] : []));

/** Junta las partes de una pantalla: cada tabla, fórmula o entidad sale una vez, con los resultados que la usan. */
export function reunir(partes: Parte[]) {
  const juntar = <T,>(de: (o: Origen) => T[], clave: (x: T) => string) => {
    const vistos = new Map<string, { x: T; usan: string[] }>();
    for (const [nombre, origen] of partes)
      for (const x of de(origen)) {
        const y = vistos.get(clave(x)) ?? { x, usan: [] };
        if (!y.usan.includes(nombre)) y.usan.push(nombre);
        vistos.set(clave(x), y);
      }
    return [...vistos.values()];
  };
  return {
    registros: [...Map.groupBy(partes, ([, o]) => o.usa)].map(([usa, p]) => ({ usa, usan: p.map(([nombre]) => nombre) })),
    // Los campos de una misma tabla quedan seguidos.
    tablas: [...Map.groupBy(juntar((o) => o.tablas, (t) => `${t.tabla}|${t.campo}`), (t) => t.x.tabla).values()].flat(),
    formulas: juntar((o) => o.formulas, (f) => `${f.latex}|${f.explica}`),
    externas: juntar((o) => o.externas ?? [], (e) => e.entidad).map(({ x }) => x),
  };
}

/** Tablas que lee cada análisis de «Fuentes y métodos» que usa datos de la CDMB. */
export const TABLAS_METODO: Record<string, TablaBase[]> = {
  hallazgos: LAS_TRES,
  incendios: [{ tabla: "cai_depurar", campo: "prom_dep, hora00_dep a hora23_dep y fecha_dep, con sigla_sus = «PM2.5SVCA», «PM10SVCA» o la del contaminante elegido", que: "Concentración de cada día" }, HORAS, ESTACION_AIRE],
  pronostico: [{ tabla: "cai_depurar", campo: "prom_dep, hora00_dep a hora23_dep y fecha_dep, con sigla_sus = «PM2.5SVCA», «PM10SVCA» o la del contaminante elegido", que: "Concentración de cada día" }, HORAS, ESTACION_AIRE],
  simulador: [...tablasDe({ red: "MDC", codigo: "ICA7" }), DBO5],
};
