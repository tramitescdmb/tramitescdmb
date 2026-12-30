import type { Capacidad } from "@/lib/asistente/guias";
import { gruposDe, type Seccion } from "@/lib/asistente/secciones";

/**
 * Guía paso a paso de cada pantalla: señala un control, dice para qué sirve y qué hacer con él. Un paso cuyo control no está en la
 * pantalla se omite. Dentro del selector, `>>` busca en el contenido y no en el encabezado.
 * Toda guía empieza por lo que se encuentra en la pantalla.
 */
/** Nombre de una parte y lo que trae. */
export type Parte = [nombre: string, que: string];
export type Paso = { en: string; titulo: string; texto: string; encuentra?: Parte[]; haga?: string };
export type GuiaPantalla = { nombre: string; pasos: Paso[]; /** La pantalla con la que sigue el recorrido. */ sigue?: string };

const FILTROS = ">> form";
/** Lo primero de cada guía: qué trae la pantalla. Los nombres son los que se leen en ella; los pasos que siguen no lo repiten. */
const AQUI = (texto: string, encuentra: Parte[], en = '[data-guia="titulo"]'): Paso => ({ en, titulo: "Qué encuentra aquí", texto, encuentra });
const LISTA: Paso = { en: '[data-guia="lista"]', titulo: "La lista de resultados", texto: "Cada nombre abre un resultado, uno a la vez.", haga: "Toque otro nombre de la lista." };
/** El mapa que acompaña los resultados, siempre a la vista. */
const MAPA = (texto: string): Paso => ({ en: '[data-guia="mapa"]', titulo: "El mapa", texto, haga: "Toque un punto del mapa." });
const REDES: Paso = { en: 'nav[aria-label="Redes"]', titulo: "Las tres redes", texto: "«Calidad del aire», «Corrientes hídricas» (ríos y quebradas) e «Hidrometeorología» (lluvia, temperatura y nivel de los ríos).", haga: "Toque la red que quiere ver." };
const MES: Paso = { en: FILTROS, titulo: "El mes", texto: "Los resultados corresponden al mes elegido.", haga: "Elija el mes y pulse «Consultar»." };
const DESCARGAS: Paso = { en: '[data-guia="descargas"]', titulo: "Descargas", texto: "«Informe (PDF)» descarga la consulta en PDF. «Descargar CSV» descarga los datos para abrirlos en Excel; solo lo ven los funcionarios autorizados." };
const ANALIZAR: Paso = { en: FILTROS, titulo: "Lo que se analiza", texto: "Las fechas, el parámetro (lo que se mide) y la estación. «Todas las estaciones» las analiza juntas.", haga: "Elija y pulse «Analizar»." };

