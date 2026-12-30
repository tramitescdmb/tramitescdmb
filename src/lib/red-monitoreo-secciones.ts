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
    sirve: "Conocer cómo es la actividad sísmica de la jurisdicción y en qué estaciones se mueve más el suelo.",
    uso: "Se eligen el periodo y el municipio. La lista y el mapa de cada sismo están en «Sismos».",
    datos: "Estaciones del Observatorio Sismológico (CDMB y UDES) y de la Red Sismológica Nacional del Servicio Geológico Colombiano; los datos de cada sismo son del USGS",
  },
  Sismos: {
    sirve: "Saber cuánto se movió el suelo en la jurisdicción con cada sismo y si las estaciones sísmicas están enviando señal.",
    uso: "Se eligen el periodo y el municipio. Al tocar la fecha de un sismo se ve lo que midió cada estación.",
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
    sirve: "Saber si un parámetro sube o baja con los años, en qué meses cambia y qué datos fuera de lo usual hay que verificar.",
    uso: "Se eligen la red, el parámetro y la estación. «Análisis estadístico» da las cifras e «Inferencia técnica», sus explicaciones posibles.",
    datos: TRES,
    tablas: TODAS,
  },
  "Análisis estadístico": {
    sirve: "Saber si un parámetro sube o baja con los años, en qué meses cambia y qué datos fuera de lo usual hay que verificar.",
    uso: "Se eligen la red, el parámetro y la estación. En la lista se abre un resultado a la vez, con su gráfica y su conclusión.",
    datos: TRES,
    tablas: TODAS,
  },
  "Inferencia técnica": {
    sirve: "Conocer las explicaciones posibles de un valor alto y decidir qué verificar en campo.",
    uso: "«Resumen» trae la conclusión de todas las inferencias. En la lista se abre cada una con las cifras que la respaldan. La explicación es posible, no una causa comprobada.",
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
    sirve: "Estimar cuánto debe bajar la contaminación para que un tramo cambie de categoría o cumpla su objetivo de calidad.",
    uso: "Se eligen la corriente y el periodo, y se fijan los porcentajes de reducción. El ICA7 se calcula de nuevo.",
    datos: "Muestras de agua de la CDMB con las siete variables del ICA7",
    tablas: TABLAS.MDC,
  },
  "Procesamiento de datos": {
    sirve: "Explicar de dónde salen los resultados, cuántos datos hay y cómo se revisan antes de usarlos.",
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
    sirve: "Identificar las fechas y estaciones con niveles de prevención, alerta o emergencia, y cuánto duraron.",
    uso: "Se eligen el periodo, el contaminante y las estaciones. La fecha de cada episodio abre sus datos.",
    datos: `${DE_RED.AIRE}, hora por hora, y Resolución 2254 de 2017`,
    tablas: TABLAS.AIRE,
  },
  "Objetivos de calidad del recurso hídrico": {
    sirve: "Saber si cada corriente cumple, qué parámetro está peor y en qué tramo desmejora el agua.",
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
    sirve: "Saber si en un mes llovió más o menos de lo normal, también en municipios con pocas estaciones.",
    uso: "Se elige el mes y, de forma opcional, el municipio.",
    datos: "NASA (satélite) e IDEAM (estaciones y normales)",
  },
  "Temperatura del aire": {
    sirve: "Saber si el mes fue más cálido o más frío de lo normal, para entender los incendios, la lluvia y la calidad del aire.",
    uso: "Se elige el mes y, de forma opcional, el municipio.",
    datos: "NASA (modelo) e IDEAM (estaciones)",
  },
  Viento: {
    sirve: "Saber de dónde viene el viento en cada estación y saber hacia dónde buscar las fuentes que contaminan el aire.",
    uso: "Se elige el mes. En cada rosa, el gajo más largo apunta hacia donde vino el viento la mayor parte del tiempo.",
    datos: "Estaciones automáticas de la jurisdicción y modelo de la NASA",
  },
  "Polvo y aerosoles": {
    sirve: "Valorar si un aumento de material particulado pudo coincidir con polvo que llegó de otras regiones.",
    uso: "Se elige el mes. Los días de más polvo se contrastan con los de mayor material particulado.",
    datos: "Copernicus (modelo CAMS) y NASA (satélite)",
  },
  "Ficha ambiental": {
    muestra: "Estado del aire, el agua, la carga contaminante, la lluvia, los puntos de calor, los sismos y las áreas de conservación, en una sola ficha.",
    sirve: "Consultar todos los temas ambientales de un municipio en un solo lugar.",
    uso: "Se eligen el periodo y el municipio. «Ficha (PDF)» la descarga.",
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
    uso: "«Nuevo informe» ofrece plantillas ya armadas. Los guardados se abren por su nombre, con los datos al día.",
    datos: TRES,
  },
  "Constructor de informes": {
    sirve: "Armar un informe a la medida cuando los informes fijos no traen el cruce que necesita.",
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
    sirve: "Programar la revisión de las estaciones que dejaron de reportar o que entregan pocos datos válidos.",
    uso: "Se eligen el periodo, el parámetro y las estaciones. La lista de detenidas dice desde cuándo falta cada medición, y la de series repetidas, qué estaciones tienen los mismos valores en las mismas fechas.",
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
    muestra: "Cómo están el aire, el agua, la lluvia, los puntos de calor, los sismos y las áreas de conservación en los 13 municipios.",
    sirve: "Consultar las cifras de un municipio: en qué categoría está el aire, si el agua cumple, cuánto llovió, cuántos puntos de calor detectó el satélite y cuánto páramo tiene.",
    uso: "Al tocar un municipio, una estación o un punto se abre su ficha con las cifras. Debajo del mapa, «Situación por tema» dice qué está por fuera de la norma o de lo habitual, dónde está el valor más desfavorable y qué seguimiento corresponde. «Relieve 3D» muestra las montañas. Las demás vistas muestran un solo tema.",
    datos: "Estaciones de aire y muestras de agua de la CDMB, satélites de la NASA y normales del IDEAM",
    tablas: `Aire: ${TABLAS.AIRE}. Agua: ${TABLAS.MDC}`,
  },
  zonas: {
    muestra: "Los lugares donde el agua no cumple su objetivo de calidad, reunidos en zonas de 3 km para visitarlos en una misma salida. Cada zona tiene prioridad alta, media o baja, según qué tanto incumple.",
    sirve: "Programar las visitas de control. La zona 1 es la más urgente. Al abrir una zona sale qué incumple el agua, en qué vereda está y qué expedientes revisar antes de salir a campo.",
    uso: "Al tocar un número salen el motivo de la visita, las veredas y los trámites ambientales con resolución de fondo que hay cerca. Los trámites solo los ven los funcionarios autorizados a consultar expedientes.",
    datos: "Muestras de agua de la CDMB, objetivos de calidad, veredas y trámites ambientales con resolución de fondo",
    tablas: TABLAS.MDC,
  },
  agua: {
    muestra: "De cada 100 resultados de laboratorio y de campo, cuántos cumplen el objetivo de calidad que la CDMB fijó para ese tramo de río o quebrada.",
    sirve: "Saber en qué municipio, río o quebrada el agua incumple y por cuál parámetro. Sirve de soporte para un concepto técnico.",
    uso: "Al tocar un punto se ve el porcentaje de resultados que cumplen y el parámetro más alejado de su objetivo. Al tocar un municipio, sus puntos aparecen debajo del mapa, empezando por el de menor cumplimiento.",
    datos: "Muestras de agua de la CDMB, y acuerdos y resoluciones de objetivos de calidad",
    tablas: TABLAS.MDC,
  },
  avance: {
    muestra: "Si el agua de cada río o quebrada mejoró o desmejoró entre dos años. Compara los mismos puntos y los mismos parámetros en las dos fechas. La diferencia se da en puntos porcentuales.",
    sirve: "Mostrar con cifras si un río mejoró después de una intervención, como una planta de tratamiento o el control de los vertimientos. El cambio por sí solo no dice cuál fue la causa.",
    uso: "Arriba se elige la fecha reciente; si no se elige, se usa el último año con muestras. En «Comparar con» se elige el año anterior. Al tocar un punto sale el cambio de cada parámetro.",
    datos: "Muestras de agua de la CDMB, y acuerdos y resoluciones de objetivos de calidad",
    tablas: TABLAS.MDC,
  },
  carga: {
    muestra: "Cuántos kilogramos de contaminación lleva el río en un día por cada punto, y cuál es su carga máxima, la que puede llevar sin incumplir el objetivo de calidad. Si la supera, la diferencia es el exceso de carga. Se calcula así: caudal × concentración × 0,0864, según el Decreto 1553 de 2024.",
    sirve: "Saber en qué puntos hay exceso de carga, de cuántos kilogramos por día fue en la muestra y qué vertimientos visitar primero.",
    uso: "Al tocar un círculo se abre la cuenta de ese punto. Debajo del mapa hay una lista con el resumen de la carga, el exceso, el tramo donde aumenta, los trámites cercanos y el escenario de reducción. Cada cifra corresponde al día de la muestra.",
    datos: "El caudal medido en campo y la concentración que dio el laboratorio en la misma muestra. El límite sale de los acuerdos y resoluciones de objetivos de calidad. La carga no se mide: se calcula con esos datos",
    tablas: "mdc_datoscampo (caudal), mdc_resultmue (concentración), mdc_muestras (punto y fecha) y mdc_puntos (ubicación)",
  },
  caudal: {
    muestra: "Cuánta agua pasaba por cada punto la última vez que se hizo un aforo, y si era más o menos que la habitual en ese mismo punto. También cuenta las concesiones de aguas cercanas, que son los permisos ambientales que la CDMB ya otorgó para tomar agua.",
    sirve: "Ver, antes de evaluar una concesión o en temporada seca, en qué ríos corría menos agua de la habitual y cuántas concesiones hay cerca, para decidir qué captaciones revisar. No reemplaza el estudio de cada trámite.",
    uso: "En naranja están los puntos con menos de la mitad de su caudal habitual. Al tocar uno salen su medición y las concesiones cercanas. Las concesiones solo las ven los funcionarios autorizados a consultar expedientes. No dice cuánta agua se toma: el SIC no tiene la cantidad autorizada en cada concesión.",
    datos: "El caudal que la CDMB mide al tomar cada muestra, y las concesiones de aguas de los trámites ambientales con resolución de fondo",
    tablas: "mdc_datoscampo (caudal), mdc_muestras (punto y fecha) y mdc_puntos (ubicación)",
  },
  lluvia: {
    muestra: "Cuánto llovió en cada municipio frente a lo normal de esos mismos meses. 100 % es lo normal, menos de 100 % es menos lluvia y más de 100 % es más lluvia.",
    sirve: "Identificar los municipios donde llovió mucho menos de lo normal, porque allí puede escasear el agua y aumentar los incendios, y explicar por qué un río llevaba poca agua en esas fechas.",
    uso: "Se elige el periodo. El mapa y las barras comparan los municipios.",
    datos: "NASA (satélite) y normales 1991-2020 del IDEAM",
  },
  incendios: {
    muestra: "Cuántos puntos de calor detectó el satélite dentro de cada municipio. Un punto de calor es un posible incendio, no un incendio confirmado.",
    sirve: "Escoger en qué municipios hacer primero las campañas de prevención y los recorridos de control, antes de la temporada seca.",
    uso: "El municipio se elige en el mapa o en la lista. Las barras traen también el número por cada 10.000 hectáreas, para comparar municipios de distinto tamaño.",
    datos: "NASA FIRMS, satélite NOAA-20",
  },
  territorio: {
    muestra: "Qué parte de cada municipio está en páramo o en área protegida, según los mapas oficiales.",
    sirve: "Revisar, antes de evaluar un trámite o visitar un predio, si en ese sector hay páramo o área protegida, porque allí hay actividades restringidas.",
    uso: "Al tocar un páramo o un área protegida sale su nombre, y cuántas hectáreas tiene ese municipio.",
    datos: "Límites oficiales de páramos, áreas protegidas y municipios",
  },
};

