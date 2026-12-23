import { ANIOS_HISTORICO, ANIOS_TENDENCIA } from "@/lib/red-monitoreo-estadistica";
import { FRACCION_MES, HORAS_MINIMAS, type Parametro, type Red } from "@/lib/red-monitoreo";

/** Descripción técnica de cada vista y sección: qué estadístico muestra, con qué datos y con qué criterio de validez. */

const COBERTURA = `${FRACCION_MES * 100} %`;
const DIA_VALIDO = `días con ${HORAS_MINIMAS} horas o más de medición`;

/** Qué es el dato de un día según el parámetro. */
export function datoDiario(p: Pick<Parametro, "exposicion" | "acumulado">): string {
  if (p.exposicion === "8 horas") return "mayor media móvil de 8 horas del día";
  if (p.exposicion === "1 hora") return "mayor promedio de 1 hora del día";
  return p.acumulado ? "total diario" : "promedio diario";
}

export const FICHA_TABLERO: Record<Red, (p: Parametro) => string> = {
  AIRE: (p) => `Resumen de la red: categoría del ICA del aire, días sobre el límite, comparación entre estaciones y mapa. El detalle de cada parámetro está en Consulta de datos. El dato es el ${datoDiario(p)}. Se usan los ${DIA_VALIDO}, y cada día se cuenta por estación.`,
  MDC: () => "Resumen de la red: categoría del ICA7, evolución por año, comparación entre puntos y mapa. El detalle de cada parámetro está en Consulta de datos. El dato es el resultado de cada muestreo, y cada punto se representa con la mediana de sus muestras.",
  RHC: () => `Resumen de la red: precipitación por mes y por año, comparación entre estaciones y mapa. El detalle de cada parámetro está en Consulta de datos. El dato es el total diario, en milímetros. Un año está completo si tiene dato en el ${COBERTURA} de los días o más.`,
};

export const FICHAS_TABLERO = {
  ultimoIca:
    "ICA del aire del último día válido de cada estación, por interpolación lineal entre los puntos de corte de la tabla 6 de la Resolución 2254 de 2017. Se omiten las estaciones con más de 30 días de atraso frente al dato más reciente.",
  mapaAire: "Ubicación de las estaciones. El color es la categoría del ICA del aire en su último día válido del periodo.",
  diasCategoria: "Número de días válidos de cada estación en cada categoría del ICA del aire.",
  promedioEstacion: (p: Parametro) =>
    `Media aritmética del ${datoDiario(p)} en el periodo. Se incluyen las estaciones con dato en el ${COBERTURA} de los días o más. Si el periodo pasa de un año, se exige el ${COBERTURA} de los días de un año.`,
  gases: `Media aritmética de los promedios diarios de cada gas y, debajo, el promedio diario más alto. Se usan los ${DIA_VALIDO}.`,
  diasCategoriaAnio: "Número de días válidos en cada categoría del ICA del aire, sumados entre las estaciones consultadas. El total de un año depende de cuántas estaciones midieron.",
  escalaIca7:
    "Suma ponderada de siete subíndices, de 0 a 1. Pesos: 0,16 para la saturación de oxígeno y 0,14 para sólidos suspendidos, DQO, conductividad, relación nitrógeno/fósforo total, pH y coliformes fecales.",
  mapaAgua: "Ubicación de los puntos de monitoreo. El color es la categoría de la mediana del ICA7 de sus muestras del periodo.",
  puntosCategoria: "Número de puntos en cada categoría, según la mediana del ICA7 de sus muestras del periodo.",
  puntosCategoriaAnio: "Número de puntos en cada categoría, según la mediana del ICA7 de sus muestras del año.",
  aguaUltimo: "Resultado del último muestreo de cada punto en el periodo y del anterior, del más reciente al más antiguo. La diferencia está en unidades del ICA7.",
  masBajos: "Puntos con la menor mediana del ICA7 en el periodo, de menor a mayor.",
  masAltos: "Puntos con la mayor mediana del ICA7 en el periodo, de mayor a menor.",
  lluviaMensual: (diasMinimos: number) =>
    `Lluvia media por día de cada mes, promediada entre estaciones y multiplicada por los días del mes. Se incluyen las estaciones con ${diasMinimos} días o más de dato en ese mes.`,
  lluviaAnualEstacion: (anios: number) => `Media de los totales anuales de cada estación. Se incluyen las estaciones con ${anios === 1 ? "un año completo" : `${anios} o más años completos`} en el periodo.`,
  lluviaPeriodoEstacion: `Suma de los totales diarios del periodo, que no tiene años completos. Se incluyen las estaciones con dato en el ${COBERTURA} de los días o más.`,
  lluviaUltimosMeses: `Lluvia media de cada mes frente al promedio del mismo mes en los años anteriores. Se comparan las mismas estaciones, con ${ANIOS_HISTORICO} años anteriores o más y dato en el ${COBERTURA} de los días del mes.`,
  lluviaUltimoMes: `Lluvia del mes en cada estación y su promedio en los años anteriores. Un mes es válido con dato en el ${COBERTURA} de los días o más. Se listan las estaciones con datos en los últimos 12 meses.`,
  lluviaAnio: "Media de los totales anuales de las estaciones con el año completo. El número de estaciones cambia de un año a otro y se muestra al pasar el cursor.",
};

