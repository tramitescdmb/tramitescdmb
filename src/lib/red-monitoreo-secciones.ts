import type { Red } from "@/lib/red-monitoreo";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";

/**
 * Descripción con la que abre cada sección del módulo, para quien la presenta o la ve por primera vez. `muestra` solo va en las que
 * no la tienen junto al título. `tablas` son las de la base institucional y solo las ve el administrador.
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
  "Análisis de sismos": {
    sirve: "Caracterizar la actividad sísmica de la jurisdicción e identificar las estaciones con mayor movimiento del suelo.",
    uso: "Se eligen el periodo y el municipio. La lista y el mapa de cada sismo están en «Sismos».",
    datos: "Estaciones del Observatorio Sismológico (CDMB y UDES) y de la Red Sismológica Nacional del Servicio Geológico Colombiano; los datos de cada sismo son del USGS",
  },
  Sismos: {
    sirve: "Consultar el movimiento del suelo que registró la jurisdicción con cada sismo y verificar si las estaciones sísmicas transmiten señal.",
    uso: "Se eligen el periodo y el municipio. Al tocar la fecha de un sismo se muestra la medición de cada estación.",
    datos: "Estaciones del Observatorio Sismológico (CDMB y UDES) y de la Red Sismológica Nacional del Servicio Geológico Colombiano; los datos de cada sismo son del USGS",
  },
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
    sirve: "Establecer la tendencia de un parámetro a través de los años, sus meses de cambio y los datos atípicos por verificar.",
    uso: "Se eligen la red, el parámetro y la estación. «Análisis estadístico» da las cifras e «Inferencia técnica», sus explicaciones posibles.",
    datos: TRES,
    tablas: TODAS,
  },
  "Análisis estadístico": {
    sirve: "Establecer la tendencia de un parámetro a través de los años, sus meses de cambio y los datos atípicos por verificar.",
    uso: "Se eligen la red, el parámetro y la estación. En la lista se abre un resultado a la vez, con su gráfica y su conclusión.",
    datos: TRES,
    tablas: TODAS,
  },
  "Inferencia técnica": {
    sirve: "Conocer las explicaciones posibles de un valor alto y decidir qué verificar en campo.",
    uso: "«Resumen» reúne la conclusión de todas las inferencias. En la lista se abre cada una con las cifras que la respaldan. La explicación es posible, no una causa comprobada.",
    datos: TRES,
    tablas: TODAS,
  },
  "Hallazgos del mes": {
    sirve: "Preparar el informe mensual: identificar las estaciones y los puntos que requieren revisión prioritaria y los datos faltantes.",
    uso: "Se elige el mes. Cada red presenta su conclusión y la lista de resultados atípicos.",
    datos: TRES,
    tablas: TODAS,
  },
  "Incendios y calidad del aire": {
    sirve: "Identificar veredas y fechas con posibles incendios, y si coinciden con aumentos de material particulado.",
    uso: "Se eligen el periodo y el contaminante. El mapa muestra cada punto de calor con su vereda, fecha y hora. Un punto de calor es un posible incendio, no un incendio confirmado.",
    datos: "Puntos de calor de la NASA y material particulado de las estaciones de la CDMB",
    tablas: TABLAS.AIRE,
  },
  "Pronóstico del aire": {
    sirve: "Estimar si el aire podría superar el nivel máximo permisible en los próximos días.",
    uso: "Se eligen el contaminante y la estación. La conclusión va acompañada de su margen de error.",
    datos: "Mediciones de las estaciones de la CDMB y puntos de calor de la NASA",
    tablas: TABLAS.AIRE,
  },
  "Simulador del ICA7": {
    sirve: "Estimar la reducción de la contaminación necesaria para que un tramo cambie de categoría o cumpla su objetivo de calidad.",
    uso: "Se eligen la corriente y el periodo, y se fijan los porcentajes de reducción. El ICA7 se calcula de nuevo.",
    datos: "Muestras de agua de la CDMB con las siete variables del ICA7",
    tablas: TABLAS.MDC,
  },
  "Procesamiento de datos": {
    sirve: "Documentar el origen de los resultados, el número de datos y su proceso de verificación.",
    uso: "Las etapas van en orden. Cada técnica indica en qué pantalla se aplica.",
    datos: "Registros cargados en el SIC y puntos de calor de la NASA",
    tablas: TODAS,
  },
  "Fuentes y métodos": {
    sirve: "Sustentar un cálculo ante una revisión técnica: datos de entrada, método y margen de error.",
    uso: "Cada análisis tiene su ficha con fuentes, fórmulas, margen de error y limitaciones.",
    datos: "CDMB, NASA, IDEAM y Copernicus, según el análisis",
  },
  "Niveles máximos permisibles del aire": {
    sirve: "Informar si cada estación cumplió en el año y si ya cumpliría los límites más estrictos que serán obligatorios a partir de 2030.",
    uso: "Se elige el año. Cada estación se lee por separado, contaminante por contaminante.",
    datos: `${DE_RED.AIRE} y Resolución 2254 de 2017`,
    tablas: TABLAS.AIRE,
  },
  "Episodios de contaminación del aire": {
    sirve: "Identificar las fechas y estaciones con niveles de prevención, alerta o emergencia, y su duración.",
    uso: "Se eligen el periodo, el contaminante y las estaciones. La fecha de cada episodio abre sus datos.",
    datos: `${DE_RED.AIRE}, hora por hora, y Resolución 2254 de 2017`,
    tablas: TABLAS.AIRE,
  },
  "Objetivos de calidad del recurso hídrico": {
    sirve: "Establecer el cumplimiento de cada corriente, el parámetro crítico y el tramo donde se deteriora la calidad del agua.",
    uso: "Se eligen la corriente, el parámetro y el periodo. Los puntos se ordenan de aguas arriba a aguas abajo.",
    datos: `${DE_RED.MDC}, y acuerdos y resoluciones de objetivos de calidad`,
    tablas: TABLAS.MDC,
  },
  "Marco normativo": {
    sirve: "Citar la norma exacta en un concepto, un informe o una respuesta.",
    uso: "Las normas se organizan por tema: aire, agua y objetivos de calidad. Cada fila enlaza el texto oficial o a la vista donde se aplica.",
    datos: "Normas nacionales y actos administrativos de la CDMB",
  },
  "Lluvia por satélite": {
    sirve: "Establecer si la precipitación de un mes fue superior o inferior a la normal, incluso en municipios con pocas estaciones.",
    uso: "Se elige el mes y, de forma opcional, el municipio.",
    datos: "NASA (satélite) e IDEAM (estaciones y normales)",
  },
  "Temperatura del aire": {
    sirve: "Establecer si la temperatura del mes fue superior o inferior a la normal, como apoyo para interpretar los incendios, la lluvia y la calidad del aire.",
    uso: "Se elige el mes y, de forma opcional, el municipio.",
    datos: "NASA (modelo) e IDEAM (estaciones)",
  },
  Viento: {
    sirve: "Establecer la dirección de procedencia del viento en cada estación y orientar la identificación de fuentes de emisión.",
    uso: "Se elige el mes. En cada rosa, el sector más largo señala la dirección de procedencia más frecuente.",
    datos: "Estaciones automáticas de la jurisdicción y modelo de la NASA",
  },
  "Polvo y aerosoles": {
    sirve: "Valorar si un aumento de material particulado pudo coincidir con polvo procedente de otras regiones.",
    uso: "Se elige el mes. Los días de más polvo se contrastan con los de mayor material particulado.",
    datos: "Copernicus (modelo CAMS) y NASA (satélite)",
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
    uso: "«Nuevo informe» ofrece plantillas ya armadas. Los guardados se abren por su nombre, con los datos al día.",
    datos: TRES,
  },
  "Constructor de informes": {
    sirve: "Elaborar un informe a la medida cuando los informes fijos no incluyen el cruce requerido.",
    uso: "Se elige una plantilla y las fechas, se cambia lo necesario y se guarda.",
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
    sirve: "Programar la revisión de las estaciones que dejaron de reportar o cuyo número de datos válidos es insuficiente.",
    uso: "Se eligen el periodo, el parámetro y las estaciones. La lista de detenidas indica la fecha del último dato de cada medición, y la de series repetidas, las estaciones con los mismos valores en las mismas fechas.",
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

/** Cada tema de la Ficha ambiental. */
export const DESCRIPCION_VISTA: Record<ClaveVista, Descripcion & { muestra: string }> = {
  relieve: {
    muestra: "Condición del aire, el agua, la lluvia, los puntos de calor, los sismos y las áreas de conservación en los 13 municipios.",
    sirve: "Consultar los indicadores ambientales de un municipio: categoría de la calidad del aire, cumplimiento de los objetivos de calidad del agua, lluvia frente a lo normal, puntos de calor detectados por satélite y superficie de páramo.",
    uso: "Al tocar un municipio, una estación o un punto se abre su ficha con las cifras. Debajo del mapa, «Situación por tema» presenta los temas por fuera de la norma o de lo habitual, con el valor más desfavorable, su fecha y el seguimiento que corresponde. «Relieve 3D» muestra las montañas. «Ficha (PDF)» descarga la ficha del municipio elegido. Los demás botones muestran un solo tema.",
    datos: "Estaciones de aire y muestras de agua de la CDMB, satélites de la NASA y normales del IDEAM",
    tablas: `Aire: ${TABLAS.AIRE}. Agua: ${TABLAS.MDC}`,
  },
  zonas: {
    muestra: "Puntos donde el agua no cumple su objetivo de calidad, agrupados en zonas de 3 km de radio para visitarlos en una misma salida de campo. Cada zona tiene prioridad alta, media o baja, según el grado de incumplimiento.",
    sirve: "Programar las visitas de control en orden de prioridad: la zona 1 es la más urgente. Cada zona indica los parámetros que incumplen, la vereda y los expedientes por revisar antes de la visita.",
    uso: "Al tocar un número se muestran el motivo de la visita, las veredas y los trámites ambientales con resolución de fondo cercanos. Los trámites solo los ven los funcionarios autorizados a consultar expedientes.",
    datos: "Muestras de agua de la CDMB, objetivos de calidad, veredas y trámites ambientales con resolución de fondo",
    tablas: TABLAS.MDC,
  },
  agua: {
    muestra: "Porcentaje de resultados de laboratorio y de campo que cumplen el objetivo de calidad fijado por la CDMB para cada tramo de río o quebrada.",
    sirve: "Identificar el municipio, la corriente y el parámetro en los que se presenta el incumplimiento, como soporte de un concepto técnico.",
    uso: "Al tocar un punto se muestran el porcentaje de resultados que cumplen y el parámetro más alejado de su objetivo. Al tocar un municipio, sus puntos aparecen debajo del mapa, de menor a mayor cumplimiento.",
    datos: "Muestras de agua de la CDMB, y acuerdos y resoluciones de objetivos de calidad",
    tablas: TABLAS.MDC,
  },
  avance: {
    muestra: "Cambio en el cumplimiento de los objetivos de calidad de cada río o quebrada entre dos años, con los mismos puntos y los mismos parámetros en las dos fechas. La diferencia se expresa en puntos porcentuales.",
    sirve: "Evaluar con cifras si una corriente mejoró después de una intervención, como una planta de tratamiento o el control de los vertimientos. El cambio por sí solo no demuestra su causa.",
    uso: "Arriba se elige la fecha reciente; si no se elige, se usa el último año con muestras. En «Comparar con» se elige el año anterior. Al tocar un punto se muestra el cambio de cada parámetro.",
    datos: "Muestras de agua de la CDMB, y acuerdos y resoluciones de objetivos de calidad",
    tablas: TABLAS.MDC,
  },
  carga: {
    muestra: "Kilogramos por día de un contaminante que transporta la corriente en cada punto, frente a su carga máxima, que es la que puede transportar sin incumplir el objetivo de calidad. La diferencia por encima de ese valor es el exceso de carga. Se calcula como caudal × concentración × 0,0864, según el Decreto 1553 de 2024.",
    sirve: "Identificar los puntos con exceso de carga, cuantificarlo en kilogramos por día y priorizar los vertimientos por verificar.",
    uso: "Al tocar un círculo se abre el cálculo de ese punto. Debajo del mapa están el resumen de la carga, el exceso, el tramo donde aumenta, los trámites cercanos y el escenario de reducción. Cada cifra corresponde a la fecha de la muestra.",
    datos: "Caudal medido en campo y concentración determinada por el laboratorio en la misma muestra. El límite corresponde a los acuerdos y resoluciones de objetivos de calidad. La carga no se mide: se calcula con esos datos",
    tablas: "mdc_datoscampo (caudal), mdc_resultmue (concentración), mdc_muestras (punto y fecha) y mdc_puntos (ubicación)",
  },
  caudal: {
    muestra: "Caudal de cada punto en su último aforo, frente al caudal habitual del mismo punto. También se cuentan las concesiones de aguas cercanas, que son los permisos ambientales otorgados por la CDMB para tomar agua.",
    sirve: "Identificar, antes de evaluar una concesión o en temporada seca, las corrientes con caudal inferior al habitual y las captaciones por revisar. No reemplaza el estudio de cada trámite.",
    uso: "En naranja se muestran los puntos con menos de la mitad de su caudal habitual. Al tocar uno se abren su aforo y las concesiones cercanas, que solo ven los funcionarios autorizados a consultar expedientes. El SIC no dispone del caudal otorgado en cada concesión; por esta razón, el conteo no representa el agua captada.",
    datos: "Caudal que la CDMB mide al tomar cada muestra, y concesiones de aguas de los trámites ambientales con resolución de fondo",
    tablas: "mdc_datoscampo (caudal), mdc_muestras (punto y fecha) y mdc_puntos (ubicación)",
  },
  lluvia: {
    muestra: "Precipitación de cada municipio como porcentaje de lo normal en los mismos meses: 100 % corresponde a lo normal, un valor menor indica déficit y uno mayor, exceso.",
    sirve: "Identificar los municipios con déficit de lluvia, donde puede disminuir la oferta de agua y aumentar la probabilidad de incendios, e interpretar los caudales bajos de esas fechas.",
    uso: "Se elige el periodo. El mapa y las barras comparan los municipios.",
    datos: "NASA (satélite) y normales 1991-2020 del IDEAM",
  },
  incendios: {
    muestra: "Puntos de calor detectados por satélite dentro de cada municipio. Un punto de calor es un posible incendio, no un incendio confirmado.",
    sirve: "Priorizar los municipios para las campañas de prevención y los recorridos de control, antes de la temporada seca.",
    uso: "El municipio se elige en el mapa o en la lista. Las barras incluyen el número de puntos por cada 10.000 hectáreas, para comparar municipios de distinto tamaño.",
    datos: "NASA FIRMS, satélite NOAA-20",
  },
  territorio: {
    muestra: "Superficie de cada municipio en páramo o en área protegida, según los límites oficiales.",
    sirve: "Verificar, antes de evaluar un trámite o visitar un predio, si el sector está en páramo o en área protegida, donde hay actividades restringidas.",
    uso: "Al tocar un páramo o un área protegida se muestran su nombre y las hectáreas que tiene ese municipio.",
    datos: "Límites oficiales de páramos, áreas protegidas y municipios",
  },
};

