import { ANIOS_HISTORICO } from "@/lib/red-monitoreo-estadistica";
import { FRACCION_MES, HORAS_MINIMAS, type Parametro, type Red } from "@/lib/red-monitoreo";

/** Descripción técnica de cada vista y sección: qué estadístico muestra, con qué datos y con qué criterio de validez. */

const COBERTURA = `${FRACCION_MES * 100} %`;
const DIA_VALIDO = `días con ${HORAS_MINIMAS} horas o más de medición`;
/** En la lluvia los colores van al revés: el azul es más agua. */
const colores = (lluvia: boolean) => (lluvia ? "azul es por encima y naranja, por debajo" : "naranja es por encima y azul, por debajo");

/** Qué es el dato de un día según el parámetro. */
export function datoDiario(p: Pick<Parametro, "exposicion" | "acumulado">): string {
  if (p.exposicion === "8 horas") return "promedio de 8 horas más alto del día";
  if (p.exposicion === "1 hora") return "promedio de 1 hora más alto del día";
  return p.acumulado ? "total diario" : "promedio diario";
}

export const FICHA_TABLERO: Record<Red, () => string> = {
  AIRE: () => `Resumen de la red: categoría del ICA del aire, días sobre el límite, comparación entre estaciones y mapa. El detalle de cada parámetro está en Consulta de datos. Un día es válido con ${HORAS_MINIMAS} horas o más de medición. Los días se cuentan por estación: tres estaciones en un mismo día suman tres.`,
  MDC: () => "Resumen de la red: categoría del ICA7, evolución por año, comparación entre puntos y mapa. El detalle de cada parámetro está en Consulta de datos. Cada punto se representa con la mediana de sus muestras, que es el valor central: la mitad de las muestras queda por encima y la otra mitad, por debajo.",
  RHC: () => `Resumen de la red: precipitación por mes y por año, comparación entre estaciones y mapa. El detalle de cada parámetro está en Consulta de datos. Un mes o un año está completo si tiene dato en el ${COBERTURA} de los días o más.`,
};

export const FICHAS_TABLERO = {
  ultimoIca:
    "ICA del aire del último día válido de cada estación. La concentración se convierte a una escala de 0 a 500 con la tabla 6 de la Resolución 2254 de 2017. Se omiten las estaciones con más de 30 días de atraso frente al dato más reciente.",
  mapaAire: "Ubicación de las estaciones. El color es la categoría de su último día válido.",
  diasCategoria: "Cuántos días estuvo cada estación en cada categoría del ICA del aire.",
  promedioEstacion: (p: Parametro) =>
    `Promedio del periodo, calculado con el ${datoDiario(p)}. Se comparan las estaciones con dato en el ${COBERTURA} de los días o más; si el periodo pasa de un año, en el ${COBERTURA} de los días de un año.`,
  gases: "Promedio de cada gas en el periodo y, debajo, su día más alto.",
  diasCategoriaAnio: "Días de cada año en cada categoría del ICA del aire, sumados entre las estaciones. El total cambia según cuántas estaciones midieron ese año.",
  mapaAgua: "Ubicación de los puntos de monitoreo. El color es la categoría del ICA7.",
  puntosCategoria: "Número de puntos en cada categoría.",
  puntosCategoriaAnio: "Cada punto se clasifica con la mediana de sus muestras del año.",
  aguaUltimo: "Resultado del último muestreo de cada punto en el periodo y del anterior, del más reciente al más antiguo. La diferencia está en unidades del ICA7.",
  masBajos: "De menor a mayor.",
  masAltos: "De mayor a menor.",
  lluviaMensual: (diasMinimos: number) =>
    `Lluvia normal de cada mes, promediada entre estaciones. Se incluyen las estaciones con ${diasMinimos} días o más de dato en ese mes.`,
  lluviaAnualEstacion: (anios: number) => `Lluvia promedio de un año en cada estación. Se incluyen las estaciones con ${anios === 1 ? "un año completo" : `${anios} o más años completos`} en el periodo.`,
  lluviaPeriodoEstacion: `Lluvia total del periodo, que no tiene años completos. Se incluyen las estaciones con dato en el ${COBERTURA} de los días o más.`,
  lluviaUltimosMeses: `Lluvia de cada mes frente al promedio de ese mismo mes en los años anteriores. Se comparan las mismas estaciones, con ${ANIOS_HISTORICO} años anteriores o más. Azul: por encima; naranja: por debajo.`,
  lluviaUltimoMes: `Se listan las estaciones con datos en los últimos 12 meses.`,
  lluviaAnio: "Promedio de las estaciones con el año completo. El número de estaciones cambia de un año a otro y se muestra al pasar el cursor.",
};

