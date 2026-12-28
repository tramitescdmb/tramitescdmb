import type { Red } from "@/lib/red-monitoreo";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";

/**
 * Descripción con la que abre cada sección del módulo, para quien la presenta o la ve por primera vez. `muestra` solo va en las que
 * no la tienen junto al título. `tablas` son las de la base institucional y solo salen con sesión iniciada.
 */
export type Descripcion = { muestra?: string; sirve: string; uso: string; datos: string; tablas?: string };

export const TABLAS: Record<Red, string> = {
  AIRE: "cai_depurar (mediciones) y cai_estaciones_v2 (estaciones)",
  MDC: "mdc_muestras (punto y fecha), mdc_resultmue (laboratorio), mdc_datoscampo (campo) y mdc_puntos (ubicación)",
  RHC: "rhc_estacion (estaciones), rhc_precipit (lluvia), rhc_cobertizo (temperatura), rhc_hrelativ (humedad), rhc_limnimet (nivel), rhc_aforo (caudal) y cai_depurar (estaciones automáticas)",
};
const DE_RED: Record<Red, string> = { AIRE: "Estaciones de calidad del aire de la CDMB", MDC: "Muestras de agua de la CDMB, de laboratorio y de campo", RHC: "Estaciones hidrometeorológicas de la CDMB" };
const TRES = "Mediciones de las tres redes de la CDMB";
const TODAS = `Aire: ${TABLAS.AIRE}. Agua: ${TABLAS.MDC}. Hidrometeorología: ${TABLAS.RHC}`;

