/** Documentación de «Análisis avanzado»: de dónde sale la información de cada función, cómo se calcula, su margen de error y sus límites. */

export type Fuente = { nombre: string; entidad: string; lee: string; actualiza: string; condiciones?: string; enlace?: string };
export type Metodo = {
  clave: string;
  nombre: string;
  ruta: string;
  objeto: string;
  /** Qué hace, de dónde sale y qué no hace, en prosa: abre la pantalla de la función. */
  descripcion: string[];
  fuentes: Fuente[];
  calculo: string[];
  formulas?: { latex: string; explica: string }[];
  grafica: string;
  error: string[];
  limitaciones: string[];
};

const ORACLE = "Base de datos Oracle de la CDMB, copiada al SIC";
const DIARIA = "El SIC la consulta una vez al día. El aire se carga en Oracle por meses.";

const RED_AIRE: Fuente = {
  nombre: "Sistema de Vigilancia de Calidad del Aire (SVCA)",
  entidad: ORACLE,
  lee: "Promedio diario de PM2.5 y PM10, máximos diarios de 8 horas y de 1 hora de los gases, y número de horas válidas de cada día.",
  actualiza: DIARIA,
};
const RED_AGUA = (lee: string): Fuente => ({ nombre: "Red de monitoreo de corrientes hídricas", entidad: ORACLE, lee, actualiza: "El SIC la consulta una vez al día. Los puntos se muestrean por campañas, por lo general dos al año." });
const RED_LLUVIA: Fuente = { nombre: "Red hidrometeorológica y estaciones automáticas", entidad: ORACLE, lee: "Precipitación total de cada día.", actualiza: DIARIA };