/** Lo que explica cada paso de la carga contaminante. */
export const DESCRIPCION_PASO: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Compara la carga que lleva el río en cada punto con su carga máxima, que es la que podría llevar sin incumplir el objetivo de calidad. La barra es la que lleva y la raya negra, la máxima. Si la barra pasa la raya hay exceso: es el de la muestra y su caudal, no una meta de reducción.",
  2: "Sigue el río en el sentido del agua y compara cada punto con el siguiente. Donde la carga aumenta, está entrando contaminación. El tramo con mayor aumento es el primero donde se buscan vertimientos y se verifica si cumplen.",
  3: "Muestra los trámites ambientales con resolución de fondo que hay a 1, 2 o 5 km del punto, en línea recta. Indica qué expedientes revisar antes de la visita. Que un trámite esté cerca no significa que cause la contaminación.",
  4: "Se elige en cuánto bajaría la carga contaminante y la pantalla dice cuántos puntos quedarían dentro de su carga máxima, que es la que pueden llevar sin incumplir su objetivo de calidad. Ayuda a fijar una meta de reducción para cada río.",
  5: "Muestra la cuenta de un punto con sus datos: el caudal que se midió, la contaminación que encontró el laboratorio y el resultado en kilogramos por día. Al tocar un punto en el mapa, la cuenta cambia a ese punto.",
};