/** Lo que explica cada paso de la carga contaminante. */
export const DESCRIPCION_PASO: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Compara la carga de cada punto con su carga máxima, que es la que podría transportar sin incumplir el objetivo de calidad. La barra representa la carga medida y la línea negra, la carga máxima. Si la barra supera la línea hay exceso, que corresponde a la muestra y a su caudal, no a una meta de reducción.",
  2: "Compara cada punto con el siguiente en el sentido de la corriente. Un aumento de la carga indica el ingreso de contaminación en ese tramo; por esta razón, el tramo con mayor aumento es el primero donde se verifican los vertimientos.",
  3: "Presenta los trámites ambientales con resolución de fondo a 1, 2 o 5 km del punto, en línea recta, como guía de los expedientes por revisar antes de la visita. La cercanía de un trámite no demuestra que cause la contaminación.",
  4: "Estima cuántos puntos quedarían dentro de su carga máxima, es decir, la que pueden transportar sin incumplir el objetivo de calidad, según el porcentaje de reducción que se elija. Apoya la definición de metas de reducción por corriente.",
  5: "Presenta el cálculo de un punto con sus datos: caudal medido, concentración determinada por el laboratorio y carga resultante en kilogramos por día. Al tocar otro punto en el mapa, el cálculo se actualiza.",
};

