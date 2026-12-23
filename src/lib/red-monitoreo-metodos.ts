/** Documentación de «Análisis avanzado»: de dónde sale la información de cada función, cómo se calcula, su margen de error y sus límites. */

export type Fuente = { nombre: string; entidad: string; lee: string; actualiza: string; condiciones?: string; enlace?: string };
export type Metodo = {
  clave: string;
  nombre: string;
  ruta: string;
  objeto: string;
  /** Qué calcula, de dónde sale y qué no hace, en prosa: abre la pantalla y empieza por el nombre de la función. */
  descripcion: string[];
  fuentes: Fuente[];
  calculo: string[];
  formulas?: { latex: string; explica: string }[];
  grafica: string;
  error: string[];
  limitaciones: string[];
};

const BASE_CDMB = "Base de datos institucional de la CDMB, copiada al SIC";
const DIARIA = "El SIC la consulta una vez al día. Los datos del aire se validan y se cargan por meses.";

const LIMITES: Fuente = { nombre: "Límites de los 13 municipios", entidad: "OpenStreetMap, los mismos del Visor de la Red de Monitoreo", lee: "Contorno de cada municipio de la jurisdicción.", actualiza: "Sin actualización periódica." };
const RED_AIRE: Fuente = {
  nombre: "Sistema de Vigilancia de Calidad del Aire (SVCA)",
  entidad: BASE_CDMB,
  lee: "Promedio diario de PM2.5 y PM10, máximos diarios de 8 horas y de 1 hora de los gases, y número de horas válidas de cada día.",
  actualiza: DIARIA,
};
const RED_AGUA = (lee: string): Fuente => ({ nombre: "Red de monitoreo de corrientes hídricas", entidad: BASE_CDMB, lee, actualiza: "El SIC la consulta una vez al día. Los puntos se muestrean por campañas, por lo general dos al año." });
const RED_LLUVIA: Fuente = { nombre: "Red hidrometeorológica y estaciones de calidad del aire", entidad: BASE_CDMB, lee: "Precipitación total de cada día.", actualiza: DIARIA };

const INCENDIOS: Fuente = {
  nombre: "FIRMS, incendios activos por satélite",
  entidad: "NASA, satélite NOAA-20, sensor VIIRS de 375 m",
  lee: "Fecha, hora, coordenadas, confianza y tipo de cada punto de calor en Colombia y Venezuela. Se cuentan los de vegetación en los 13 municipios de la jurisdicción de la CDMB y hasta 300 km de su límite, sin los de confianza baja.",
  actualiza: "Archivo definitivo de 2022 a 2025, que la NASA amplía cada año. Los últimos siete días se consultan cada tres horas.",
  condiciones: "Datos abiertos, de uso libre con mención de la fuente.",
  enlace: "https://firms.modaps.eosdis.nasa.gov/",
};