export const FICHA_VISOR =
  "Estaciones y puntos de monitoreo en los 13 municipios de la jurisdicción. Cada tramo de río toma el valor del punto donde termina.";

export const FICHA_CONSULTA: Record<Red, string> = {
  AIRE: "Detalle de un parámetro: serie de tiempo de cada estación del SVCA, para contaminantes y variables meteorológicas, con descarga de los datos. El resumen de la red está en Tablero.",
  MDC: "Detalle de un parámetro: resultados de laboratorio y de campo de cada punto, e índices calculados con ellos, con descarga de los datos. El resumen de la red está en Tablero.",
  RHC: "Detalle de un parámetro: serie de tiempo de precipitación, temperatura, humedad, nivel o caudal de cada estación, con descarga de los datos. El resumen de la red está en Tablero.",
};

export const FICHAS_CONSULTA = {
  serie: (p: Parametro, { porMes, muestreo }: { porMes: boolean; muestreo: boolean }) => {
    if (muestreo) return `Serie de tiempo por estación. Cada punto es el resultado de ${p.codigo === "CAUDAL" ? "un aforo" : "una muestra"}.`;
    if (porMes) return `Serie de tiempo por estación. Cada punto es ${p.acumulado ? "la suma" : "la media aritmética"} del ${datoDiario(p)} en un mes. Se incluyen los meses con dato válido en el ${COBERTURA} de los días o más.`;
    return `Serie de tiempo por estación. Cada punto es el ${datoDiario(p)}.`;
  },
  tablaIca: `ICA del aire de cada estación y día, por interpolación lineal entre los puntos de corte de la tabla 6 de la Resolución 2254 de 2017. Se calcula en los ${DIA_VALIDO}.`,
  ubicacion: "Coordenadas geográficas registradas de las estaciones consultadas.",
  ficha: "Datos de registro de la estación y parámetros que mide, con la fecha del primer y del último dato.",
  estaciones: "Estaciones con datos del parámetro elegido, con los años del primer y del último dato.",
};