export const METODOS: Metodo[] = [
  {
    clave: "pronostico",
    nombre: "Pronóstico del aire",
    ruta: "/red-monitoreo/avanzado/pronostico",
    objeto: "Estima la concentración diaria y el ICA del aire de cada estación, desde el último dato medido y hasta cinco días adelante.",
    descripcion: [
      "El pronóstico parte de lo que ya midió cada estación del SVCA y de un modelo mundial de la atmósfera, CAMS, que Copernicus publica dos veces al día. El SIC compara los dos durante los años en común, aprende la diferencia entre el modelo y cada estación, y con esa corrección estima el PM2.5, el PM10 o el ozono de los próximos días.",
      "Antes de publicar una estación, el SIC mide el error con días que ya ocurrieron. Si el modelo no reduce el error 10 % o más frente a usar solo la temporada del año, la estación queda sin pronóstico.",
    ],
    fuentes: [
      RED_AIRE,
      {
        nombre: "CAMS, modelo global de composición de la atmósfera",
        entidad: "Servicio de Vigilancia Atmosférica de Copernicus, Unión Europea",
        lee: "Concentración horaria de PM2.5, PM10 y ozono desde agosto de 2022 y su pronóstico a cinco días, en la celda que cubre Bucaramanga y su área metropolitana.",
        actualiza: "Copernicus lo publica cada 12 horas. El SIC lo consulta cada 6.",
        condiciones: "Se obtiene por la interfaz pública de Open-Meteo, gratuita para uso no comercial, con licencia CC BY 4.0.",
        enlace: "https://open-meteo.com/en/docs/air-quality-api",
      },
      { nombre: "Resolución 2254 de 2017", entidad: "Ministerio de Ambiente", lee: "Niveles máximos permisibles y puntos de corte del ICA del aire.", actualiza: "Cuando se expide una norma nueva." },
    ],
    calculo: [
      "Las horas del modelo se resumen como en la norma: promedio de 24 horas en PM10 y PM2.5, y mayor media de 8 horas en ozono.",
      "En cada estación se ajusta una regresión entre lo que midió y lo que decía el modelo esos mismos días, con el ciclo anual. Así se corrige la diferencia entre la celda del modelo y el sitio de la estación.",
      "El ajuste se comprueba mes a mes: cada mes se estima solo con los días anteriores a él y se compara con lo medido.",
      "La estación se publica si el modelo reduce el error 10 % o más frente a usar solo la temporada del año (el mismo ajuste sin el modelo). Si no lo logra, no se muestra pronóstico.",
      "El intervalo y la probabilidad de superar el límite salen de los errores de esa comprobación.",
    ],
    formulas: [
      { latex: String.raw`\ln C_e = a + b\,\ln C_m + c\,\sin\!\left(\tfrac{2\pi d}{365{,}25}\right) + e\,\cos\!\left(\tfrac{2\pi d}{365{,}25}\right)`, explica: "Cₑ: concentración estimada en la estación; Cₘ: concentración del modelo; d: día del año; a, b, c, e: coeficientes de la estación, por mínimos cuadrados." },
      { latex: String.raw`\text{Reducción del error}=1-\frac{\sum|C_e-C|}{\sum|C_t-C|}`, explica: "C: concentración medida; Cₜ: concentración con solo la temporada. Cero indica que el modelo no aporta y uno, que no hay error." },
    ],
    grafica: "La línea negra es lo medido y la azul, lo estimado. La franja azul es el intervalo que contuvo 8 de cada 10 días comprobados. La línea roja es el nivel máximo permisible y la vertical, el día de hoy.",
    error: [
      "La tabla «Margen de error medido» da el error medio de cada estación, calculado con días que ya se midieron. Se actualiza con cada sincronización.",
      "El archivo histórico del modelo reúne sus primeras horas de pronóstico. El error a cuatro o cinco días es mayor que el de la tabla, y no se puede medir con esta fuente.",
      "Incertidumbre expandida de los equipos, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5 y ±1,78 en ozono.",
    ],
    limitaciones: [
      "Es una estimación. No reemplaza las mediciones ni el ICA oficial, y no sirve para declarar prevención, alerta o emergencia.",
      "Cada celda del modelo mide unos 45 km. No distingue barrios ni fuentes cercanas a la estación, como el tráfico o una obra.",
      "Los días extremos se subestiman con más frecuencia que los normales, porque hay pocos episodios con los cuales ajustar.",
      "El aire se carga en Oracle por meses. Entre el último dato y hoy, la estimación no se puede comparar todavía con lo medido.",
      "Depende de una fuente externa. Si no responde, la pantalla lo indica y no muestra valores anteriores como si fueran actuales.",
    ],
  },
  {
    clave: "simulador",
    nombre: "Simulador del ICA7",
    ruta: "/red-monitoreo/avanzado/simulador",
    objeto: "Calcula cómo cambiaría la calidad del agua de una corriente si se redujera la contaminación en uno de sus puntos.",
    descripcion: [
      "El simulador no reproduce el caudal ni el movimiento del agua. Toma las muestras que la CDMB ya midió en los puntos de una corriente y calcula de nuevo el índice de calidad del agua de siete variables (ICA7) como si la contaminación hubiera sido menor. Usted elige el punto intervenido y el porcentaje que se reduce de cada variable: DQO, coliformes fecales, sólidos suspendidos, conductividad, nutrientes o déficit de oxígeno.",
      "Con esa reducción, el SIC muestra el ICA7 medido y el simulado de cada punto, la categoría a la que llegaría, el efecto en los puntos aguas abajo, la reducción mínima para subir de categoría y qué concentraciones quedarían dentro del objetivo de calidad del tramo.",
      "Las muestras provienen de la red de corrientes hídricas de la CDMB, guardada en Oracle. La fórmula del ICA7 es la del IDEAM y los objetivos de calidad son los adoptados por la CDMB para cada tramo. El resultado es un escenario de referencia: no indica qué obra se necesita ni en cuánto tiempo se lograría.",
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
      "El subíndice de la DQO cambia por escalones, en 20, 25, 40 y 80 mg/L. Una reducción que no cruza un escalón no modifica el ICA7.",
      "El subíndice de nutrientes depende de la relación entre nitrógeno y fósforo. Reducir uno solo puede bajar el ICA7.",
      "Los valores por debajo del límite de detección se toman iguales a ese límite.",
    ],
  },
  {
    clave: "hallazgos",
    nombre: "Hallazgos del mes",
    ruta: "/red-monitoreo/avanzado/hallazgos",
    objeto: "Reúne lo más relevante de las tres redes en un mes: excedencias, récords, cambios de categoría, anomalías y falta de datos.",
    descripcion: [
      "Cada mes el SIC compara los datos de las tres redes con la norma y con la historia de cada estación, y reúne en una sola lista lo que se sale de lo usual: días sobre el límite, valores récord, meses muy distintos de su promedio, cambios de categoría del ICA7 y estaciones con pocos datos.",
      "La información proviene de las bases de la CDMB en Oracle y no usa fuentes externas. Las reglas son fijas y se publican más abajo. Indican qué es inusual, no su causa.",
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