/** Lo que quiere decir cada término técnico. Sale al pie de la descripción que lo usa, en este orden. */
const TERMINOS: [nombre: string, donde: RegExp, significado: string][] = [
  ["Aforo", /aforo/i, "medición que se hace en el río para saber cuánta agua pasa en ese momento."],
  ["Caudal", /caudal/i, "cantidad de agua que pasa por un punto en un segundo. Se da en litros por segundo (L/s)."],
  ["Caudal habitual", /caudal habitual/i, "el valor central de las mediciones anteriores del mismo punto: la mitad fue menor y la otra mitad fue mayor."],
  ["Concesión de aguas", /concesi[oó]n/i, "permiso ambiental para tomar agua de un río, una quebrada o un pozo."],
  ["Captación", /captaci/i, "sitio y obra con los que se toma el agua."],
  ["Carga contaminante", /\bcarga\b/i, "kilogramos de un contaminante que lleva el río en un día (kg/día)."],
  ["Carga máxima", /carga m[aá]xima|exceso de carga/i, "la que puede llevar el río en un punto, con el agua que pasaba ese día, sin incumplir su objetivo de calidad. Lo que supere ese valor es el exceso."],
  ["Concentración", /concentraci[oó]n/i, "cantidad de contaminante en cada litro de agua (mg/L)."],
  ["DBO5", /DBO5|\bcarga\b/i, "medida de la materia orgánica del agua, como la que traen las aguas residuales. Entre más alta, menos oxígeno queda para la vida acuática."],
  ["Vertimiento", /vertimiento/i, "descarga de aguas usadas a un río, una quebrada, el alcantarillado o el suelo."],
  ["Objetivo de calidad", /objetivos? de calidad/i, "valor que debe cumplir el agua de cada tramo, según su uso. Lo fija la CDMB."],
  ["Parámetro", /par[aá]metro/i, "cada cosa que se mide, como el oxígeno del agua o las partículas del aire."],
  ["Índice de calidad", /categoría del índice/i, "nota que resume las mediciones en una categoría, como Buena, Aceptable o Mala."],
  ["Punto porcentual", /puntos? porcentual/i, "la resta de dos porcentajes: de 60 % a 73 % hay 13 puntos porcentuales."],
  ["Corriente", /\bcorrientes?\b/i, "río o quebrada."],
  ["Resolución de fondo", /resoluci[oó]n de fondo|tr[aá]mites cercanos/i, "acto administrativo con el que la CDMB decide un trámite ambiental, como otorgar una concesión. No se incluyen los negados, desistidos ni rechazados."],
  ["ICA7", /ICA7/, "nota de la calidad del agua, de 0 (muy mala) a 1 (buena), con siete mediciones."],
  ["Material particulado", /material particulado/i, "polvo y humo muy finos que quedan en el aire y se pueden respirar."],
  ["Nivel máximo permisible", /niveles? m[aá]ximos? permisibles?/i, "cantidad de contaminante en el aire que la norma no permite pasar."],
  ["Lo normal", /lo normal|\bnormales\b/i, "promedio de los mismos meses entre 1991 y 2020, calculado por el IDEAM."],
  ["Área protegida", /[aá]reas? protegida/i, "zona declarada por la ley para conservar la naturaleza."],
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