/** «Cumplimiento normativo»: las vistas que comparan lo ya medido con la norma, y las normas. */
export const FICHA_CUMPLIMIENTO = {
  limites: {
    ruta: "/red-monitoreo/limites",
    titulo: "Niveles máximos permisibles del aire",
    objeto: "Cumplimiento, por estación y año, de los niveles de la tabla 1 de la Resolución 2254 de 2017 y de los que rigen desde el 1 de enero de 2030 (tabla 2).",
    descripcion: [
      "El artículo 2 fija la concentración máxima de seis contaminantes en 1, 8 y 24 horas y en el año. En los tiempos cortos se cuentan los días sobre el límite, y en el anual se compara el promedio del año.",
      "Cada estación se evalúa por separado, porque la norma no acepta el promedio entre estaciones (artículo 2, parágrafo 2).",
    ],
  },
  niveles: {
    ruta: "/red-monitoreo/niveles",
    titulo: "Episodios de contaminación del aire",
    objeto: "Fechas en las que una estación alcanzó los niveles de prevención, alerta o emergencia de la Resolución 2254 de 2017 (artículos 9 a 11 y tabla 4).",
    descripcion: [
      "Los episodios de contaminación del aire se identifican con las mediciones ya validadas del SVCA. El promedio de cada contaminante se compara con los rangos de los tres niveles, y los días seguidos en ese estado forman un episodio.",
      "Es una evaluación de lo ya medido. Los datos no se cargan en tiempo real: el SVCA los valida y los carga por meses. Por eso la consulta no sirve como aviso inmediato ni estima días futuros.",
    ],
  },
  rios: {
    ruta: "/red-monitoreo/rios",
    titulo: "Objetivos de calidad del recurso hídrico",
    objeto: "Cumplimiento, en cada punto de monitoreo, de los objetivos de calidad que la CDMB fijó para ríos y quebradas según el Decreto 1076 de 2015 (artículo 2.2.3.3.1.4).",
    descripcion: [
      "Los objetivos de calidad del recurso hídrico son los valores que la CDMB fijó por acuerdo o resolución para cada tramo, según el uso del agua. La tarjeta de cumplimiento cita el acto y el artículo que aplica a la corriente elegida. El SIC los compara con las muestras del periodo y calcula qué porcentaje cumple en cada punto.",
      "El perfil longitudinal ordena los puntos de aguas arriba a aguas abajo e identifica el tramo donde más desmejora el parámetro elegido.",
      "La consulta es una evaluación de muestras ya tomadas. No es una alerta ni una proyección.",
    ],
  },
  normativa: {
    ruta: "/red-monitoreo/normativa",
    titulo: "Marco normativo",
    objeto: "Normas con las que se evalúan los datos de la red: artículo, tabla, fecha y uso en el SIC.",
    descripcion: ["Cada fila indica qué dispone el artículo y en qué vista se aplica. Al final están los objetivos de calidad vigentes de cada tramo y los índices técnicos que no fijan un límite de cumplimiento."],
  },
};
export const FICHAS_LIMITES = {
  estaciones: `1, 8 y 24 horas: días sobre el límite y días medidos en el año. Anual: media de los promedios diarios. Un solo día por encima supera el límite. El cumplimiento exige dato válido en el ${COBERTURA} de los días del año.`,
  desde2030: "Lo medido en el año elegido, comparado con los niveles que serán obligatorios desde el 1 de enero de 2030. Los límites que no están en la tabla 2 no cambian.",
  anios: "Estaciones que cumplen cada límite, sobre las evaluadas en el año. No se cuentan las que tienen datos insuficientes.",
  dias: "Días sobre los límites de 1, 8 y 24 horas, sumados entre estaciones. El total de un año depende de cuántas estaciones midieron.",
};
export const FICHAS_NORMATIVA = {
  aire: "Normas nacionales que aplica el SIC a los datos de las estaciones de calidad del aire.",
  agua: "Normas nacionales en las que se basan los objetivos de calidad de las corrientes.",
  objetivos:
    "Valores que debe cumplir cada muestra. Los del río de Oro salen del texto del Acuerdo 1368, y los del Acuerdo 1075, de su anexo. Los de las resoluciones salen de la evaluación de cumplimiento 2020-2025 de la CDMB. El artículo sexto de la Resolución 1688 de 2025 ordena evaluar el cumplimiento con los datos de la red de monitoreo de la CDMB.",
  metodos: "Clasifican la calidad o la contaminación del agua. Se usan para describir los resultados, no para declarar un incumplimiento.",
};
export const FICHAS_NIVELES = {
  estaciones: "Nivel más alto que alcanzó cada contaminante en cada estación durante el periodo, y número de episodios.",
  episodios:
    "El artículo 11 ordena declarar el nivel cuando las medias móviles siguen en su rango más del 75 % de las 48 horas siguientes. El SIC cuenta también las horas en un nivel mayor. La última columna indica si el episodio duró ese tiempo. Declarar el nivel corresponde a la autoridad ambiental. Al elegir la fecha se abren sus datos.",
  dias: "Número de días en cada nivel por año. Cada día se cuenta por estación y contaminante, en el nivel más alto que alcanzó.",
  rangos: "Concentración promedio con la que empieza y termina cada nivel. El tiempo es el número de horas que se promedian en cada contaminante.",
};

export const FICHAS_RIOS = {
  recorrido: (esIca7: boolean, conObjetivo: boolean) =>
    `Mediana de las muestras del periodo en cada punto.${esIca7 ? " El color es la categoría del ICA7." : conObjetivo ? " El color indica si la mediana cumple el objetivo de calidad del tramo." : ""}`,
  ubicacion: "Coordenadas de los puntos con muestras en el periodo. El color es el mismo del perfil longitudinal.",
  anual: "Mediana de las muestras de cada año y punto. La celda vacía corresponde a un año sin muestras.",
  cumplimiento:
    "Porcentaje de muestras del periodo que cumplen el objetivo de calidad del tramo. Los objetivos son los vigentes y se aplican a todo el periodo. No se cuentan las muestras por debajo del límite de detección cuando ese límite supera el objetivo.",
};

