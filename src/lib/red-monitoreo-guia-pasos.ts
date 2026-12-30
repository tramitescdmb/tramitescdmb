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
/** Lo primero de cada guía: qué trae la pantalla. */
const AQUI = (texto: string, encuentra: Parte[], en = '[data-guia="titulo"]'): Paso => ({ en, titulo: "Qué encuentra aquí", texto, encuentra });
/** La lista de resultados: dice qué trae la de cada pantalla. */
const LISTA: Paso = { en: '[data-guia="lista"]', titulo: "La lista", texto: "Cada nombre abre un resultado, uno a la vez. El PDF los trae todos.", haga: "Toque otro nombre de la lista." };
/** El mapa que acompaña los resultados, siempre a la vista. */
const MAPA = (texto: string): Paso => ({ en: '[data-guia="mapa"]', titulo: "El mapa", texto, haga: "Toque un punto del mapa." });
const REDES: Paso = { en: 'nav[aria-label="Redes"]', titulo: "Las tres redes", texto: "Aire, corrientes hídricas (ríos y quebradas) e hidrometeorología (lluvia, temperatura y nivel). En «Tablero por red», cada cuadro trae además su último dato.", haga: "Toque la red que quiere ver." };
const PESTANAS_MINERIA: Paso = { en: 'nav[aria-label="Minería de datos"]', titulo: "Opciones de Minería de datos", texto: "Además del análisis: lo más importante del mes, los incendios, el pronóstico del aire y el simulador del agua." };
const NORMA: Paso = { en: '[data-guia="contenido"] nav[aria-label="Cumplimiento normativo"]', titulo: "Las normas", texto: "Una pestaña para el aire, otra para los episodios de contaminación, otra para el agua y otra con el texto de las normas.", haga: "Toque la que necesita." };
const SATELITE: Paso = { en: 'nav[aria-label="Datos satelitales"]', titulo: "Los temas", texto: "Lluvia, temperatura, viento y polvo del aire. Sirven también para los municipios que tienen pocas estaciones.", haga: "Toque un tema." };
const MES: Paso = { en: FILTROS, titulo: "El mes", texto: "Todo lo que sale debajo corresponde al mes elegido.", haga: "Elija el mes y pulse el botón." };
const DESCARGAS: Paso = { en: '[data-guia="descargas"]', titulo: "Llevarse los datos", texto: "«Informe (PDF)» sale listo para imprimir o adjuntar a un expediente. «Descargar CSV» se abre en Excel y solo lo ven los funcionarios autorizados." };