/** Por la dirección de la pantalla. La inferencia comparte dirección con el análisis y tiene su propia guía. */
export const GUIAS_PANTALLA: Record<string, GuiaPantalla> = {
  "/red-monitoreo/panorama": {
    nombre: "Panorama",
    sigue: "/red-monitoreo/municipio",
    pasos: [
      AQUI("Los 13 municipios en un mapa, con un tema a la vez.", [["Resumen", "aire, agua, lluvia, puntos de calor, sismos y áreas de conservación"], ["Zonas por visitar", "dónde no cumple el agua en el último año de muestras, en orden de prioridad"], ["Calidad del agua, Avance entre años", "cuánto cumple cada punto y si mejoró"], ["Carga contaminante, Caudal", "cuánta contaminación y cuánta agua lleva la corriente"], ["Lluvia, Puntos de calor, Páramo y áreas protegidas", "la comparación entre municipios"]]),
      { en: '[data-guia="periodo"]', titulo: "Las fechas", texto: "El mapa, las cifras y las tablas corresponden a estas fechas. Cada tema dice hasta qué día tiene datos. «Zonas por visitar» usa siempre el último año de muestras.", haga: "Elija las fechas o deje las que trae." },
      { en: '[aria-label="Vista del mapa"]', titulo: "Los temas", texto: "Cada botón cambia el tema del mapa y de los resultados.", haga: "Toque un tema y mire cómo cambia el mapa." },
      { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Al tocar un municipio, un punto o un número se abre un cuadro con sus datos.", haga: "Toque un municipio." },
      { en: '[data-guia="leyenda"]', titulo: "Los colores", texto: "Dice qué significa cada color del tema elegido." },
      { en: '[data-guia="panel"]', titulo: "Las cifras", texto: "Las de toda la jurisdicción o las del municipio elegido.", haga: "Cambie el municipio en la lista." },
      { en: '[data-guia="ficha"]', titulo: "Ficha ambiental", texto: "Abre todos los temas del municipio elegido en una sola ficha." },
      { en: '[data-guia="interpretacion"]', titulo: "La interpretación", texto: "Explica en palabras lo que muestra el mapa." },
      LISTA,
    ],
  },
  "/red-monitoreo/municipio": {
    nombre: "Ficha ambiental",
    sigue: "/red-monitoreo/tablero",
    pasos: [
      AQUI("Todos los temas de un municipio, o de la jurisdicción, en una sola ficha.", [["Interpretación de los datos", "qué dicen las cifras"], ["Carga contaminante", "la que lleva cada punto y la máxima permitida"], ["Cálculo de la carga", "cómo se obtiene, con un ejemplo"], ["Cumplimiento por punto", "qué puntos cumplen su objetivo de calidad del agua"], ["Sismos", "los más recientes y cuánto se movió el suelo"]]),
      { en: '[data-guia="municipio"]', titulo: "Las fechas y el municipio", texto: "«Toda la jurisdicción» reúne los 13 municipios.", haga: "Elija las fechas y el municipio." },
      LISTA,
      { en: '[data-guia="descargas"]', titulo: "Descargar la ficha", texto: "«Ficha (PDF)» descarga la ficha en PDF." },
    ],
  },
  "/red-monitoreo/tablero": {
    nombre: "Tablero por red",
    sigue: "/red-monitoreo/sismos",
    pasos: [
      AQUI("El resumen de una red, con su mapa y sus resultados.", [["Calidad del aire", "cómo está el aire en cada estación"], ["Corrientes hídricas", "cómo está el agua en cada punto"], ["Hidrometeorología", "cuánto ha llovido"]]),
      { ...REDES, texto: `${REDES.texto} Cada cuadro trae su último dato.` },
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas y el parámetro, que es lo que se mide. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija y pulse «Consultar»." },
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/sismos": {
    nombre: "Sismos",
    sigue: "/red-monitoreo/visor",
    pasos: [
      AQUI("Los sismos que registraron las estaciones de la jurisdicción y cuánto se movió el suelo en cada una.", [["Cuánto se movió el suelo", "lo que midió cada estación con el sismo elegido"], ["Últimos sismos", "fecha, magnitud, lugar, profundidad y movimiento de cada uno"], ["Sismos por mes", "cuántos hubo cada mes"], ["Estaciones sísmicas de la jurisdicción", "cuáles están enviando señal"]]),
      { en: '[aria-label="Jurisdicción o municipio"]', titulo: "El lugar", texto: "Toda la jurisdicción o un municipio con estación.", haga: "Toque un municipio." },
      { en: '[aria-label="Lugar del epicentro"]', titulo: "Dónde empezó", texto: "Todos los sismos que las estaciones registraron, o solo los que empezaron dentro de la jurisdicción. El epicentro es el punto de la superficie bajo el cual empezó el sismo." },
      { en: '[aria-label="Periodo de los sismos"]', titulo: "Las fechas", texto: "Las que usted elija en «Desde» y «Hasta», el último mes, el último año o un año completo.", haga: "Toque un año." },
      { en: '[data-guia="sismos"]', titulo: "La lista de sismos", texto: "La magnitud dice el tamaño del sismo. El movimiento máximo dice cuánto se sacudió el suelo en la jurisdicción. El título de cada columna ordena la lista.", haga: "Toque «Magnitud» y luego la fecha de un sismo." },
      { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Muestra dónde fue el sismo elegido y, con color, cuánto se movió el suelo en cada estación." },
      { en: '[data-guia="meses"]', titulo: "Mes por mes", texto: "La altura de cada barra es el número de sismos del mes.", haga: "Toque una barra." },
      { en: '[data-guia="escala"]', titulo: "Los colores", texto: "Van de menor a mayor movimiento, con lo que se siente en cada nivel." },
    ],
  },
  "/red-monitoreo/analisis-sismos": {
    nombre: "Análisis de sismos",
    sigue: "/red-monitoreo/sismos",
    pasos: [
      AQUI("Cómo es la actividad sísmica que miden las estaciones de la jurisdicción.", [["A qué profundidad empiezan", "qué tan abajo de la superficie"], ["De qué tamaño son", "cuántos hay de cada magnitud"], ["Estación por estación", "lo que midió cada una y la comparación entre ellas"], ["Mes por mes y año por año", "cuántos hubo y el mayor de cada año"]]),
      { en: '[aria-label="Jurisdicción o municipio"]', titulo: "El lugar", texto: "Toda la jurisdicción o un municipio con estación.", haga: "Toque un municipio." },
      { en: '[aria-label="Periodo de los sismos"]', titulo: "Las fechas", texto: "Las que usted elija en «Desde» y «Hasta», el último mes, el último año o un año completo.", haga: "Toque un año." },
      { en: '[data-guia="parametros"]', titulo: "Qué sismos entran", texto: "Se acotan por magnitud, profundidad, movimiento del suelo y lugar del epicentro. Todo lo de abajo cambia con lo elegido.", haga: "Toque «5,0 o más»." },
      { en: '[data-guia="profundidad"]', titulo: "La profundidad", texto: "La barra más larga es la profundidad donde empiezan más sismos." },
      { en: '[data-guia="comparacion"]', titulo: "Estación por estación", texto: "Cuántos sismos distinguió cada una y cuánto se mueve el suelo allí frente a las demás con el mismo sismo. Arriba está donde más se mueve." },
      { en: '[data-guia="anios"]', titulo: "Mes por mes", texto: "Cuántos sismos hubo cada mes y cada año, el de mayor magnitud y lo que más se movió el suelo." },
    ],
  },
  "/red-monitoreo/visor": {
    nombre: "Visor",
    sigue: "/red-monitoreo",
    pasos: [
      AQUI("Un mapa con las estaciones y los puntos de muestreo de las tres redes.", [["Calidad del aire, Corrientes hídricas, Hidrometeorología", "cada red se puede mostrar u ocultar"], ["Buscar, Capas, Medir", "las herramientas del mapa"], ["Reporte (PDF), CSV", "las descargas"]]),
      { en: '[aria-label="Redes en el mapa"]', titulo: "Qué se ve en el mapa", texto: "La casilla muestra u oculta cada red. La lista cambia el dato que se pinta.", haga: "Quite la marca de una red y mire el mapa." },
      { en: '[data-guia="fechas"]', titulo: "Las fechas", texto: "«Resumen del periodo» muestra el valor de todas esas fechas. «Último dato» muestra solo la medición más reciente.", haga: "Elija las fechas y pulse «Aplicar fechas»." },
      { en: '[aria-label="Panel del visor"]', titulo: "Buscar, Capas y Medir", texto: "«Buscar» encuentra una estación o un municipio. «Capas» agrega páramos, áreas protegidas, amenazas, microcuencas, POMCA y otros límites. «Medir» da la distancia o el área de un sector.", haga: "Abra «Capas»." },
      { en: '[aria-label="Mapa de la red de monitoreo"]', titulo: "El mapa", texto: "Un cuadro con número reúne varias estaciones: al tocarlo se separan. Un círculo es una sola estación y abre su ficha.", haga: "Toque un cuadro con número." },
      { en: '[data-guia="reporte"]', titulo: "Descargas", texto: "«Reporte (PDF)» descarga el mapa como se ve, con sus datos. «CSV» descarga los datos para abrirlos en Excel." },
    ],
  },
  "/red-monitoreo": {
    nombre: "Consulta de datos",
    sigue: "/red-monitoreo/limites",
    pasos: [
      AQUI("Las mediciones del parámetro y las fechas que usted elija.", [["Ubicación en el mapa", "dónde está cada estación o punto"], ["Gráficas por estación", "las mediciones y el límite permitido, cuando lo hay"], ["ICA del aire por día", "cómo estuvo el aire cada día"], ["Lista de estaciones", "las de la consulta"]]),
      REDES,
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas, el parámetro (lo que se mide) y las estaciones. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija y pulse «Consultar»." },
      MAPA("Al tocar una estación se abre su ficha, con el último dato de lo que mide."),
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/limites": {
    nombre: "Niveles máximos permisibles del aire",
    sigue: "/red-monitoreo/niveles",
    pasos: [
      AQUI("Si el aire cumplió los límites permitidos en el año.", [["Cumplimiento por estación", "si cumple los límites permitidos hoy"], ["Comparación con los niveles de 2030", "si ya cumpliría los más estrictos, que vendrán en 2030"], ["Cumplimiento por año", "el resultado de cada año"]]),
      { en: FILTROS, titulo: "El año", texto: "El cumplimiento se evalúa por año.", haga: "Elija el año y pulse «Consultar»." },
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/niveles": {
    nombre: "Episodios de contaminación del aire",
    sigue: "/red-monitoreo/rios",
    pasos: [
      AQUI("Los días en que una estación llegó a los niveles de prevención, alerta o emergencia.", [["Nivel máximo por estación", "el más alto en esas fechas"], ["Registro de episodios", "la estación, las fechas y la duración"], ["Días por nivel", "cuántos hubo de cada uno"], ["Rangos de cada nivel", "desde qué valor empieza cada uno"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas, el contaminante y la estación.", haga: "Elija y pulse «Consultar»." },
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/rios": {
    nombre: "Objetivos de calidad del recurso hídrico",
    sigue: "/red-monitoreo/normativa",
    pasos: [
      AQUI("Si el agua de una corriente cumple su objetivo de calidad, que es la meta fijada para cada tramo.", [["Cumplimiento de los objetivos", "qué se cumple y qué no"], ["Perfil longitudinal", "cómo cambia el agua a lo largo de la corriente"], ["Mediana por año", "cómo cambia con los años"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas, la corriente (el río o la quebrada) y el parámetro.", haga: "Elija y pulse «Consultar»." },
      MAPA("Los puntos de muestreo de la corriente, con el color de su resultado. Al tocar uno se abre su ficha."),
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/normativa": {
    nombre: "Marco normativo",
    sigue: "/red-monitoreo/mineria",
    pasos: [
      AQUI("Las normas con las que se comparan los datos, con el enlace a su texto oficial.", [["Calidad del aire", "los límites permitidos"], ["Recurso hídrico", "lo que se exige según el uso del agua"], ["Índices técnicos del agua", "los que orientan, sin ser obligatorios"], ["Objetivos de calidad por corriente", "la meta de cada tramo"]]),
      { ...LISTA, titulo: "La lista de temas", texto: "Cada nombre abre las normas de un tema." },
    ],
  },
  "/red-monitoreo/mineria": {
    nombre: "Análisis estadístico",
    sigue: "/red-monitoreo/mineria?vista=inferencia",
    pasos: [
      AQUI("Cómo cambia un parámetro con el tiempo y con qué se relaciona.", [["Evolución anual", "si sube o baja con los años"], ["Comportamiento mensual", "en qué meses es más alto o más bajo"], ["Valores atípicos", "los datos fuera de lo usual, para verificarlos"], ["Comparación de estaciones", "las diferencias entre ellas"]], '[aria-label="Tipo de análisis"]'),
      { en: '[aria-label="Tipo de análisis"]', titulo: "Análisis e inferencia", texto: "«Análisis estadístico» muestra las cifras y las gráficas. «Inferencia técnica» da una explicación posible de esas cifras.", haga: "Empiece por «Análisis estadístico»." },
      REDES,
      ANALIZAR,
      LISTA,
      { en: '[data-guia="resultado"]', titulo: "Cómo se lee un resultado", texto: "Arriba dice qué se analiza y para qué. Después salen la gráfica y la conclusión." },
      DESCARGAS,
    ],
  },
  "/red-monitoreo/mineria?vista=inferencia": {
    nombre: "Inferencia técnica",
    sigue: "/red-monitoreo/avanzado/hallazgos",
    pasos: [
      AQUI("Una explicación posible de los resultados. No prueba la causa.", [["Resumen", "la conclusión de todas las inferencias"], ["Los demás nombres de la lista", "una inferencia cada uno, con las cifras que la respaldan"]], '[aria-label="Tipo de análisis"]'),
      REDES,
      ANALIZAR,
      { ...LISTA, titulo: "La lista de inferencias", texto: "Cada nombre abre una inferencia, una a la vez." },
      { en: '[data-guia="resultado"]', titulo: "Cómo se lee una inferencia", texto: "La explicación se obtiene al comparar las mediciones con la época del año, la lluvia, otras estaciones o la norma." },
      DESCARGAS,
    ],
  },
  "/red-monitoreo/avanzado/metodos": {
    nombre: "Fuentes y métodos",
    sigue: "/red-monitoreo/satelite",
    pasos: [
      AQUI("De dónde sale cada análisis y cómo se calcula.", [["Resumen de fuentes", "de dónde viene cada dato"], ["Los demás nombres de la lista", "el cálculo, el margen de error y las limitaciones de cada análisis"]]),
      { ...LISTA, titulo: "La lista de análisis", texto: "Cada nombre abre la explicación de un análisis." },
    ],
  },
  "/red-monitoreo/ayuda": {
    nombre: "Ayuda",
    sigue: "/red-monitoreo/panorama",
    pasos: [
      AQUI("La explicación del módulo, por temas.", [["Primeros pasos", "la función de cada vista, las fechas y las descargas"], ["Qué hay en cada sección", "lo que trae cada opción del menú"], ["Parámetros, índices y límites", "qué significa cada uno y de qué norma sale"]]),
      { en: '[data-guia="lista"]', titulo: "Los temas", texto: "Al tocar un tema se abren sus explicaciones. Cada explicación sale al lado de la lista.", haga: "Toque «Primeros pasos»." },
    ],
  },
  "/red-monitoreo/avanzado/hallazgos": {
    nombre: "Hallazgos del mes",
    sigue: "/red-monitoreo/avanzado/incendios",
    pasos: [
      AQUI("Lo que se apartó de lo usual en un mes terminado.", [["Calidad del aire, Corrientes hídricas, Hidrometeorología", "las estaciones o puntos por revisar en cada red"], ["Frente a lo usual", "el mes comparado con el mismo mes de los años anteriores"]]),
      MES,
      LISTA,
    ],
  },
  "/red-monitoreo/avanzado/incendios": {
    nombre: "Incendios y calidad del aire",
    sigue: "/red-monitoreo/avanzado/pronostico",
    pasos: [
      AQUI("Los puntos de calor que registró el satélite y el aire de esos días. Un punto de calor es un posible incendio, no uno confirmado.", [["Puntos de calor en los 13 municipios", "la vereda, la fecha y la hora de cada punto"], ["Aire según los puntos de calor", "cómo estuvo el aire con más y con menos puntos de calor"], ["Días con aumentos del contaminante", "los días en que el aire empeoró"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas y el contaminante del aire que se compara.", haga: "Elija y pulse «Consultar»." },
      MAPA("Los rojos son puntos de calor que registró el satélite. Varios puntos cercanos pueden ser de un mismo incendio. Los verdes son las estaciones del aire."),
      LISTA,
    ],
  },
  "/red-monitoreo/avanzado/pronostico": {
    nombre: "Pronóstico del aire",
    sigue: "/red-monitoreo/avanzado/simulador",
    pasos: [
      AQUI("Una estimación del aire de hoy y de los cuatro días siguientes. No reemplaza las mediciones.", [["Estimación por estación", "cómo estaría el aire cada día; sale solo cuando el cálculo pasa la comprobación"], ["Error de la estimación", "cuánto se ha alejado de lo medido"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "El contaminante, y la estación para la gráfica del error.", haga: "Elija y pulse «Consultar»." },
      LISTA,
    ],
  },
  "/red-monitoreo/avanzado/simulador": {
    nombre: "Simulador del ICA7",
    sigue: "/red-monitoreo/avanzado/procesamiento",
    pasos: [
      AQUI("Cómo mejoraría el agua de una corriente si se redujera la contaminación. El ICA7 va de 0 a 1: más alto es mejor.", [["Reducción y respuesta del ICA7", "cuánto se reduce y cómo queda el agua"], ["Variables del punto", "qué es lo que más la afecta"], ["Efecto aguas abajo", "el cambio en los puntos que siguen"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas de las muestras y la corriente (el río o la quebrada).", haga: "Elija y pulse «Consultar»." },
      LISTA,
    ],
  },
  "/red-monitoreo/avanzado/procesamiento": {
    nombre: "Procesamiento de datos",
    sigue: "/red-monitoreo/satelite",
    pasos: [
      AQUI("El recorrido de los datos, desde la estación o el satélite hasta cada resultado.", [["Datos cargados por red", "cuántos hay y de qué fechas"], ["Etapas del procesamiento", "cómo se cargan, revisan y calculan"], ["Técnicas de análisis", "qué método se usa y en qué pantalla"]]),
      LISTA,
    ],
  },
  "/red-monitoreo/satelite": {
    nombre: "Lluvia por satélite",
    sigue: "/red-monitoreo/satelite/temperatura",
    pasos: [
      AQUI("La lluvia de un mes en los 13 municipios, estimada por satélite.", [["Lluvia por municipio", "los milímetros estimados en cada uno"], ["Últimos 24 meses", "la lluvia mes por mes"], ["Estaciones del IDEAM", "la lluvia que se midió en tierra"]]),
      MES,
      { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Compara la lluvia de cada municipio con lo normal para ese mes." },
      LISTA,
    ],
  },
  "/red-monitoreo/satelite/temperatura": {
    nombre: "Temperatura",
    sigue: "/red-monitoreo/satelite/viento",
    pasos: [
      AQUI("La temperatura del aire de un mes en los 13 municipios.", [["Temperatura por municipio", "los grados estimados en cada uno"], ["Últimos 24 meses", "si cada mes fue más cálido o más frío de lo normal"], ["Estaciones del IDEAM", "la temperatura que se midió en tierra"]]),
      MES,
      LISTA,
    ],
  },
  "/red-monitoreo/satelite/viento": {
    nombre: "Viento",
    sigue: "/red-monitoreo/satelite/polvo",
    pasos: [
      AQUI("De dónde vino el viento en un mes y con qué velocidad.", [["Viento en cada estación", "lo que se midió en tierra"], ["Viento regional, modelo NASA", "lo que calcula el modelo para toda la zona"]]),
      MES,
      { ...LISTA, texto: "Cada nombre abre un resultado. En la rosa de los vientos, la parte más larga señala de dónde vino el viento con más frecuencia." },
    ],
  },
  "/red-monitoreo/satelite/polvo": {
    nombre: "Polvo y aerosoles",
    sigue: "/red-monitoreo/informes",
    pasos: [
      AQUI("El polvo que llega de otras regiones, como el del Sahara, según modelos y satélites.", [["Polvo de cada mes", "el promedio estimado, mes por mes"], ["Aerosoles, NASA", "las partículas en el aire que observa el satélite"]]),
      MES,
      LISTA,
    ],
  },
  "/red-monitoreo/informes": {
    nombre: "Informes",
    sigue: "/red-monitoreo/informes/semanal",
    pasos: [
      AQUI("Los informes técnicos de la red, con las fechas que usted elija.", [["Calidad del aire", "cómo estuvo el aire en cada estación"], ["Corrientes hídricas", "cómo estuvo el agua de ríos y quebradas"], ["Reporte semanal del aire", "una lámina con el índice de cada estación"]]),
      { en: FILTROS, titulo: "Las fechas", texto: "El informe incluye solo los datos de estas fechas.", haga: "Elija las fechas y pulse «Consultar»." },
      { ...LISTA, titulo: "El contenido del informe", texto: "Cada nombre abre una parte del informe, para revisarla en pantalla. «Descargar informe (Word)» lo descarga completo." },
    ],
  },
  "/red-monitoreo/informes/semanal": {
    nombre: "Reporte semanal del aire",
    sigue: "/red-monitoreo/estado",
    pasos: [
      AQUI("El estado del aire de una semana, de lunes a domingo, en una lámina.", [["Reporte semanal", "el promedio y el índice de cada estación, día por día"], ["Descargar PDF, Descargar imagen", "las dos formas de descargarla"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "La semana y el contaminante, PM2.5 o PM10.", haga: "Elija y pulse «Consultar»." },
    ],
  },
  "/red-monitoreo/estado": {
    nombre: "Estado de la red",
    sigue: "/red-monitoreo",
    pasos: [
      AQUI("Hasta dónde llegan los datos cargados de las estaciones del aire. No muestra si un equipo funciona en este momento.", [["Días con dato válido", "la parte de los días que tuvo dato, en cada estación"], ["Estaciones con reporte interrumpido", "las mediciones que dejaron de llegar y desde cuándo"], ["Series repetidas entre estaciones", "las que tienen los mismos valores en las mismas fechas, para verificarlas"]]),
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Las fechas, el parámetro (lo que se mide) y las estaciones.", haga: "Elija y pulse «Consultar»." },
      DESCARGAS,
    ],
  },
  "/red-monitoreo/sincronizacion": {
    nombre: "Sincronización",
    pasos: [
      AQUI("La copia de los datos de la base institucional al SIC.", [["Sincronizaciones", "la fecha y el resultado de cada una, con los datos que trajo"], ["Datos rechazados", "los que no entraron y el motivo"], ["Puntos que no salen en los mapas", "los que tienen datos, pero les falta la ubicación"]]),
      { en: 'form[action="/api/red-monitoreo/sincronizar"]', titulo: "Sincronizar ahora", texto: "Pide una actualización adicional a la de cada día. Empieza en un plazo de diez minutos." },
    ],
  },
  "/red-monitoreo/mis-informes": {
    nombre: "Mis informes",
    sigue: "/red-monitoreo/mis-informes/tablero",
    pasos: [
      AQUI("Los informes que usted arma con los datos de la red. Solo usted los ve.", [["Nuevo informe", "abre el Constructor de informes"], ["Los guardados", "cada uno se abre con los datos más recientes"]]),
      { en: '[data-guia="nuevo-informe"]', titulo: "Nuevo informe", texto: "Se empieza con una plantilla o en blanco.", haga: "Pulse «Nuevo informe» para armar uno." },
      { en: '[data-guia="guardados"]', titulo: "Los guardados", texto: "Salen con el nombre que usted les puso.", haga: "Toque un nombre para abrirlo." },
    ],
  },
  "/red-monitoreo/mis-informes/tablero": {
    nombre: "Constructor de informes",
    pasos: [
      AQUI("La pantalla para armar un informe con gráficas, texto e imágenes.", [["Plantillas", "informes con sus gráficas y textos ya puestos"], ["Periodo y filtros", "las fechas y el municipio de todo el informe"], ["Agregar gráfica, Agregar texto", "para sumar contenido"]]),
      { en: '[data-guia="plantillas"]', titulo: "Las plantillas", texto: "Todo lo que trae una plantilla se puede cambiar o quitar después.", haga: "Toque «Resumen de la jurisdicción»." },
      { en: 'section[aria-label="Periodo y filtros"]', titulo: "Las fechas y el municipio", texto: "Sin municipio, el informe es de toda la jurisdicción. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija las fechas." },
      { en: '[data-guia="acciones"]', titulo: "Los botones del informe", texto: "«Agregar gráfica» y «Agregar texto» suman contenido. «Ver sin editar» lo muestra terminado. «PDF» y «Excel» lo descargan." },
      { en: '[data-guia="graficas"]', titulo: "El contenido", texto: "El lápiz de cada gráfica cambia el dato, la forma y el título; la caneca la quita. En «Ver sin editar», al tocar una barra o un año las demás gráficas se ajustan a esa selección." },
      { en: '[data-guia="guardar"]', titulo: "Guardar", texto: "El informe queda en «Mis informes» con el nombre que escriba.", haga: "Escriba el nombre y pulse «Guardar»." },
    ],
  },
  "/red-monitoreo/mis-informes/constructor": {
    nombre: "Detalle de la gráfica",
    sigue: "/red-monitoreo/mis-informes",
    pasos: [
      AQUI("Una sola gráfica, con sus filtros y sus datos.", [["Filtros", "las fechas, lo que se mide, las estaciones y la forma"], ["Gráfica y tabla", "el resultado y los valores con que se hizo"]]),
      { en: FILTROS, titulo: "Los filtros", texto: "La gráfica y la tabla cambian con lo que elija aquí.", haga: "Cambie lo que necesite." },
    ],
  },
};

const minuscula = (t: string) => (/^[A-Z][A-Z0-9]/.test(t) ? t : t[0]!.toLowerCase() + t.slice(1));
/** Los nombres de las opciones de un grupo, en una frase. */
const nombres = (s: Seccion[]) => `${s.map((x) => minuscula(x.nombre)).join(", ").replace(/, ([^,]*)$/, (_, u: string) => (u.includes(" y ") ? `, y ${u}` : ` y ${u}`))}.`;
const boton = (nombre: string) => `[data-seccion="${nombre}"]`;

/** Recorrido por el menú: un paso por cada opción, con lo que se encuentra adentro. Solo dice lo que la persona puede abrir. */
export function recorridoMenu(tiene: (c: Capacidad) => boolean): GuiaPantalla {
  const grupos = gruposDe("RED_MONITOREO", tiene);
  const de = (nombre: string) => grupos.find((g) => g.nombre === nombre)?.secciones ?? [];
  const partes = (nombre: string): Parte[] => de(nombre).map((s) => [s.nombre, s.encuentra]);
  const analisis = ["Minería de datos", "Datos satelitales"].filter((g) => de(g).length).map((g): Parte => [g, nombres(de(g))]);
  const arriba = (nombre: string): Paso[] => de("Encabezado").filter((s) => s.nombre === nombre).map((s) => ({ en: boton(nombre), titulo: nombre, texto: s.encuentra }));
  return {
    nombre: "Recorrido por el menú",
    pasos: [
      { en: boton("Panorama"), titulo: "Panorama", texto: "El estado del aire, el agua y la lluvia en la jurisdicción. Por aquí se empieza.", encuentra: partes("Panorama") },
      { en: boton("Consulta de datos"), titulo: "Consulta de datos", texto: de("Consulta de datos")[0]!.encuentra },
      { en: boton("Cumplimiento normativo"), titulo: "Cumplimiento normativo", texto: "Si el aire y el agua cumplen lo permitido.", encuentra: partes("Cumplimiento normativo") },
      { en: boton("Análisis"), titulo: "Análisis", texto: "La interpretación de los datos.", encuentra: analisis },
      { en: boton("Informes"), titulo: "Informes", texto: "Los informes de la red, para descargar.", encuentra: partes("Informes") },
      ...arriba("Mis informes"),
      ...arriba("Estado de la red"),
      ...arriba("Sincronización"),
      { en: boton("Volver al SIC"), titulo: "Volver al SIC", texto: "Sale de la Red de monitoreo y regresa a los demás módulos." },
      ...arriba("Ayuda"),
    ],
  };
}

/** Lo que hace falta para abrir una pantalla. */
const EXIGE: [string, Capacidad][] = [["mineria", "RED_MINERIA"], ["avanzado", "RED_MINERIA"], ["informes", "RED_DESCARGA"], ["niveles", "RED_DESCARGA"], ["estado", "RED_DESCARGA"], ["mis-informes", "RED_CONSTRUCTOR"], ["sincronizacion", "RED_SINCRONIZAR"]];
export const exigeRuta = (ruta: string) => EXIGE.find(([parte]) => ruta.split(/[/?]/)[2] === parte)?.[1];

export const claveGuia = (ruta: string, vista: string | null) => (ruta === "/red-monitoreo/mineria" && vista === "inferencia" ? `${ruta}?vista=inferencia` : ruta);
export const selector = (en: string) => en.replace(/^>> /, '[data-guia="contenido"] ');