export const FICHA_MINERIA: Record<Red, string> = {
  AIRE: "Análisis estadístico de un parámetro en una estación o en todas: tendencia, estacionalidad, excedencias y valores atípicos, con la fórmula y los indicadores de cada uno.",
  MDC: "Análisis estadístico de un parámetro en un punto de monitoreo o en todos: tendencia de las medianas anuales, clasificación y valores atípicos, con la fórmula y los indicadores de cada uno.",
  RHC: "Análisis estadístico de un parámetro en una estación o en todas: tendencia, estacionalidad y valores extremos, con la fórmula y los indicadores de cada uno.",
};
/** Segunda pestaña de «Minería de datos», igual en las tres redes. */
export const FICHA_INFERENCIA =
  "Fenómenos físicos, químicos o climáticos que explican los resultados del análisis estadístico y relaciones del parámetro con otras variables. Son hipótesis técnicas compatibles con los datos, no una prueba de la causa.";
export const FICHAS_MINERIA = {
  anual: (p: Parametro, continua: boolean) =>
    `${!continua ? "Mediana de las muestras de cada año" : `${p.acumulado ? "Total de cada año, a partir del" : "Media anual del"} ${datoDiario(p)}, en años con dato en el ${COBERTURA} de los días o más`}. La tendencia se evalúa con ${ANIOS_TENDENCIA} años o más.`,
  mensual: (p: Parametro) => `Ciclo anual: media multianual ${p.acumulado ? "del total" : "del promedio"} de cada mes del año.`,
  semanal: (p: Parametro) => `Ciclo semanal: media del ${datoDiario(p)} en cada día de la semana.`,
  lluvia: "Concentración media en los días con 1 mm o más de lluvia y en los días con menos, medidas en la misma estación.",
  excedencias: (p: Parametro) => `Número de días por año en que el ${datoDiario(p)} supera ${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}, nivel máximo permisible de ${p.exposicion ?? "24 horas"}.`,
  proporcion: "Fracción fina del material particulado: masa de PM2.5 sobre masa de PM10, en porcentaje.",
  desviaciones: `Anomalía de cada mes, en porcentaje, frente a la media del mismo mes en los años anteriores, con ${ANIOS_HISTORICO} años o más.`,
  categorias: "Número de muestras de cada año en cada categoría del ICA7 del IDEAM.",
  calendario: "Categoría del ICA del aire de cada día en los últimos 12 meses del periodo.",
  historico: (p: Parametro) => `${p.acumulado ? "Suma" : "Media"} del ${datoDiario(p)} en cada mes y año. La celda vacía corresponde a un mes con dato en menos del ${COBERTURA} de los días.`,
  maximos: "Los ocho totales diarios más altos del periodo.",
  atipicos: "Hasta ocho registros con puntaje z modificado de 3,5 o más, ordenados por su distancia a la mediana del periodo.",
  comparacion: (p: Parametro, continua: boolean) =>
    `${!continua ? "Mediana" : p.acumulado ? "Total" : "Media"} del último año ${continua ? "completo" : "con muestras"} de cada estación, el grupo al que pertenece (K-medias) y su tendencia (Mann-Kendall).`,
  inferencias: "Mecanismo físico, químico o climático más compatible con cada resultado, elegido según las cifras de este análisis, y la gráfica que lo respalda.",
  asociaciones: (continua: boolean) => `Correlación del parámetro con los demás que se miden ${continua ? "el mismo día" : "en la misma muestra"} y en la misma estación.`,
  enso: "Anomalía media de los meses en cada fase del fenómeno, según el Índice Oceánico de El Niño (ONI) de la NOAA.",
  aportes: "Descomposición de la distancia entre el ICA7 medio y su valor óptimo, según el peso y el subíndice de cada variable.",
};
/** Lo que cambia cuando se analizan todas las estaciones a la vez. */
export const FICHAS_MINERIA_TODAS = {
  anual: (p: Parametro, continua: boolean) =>
    `${!continua ? "Mediana de las muestras de todos los puntos en cada año" : `Promedio entre estaciones ${p.acumulado ? "del total" : "de la media"} de cada año, con las que tienen dato en el ${COBERTURA} de los días o más`}. La tendencia compara cada estación consigo misma y se evalúa con las que tienen ${ANIOS_TENDENCIA} años o más.`,
  mensual: (p: Parametro) => `Ciclo anual: media multianual ${p.acumulado ? "del total" : "del promedio"} de cada mes, promediada entre estaciones.`,
  semanal: (p: Parametro) => `Ciclo semanal: media, en cada día de la semana, del ${datoDiario(p)} promediado entre estaciones.`,
  lluvia: "Concentración media en los días con 1 mm o más de lluvia y en los días con menos. Se calcula en cada estación y después se promedia.",
  excedencias: (p: Parametro) => `Número de días por año en que el ${datoDiario(p)} de al menos una estación supera ${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad}, nivel máximo permisible de ${p.exposicion ?? "24 horas"}.`,
  proporcion: "Fracción fina del material particulado: masa de PM2.5 sobre masa de PM10 en los días de todas las estaciones con ambas mediciones, en porcentaje.",
  desviaciones: `Anomalía de cada mes, en porcentaje, frente a la media del mismo mes en los años anteriores. Se incluyen las estaciones con ${ANIOS_HISTORICO} años anteriores o más.`,
  categorias: "Número de muestras de todos los puntos en cada categoría del ICA7 del IDEAM, por año.",
  calendario: "Categoría del ICA del aire de cada día en la estación con el valor más alto, en los últimos 12 meses del periodo.",
  historico: (p: Parametro) => `${p.acumulado ? "Suma" : "Media"} del ${datoDiario(p)} en cada mes y año, promediada entre las estaciones con dato en el ${COBERTURA} de los días o más.`,
  maximos: "Los ocho totales diarios más altos del periodo entre todas las estaciones.",
  atipicos: "Hasta ocho registros con puntaje z modificado de 3,5 o más, calculado con la mediana de su propia estación.",
};