/** Por el título de la pantalla. */
export const SECCIONES: Record<string, Descripcion> = {
  "Visor de la Red de Monitoreo": {
    sirve: "Localizar las estaciones y los puntos de monitoreo de un sector y consultar su último resultado.",
    uso: "Se eligen el periodo y las redes. Al tocar una estación o un punto se abren sus datos.",
    datos: TRES,
    tablas: TODAS,
  },
  Tablero: {
    sirve: "Informar el estado de una red: categoría del índice, estaciones o puntos críticos y variación entre años.",
    uso: "Se eligen la red y el periodo. El detalle de cada parámetro está en Consulta de datos.",
    datos: TRES,
    tablas: TODAS,
  },
  "Consulta de datos": {
    sirve: "Sustentar un concepto técnico, responder una solicitud o revisar un valor con el dato medido.",
    uso: "Se eligen la red, el parámetro, las estaciones y el periodo.",
    datos: TRES,
    tablas: TODAS,
  },
  "Minería de datos": {
    sirve: "Establecer la tendencia de un parámetro, su variación estacional y los registros atípicos por verificar.",
    uso: "Se eligen la red, el parámetro y la estación. «Análisis estadístico» da las cifras e «Inferencia técnica», su explicación probable.",
    datos: TRES,
    tablas: TODAS,
  },
  "Hallazgos del mes": {
    sirve: "Preparar el informe mensual: qué estaciones y puntos revisar primero y qué datos faltan.",
    uso: "Se elige el mes. Cada red trae su conclusión y la lista de lo que se apartó de lo usual.",
    datos: TRES,
    tablas: TODAS,
  },
  "Incendios y calidad del aire": {
    sirve: "Identificar veredas y fechas con incendios, y su coincidencia con los aumentos de material particulado.",
    uso: "Se eligen el periodo y el contaminante. El mapa muestra cada punto de incendio con su vereda, fecha y hora.",
    datos: "Puntos de incendio de la NASA y material particulado de las estaciones de la CDMB",
    tablas: TABLAS.AIRE,
  },
  "Pronóstico del aire": {
    sirve: "Estimar la probabilidad de superar el nivel máximo permisible y programar la vigilancia.",
    uso: "Se eligen el contaminante y la estación. La conclusión va acompañada de su margen de error.",
    datos: "Mediciones de las estaciones de la CDMB y puntos de incendio de la NASA",
    tablas: TABLAS.AIRE,
  },
  "Simulador del ICA7": {
    sirve: "Estimar la reducción de concentraciones necesaria para que un tramo cambie de categoría o cumpla su objetivo.",
    uso: "Se eligen la corriente y el periodo, y se fijan los porcentajes de reducción. El ICA7 se calcula de nuevo.",
    datos: "Muestras de agua de la CDMB con las siete variables del ICA7",
    tablas: TABLAS.MDC,
  },
  "Procesamiento de datos": {
    sirve: "Sustentar el origen de los resultados, el volumen de datos y los controles de calidad aplicados.",
    uso: "Las etapas van en orden. Cada técnica indica en qué pantalla se aplica.",
    datos: "Registros cargados en el SIC y puntos de incendio de la NASA",
    tablas: TODAS,
  },
  "Fuentes y métodos": {
    sirve: "Sustentar un cálculo ante una revisión técnica: datos de entrada, método y margen de error.",
    uso: "Cada análisis tiene su ficha con fuentes, fórmulas, margen de error y limitaciones.",
    datos: "CDMB, NASA, IDEAM y Copernicus, según el análisis",
  },
  "Niveles máximos permisibles del aire": {
    sirve: "Informar el cumplimiento anual de cada estación y la brecha frente a los límites que rigen desde 2030.",
    uso: "Se elige el año. Cada estación se lee por separado, contaminante por contaminante.",
    datos: `${DE_RED.AIRE} y Resolución 2254 de 2017`,
    tablas: TABLAS.AIRE,
  },
  "Episodios de contaminación del aire": {
    sirve: "Identificar las fechas y estaciones con niveles de prevención, alerta o emergencia, y cuánto duraron.",
    uso: "Se eligen el periodo, el contaminante y las estaciones. La fecha de cada episodio abre sus datos.",
    datos: `${DE_RED.AIRE}, hora por hora, y Resolución 2254 de 2017`,
    tablas: TABLAS.AIRE,
  },
  "Objetivos de calidad del recurso hídrico": {
    sirve: "Establecer el cumplimiento de cada corriente, el parámetro crítico y el tramo donde desmejora la calidad.",
    uso: "Se eligen la corriente, el parámetro y el periodo. Los puntos van de aguas arriba a aguas abajo.",
    datos: `${DE_RED.MDC}, y acuerdos y resoluciones de objetivos de calidad`,
    tablas: TABLAS.MDC,
  },
  "Marco normativo": {
    sirve: "Citar la norma exacta en un concepto, un informe o una respuesta.",
    uso: "Las normas van por tema: aire, agua y objetivos de calidad. Cada fila lleva al texto oficial o a la vista donde se aplica.",
    datos: "Normas nacionales y actos administrativos de la CDMB",
  },
  "Lluvia por satélite": {
    sirve: "Determinar el déficit o el exceso de lluvia de un mes frente a la normal, también en municipios con pocas estaciones.",
    uso: "Se elige el mes y, de forma opcional, el municipio.",
    datos: "NASA (satélite) e IDEAM (estaciones y normales)",
  },
  "Temperatura del aire": {
    sirve: "Determinar la anomalía de temperatura del mes, como contexto de incendios, lluvia y calidad del aire.",
    uso: "Se elige el mes y, de forma opcional, el municipio.",
    datos: "NASA (modelo) e IDEAM (estaciones)",
  },
  Viento: {
    sirve: "Determinar la dirección predominante del viento en cada estación y orientar la búsqueda de fuentes de emisión.",
    uso: "Se elige el mes. En cada rosa, el gajo más largo apunta hacia donde vino el viento la mayor parte del tiempo.",
    datos: "Estaciones automáticas de la jurisdicción y modelo de la NASA",
  },
  "Polvo y aerosoles": {
    sirve: "Valorar si un aumento de material particulado pudo coincidir con polvo que llegó de otras regiones.",
    uso: "Se elige el mes. Los días de más polvo se contrastan con los de mayor material particulado.",
    datos: "Copernicus (modelo CAMS) y NASA (satélite)",
  },
  "Ficha ambiental": {
    muestra: "Estado del aire, el agua, la carga contaminante, la lluvia, los incendios y las áreas de conservación, en una sola ficha.",
    sirve: "Soportar informes de gestión, mesas de trabajo con las alcaldías y visitas técnicas.",
    uso: "Se eligen el periodo y el municipio. «Ficha (PDF)» la deja lista para imprimir.",
    datos: "Red de monitoreo de la CDMB, NASA e IDEAM",
    tablas: `Aire: ${TABLAS.AIRE}. Agua: ${TABLAS.MDC}`,
  },
  Informes: {
    sirve: "Generar el informe técnico de aire o de agua con sus cuadros, cálculos y normas.",
    uso: "Se eligen el tipo de informe, el periodo y las estaciones. Se revisa en pantalla y se descarga en Word.",
    datos: "Mediciones de aire y muestras de agua de la CDMB",
    tablas: `Aire: ${TABLAS.AIRE}. Agua: ${TABLAS.MDC}`,
  },
  "Reporte semanal": {
    sirve: "Divulgar cada semana el estado de la calidad del aire en una lámina.",
    uso: "Se eligen la semana y el contaminante. Se descarga como imagen o en PDF.",
    datos: DE_RED.AIRE,
    tablas: TABLAS.AIRE,
  },
  "Mis informes": {
    sirve: "Conservar los informes que usa con frecuencia y abrirlos otra vez sin volver a armarlos.",
    uso: "«Nuevo informe» abre el constructor. Los guardados se abren por su nombre.",
    datos: TRES,
  },
  "Constructor de informes": {
    sirve: "Armar un informe a la medida cuando los informes fijos no traen el cruce que necesita.",
    uso: "Se elige el periodo, se agregan gráficas, texto o imágenes y se guarda el informe.",
    datos: TRES,
    tablas: TODAS,
  },
  "Detalle de la gráfica": {
    sirve: "Revisar a fondo una gráfica y los datos con los que se hizo.",
    uso: "Los filtros cambian la gráfica y su tabla. Varias gráficas se reúnen en el Constructor de informes.",
    datos: TRES,
    tablas: TODAS,
  },
  "Estado de la red": {
    sirve: "Programar la revisión de las estaciones que dejaron de reportar o tienen baja captura de datos válidos.",
    uso: "Se eligen el periodo, el parámetro y las estaciones. La lista de detenidas dice desde cuándo falta cada medición.",
    datos: DE_RED.AIRE,
    tablas: TABLAS.AIRE,
  },
  Sincronización: {
    sirve: "Verificar que los datos estén al día y conocer qué registros se rechazaron y por qué.",
    uso: "La primera cifra es la fecha de la última actualización. «Sincronizar ahora» pide una copia adicional a la diaria.",
    datos: "Base institucional de la CDMB",
    tablas: TODAS,
  },
  Ayuda: {
    sirve: "Consultar el uso de una vista y la definición de un índice, un límite o una fórmula.",
    uso: "Se elige el tema en el índice. El chat de ayuda usa estas mismas guías.",
    datos: "Normas y métodos aplicados en el módulo",
  },
};

