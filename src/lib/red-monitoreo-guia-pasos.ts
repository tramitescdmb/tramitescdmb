/**
 * Guía paso a paso de cada pantalla: señala un control, dice para qué sirve y qué hacer con él. Un paso cuyo control no está en la
 * pantalla se omite. Dentro del selector, `>>` busca en el contenido y no en el encabezado.
 */
export type Paso = { en: string; titulo: string; texto: string; haga?: string };
export type GuiaPantalla = { nombre: string; pasos: Paso[]; /** La pantalla con la que sigue el recorrido. */ sigue?: string };

const FILTROS = ">> form";
/** La lista de resultados: dice qué trae la de cada pantalla. */
const LISTA = (texto: string): Paso => ({ en: '[data-guia="lista"]', titulo: "La lista", texto: `${texto} Cada nombre abre un resultado, uno a la vez. El PDF los trae todos.`, haga: "Toque otro nombre de la lista." });
/** El mapa que acompaña los resultados, siempre a la vista. */
const MAPA = (texto: string): Paso => ({ en: '[data-guia="mapa"]', titulo: "El mapa", texto, haga: "Toque un punto del mapa." });
const REDES: Paso = { en: 'nav[aria-label="Redes"]', titulo: "Las tres redes", texto: "Aire, corrientes hídricas (ríos y quebradas) e hidrometeorología (lluvia, temperatura y nivel). Cada cuadro trae su último dato.", haga: "Toque la red que quiere ver." };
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
      { en: 'nav[aria-label="Red de monitoreo"]', titulo: "El menú", texto: "Panorama resume los 13 municipios. Consulta de datos trae las mediciones. Cumplimiento normativo las compara con la norma. Análisis las interpreta. Informes las entrega en Word." },
      { en: 'nav[aria-label="Panorama"]', titulo: "Las cuatro partes de Panorama", texto: "«Jurisdicción y municipios» es esta pantalla. «Ficha ambiental» reúne todos los temas de un municipio, para imprimir. «Tablero por red» resume el aire, el agua o la lluvia por separado. «Visor» es el mapa con todas las estaciones, para buscar, medir y descargar." },
      { en: '[data-guia="periodo"]', titulo: "Las fechas", texto: "Mandan sobre toda la pantalla: el mapa, las cifras y las tablas corresponden a estas fechas.", haga: "Elija las fechas o deje las que trae." },
      { en: '[aria-label="Vista del mapa"]', titulo: "El tema del mapa", texto: "Cada botón cambia el mapa a un solo tema. «Zonas por visitar» dice dónde ir primero. «Carga contaminante» dice cuántos kilogramos de contaminación lleva el río.", haga: "Toque un tema y mire cómo cambia el mapa." },
      { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Al tocar un municipio, un punto o un número se abre un cuadro con sus datos.", haga: "Toque cualquier municipio." },
      { en: '[data-guia="leyenda"]', titulo: "Los colores", texto: "Aquí se lee lo que significa cada color del tema elegido." },
      { en: '[data-guia="panel"]', titulo: "Las cifras", texto: "Resumen de la jurisdicción o del municipio elegido. El botón con el emblema verde abre su ficha ambiental, lista para imprimir.", haga: "Cambie el municipio en la lista." },
      { en: '[data-guia="interpretacion"]', titulo: "La interpretación", texto: "Explica en palabras lo que muestra el mapa. Cambia con el tema, el municipio y las fechas." },
      { ...LISTA(""), texto: "En Resumen están la situación de cada tema, con el sitio más crítico y el seguimiento, y el estado de cada municipio. En Carga contaminante están el resumen, el exceso de cada punto, la cuenta, el tramo donde aumenta, los trámites cercanos y el escenario. Cada nombre abre uno." },
    ],
  },
  "/red-monitoreo/municipio": {
    nombre: "Ficha ambiental",
    sigue: "/red-monitoreo/panorama",
    pasos: [
      { en: '[data-guia="municipio"]', titulo: "Fechas y municipio", texto: "La ficha reúne el aire, el agua, la lluvia, los incendios y las áreas de conservación de un municipio o de toda la jurisdicción.", haga: "Elija el municipio y las fechas." },
      LISTA("La interpretación, la carga contaminante y su cálculo, el cumplimiento de cada punto y su última medición."),
      { en: '[data-guia="descargas"]', titulo: "Imprimir la ficha", texto: "«Ficha (PDF)» la deja lista para una reunión o una visita." },
    ],
  },
  "/red-monitoreo/tablero": {
    nombre: "Tablero por red",
    sigue: "/red-monitoreo/visor",
    pasos: [
      REDES,
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Primero las fechas y luego el parámetro, que es lo que se mide. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija y pulse «Consultar»." },
      LISTA("El último dato de cada estación o punto, su clasificación y el cambio entre años."),
      DESCARGAS,
    ],
  },
  "/red-monitoreo/visor": {
    nombre: "Visor",
    sigue: "/red-monitoreo",
    pasos: [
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
      REDES,
      { en: FILTROS, titulo: "Lo que se consulta", texto: "Fechas, parámetro (lo que se mide) y estaciones. Lo que sale en gris no tiene datos en esas fechas.", haga: "Elija y pulse «Consultar»." },
      MAPA("Dónde está cada estación consultada. Al tocarla se abre su ficha con el último dato de todo lo que mide."),
      LISTA("Las gráficas, su lectura en palabras y las estaciones."),
      DESCARGAS,
    ],
  },
  "/red-monitoreo/limites": {
    nombre: "Niveles máximos del aire",
    sigue: "/red-monitoreo/rios",
    pasos: [NORMA, { en: FILTROS, titulo: "El año", texto: "La norma del aire se evalúa por año completo.", haga: "Elija el año y pulse el botón." }, LISTA("Si cada estación cumple, la comparación con los niveles que rigen desde 2030 y el cambio entre años."), DESCARGAS],
  },
  "/red-monitoreo/niveles": {
    nombre: "Episodios de contaminación",
    sigue: "/red-monitoreo/rios",
    pasos: [NORMA, { en: FILTROS, titulo: "Fechas, contaminante y estación", texto: "Debajo salen los días en los que el aire llegó a prevención, alerta o emergencia, y cuánto duraron.", haga: "Elija y pulse «Consultar»." }, LISTA("El nivel más alto de cada estación, el registro de episodios y los rangos de la norma."), DESCARGAS],
  },
  "/red-monitoreo/rios": {
    nombre: "Objetivos de calidad del agua",
    sigue: "/red-monitoreo/mineria",
    pasos: [NORMA, { en: FILTROS, titulo: "El río o la quebrada", texto: "Debajo sale si cumple el objetivo de calidad, que es el valor que la CDMB fijó para el agua de cada tramo.", haga: "Elija la corriente y pulse «Consultar»." }, MAPA("Los puntos de muestreo de la corriente, con el color de su resultado. Al tocar uno se abre su ficha."), LISTA("El cumplimiento de la corriente y de sus afluentes, el valor de cada punto de aguas arriba a aguas abajo y el cambio entre años."), DESCARGAS],
  },
  "/red-monitoreo/normativa": { nombre: "Marco normativo", sigue: "/red-monitoreo/mineria", pasos: [NORMA, LISTA("Las normas del aire, las del agua, el objetivo de cada tramo y los índices que no tienen límite.")] },
  "/red-monitoreo/mineria": {
    nombre: "Análisis estadístico",
    sigue: "/red-monitoreo/mineria?vista=inferencia",
    pasos: [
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
      { en: '[aria-label="Tipo de análisis"]', titulo: "Inferencia técnica", texto: "Una inferencia es la explicación más probable de un resultado. Se obtiene al comparar las mediciones con la lluvia, la época del año, otras estaciones y la norma. No prueba la causa." },
      { en: FILTROS, titulo: "Lo que se analiza", texto: "Fechas, parámetro (lo que se mide) y estación.", haga: "Elija y pulse «Analizar»." },
      { en: '[data-guia="lista"]', titulo: "La lista de inferencias", texto: "«Resumen» trae la conclusión de todas. Los demás nombres abren una sola, con su evidencia.", haga: "Toque un nombre." },
      { en: '[data-guia="resultado"]', titulo: "Cómo se lee", texto: "Cada inferencia trae su conclusión, las cifras que la respaldan y la gráfica. «Ver análisis» lleva a las cifras de donde salió." },
    ],
  },
  "/red-monitoreo/avanzado/metodos": { nombre: "Fuentes y métodos", sigue: "/red-monitoreo/informes", pasos: [PESTANAS_MINERIA, LISTA("De dónde sale la información de cada análisis, cómo se calcula y cuánto se puede equivocar.")] },
  "/red-monitoreo/ayuda": { nombre: "Ayuda", sigue: "/red-monitoreo/panorama", pasos: [{ en: '[data-guia="lista"]', titulo: "Los temas", texto: "La ayuda está agrupada por temas. Al tocar un tema se abren sus explicaciones, y cada una sale aquí al lado.", haga: "Toque «Primeros pasos»." }] },
  "/red-monitoreo/avanzado/hallazgos": { nombre: "Hallazgos del mes", sigue: "/red-monitoreo/avanzado/incendios", pasos: [PESTANAS_MINERIA, { ...MES, texto: "Debajo sale, por cada red, lo que se apartó de lo usual en ese mes y las estaciones que conviene revisar primero." }, LISTA("Los hallazgos de cada red y la comparación con los años anteriores.")] },
  "/red-monitoreo/avanzado/incendios": { nombre: "Incendios y calidad del aire", sigue: "/red-monitoreo/avanzado/pronostico", pasos: [PESTANAS_MINERIA, { en: FILTROS, titulo: "Fechas y contaminante", texto: "El mapa de abajo muestra dónde hubo incendios, con la vereda, la fecha y la hora, y si el aire empeoró esos días.", haga: "Elija y pulse el botón." }, MAPA("Cada punto rojo es un incendio que detectó el satélite, y los verdes son las estaciones del aire."), LISTA("El cambio del aire según los incendios y los días en que el aire empeoró.")] },
  "/red-monitoreo/avanzado/pronostico": { nombre: "Pronóstico del aire", sigue: "/red-monitoreo/avanzado/simulador", pasos: [PESTANAS_MINERIA, { en: FILTROS, titulo: "Contaminante y estación", texto: "Debajo sale qué tan probable es que el aire supere el nivel que permite la norma en los próximos días, con su margen de error.", haga: "Elija y pulse el botón." }, LISTA("El pronóstico de cada estación y qué tan confiable ha sido.")] },
  "/red-monitoreo/avanzado/simulador": { nombre: "Simulador del ICA7", sigue: "/red-monitoreo/informes", pasos: [PESTANAS_MINERIA, { en: FILTROS, titulo: "La corriente y las fechas", texto: "El ICA7 es la nota de la calidad del agua, de 0 a 1. Debajo se fija cuánto bajaría la contaminación y sale la nota que tendría el agua.", haga: "Elija la corriente y pulse el botón." }, LISTA("Los controles para bajar la contaminación, las variables del punto y el efecto aguas abajo.")] },
  "/red-monitoreo/avanzado/procesamiento": { nombre: "Procesamiento de datos", sigue: "/red-monitoreo/informes", pasos: [PESTANAS_MINERIA, LISTA("Cuántos datos hay cargados, cómo se procesan y qué técnicas se aplican.")] },
  "/red-monitoreo/satelite": { nombre: "Lluvia por satélite", sigue: "/red-monitoreo/satelite/temperatura", pasos: [SATELITE, MES, { en: '[data-guia="mapa"]', titulo: "El mapa", texto: "Compara la lluvia de cada municipio con lo normal del mes." }, LISTA("La lluvia de cada municipio, los últimos 24 meses y lo que midieron las estaciones.")] },
  "/red-monitoreo/satelite/temperatura": { nombre: "Temperatura", sigue: "/red-monitoreo/satelite/viento", pasos: [SATELITE, MES, LISTA("La temperatura de cada municipio, los últimos 24 meses y lo que midieron las estaciones.")] },
  "/red-monitoreo/satelite/viento": { nombre: "Viento", sigue: "/red-monitoreo/satelite/polvo", pasos: [SATELITE, { ...MES, texto: "En cada rosa, el gajo más largo apunta hacia donde vino el viento la mayor parte del tiempo." }, LISTA("El viento medido en cada estación y el de la región según la NASA.")] },
  "/red-monitoreo/satelite/polvo": { nombre: "Polvo y aerosoles", sigue: "/red-monitoreo/informes", pasos: [SATELITE, MES, LISTA("El polvo de cada día y de cada mes, y los aerosoles.")] },
  "/red-monitoreo/informes": {
    nombre: "Informes",
    sigue: "/red-monitoreo/mis-informes",
    pasos: [
      { en: '[data-guia="contenido"] nav[aria-label="Informes"]', titulo: "Los informes", texto: "El del aire, el de las corrientes hídricas y la lámina semanal del aire.", haga: "Toque el que necesita." },
      { en: FILTROS, titulo: "El contenido", texto: "Las fechas y las estaciones que entran en el informe. Debajo sale su contenido, para revisarlo antes de descargarlo.", haga: "Elija y pulse el botón." },
      { ...LISTA(""), texto: "Las partes del informe. Cada nombre abre una, y el archivo de Word las trae todas." },
    ],
  },
  "/red-monitoreo/informes/semanal": { nombre: "Reporte semanal", pasos: [{ en: '[data-guia="contenido"] nav[aria-label="Informes"]', titulo: "Los informes", texto: "El del aire, el de las corrientes hídricas y la lámina semanal del aire." }, { en: FILTROS, titulo: "La semana", texto: "Debajo sale la lámina con el estado del aire de esa semana.", haga: "Elija la semana y pulse el botón." }] },
  "/red-monitoreo/mis-informes": {
    nombre: "Mis informes",
    sigue: "/red-monitoreo/mis-informes/tablero",
    pasos: [
      { en: '[data-guia="nuevo-informe"]', titulo: "Nuevo informe", texto: "Abre el Constructor de informes, con plantillas ya armadas: el resumen de la jurisdicción, el aire, los ríos, los objetivos de calidad, la carga contaminante, los incendios y la lluvia." },
      { en: '[data-guia="guardados"]', titulo: "Los guardados", texto: "Solo usted los ve. Al abrir uno, sus gráficas se calculan con los datos más recientes.", haga: "Toque un nombre para abrirlo." },
    ],
  },
  "/red-monitoreo/mis-informes/tablero": {
    nombre: "Constructor de informes",
    pasos: [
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
    pasos: [{ en: FILTROS, titulo: "Lo que muestra la gráfica", texto: "Las fechas, lo que se mide, las estaciones y la forma de la gráfica. Debajo salen la gráfica y sus datos.", haga: "Cambie lo que necesite y pulse el botón." }],
  },
};

export const claveGuia = (ruta: string, vista: string | null) => (ruta === "/red-monitoreo/mineria" && vista === "inferencia" ? `${ruta}?vista=inferencia` : ruta);
export const selector = (en: string) => en.replace(/^>> /, '[data-guia="contenido"] ');