export const FICHA_INFORMES: Record<"AIRE" | "MDC", string> = {
  AIRE: "Estadísticos de cada contaminante por estación y su comparación con los niveles máximos permisibles de la Resolución 2254 de 2017.",
  MDC: "Promedios del ICA7 y de los índices de contaminación por punto de monitoreo, y su cumplimiento de los objetivos de calidad.",
};
export const FICHA_SEMANAL = `Promedio de 24 horas e ICA del aire de cada estación en una semana, de lunes a domingo, frente al nivel máximo permisible de la Resolución 2254 de 2017. Se usan los ${DIA_VALIDO}.`;
export const FICHAS_INFORMES = {
  contaminante: `Máxima y media del periodo, porcentaje de días sobre el nivel máximo permisible (excedencias) y porcentaje de días con dato válido (representatividad, mínimo ${COBERTURA}).`,
  ica7: "Media aritmética del ICA7 de las muestras de cada punto en el periodo y en el mismo periodo de años anteriores, y el valor mínimo registrado.",
  icos: "Media aritmética por punto. ICOMI: conductividad, dureza y alcalinidad. ICOMO: DBO5, coliformes totales y saturación de oxígeno. ICOSUS: sólidos suspendidos. ICOTRO: estado trófico según el fósforo total medio, en mg/L.",
  objetivos: "Número de muestras del periodo que cumplen el objetivo de calidad del tramo, frente al total evaluado.",
};

export const FICHA_ESTADO = "Captura de datos de la red de calidad del aire: días con dato válido por estación y mediciones que dejaron de llegar. Una medición es un parámetro en una estación.";
export const FICHAS_ESTADO = {
  captura: `Porcentaje de ${DIA_VALIDO}, sobre los días transcurridos desde el primer dato de cada estación. La mayor interrupción es la secuencia más larga de días seguidos sin dato válido.`,
  detenidas: (dias: number) => `Mediciones con más de ${dias} días de atraso frente al último dato de la red. Después de un año sin datos se consideran históricas y salen de la lista.`,
};

export const FICHA_SINCRONIZACION = "Copia de los datos validados desde la base institucional, en modo de solo lectura, con control de estaciones, rangos y duplicados.";
export const FICHAS_SINCRONIZACION = {
  corridas: "Registro de cada copia: estaciones y datos recibidos, y registros que no pasaron la validación.",
  rechazos: "Registros de la base institucional que no se cargaron, con el motivo. El SIC no los modifica. Si se corrigen en su origen, salen de esta lista en la siguiente sincronización que los incluya.",
};

export const FICHA_AYUDA = "Uso de cada vista y definición de los índices, límites y rangos que emplea el módulo, con sus fórmulas y normas.";