/** Cada vista de Panorama. */
export const DESCRIPCION_VISTA: Record<ClaveVista, Descripcion & { muestra: string }> = {
  relieve: {
    muestra: "Estado ambiental de los 13 municipios: aire, agua, carga contaminante, lluvia, incendios y áreas de conservación, sobre el relieve.",
    sirve: "Presentar el diagnóstico general de la jurisdicción e identificar el tema o el municipio por revisar.",
    uso: "El municipio se elige en el mapa o en la lista. Las demás vistas del mapa muestran un solo tema.",
    datos: "Estaciones de aire y muestras de agua de la CDMB, satélites de la NASA y normales del IDEAM",
    tablas: `Aire: ${TABLAS.AIRE}. Agua: ${TABLAS.MDC}`,
  },
  zonas: {
    muestra: "Agrupación de los puntos que incumplen sus objetivos de calidad, por cercanía (3 km o menos), con prioridad alta, media o baja. La prioridad se asigna por el exceso de carga de DBO5 y el porcentaje de cumplimiento.",
    sirve: "Programar las visitas de control y seguimiento por orden de criticidad y agrupar los puntos de una misma salida.",
    uso: "Al tocar un número salen el motivo, las veredas y, con permiso, los trámites con resolución que hay cerca.",
    datos: "Muestras de agua de la CDMB, objetivos de calidad, veredas y trámites con resolución",
    tablas: TABLAS.MDC,
  },
  agua: {
    muestra: "Porcentaje de resultados que cumple el objetivo de calidad que la CDMB fijó para cada tramo de río o quebrada.",
    sirve: "Identificar los municipios y puntos con menor cumplimiento, y el parámetro más alejado de su objetivo.",
    uso: "Al tocar un municipio, debajo del mapa salen sus puntos, primero el de menor cumplimiento.",
    datos: "Muestras de agua de la CDMB, y acuerdos y resoluciones de objetivos de calidad",
    tablas: TABLAS.MDC,
  },
  avance: {
    muestra: "Variación del cumplimiento de los objetivos de calidad entre dos años, por corriente y por punto. Se comparan los mismos puntos y los mismos parámetros en las dos fechas, y la diferencia se expresa en puntos porcentuales.",
    sirve: "Verificar el resultado de la gestión: qué corrientes mejoraron, cuáles desmejoraron y qué parámetro explica el cambio.",
    uso: "El periodo de arriba es la fecha reciente; sin periodo es el último año con muestras. En «Comparar con» se elige el año anterior. Al tocar un punto sale el detalle por parámetro.",
    datos: "Muestras de agua de la CDMB, y acuerdos y resoluciones de objetivos de calidad",
    tablas: TABLAS.MDC,
  },
  carga: {
    muestra: "Carga contaminante: masa de una sustancia que transporta la corriente por unidad de tiempo, en kg/día. Es el producto del caudal (L/s) por la concentración (mg/L) y por 0,0864, según el Decreto 1553 de 2024. La carga que admite el punto se calcula igual, con la concentración máxima del objetivo de calidad. El exceso es la diferencia entre las dos.",
    sirve: "Priorizar las corrientes por intervenir, cuantificar la reducción requerida en kg/día y programar las visitas de control a vertimientos.",
    uso: "Al tocar una columna se abre el cálculo del punto. Debajo del mapa están el resumen para decidir y los pasos: exceso, tramo donde aumenta, trámites cercanos y escenario de reducción. Cada cifra corresponde al día de la muestra.",
    datos: "Caudal aforado y concentración de laboratorio de la misma muestra. El límite sale de los acuerdos y resoluciones de objetivos de calidad. La carga es un valor calculado, no medido",
    tablas: "mdc_datoscampo (caudal), mdc_resultmue (concentración), mdc_muestras (punto y fecha) y mdc_puntos (ubicación)",
  },
  caudal: {
    muestra: "Caudal: volumen de agua que pasa por el punto en un segundo, en L/s. Se compara el último aforo con el caudal habitual del mismo punto, que es la mediana de los aforos anteriores. Con permiso, suma las concesiones de aguas con resolución que hay cerca.",
    sirve: "Identificar los puntos donde corría menos agua de la habitual y orientar la revisión de las captaciones de esa zona.",
    uso: "Los puntos en naranja tuvieron menos del 50 % de su caudal habitual. Al tocar un punto sale su aforo. No es un índice de uso del agua: el SIC no tiene el caudal otorgado de las concesiones.",
    datos: "Caudal aforado por la CDMB al tomar cada muestra, y concesiones de aguas con resolución en SINCA 1.0 y Trámites 2.0",
    tablas: "mdc_datoscampo (caudal), mdc_muestras (punto y fecha) y mdc_puntos (ubicación)",
  },
  lluvia: {
    muestra: "Anomalía de lluvia: precipitación del periodo como porcentaje de la normal climatológica 1991-2020 de los mismos meses. 100 % es lo normal.",
    sirve: "Identificar municipios con déficit de lluvia y contextualizar los caudales y las muestras de agua del periodo.",
    uso: "Se elige el periodo. El mapa y las barras comparan los municipios.",
    datos: "NASA (satélite) y normales 1991-2020 del IDEAM",
  },
  incendios: {
    muestra: "Conteo de puntos de incendio detectados por el sensor VIIRS dentro del límite de cada municipio.",
    sirve: "Focalizar la prevención y el control en los municipios con mayor concentración de incendios.",
    uso: "El municipio se elige en el mapa o en la lista. Las barras traen también el número por cada 10.000 hectáreas, para comparar municipios de distinto tamaño.",
    datos: "NASA FIRMS, satélite NOAA-20",
  },
  territorio: {
    muestra: "Porcentaje del municipio en páramo o en área protegida, por superposición de las capas oficiales con el límite municipal.",
    sirve: "Verificar la presencia de áreas de conservación en la evaluación de trámites y en la planeación de visitas.",
    uso: "Al tocar un municipio salen sus porcentajes de páramo y de área protegida.",
    datos: "Límites oficiales de páramos, áreas protegidas y municipios",
  },
};