/** Por la dirección de la pantalla. La inferencia comparte dirección con el análisis y tiene su propia guía. */
export const GUIAS_PANTALLA: Record<string, GuiaPantalla> = {
  "/red-monitoreo/panorama": {
    nombre: "Panorama",
    sigue: "/red-monitoreo/visor",
    pasos: [
      AQUI("Los 13 municipios en un mapa. Los botones de arriba cambian el tema.", [["Resumen", "aire, agua, lluvia, incendios y conservación, con el sitio más crítico de cada tema"], ["Zonas por visitar", "lugares donde el agua no cumple, por prioridad"], ["Calidad del agua y Avance entre años", "cuánto cumple cada punto y si mejoró"], ["Carga contaminante y Caudal", "kilogramos por día y agua que lleva el río"], ["Lluvia, Incendios, Páramo y áreas protegidas", "comparación entre municipios"]]),
      { en: '[data-guia="periodo"]', titulo: "Las fechas", texto: "Mandan sobre toda la pantalla: el mapa, las cifras y las tablas corresponden a estas fechas.", haga: "Elija las fechas o deje las que trae." },
      { en: '[aria-label="Vista del mapa"]', titulo: "El tema del mapa", texto: "Cada botón cambia el mapa a un solo tema. «Zonas por visitar» dice dónde ir primero. «Carga contaminante» dice cuántos kilogramos de contaminación lleva el río.", haga: "Toque un tema y mire cómo cambia el mapa." },
      { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Al tocar un municipio, un punto o un número se abre un cuadro con sus datos.", haga: "Toque cualquier municipio." },
      { en: '[data-guia="leyenda"]', titulo: "Los colores", texto: "Aquí se lee lo que significa cada color del tema elegido." },
      { en: '[data-guia="panel"]', titulo: "Las cifras", texto: "Resumen de la jurisdicción o del municipio elegido. El botón de abajo abre su ficha ambiental, lista para imprimir.", haga: "Cambie el municipio en la lista." },
      { en: '[data-guia="interpretacion"]', titulo: "La interpretación", texto: "Explica en palabras lo que muestra el mapa. Cambia con el tema, el municipio y las fechas." },
      LISTA,
    ],
  },
  "/red-monitoreo/municipio": {
    nombre: "Ficha ambiental",
    sigue: "/red-monitoreo/panorama",
    pasos: [
      AQUI("Todo lo que hay de un municipio, o de la jurisdicción, en una sola ficha.", [["Mapa y cifras", "aire, agua, lluvia, incendios y áreas de conservación"], ["Interpretación de los datos", "lectura de las cifras en palabras"], ["Carga contaminante y su cálculo", "lo que lleva el río y cómo se obtiene"], ["Cumplimiento y última medición", "resultado de cada punto de agua"]]),
      { en: '[data-guia="municipio"]', titulo: "Fechas y municipio", texto: "La ficha reúne el aire, el agua, la lluvia, los incendios y las áreas de conservación de un municipio o de toda la jurisdicción.", haga: "Elija el municipio y las fechas." },
      LISTA,
      { en: '[data-guia="descargas"]', titulo: "Imprimir la ficha", texto: "«Ficha (PDF)» la deja lista para una reunión o una visita." },
    ],
  },
  "/red-monitoreo/tablero": {
    nombre: "Tablero por red",
    sigue: "/red-monitoreo/visor",
    pasos: [
      AQUI("El estado de una red completa, sin entrar estación por estación.", [["Aire", "índice de calidad (ICA) de cada estación, días por categoría y gases"], ["Corrientes hídricas", "índice ICA7 de cada punto, último muestreo y puntos con menor y mayor nota"], ["Hidrometeorología", "lluvia del último mes, por estación y frente a los años anteriores"]]),
      REDES,
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Primero las fechas y luego el parámetro, que es lo que se mide. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija y pulse «Consultar»." },
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/visor": {
    nombre: "Visor",
    sigue: "/red-monitoreo",
    pasos: [
      AQUI("Un mapa con todas las estaciones y los puntos de muestreo de las tres redes.", [["Redes", "qué dato se pinta y de qué fechas"], ["Buscar, Capas y Medir", "ubicar un sitio, agregar límites oficiales y medir"], ["Reporte", "el mapa y sus datos en PDF o CSV"]]),
      { en: '[aria-label="Redes en el mapa"]', titulo: "Qué se ve en el mapa", texto: "Un cuadro por red. La marca la prende o la apaga, y la lista cambia el dato que se pinta en el mapa.", haga: "Quite la marca de una red y mire el mapa." },
      { en: '[data-guia="fechas"]', titulo: "Las fechas", texto: "«Resumen del periodo» muestra el valor de todas esas fechas. «Último dato», solo la medición más reciente.", haga: "Elija las fechas y pulse «Aplicar fechas»." },
      { en: '[aria-label="Panel del visor"]', titulo: "Buscar, Capas y Medir", texto: "«Buscar» encuentra una estación o un municipio. «Capas» agrega páramos, áreas protegidas y otros límites. «Medir» da la distancia o el área de un sector.", haga: "Abra «Capas»." },
      { en: '[aria-label="Mapa de la red de monitoreo"]', titulo: "El mapa", texto: "Un cuadro con número reúne varias estaciones: al tocarlo se separan. Un círculo es una sola estación y abre su ficha.", haga: "Toque un cuadro con número." },
      { en: '[data-guia="reporte"]', titulo: "Reporte del mapa", texto: "«Reporte (PDF)» guarda el mapa como se ve, con sus datos. «CSV» se abre en Excel." },
    ],
  },
  "/red-monitoreo": {
    nombre: "Consulta de datos",
    sigue: "/red-monitoreo/limites",
    pasos: [
      AQUI("Las mediciones, con el parámetro, las estaciones y las fechas que usted elija.", [["Gráficas por estación", "cada medición frente al límite de la norma"], ["ICA del aire por día", "la categoría de cada día, en la red del aire"], ["Ficha de la estación", "todo lo que mide y su último dato"], ["Lista de estaciones y mapa", "dónde está cada una"]]),
      REDES,
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Fechas, parámetro (lo que se mide) y estaciones. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija y pulse «Consultar»." },
      MAPA("Dónde está cada estación consultada. Al tocarla se abre su ficha con el último dato de todo lo que mide."),
      LISTA,
      DESCARGAS,
    ],
  },
  "/red-monitoreo/limites": {
    nombre: "Niveles máximos del aire",
    sigue: "/red-monitoreo/rios",
    pasos: [AQUI("Si el aire cumplió la norma en el año, estación por estación.", [["Cumplimiento por estación", "cada contaminante frente a su límite"], ["Comparación con los niveles de 2030", "lo que faltaría para la norma futura"], ["Cumplimiento por año", "cómo ha cambiado"], ["Excedencias anuales del límite", "cuántas veces se superó"]]), NORMA, { en: FILTROS, titulo: "El año", texto: "La norma del aire se evalúa por año completo.", haga: "Elija el año y pulse el botón." }, LISTA, DESCARGAS],
  },
  "/red-monitoreo/niveles": {
    nombre: "Episodios de contaminación",
    sigue: "/red-monitoreo/rios",
    pasos: [AQUI("Los días en que el aire llegó a prevención, alerta o emergencia.", [["Nivel máximo por estación", "el más alto del periodo"], ["Registro de episodios", "fecha, estación y duración"], ["Días por nivel", "cuántos hubo de cada uno"], ["Rangos de cada nivel", "los valores que fija la norma"]]), NORMA, { en: FILTROS, titulo: "Fechas, contaminante y estación", texto: "Debajo salen los días en los que el aire llegó a prevención, alerta o emergencia, y cuánto duraron.", haga: "Elija y pulse «Consultar»." }, LISTA, DESCARGAS],
  },
  "/red-monitoreo/rios": {
    nombre: "Objetivos de calidad del agua",
    sigue: "/red-monitoreo/mineria",
    pasos: [AQUI("Si el agua de un río o quebrada cumple el objetivo de calidad de su tramo.", [["Cumplimiento de los objetivos", "parámetro por parámetro"], ["Cumplimiento en los afluentes", "las quebradas que le llegan"], ["Perfil longitudinal", "el valor de cada punto, de aguas arriba a aguas abajo"], ["Mediana por año", "el valor central de cada año"]]), NORMA, { en: FILTROS, titulo: "El río o la quebrada", texto: "Debajo sale si cumple el objetivo de calidad, que es el valor que la CDMB fijó para el agua de cada tramo.", haga: "Elija la corriente y pulse «Consultar»." }, MAPA("Los puntos de muestreo de la corriente, con el color de su resultado. Al tocar uno se abre su ficha."), LISTA, DESCARGAS],
  },
  "/red-monitoreo/normativa": { nombre: "Marco normativo", sigue: "/red-monitoreo/mineria", pasos: [AQUI("Las normas con las que se comparan los datos, con el enlace a su texto oficial.", [["Calidad del aire", "límites y niveles"], ["Recurso hídrico", "criterios por uso del agua"], ["Objetivos por corriente", "el valor que rige en cada tramo"], ["Índices técnicos del agua", "los que no tienen límite en la norma"]]), NORMA, LISTA] },
  "/red-monitoreo/mineria": {
    nombre: "Análisis estadístico",
    sigue: "/red-monitoreo/mineria?vista=inferencia",
    pasos: [
      AQUI("El comportamiento de un parámetro a lo largo del tiempo y lo que influye en él.", [["Por años y por meses", "si sube o baja, y en qué época cambia"], ["Lluvia y El Niño", "diferencia entre días con y sin lluvia"], ["Comparaciones", "entre estaciones y con otros parámetros"], ["Excedencias y anomalías", "días sobre el límite y meses fuera de lo usual"]], '[aria-label="Tipo de análisis"]'),
      PESTANAS_MINERIA,
      { en: '[aria-label="Tipo de análisis"]', titulo: "Las dos formas de leer un resultado", texto: "«Análisis estadístico» muestra las cifras y las gráficas. «Inferencia técnica» dice la causa más probable de esas cifras.", haga: "Empiece por «Análisis estadístico»." },
      REDES,
      { en: FILTROS, titulo: "Lo que se analiza", texto: "Fechas, parámetro (lo que se mide) y estación. Con «Todas las estaciones» se analizan juntas.", haga: "Elija y pulse «Analizar»." },
      { en: '[data-guia="lista"]', titulo: "Los resultados", texto: "Cada nombre abre un resultado, uno a la vez.", haga: "Toque otro nombre de la lista." },
      { en: '[data-guia="resultado"]', titulo: "Cómo se lee", texto: "Arriba, el método usado y lo que busca. En el centro, la gráfica. Al lado, la conclusión en palabras. Las fórmulas están en «Sustento técnico»." },
    ],
  },
  "/red-monitoreo/mineria?vista=inferencia": {
    nombre: "Inferencia técnica",
    sigue: "/red-monitoreo/informes",
    pasos: [
      AQUI("La explicación más probable de los resultados. No prueba la causa.", [["Resumen", "la conclusión de todas las inferencias"], ["Cada inferencia", "su conclusión, las cifras que la respaldan y su gráfica"]], '[aria-label="Tipo de análisis"]'),
      { en: '[aria-label="Tipo de análisis"]', titulo: "Inferencia técnica", texto: "Una inferencia es la explicación más probable de un resultado. Se obtiene al comparar las mediciones con la lluvia, la época del año, otras estaciones y la norma. No prueba la causa." },
      { en: FILTROS, titulo: "Lo que se analiza", texto: "Fechas, parámetro (lo que se mide) y estación.", haga: "Elija y pulse «Analizar»." },
      { en: '[data-guia="lista"]', titulo: "La lista de inferencias", texto: "«Resumen» trae la conclusión de todas. Los demás nombres abren una sola, con su evidencia.", haga: "Toque un nombre." },
      { en: '[data-guia="resultado"]', titulo: "Cómo se lee", texto: "Cada inferencia trae su conclusión, las cifras que la respaldan y la gráfica. «Ver análisis» lleva a las cifras de donde salió." },
    ],
  },
  "/red-monitoreo/avanzado/metodos": { nombre: "Fuentes y métodos", sigue: "/red-monitoreo/informes", pasos: [AQUI("Cómo se obtiene cada análisis.", [["Resumen de fuentes", "de dónde sale la información"], ["Una ficha por análisis", "cálculo, margen de error y limitaciones"]]), PESTANAS_MINERIA, LISTA] },
  "/red-monitoreo/ayuda": { nombre: "Ayuda", sigue: "/red-monitoreo/panorama", pasos: [AQUI("La explicación del módulo, por temas.", [["Primeros pasos y secciones", "qué hay en cada parte del menú"], ["Cada vista", "cómo se usa"], ["Parámetros, índices y límites", "qué significan y de qué norma salen"]]), { en: '[data-guia="lista"]', titulo: "Los temas", texto: "La ayuda está agrupada por temas. Al tocar un tema se abren sus explicaciones, y cada una sale aquí al lado.", haga: "Toque «Primeros pasos»." }] },
  "/red-monitoreo/avanzado/hallazgos": { nombre: "Hallazgos del mes", sigue: "/red-monitoreo/avanzado/incendios", pasos: [AQUI("Lo que se apartó de lo usual en un mes. Sirve para preparar el informe mensual.", [["Por cada red", "las estaciones o puntos por revisar primero"], ["Frente a lo usual", "el mes comparado con los años anteriores"]]), PESTANAS_MINERIA, { ...MES, texto: "Debajo sale, por cada red, lo que se apartó de lo usual en ese mes y las estaciones que conviene revisar primero." }, LISTA] },
  "/red-monitoreo/avanzado/incendios": { nombre: "Incendios y calidad del aire", sigue: "/red-monitoreo/avanzado/pronostico", pasos: [AQUI("Los incendios que detectó el satélite y el aire de esos días.", [["Mapa", "vereda, fecha y hora de cada punto de incendio"], ["Aire según los incendios", "el material particulado con y sin incendios cerca"], ["Días con aumentos y sus incendios", "las fechas en que coinciden"]]), PESTANAS_MINERIA, { en: FILTROS, titulo: "Fechas y contaminante", texto: "El mapa de abajo muestra dónde hubo incendios, con la vereda, la fecha y la hora, y si el aire empeoró esos días.", haga: "Elija y pulse el botón." }, MAPA("Cada punto rojo es un incendio que detectó el satélite, y los verdes son las estaciones del aire."), LISTA] },
  "/red-monitoreo/avanzado/pronostico": { nombre: "Pronóstico del aire", sigue: "/red-monitoreo/avanzado/simulador", pasos: [AQUI("Qué tan probable es que el aire supere el nivel permitido en los próximos días.", [["Pronóstico por estación", "el valor esperado y su margen de error"], ["Confiabilidad del pronóstico", "cuánto ha acertado antes"]]), PESTANAS_MINERIA, { en: FILTROS, titulo: "Contaminante y estación", texto: "Debajo sale qué tan probable es que el aire supere el nivel que permite la norma en los próximos días, con su margen de error.", haga: "Elija y pulse el botón." }, LISTA] },
  "/red-monitoreo/avanzado/simulador": { nombre: "Simulador del ICA7", sigue: "/red-monitoreo/informes", pasos: [AQUI("La nota que tendría el agua de una corriente si bajara la contaminación.", [["Controles", "cuánto se reduce cada variable"], ["Resultado", "el ICA7 calculado de nuevo y su categoría"], ["Aguas abajo", "el efecto en los puntos que siguen"]]), PESTANAS_MINERIA, { en: FILTROS, titulo: "La corriente y las fechas", texto: "El ICA7 es la nota de la calidad del agua, de 0 a 1. Debajo se fija cuánto bajaría la contaminación y sale la nota que tendría el agua.", haga: "Elija la corriente y pulse el botón." }, LISTA] },
  "/red-monitoreo/avanzado/procesamiento": { nombre: "Procesamiento de datos", sigue: "/red-monitoreo/informes", pasos: [AQUI("El recorrido de los datos hasta llegar a cada resultado.", [["Datos cargados por red", "cuántos hay y de qué fechas"], ["Etapas del procesamiento", "cómo se revisan"], ["Técnicas de análisis", "qué método se aplica y en qué pantalla"]]), PESTANAS_MINERIA, LISTA] },
  "/red-monitoreo/satelite": { nombre: "Lluvia por satélite", sigue: "/red-monitoreo/satelite/temperatura", pasos: [AQUI("La lluvia del mes en toda la jurisdicción, también donde hay pocas estaciones.", [["Mapa y Lluvia por municipio", "frente a lo normal del mes"], ["Últimos 24 meses", "mes por mes"], ["Estaciones del IDEAM", "lo que se midió en tierra"]]), SATELITE, MES, { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Compara la lluvia de cada municipio con lo normal del mes." }, LISTA] },
  "/red-monitoreo/satelite/temperatura": { nombre: "Temperatura", sigue: "/red-monitoreo/satelite/viento", pasos: [AQUI("La temperatura del mes en toda la jurisdicción.", [["Temperatura por municipio", "frente a lo normal del mes"], ["Últimos 24 meses", "mes por mes"], ["Estaciones del IDEAM", "lo que se midió en tierra"]]), SATELITE, MES, LISTA] },
  "/red-monitoreo/satelite/viento": { nombre: "Viento", sigue: "/red-monitoreo/satelite/polvo", pasos: [AQUI("De dónde vino el viento en el mes.", [["Viento en cada estación", "una rosa por estación"], ["Viento regional, modelo NASA", "el de toda la zona"]]), SATELITE, { ...MES, texto: "En cada rosa, el gajo más largo apunta hacia donde vino el viento la mayor parte del tiempo." }, LISTA] },
  "/red-monitoreo/satelite/polvo": { nombre: "Polvo y aerosoles", sigue: "/red-monitoreo/informes", pasos: [AQUI("El polvo que pudo llegar de otras regiones.", [["Polvo de cada día", "los días altos, junto al material particulado"], ["Polvo de cada mes", "la época en que más llega"], ["Aerosoles, NASA", "partículas en el aire vistas por satélite"]]), SATELITE, MES, LISTA] },
  "/red-monitoreo/informes": {
    nombre: "Informes",
    sigue: "/red-monitoreo/mis-informes",
    pasos: [
      AQUI("Informes técnicos ya armados, para revisar en pantalla y descargar en Word.", [["Calidad del aire", "mediciones, límites y excedencias"], ["Corrientes hídricas", "ICA7, índices de contaminación y objetivos de calidad"], ["Reporte semanal del aire", "una lámina para divulgar"]]),
      { en: '[data-guia="contenido"] nav[aria-label="Informes"]', titulo: "Los informes", texto: "El del aire, el de las corrientes hídricas y la lámina semanal del aire.", haga: "Toque el que necesita." },
      { en: FILTROS, titulo: "El contenido", texto: "Las fechas y las estaciones que entran en el informe. Debajo sale su contenido, para revisarlo antes de descargarlo.", haga: "Elija y pulse el botón." },
      LISTA,
    ],
  },
  "/red-monitoreo/informes/semanal": { nombre: "Reporte semanal", pasos: [AQUI("La lámina con el estado del aire de una semana.", [["Lámina", "el índice de cada estación, día por día"], ["Descarga", "como imagen o en PDF"]]), { en: '[data-guia="contenido"] nav[aria-label="Informes"]', titulo: "Los informes", texto: "El del aire, el de las corrientes hídricas y la lámina semanal del aire." }, { en: FILTROS, titulo: "La semana", texto: "Debajo sale la lámina con el estado del aire de esa semana.", haga: "Elija la semana y pulse el botón." }] },
  "/red-monitoreo/estado": {
    nombre: "Estado de la red",
    sigue: "/red-monitoreo",
    pasos: [
      AQUI("Qué equipos del aire están midiendo y cuáles hay que revisar.", [["Mediciones que reportan y que dejaron de reportar", "una medición es un parámetro en una estación"], ["Días con dato válido", "cada estación, por tramos del periodo"], ["Estaciones con reporte interrumpido", "desde cuándo falta cada medición"]]),
      { en: FILTROS, titulo: "Lo que se revisa", texto: "Fechas, parámetro y estaciones. La tabla muestra qué parte de los días tuvo dato válido.", haga: "Elija y pulse «Consultar»." },
      DESCARGAS,
    ],
  },
  "/red-monitoreo/sincronizacion": {
    nombre: "Sincronización",
    pasos: [
      AQUI("Si los datos del SIC están al día con la base institucional.", [["Última actualización", "fecha, programación diaria y copia de respaldo"], ["Sincronizaciones", "el resultado de cada una y cuántos datos trajo"], ["Datos rechazados", "los que no entraron y el motivo"]]),
      { en: 'form[action="/api/red-monitoreo/sincronizar"]', titulo: "Sincronizar ahora", texto: "Pide una copia adicional a la de cada día. Empieza en un plazo de diez minutos." },
    ],
  },
  "/red-monitoreo/mis-informes": {
    nombre: "Mis informes",
    sigue: "/red-monitoreo/mis-informes/tablero",
    pasos: [
      AQUI("Los informes que usted arma a su medida.", [["Nuevo informe", "empieza con una plantilla o en blanco"], ["Guardados", "se abren con los datos al día"]]),
      { en: '[data-guia="nuevo-informe"]', titulo: "Nuevo informe", texto: "Abre el Constructor de informes, con plantillas ya armadas: el resumen de la jurisdicción, el aire, los ríos, los objetivos de calidad, la carga contaminante, los incendios y la lluvia." },
      { en: '[data-guia="guardados"]', titulo: "Los guardados", texto: "Solo usted los ve. Al abrir uno, sus gráficas se calculan con los datos más recientes.", haga: "Toque un nombre para abrirlo." },
    ],
  },
  "/red-monitoreo/mis-informes/tablero": {
    nombre: "Constructor de informes",
    pasos: [
      AQUI("La pantalla para armar un informe con gráficas, texto e imágenes.", [["Plantillas", "informes ya armados por tema"], ["Periodo y filtros", "rigen todo el informe"], ["Gráficas", "cada una se cambia por separado"]]),
      { en: '[data-guia="plantillas"]', titulo: "Las plantillas", texto: "Cada una sale con sus gráficas y textos. Todo se puede cambiar o quitar después.", haga: "Toque «Resumen de la jurisdicción»." },
      { en: 'section[aria-label="Periodo y filtros"]', titulo: "Fechas y municipio", texto: "Mandan sobre todo el informe. Sin municipio, el informe habla de toda la jurisdicción. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija las fechas." },
      { en: '[data-guia="acciones"]', titulo: "Los botones del informe", texto: "«Agregar gráfica» y «Agregar texto» suman contenido. «Ver sin editar» lo muestra como quedará. «PDF» y «Excel» lo descargan." },
      { en: '[data-guia="graficas"]', titulo: "El contenido", texto: "El lápiz de cada gráfica cambia el dato, la forma y el título; la caneca la quita. En «Ver sin editar», al tocar una barra o un año las demás gráficas se ajustan a esa selección." },
      { en: '[data-guia="guardar"]', titulo: "Guardar", texto: "El informe queda en «Mis informes» con el nombre que escriba.", haga: "Escriba el nombre y pulse «Guardar»." },
    ],
  },
  "/red-monitoreo/mis-informes/constructor": {
    nombre: "Detalle de la gráfica",
    sigue: "/red-monitoreo/mis-informes",
    pasos: [AQUI("Una sola gráfica, con todos sus filtros y sus datos.", [["Filtros", "dato, estaciones, fechas y forma"], ["Gráfica y tabla", "el resultado y los valores con que se hizo"]]), { en: FILTROS, titulo: "Lo que muestra la gráfica", texto: "Las fechas, lo que se mide, las estaciones y la forma de la gráfica. Debajo salen la gráfica y sus datos.", haga: "Cambie lo que necesite y pulse el botón." }],
  },
};

const minuscula = (t: string) => (/^[A-Z][A-Z0-9]/.test(t) ? t : t[0]!.toLowerCase() + t.slice(1));
/** Los nombres de las opciones de un grupo, en una frase. */
const nombres = (s: Seccion[]) => `${s.map((x) => minuscula(x.nombre)).join(", ").replace(/, ([^,]*)$/, " y $1")}.`;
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
      { en: boton("Panorama"), titulo: "Panorama", texto: "El estado general del aire, el agua y la lluvia. Por aquí se empieza.", encuentra: partes("Panorama") },
      { en: boton("Consulta de datos"), titulo: "Consulta de datos", texto: de("Consulta de datos")[0]!.encuentra },
      { en: boton("Cumplimiento normativo"), titulo: "Cumplimiento normativo", texto: "Lo medido frente a lo que exige la norma.", encuentra: partes("Cumplimiento normativo") },
      { en: boton("Análisis"), titulo: "Análisis", texto: "La interpretación de los datos.", encuentra: analisis },
      { en: boton("Informes"), titulo: "Informes", texto: "Documentos listos para entregar.", encuentra: partes("Informes") },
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