export const METODOS: Metodo[] = [
  {
    clave: "pronostico",
    nombre: "Pronóstico del aire",
    ruta: "/red-monitoreo/avanzado/pronostico",
    objeto: "Estima el ICA del aire de cada estación para hoy y los cuatro días siguientes, a partir de los incendios que detecta el satélite en la jurisdicción de la CDMB y su entorno.",
    descripcion: [
      "El pronóstico del aire se basa en los incendios de los 13 municipios de la jurisdicción de la CDMB y de su entorno. El humo de la vegetación quemada viaja cientos de kilómetros y tarda varios días en dispersarse. Por eso los incendios de hoy anuncian parte del material particulado de los próximos días. El SIC lee cada tres horas los puntos de calor que detecta un satélite de la NASA en la jurisdicción y hasta 300 km de su límite, los compara con lo que han medido las estaciones de la CDMB desde 2022 y estima la concentración de cada una.",
      "Antes de publicar, el SIC mide cuánto se equivoca con días que ya ocurrieron. Si los incendios no reducen el error 10 % o más frente a usar solo la temporada del año, ese día o esa estación quedan sin pronóstico. El margen de error de cada estación está en la pantalla.",
      "Las mediciones provienen del SVCA, y los incendios del sistema FIRMS de la NASA, de acceso abierto. Se probó también el modelo mundial de Copernicus y se descartó: con los datos de la CDMB de 2022 a 2026 solo reducía el error entre 2 y 5 %.",
    ],
    fuentes: [RED_AIRE, INCENDIOS, LIMITES, { nombre: "Resolución 2254 de 2017", entidad: "Ministerio de Ambiente", lee: "Niveles máximos permisibles y puntos de corte del ICA del aire.", actualiza: "Cuando se expide una norma nueva." }],
    calculo: [
      "Se suman las detecciones de cinco días en dos zonas: la jurisdicción con los 100 km que la rodean, y la franja entre 100 y 300 km de su límite.",
      "En cada estación se ajusta una regresión entre la concentración diaria, esos dos conteos y el ciclo anual. Hay un ajuste para cada día de anticipación, que usa solo los incendios conocidos hasta la víspera.",
      "El ajuste se comprueba mes a mes: cada mes se estima solo con los meses anteriores a él y se compara con lo medido.",
      "Se publica el día en que los incendios reducen el error 10 % o más frente al mismo ajuste sin ellos.",
      "El intervalo y la probabilidad de superar el límite salen de los errores de esa comprobación.",
    ],
    formulas: [
      { latex: String.raw`\ln C = T_d + e\,\ln(1+F_{100}) + f\,\ln(1+F_{300})`, explica: "C: concentración estimada; T: ciclo anual; F₁₀₀ y F₃₀₀: detecciones de cinco días hasta 100 km del límite de la jurisdicción, incluida ella, y entre 100 y 300 km; e, f: coeficientes de la estación, por mínimos cuadrados." },
      { latex: String.raw`T_d = a + b\,\sin\!\left(\tfrac{2\pi d}{365{,}25}\right) + c\,\cos\!\left(\tfrac{2\pi d}{365{,}25}\right)`, explica: "d: día del año; a, b, c: coeficientes de la estación, ajustados junto con los anteriores." },
      { latex: String.raw`\text{Reducción del error}=1-\frac{\sum|C_e-C|}{\sum|C_t-C|}`, explica: "C: concentración medida; Cₑ: estimada; Cₜ: estimada con solo la temporada. Cero indica que los incendios no aportan." },
    ],
    grafica: "La línea negra es lo medido y la azul, lo que se habría pronosticado la víspera. Entre más juntas, mejor es el pronóstico. La línea roja es el nivel máximo permisible.",
    error: [
      "La tabla «Error de estimación según la anticipación» da el error medio de cada estación y crece con la anticipación. Se actualiza con cada sincronización.",
      "En PM2.5, con los datos de septiembre de 2022 a diciembre de 2025, el error del mismo día fue de ±2,6 a ±3,3 µg/m³ y a cuatro días, de ±3,3 a ±4,0.",
      "El intervalo publicado contiene cerca de 3 de cada 4 días comprobados, algo menos que los 8 de cada 10 que busca.",
      "Incertidumbre expandida de los equipos, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5 y ±1,78 en ozono.",
    ],
    limitaciones: [
      "Es una estimación. No reemplaza las mediciones ni el ICA oficial, y no sirve para declarar prevención, alerta o emergencia.",
      "Supone que los incendios siguen parecidos. No prevé los que aún no empiezan ni usa pronóstico de lluvia o de viento.",
      "No distingue el tráfico, la industria ni las obras cercanas a cada estación. Un aumento por esas causas no se anticipa.",
      "Los valores extremos se quedan cortos: en marzo de 2024 el promedio medido fue mayor que el estimado.",
      "La comprobación llega hasta el último año que publicó la NASA. Con 2026 se repetirá cuando salga ese archivo.",
      "Si la NASA no responde, la pantalla lo indica y no publica pronóstico.",
    ],
  },
  {
    clave: "incendios",
    nombre: "Incendios por satélite",
    ruta: "/red-monitoreo/avanzado/incendios",
    objeto: "Muestra los incendios de vegetación en los 13 municipios de la jurisdicción y en su entorno, y en qué días altos de material particulado pudieron influir.",
    descripcion: [
      "Incendios por satélite usa los puntos de calor que un satélite de la NASA registra dos veces al día. El SIC cuenta los que caen en cada uno de los 13 municipios donde la CDMB es autoridad ambiental y los que ocurren hasta 300 km del límite de la jurisdicción, porque su humo también llega. Luego los compara con el PM2.5 o el PM10 que midieron las estaciones de la CDMB esos mismos días.",
      "Para cada periodo en que el aire estuvo muy por encima de lo habitual de su mes, la pantalla dice cuántas estaciones subieron a la vez, cuántos incendios hubo en los cinco días anteriores y si ese número fue alto para la época. Si subió toda la red y hubo muchos incendios, el caso es compatible con humo de la región. Si no los hubo, la causa hay que buscarla en otra parte.",
      "La coincidencia no prueba la causa. El tiempo seco favorece los incendios y también dificulta que el aire se limpie, por lo que cada caso debe confirmarse con el análisis del SVCA.",
    ],
    fuentes: [RED_AIRE, INCENDIOS, LIMITES],
    calculo: [
      "Lo habitual es la mediana de la estación en ese mes del año, con todos los años de la serie.",
      "Un día es alto si la red supera lo habitual en 50 % o más, en promedio de las estaciones que midieron, con dos estaciones o más.",
      "Cada detección se asigna al municipio donde cae. La distancia de las demás se mide en línea recta desde el límite de la jurisdicción.",
      "Los incendios de cada día son las detecciones de ese día y de los cuatro anteriores, en la jurisdicción y hasta 300 km. Se comparan con los demás días del mismo mes calendario.",
      "Compatible con incendios: más detecciones que en 8 de cada 10 días del mes. Sin señal: menos que en la mitad de los días. Entre los dos, no concluyente.",
      "La relación de toda la serie se mide con la correlación de Spearman, después de descontar la temporada.",
    ],
    formulas: [{ latex: String.raw`v_t=\exp\!\left(\frac{1}{n}\sum_{i=1}^{n}\ln\frac{C_{i,t}}{\tilde{C}_{i,m}}\right)`, explica: "v: veces lo habitual; C: concentración de la estación i en el día t; C̃: mediana de esa estación en el mes m; n: estaciones que midieron ese día." }],
    grafica: "En las barras, hacia la derecha el aire estuvo peor que lo habitual y hacia la izquierda, mejor. Si los incendios no influyeran, las cinco barras serían parecidas.",
    error: [
      "Con el PM2.5 de la CDMB de 2022 a 2025, la correlación sin la temporada fue de 0,74 de enero a abril y de 0,49 de mayo a diciembre. El valor vigente está en la pantalla.",
      "Descontadas también la lluvia y la humedad del modelo ERA5, la correlación de todo el año bajó de 0,56 a 0,42: una parte se debe al tiempo seco y otra no.",
      "El sensor distingue áreas de unos 375 m. Las nubes y el humo denso ocultan incendios, por lo que el conteo es un mínimo.",
    ],
    limitaciones: [
      "Una detección cerca del límite entre dos municipios puede quedar asignada al vecino: el contorno está simplificado a unos 200 m y el sensor distingue áreas de unos 375 m.",
      "Muestra coincidencia, no causa. No mide el humo ni la composición de las partículas.",
      "Una detección es un punto de calor en un paso del satélite. Un incendio grande suma muchas y uno pequeño o breve puede no aparecer.",
      "No usa la dirección del viento. En las pruebas, seguir la trayectoria del aire no mejoró el resultado frente a contar los incendios por distancia.",
      "El archivo de 2026 aún no está publicado. Los días altos de ese año quedan sin lectura hasta que la NASA lo entregue.",
      "Las teas de gas, la industria y otras fuentes fijas de calor se excluyen según la clasificación de la NASA.",
    ],
  },
  {
    clave: "simulador",
    nombre: "Simulador del ICA7",
    ruta: "/red-monitoreo/avanzado/simulador",
    objeto: "Calcula cómo cambiaría la calidad del agua de una corriente de la jurisdicción si se redujera la contaminación en uno de sus puntos.",
    descripcion: [
      "El simulador del ICA7 toma las muestras que la CDMB ya midió en las corrientes de los 13 municipios de su jurisdicción y calcula de nuevo el índice de calidad del agua de siete variables (ICA7) como si la contaminación hubiera sido menor. Usted elige el punto intervenido y el porcentaje que se reduce de cada variable: DQO, coliformes fecales, sólidos suspendidos, conductividad, nutrientes o déficit de oxígeno. No reproduce el caudal ni el movimiento del agua.",
      "Con esa reducción, el SIC muestra el ICA7 medido y el simulado de cada punto, la categoría a la que llegaría, el efecto en los puntos aguas abajo, la reducción mínima para subir de categoría y qué concentraciones quedarían dentro del objetivo de calidad del tramo.",
      "Las muestras provienen de la red de corrientes hídricas de la CDMB. La fórmula del ICA7 es la del IDEAM y los objetivos de calidad son los adoptados por la CDMB para cada tramo. El resultado es un escenario de referencia: no indica qué obra se necesita ni en cuánto tiempo se lograría.",
    ],
    fuentes: [
      RED_AGUA("DQO, DBO5, coliformes fecales, sólidos suspendidos, conductividad, nitrógeno y fósforo totales, pH y saturación de oxígeno de cada muestra."),
      {
        nombre: "Índice de calidad del agua en corrientes superficiales (ICA)",
        entidad: "IDEAM, hoja metodológica",
        lee: "Pesos, subíndices y categorías del ICA de siete variables (ICA7).",
        actualiza: "Documento técnico, sin actualización periódica.",
      },
      {
        nombre: "Objetivos de calidad por tramo",
        entidad: "CDMB, acuerdos y resoluciones de cada corriente",
        lee: "Valor máximo o mínimo de cada parámetro y uso del agua del tramo.",
        actualiza: "Cuando se expide una norma nueva.",
      },
    ],
    calculo: [
      "A cada muestra del periodo se le aplica la reducción elegida y se calcula de nuevo su ICA7. El resultado del punto es la mediana de sus muestras.",
      "La cantidad que se reduce en un punto se resta también en los siguientes, aguas abajo. Si allí la concentración es mayor, la diferencia proviene de otras descargas y se deja igual, por lo que el efecto se atenúa.",
      "El efecto pasa de un punto al siguiente solo si las campañas de los dos suben y bajan juntas: correlación de Spearman de 0,3 o más, significativa (p < 0,05) y con ocho campañas o más. De lo contrario, se detiene en ese punto.",
      "En el oxígeno se reduce el déficit, es decir, lo que le falta a la saturación para llegar al 100 %.",
    ],
    formulas: [
      { latex: String.raw`r_{i+1}=r_i\cdot\min\!\left(1,\ \frac{C_i}{C_{i+1}}\right)`, explica: "r: reducción en cada punto; C: mediana de la concentración; i: punto, contado hacia aguas abajo." },
      { latex: String.raw`\mathrm{ICA7}=\sum_{j=1}^{7} w_j\, I_j\big(C_j\,(1-r_j)\big)`, explica: "w: peso de la variable; I: su subíndice; C: valor medido en la muestra." },
    ],
    grafica: "Cada fila es un punto de monitoreo, de aguas arriba a aguas abajo. El círculo blanco es el ICA7 medido y el círculo lleno, el simulado. La línea delgada une el valor más bajo y el más alto de las muestras simuladas. Las franjas de fondo son las categorías del ICA7.",
    error: [
      "La línea delgada de cada punto muestra cuánto varía el resultado entre campañas. Con dos o tres muestras, esa variación está poco representada.",
      "El cálculo del ICA7 se comparó con el Informe Anual de Calidad de Agua 2025 de la CDMB: 200 de 218 resultados son iguales con dos decimales.",
      "La correlación entre cada punto y el siguiente se publica en la tabla de traslado. Entre más cerca de 1, más confiable es el efecto aguas abajo.",
    ],
    limitaciones: [
      "Es un escenario, no un pronóstico. Muestra el resultado de una reducción supuesta, sin indicar cómo lograrla ni cuánto tardaría.",
      "No usa caudales, porque la red no los registra en las mismas muestras. Por eso no calcula cargas en kilogramos por día ni la dilución de cada afluente.",
      "Reducir la DQO no aumenta el oxígeno en la simulación. Los dos se mueven por separado.",
      "El subíndice de la DQO cambia por escalones, en 20, 25, 40 y 80 mg/L. Una reducción que no cruza un escalón no modifica el ICA7. Los coliformes fecales por encima de 1.600 NMP/100 mL y la conductividad por encima de 271 µS/cm tampoco lo modifican. Debajo de cada control se indica cuando esto ocurre.",
      "El subíndice de nutrientes depende de la relación entre nitrógeno y fósforo. Reducir uno solo puede bajar el ICA7.",
      "Los valores por debajo del límite de detección se toman iguales a ese límite.",
    ],
  },
  {
    clave: "hallazgos",
    nombre: "Hallazgos del mes",
    ruta: "/red-monitoreo/avanzado/hallazgos",
    objeto: "Reúne lo más relevante de las tres redes de la jurisdicción en un mes: excedencias, récords, cambios de categoría, anomalías y falta de datos.",
    descripcion: [
      "Los hallazgos del mes comparan los datos de las tres redes de monitoreo, en los 13 municipios de la jurisdicción de la CDMB, con la norma y con la historia de cada estación, y reúnen en una sola lista lo que se sale de lo usual: días sobre el límite, valores récord, meses muy distintos de su promedio, cambios de categoría del ICA7 y estaciones con pocos datos.",
      "La información proviene de las bases de datos de la CDMB y no usa fuentes externas. Las reglas son fijas y se publican más abajo. Indican qué es inusual, no su causa.",
    ],
    fuentes: [RED_AIRE, RED_AGUA("ICA7 de cada muestra, calculado por el SIC."), RED_LLUVIA],
    calculo: [
      "Excedencia: uno o más días sobre el nivel máximo permisible de la Resolución 2254 de 2017.",
      "Récord: el promedio o el total del mes es el más alto o el más bajo de ese mismo mes en la estación, con cinco años anteriores o más.",
      "Anomalía: el mes se aparta 25 % o más del promedio del mismo mes en los años anteriores, con tres años o más.",
      "Cambio de categoría: el ICA7 de la muestra queda en una categoría distinta a la de la mediana de las muestras anteriores del punto, con cuatro muestras anteriores o más.",
      "Falta de datos: la estación midió en el mes o en los tres anteriores, y tiene dato válido en menos del 75 % de los días del mes.",
      "Los hallazgos se ordenan en ese orden y, dentro de cada tipo, por la magnitud del cambio.",
    ],
    grafica: "Cada barra es la diferencia porcentual entre el mes y su promedio histórico en una estación. Hacia la derecha el valor es mayor que el promedio y hacia la izquierda, menor. En gris, las diferencias menores de 25 %.",
    error: [
      "Incertidumbre expandida de los equipos del aire, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5; ±1,78 en ozono; ±2,64 en NO2; ±1,80 en SO2 y ±96 en CO. Una excedencia por un margen menor no es concluyente.",
      "Un mes con dato en el 75 % de los días puede diferir del promedio real por los días que faltan.",
      "El promedio histórico del PM2.5 se apoya en pocos años, porque la serie empieza en septiembre de 2022.",
    ],
    limitaciones: [
      "Las reglas son fijas y las mismas para todas las estaciones. Indican qué es inusual, no su causa.",
      "Sin un mes elegido, cada red usa su último mes completo, que puede ser distinto. El mes analizado se indica en cada una.",
      "En corrientes, una sola muestra representa el día en que se tomó, no todo el mes.",
    ],
  },
];

export const metodo = (clave: string) => METODOS.find((m) => m.clave === clave)!;