export const FICHA_VISOR =
  "Calidad del aire, calidad del agua de las corrientes hídricas e hidrometeorología en los 13 municipios de la jurisdicción de la CDMB.";

export const FICHA_CONSULTA: Record<Red, string> = {
  AIRE: "Valores de un contaminante o de una variable meteorológica, día por día o mes por mes, en cada estación del SVCA, con descarga de los datos. El resumen de la red está en Tablero.",
  MDC: "Resultado de cada muestra de agua, de laboratorio y de campo, e índices calculados con ellos, con descarga de los datos. El resumen de la red está en Tablero.",
  RHC: "Valores de precipitación, temperatura, humedad, nivel o caudal de cada estación, con descarga de los datos. El resumen de la red está en Tablero.",
};

export const FICHAS_CONSULTA = {
  porMes: `Se incluyen los meses con dato válido en el ${COBERTURA} de los días o más.`,
  tablaIca: `ICA del aire de cada estación y día. La concentración se convierte a una escala de 0 a 500 con la tabla 6 de la norma.`,
  ubicacion: "Coordenadas geográficas registradas de las estaciones consultadas.",
  ficha: "Datos de registro de la estación y parámetros que mide, con la fecha del primer y del último dato.",
  estaciones: "Estaciones con datos del parámetro elegido, con los años del primer y del último dato.",
};