/** Lo que quiere decir cada término técnico. Sale al pie de la descripción que lo usa, en este orden. */
const TERMINOS: [nombre: string, donde: RegExp, significado: string][] = [
  ["Aforo", /aforo/i, "medición del caudal de una corriente en un momento determinado."],
  ["Caudal", /caudal/i, "volumen de agua que pasa por un punto en un segundo. Se expresa en litros por segundo (L/s)."],
  ["Caudal habitual", /caudal habitual/i, "valor central (mediana) de los aforos anteriores del mismo punto: la mitad de ellos fue menor y la otra mitad, mayor."],
  ["Concesión de aguas", /concesi[oó]n/i, "permiso ambiental para tomar agua de un río, una quebrada o un pozo."],
  ["Captación", /captaci/i, "sitio y obra con los que se toma el agua."],
  ["Carga contaminante", /\bcarga\b/i, "kilogramos de un contaminante que transporta la corriente en un día (kg/día)."],
  ["Carga máxima", /carga m[aá]xima|exceso de carga/i, "la que puede transportar la corriente en un punto, con el caudal de la muestra, sin incumplir su objetivo de calidad. La diferencia por encima de ese valor es el exceso."],
  ["Concentración", /concentraci[oó]n/i, "cantidad de contaminante en cada litro de agua (mg/L)."],
  ["DBO5", /DBO5|\bcarga\b/i, "demanda bioquímica de oxígeno. Mide la materia orgánica del agua, como la de las aguas residuales; un valor mayor implica menos oxígeno disponible para la vida acuática."],
  ["Vertimiento", /vertimiento/i, "descarga de aguas usadas a un río, una quebrada, el alcantarillado o el suelo."],
  ["Objetivo de calidad", /objetivos? de calidad/i, "valor que debe cumplir el agua de cada tramo, según su uso. Lo fija la CDMB."],
  ["Parámetro", /par[aá]metro/i, "variable que se mide, como el oxígeno disuelto en el agua o las partículas en el aire."],
  ["Índice de calidad", /categoría del índice/i, "valor que resume las mediciones en una categoría, como Buena, Aceptable o Mala."],
  ["Punto porcentual", /puntos? porcentual/i, "diferencia entre dos porcentajes: de 60 % a 73 % hay 13 puntos porcentuales."],
  ["Corriente", /\bcorrientes?\b/i, "río o quebrada."],
  ["Resolución de fondo", /resoluci[oó]n de fondo|tr[aá]mites cercanos/i, "acto administrativo con el que la CDMB decide un trámite ambiental, como otorgar una concesión. No se incluyen los negados, desistidos ni rechazados."],
  ["ICA7", /ICA7/, "índice de calidad del agua calculado con siete variables, de 0 (muy mala) a 1 (buena)."],
  ["Material particulado", /material particulado/i, "partículas finas de polvo y humo suspendidas en el aire, que se pueden respirar."],
  ["Nivel máximo permisible", /niveles? m[aá]ximos? permisibles?/i, "concentración de un contaminante en el aire que la norma no permite superar."],
  ["Lo normal", /lo normal|\bnormales\b/i, "promedio de los mismos meses entre 1991 y 2020, calculado por el IDEAM."],
  ["Área protegida", /[aá]reas? protegida/i, "zona declarada oficialmente para la conservación de la naturaleza."],
];
export const terminosDe = (d: Descripcion) => {
  const texto = [d.muestra, d.sirve, d.uso, d.datos].join(" ");
  return TERMINOS.filter(([, donde]) => donde.test(texto)).map(([nombre, , significado]) => ({ nombre, significado }));
};

/** Sin sesión no salen los nombres de las tablas. */
export const describir = (d: Descripcion, interno: boolean, red?: Red): Descripcion => ({
  ...d,
  ...(red && { datos: DE_RED[red] }),
  tablas: interno && d.tablas ? (red ? TABLAS[red] : d.tablas) : undefined,
});