/** Lo que explica cada paso de la carga contaminante. */
export const DESCRIPCION_PASO: Record<1 | 2 | 3 | 4, string> = {
  1: "Compara en cada punto la carga calculada con la carga que admite. La barra es la carga que lleva y la raya negra, la que admite. Si la barra pasa la raya hay exceso, y la diferencia en kg/día es la reducción requerida para cumplir el objetivo de calidad.",
  2: "Balance de carga entre puntos consecutivos, de aguas arriba a aguas abajo. El tramo con mayor aumento en kg/día es donde se debe verificar primero la existencia y el cumplimiento de los vertimientos.",
  3: "Cruce espacial de cada punto con los trámites que tienen resolución, en un radio de 1, 2 o 5 km en línea recta. Indica qué expedientes revisar antes de la visita. La cercanía no prueba que un trámite cause la carga.",
  4: "Calcula qué puntos entrarían en su objetivo de calidad si la carga de DBO5 bajara el porcentaje elegido. Apoya la definición de metas de reducción por corriente. Usa la última muestra con caudal; no reemplaza un modelo de calidad del agua.",
};

/** Sin sesión no salen los nombres de las tablas. */
export const describir = (d: Descripcion, interno: boolean, red?: Red): Descripcion => ({
  ...d,
  ...(red && { datos: DE_RED[red] }),
  tablas: interno && d.tablas ? (red ? TABLAS[red] : d.tablas) : undefined,
});