/** «Cumplimiento normativo»: las vistas que comparan lo ya medido con la norma, y las normas. */
export const FICHA_CUMPLIMIENTO = {
  limites: {
    ruta: "/red-monitoreo/limites",
    titulo: "Niveles máximos permisibles del aire",
    objeto: "Indica si cada estación cumplió en el año los límites de la Resolución 2254 de 2017: los vigentes (tabla 1) y los que rigen desde el 1 de enero de 2030 (tabla 2).",
    descripcion: [
      "Cada estación se evalúa por separado, porque la norma no acepta el promedio entre estaciones (artículo 2, parágrafo 2).",
    ],
  },
  niveles: {
    ruta: "/red-monitoreo/niveles",
    titulo: "Episodios de contaminación del aire",
    objeto: "Fechas en las que una estación alcanzó los niveles de prevención, alerta o emergencia de la Resolución 2254 de 2017 (artículos 9 a 11 y tabla 4).",
    descripcion: [
      "Prevención, alerta y emergencia son rangos de concentración, de menor a mayor. Los días seguidos en uno de ellos forman un episodio.",
      "Evaluación con datos validados, de cargue mensual. No es una alerta ni un pronóstico.",
    ],
  },
  rios: {
    ruta: "/red-monitoreo/rios",
    titulo: "Objetivos de calidad del recurso hídrico",
    objeto: "Compara las muestras de cada punto de monitoreo con los objetivos de calidad que la CDMB fijó para ríos y quebradas, según el Decreto 1076 de 2015 (artículo 2.2.3.3.1.4).",
    descripcion: [
      "Cada tramo tiene sus propios valores, según el uso del agua. La tarjeta de cumplimiento cita el acto y el artículo que aplica a la corriente elegida.",
      "El perfil longitudinal ordena los puntos de aguas arriba a aguas abajo y muestra en qué tramo empeora más el parámetro elegido.",
      "La consulta evalúa muestras ya tomadas. No es una alerta ni una proyección.",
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
  estaciones: `Los límites de 1, 8 y 24 horas se superan con un solo día por encima. El límite anual se compara con el promedio del año. Para concluir que se cumple se exige dato válido en el ${COBERTURA} de los días del año.`,
  desde2030: "Lo medido en el año elegido, comparado con los niveles que serán obligatorios desde el 1 de enero de 2030. Los límites que no están en la tabla 2 no cambian.",
  anios: "Estaciones que cumplen cada límite, sobre las evaluadas en el año. No se cuentan las que tienen datos insuficientes.",
  dias: "Días sobre los límites de 1, 8 y 24 horas, sumados entre estaciones. El total cambia según cuántas estaciones midieron ese año.",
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
    "El artículo 11 ordena declarar el nivel si la concentración se mantiene en su rango más del 75 % de las 48 horas siguientes. La última columna indica si el episodio duró ese tiempo; se cuentan también las horas en un nivel mayor. Al elegir la fecha se abren sus datos.",
  dias: "Número de días en cada nivel por año. Cada día se cuenta por estación y contaminante, en el nivel más alto que alcanzó.",
  rangos: "Concentración promedio con la que empieza y termina cada nivel. El tiempo es el número de horas seguidas que se promedian.",
};

export const FICHAS_RIOS = {
  recorrido: (esIca7: boolean, conObjetivo: boolean) =>
    `Valor central (mediana) de las muestras de cada punto, de aguas arriba a aguas abajo.${esIca7 ? " El color es la categoría del ICA7." : conObjetivo ? " El color indica si la mediana cumple el objetivo de calidad del tramo." : ""}`,
  ubicacion: "Coordenadas de los puntos con muestras en el periodo. El color es el mismo del perfil longitudinal.",
  anual: "Valor central (mediana) de las muestras de cada punto en cada año. La celda vacía es un año sin muestras.",
  cumplimiento:
    "Porcentaje de muestras del periodo que cumplen el objetivo de calidad del tramo. Los objetivos son los vigentes y se aplican a todo el periodo. No se cuentan los resultados bajo el límite de detección del laboratorio cuando ese límite es mayor que el objetivo.",
};

export const FICHA_MINERIA: Record<Red, string> = {
  AIRE: "Análisis de un parámetro en una estación o en todas: si aumenta o disminuye con los años, en qué meses y días es más alto, cuántos días superó el límite y qué registros son atípicos.",
  MDC: "Análisis de un parámetro en un punto de monitoreo o en todos: si aumenta o disminuye con los años, en qué categoría está el agua y qué registros son atípicos.",
  RHC: "Análisis de un parámetro en una estación o en todas: si aumenta o disminuye con los años, en qué meses es más alto y cuáles fueron los valores extremos.",
};
/** Segunda pestaña de «Minería de datos», igual en las tres redes. */
export const FICHA_INFERENCIA =
  "Inferencia es la explicación técnica más probable de cada resultado. Se obtiene al cruzar las mediciones con la época del año, la lluvia, otros parámetros, las demás estaciones y la norma. El cruce muestra una coincidencia y no prueba la causa.";
export const FICHAS_MINERIA = {
  anual: (p: Parametro, continua: boolean) =>
    !continua
      ? "Valor central (mediana) de las muestras de cada año. Se revisa si sube o baja de forma sostenida."
      : `${p.acumulado ? "Total" : "Promedio"} de cada año, a partir del ${datoDiario(p)}. Se revisa si sube o baja de forma sostenida.`,
  mensual: (p: Parametro) => `${p.acumulado ? "Total usual" : "Promedio"} de cada mes del año. Se juntan los datos de ese mes de todos los años y se comparan los doce meses.`,
  semanal: (p: Parametro) => `Promedio de cada día de la semana. Se juntan todos los lunes, todos los martes y así cada día, con el ${datoDiario(p)}.`,
  lluvia: "Concentración en días con lluvia (1 mm o más) y sin lluvia. Se separan los días según la lluvia medida en la misma estación.",
  excedencias: (p: Parametro) => `Días de cada año sobre el nivel máximo permisible (${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad} en ${p.exposicion ?? "24 horas"}). Se cuenta cada día cuyo ${datoDiario(p)} lo supera.`,
  proporcion: "Parte del PM10 que es PM2.5 en cada año. Se divide uno entre otro con los días que tienen las dos mediciones.",
  desviaciones: (lluvia: boolean) => `Cada mes frente a lo usual de ese mes. Se compara con el promedio del mismo mes en años anteriores: ${colores(lluvia)}.`,
  categorias: "Muestras de cada año según su categoría del ICA7 del IDEAM. El índice se calcula con las siete variables de cada muestra.",
  calendario: "Categoría del ICA del aire de cada día en los últimos 12 meses del periodo, según la tabla de la Resolución 2254.",
  historico: (p: Parametro) => `${p.acumulado ? "Suma" : "Promedio"} de cada mes de cada año. El color más oscuro es el valor más alto; la celda vacía es un mes con dato en menos del ${COBERTURA} de los días.`,
  maximos: "Los ocho días más lluviosos del periodo, de mayor a menor.",
  atipicos: "Registros muy alejados de lo usual. Cada uno se compara con el valor central (mediana) de la serie y se listan los ocho más alejados.",
  comparacion: (p: Parametro, continua: boolean) =>
    `Estaciones ordenadas por el ${!continua ? "valor central (mediana)" : p.acumulado ? "total" : "promedio"} de su último año ${continua ? "completo" : "con muestras"}. Se clasifican en alto, medio o bajo y se indica su tendencia.`,
  inferencias: "Cada inferencia con su conclusión, la evidencia en cifras, la gráfica y el razonamiento. El cálculo, las pruebas estadísticas y las fuentes están en «Sustento técnico».",
  asociaciones: (continua: boolean) => `Relación del parámetro con los demás que se miden ${continua ? "el mismo día" : "en la misma muestra"} en la estación. +1: suben juntos; −1: uno sube cuando el otro baja.`,
  enso: "Meses de El Niño, de La Niña y neutros frente a lo usual de cada mes. Cada mes se clasifica con el índice ONI (temperatura del océano Pacífico ecuatorial), que publica el Centro de Predicción Climática de la NOAA (cpc.ncep.noaa.gov) y el SIC consulta una vez al día.",
  aportes: "Cuánto baja el ICA7 cada variable. Se calcula lo que le falta a cada una para su valor óptimo, según su peso en el índice.",
};
/** Lo que cambia cuando se analizan todas las estaciones a la vez. */
export const FICHAS_MINERIA_TODAS = {
  anual: (p: Parametro, continua: boolean) =>
    `${!continua ? "Valor central (mediana) de las muestras de todos los puntos en cada año" : `Promedio de las estaciones en cada año, con las que tienen dato en el ${COBERTURA} de los días o más`}. La tendencia compara cada ${continua ? "estación consigo misma" : "punto consigo mismo"}.`,
  mensual: (p: Parametro) => `${p.acumulado ? "Total usual" : "Promedio"} de cada mes del año entre las estaciones. Se juntan los datos de ese mes de todos los años y se comparan los doce meses.`,
  semanal: (p: Parametro) => `Promedio de cada día de la semana entre las estaciones. Se juntan todos los lunes, todos los martes y así cada día, con el ${datoDiario(p)}.`,
  lluvia: "Concentración en días con lluvia (1 mm o más) y sin lluvia. Se calcula en cada estación y después se promedia.",
  excedencias: (p: Parametro) => `Días de cada año con al menos una estación sobre el nivel máximo permisible (${p.limite!.valor.toLocaleString("es-CO")} ${p.unidad} en ${p.exposicion ?? "24 horas"}). Se revisa el ${datoDiario(p)} de cada una.`,
  proporcion: "Parte del PM10 que es PM2.5 en cada año, con los días de todas las estaciones que tienen las dos mediciones.",
  desviaciones: (lluvia: boolean) => `Cada mes frente a lo usual de ese mes, con las estaciones que tienen ${ANIOS_HISTORICO} años anteriores o más: ${colores(lluvia)}.`,
  categorias: "Muestras de todos los puntos en cada categoría del ICA7 del IDEAM, por año.",
  calendario: "Categoría del ICA del aire de cada día, en la estación con el valor más alto, en los últimos 12 meses del periodo.",
  historico: (p: Parametro) => `${p.acumulado ? "Suma" : "Promedio"} de cada mes de cada año, entre las estaciones con dato en el ${COBERTURA} de los días o más. El color más oscuro es el valor más alto.`,
  maximos: "Los ocho días más lluviosos del periodo entre todas las estaciones.",
  atipicos: "Registros muy alejados de lo usual en su propia estación. Se listan los ocho más alejados.",
};

export const FICHA_INFORMES: Record<"AIRE" | "MDC", string> = {
  AIRE: "Máximo, promedio y días sobre el límite de cada contaminante por estación, según la Resolución 2254 de 2017.",
  MDC: "Promedios del ICA7 y de los índices de contaminación por punto de monitoreo, y su cumplimiento de los objetivos de calidad.",
};
export const FICHA_SEMANAL = `Promedio de 24 horas e ICA del aire de cada estación en una semana, de lunes a domingo, frente al nivel máximo permisible de la Resolución 2254 de 2017. Se usan los ${DIA_VALIDO}.`;
export const FICHAS_INFORMES = {
  aire: `Valor máximo y promedio del periodo, porcentaje de días sobre el nivel máximo permisible (excedencias) y porcentaje de días con dato válido (representatividad, mínimo ${COBERTURA}).`,
  ica7: "Promedio del ICA7 de las muestras de cada punto en el periodo y en el mismo periodo de años anteriores, y el valor mínimo registrado.",
  icos: "Promedio de cada punto. ICOMI: conductividad, dureza y alcalinidad. ICOMO: DBO5, coliformes totales y saturación de oxígeno. ICOSUS: sólidos suspendidos. ICOTRO: estado trófico según el fósforo total medio, en mg/L.",
  objetivos: "Número de muestras del periodo que cumplen el objetivo de calidad del tramo, frente al total evaluado.",
};

export const FICHA_ESTADO = "Indica hasta dónde llegan los datos cargados de las estaciones de calidad del aire: días con dato válido y mediciones que dejaron de llegar. No muestra si los equipos están funcionando en este momento. Una medición es un parámetro en una estación.";
export const FICHAS_ESTADO = {
  captura: `Porcentaje de ${DIA_VALIDO}, sobre los días transcurridos desde el primer dato de cada estación. La mayor interrupción es la secuencia más larga de días seguidos sin dato válido.`,
  detenidas: (dias: number) => `Mediciones con más de ${dias} días de atraso frente al último dato de la red. Después de un año sin datos salen de la lista.`,
};

export const FICHA_SINCRONIZACION = "Copia de los datos validados desde la base institucional, en modo de solo lectura, con control de estaciones, rangos y duplicados.";
export const FICHAS_SINCRONIZACION = {
  corridas: "Registro de cada copia: estaciones y datos recibidos, y registros que no pasaron la validación.",
  rechazos: "Registros de la base institucional que no se cargaron, con el motivo. El SIC no los modifica. Si se corrigen en su origen, salen de esta lista en la siguiente sincronización que los incluya.",
};

export const FICHA_AYUDA = "Uso de cada vista y definición de los índices, límites y rangos del módulo, con sus fórmulas y normas.";
