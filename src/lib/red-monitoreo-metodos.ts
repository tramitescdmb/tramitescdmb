/** Documentación de «Análisis avanzado»: de dónde sale la información de cada función, cómo se calcula, su margen de error y sus límites. */

export type Fuente = { nombre: string; entidad: string; lee: string; actualiza: string; condiciones?: string; enlace?: string };
export type Metodo = {
  clave: string;
  nombre: string;
  ruta: string;
  objeto: string;
  /** Abre la pantalla: qué toma, qué hace, qué entrega y para qué le sirve a la autoridad ambiental. El detalle va al final. */
  esquema: { entrada: string; calculo: string; resultado: string; aplicacion: string };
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
  entidad: "NASA. Satélite NOAA-20, operado por la NOAA. Sensor VIIRS de 375 m, colección 2",
  lee: "Fecha, hora, coordenadas, confianza y tipo de cada punto de calor en Colombia y Venezuela. Se cuentan los de vegetación en los 13 municipios de la jurisdicción de la CDMB y hasta 300 km de su límite, sin los de confianza baja.",
  actualiza: "Últimos siete días: archivo de Suramérica (J1_VIIRS_C2_South_America_7d.csv), consultado cada tres horas. De 2022 a 2025: archivos anuales de Colombia y Venezuela, que la NASA amplía al terminar cada año.",
  condiciones: "Datos abiertos, de uso libre con mención de la fuente.",
  enlace: "https://firms.modaps.eosdis.nasa.gov/",
};

export const METODOS: Metodo[] = [
  {
    clave: "pronostico",
    nombre: "Pronóstico del aire",
    ruta: "/red-monitoreo/avanzado/pronostico",
    objeto: "Estima cómo puede estar el aire en cada estación hoy y los cuatro días siguientes. No es una medición: el SVCA carga sus datos por meses. El cálculo parte de los incendios que el satélite NOAA-20 detectó hasta ayer en la jurisdicción de la CDMB y su entorno (sensor VIIRS, sistema FIRMS de la NASA).",
    esquema: {
      entrada: "Incendios que detectó el satélite hasta ayer, y promedios diarios de PM2.5, PM10 u ozono que midió el SVCA de 2022 a 2025.",
      calculo: "Con los años medidos se establece cuánto cambia cada estación según los incendios de los cinco días anteriores y la época del año (regresión). Esa relación se aplica a los incendios recientes.",
      resultado: "ICA del aire estimado para hoy y los cuatro días siguientes, con su intervalo y la probabilidad de superar la norma.",
      aplicacion: "Anticipar días de concentración alta por humo de incendios. No reemplaza la medición ni declara niveles de alerta.",
    },
    fuentes: [RED_AIRE, INCENDIOS, LIMITES, { nombre: "Resolución 2254 de 2017", entidad: "Ministerio de Ambiente", lee: "Niveles máximos permisibles y puntos de corte del ICA del aire.", actualiza: "Cuando se expide una norma nueva." }],
    calculo: [
      "Se suman las detecciones de cinco días en dos zonas: la jurisdicción con los 100 km que la rodean, y la franja entre 100 y 300 km de su límite.",
      "En cada estación se ajusta una regresión entre la concentración diaria, esos dos conteos y el ciclo anual. Hay un ajuste para cada día de anticipación, que usa solo los incendios conocidos hasta la víspera.",
      "El ajuste se comprueba mes a mes: cada mes se estima solo con los meses anteriores a él y se compara con lo medido.",
      "Se publica el día con seis meses comprobados o más en que los incendios reducen el error 10 % o más frente al mismo ajuste sin ellos.",
      "El intervalo y la probabilidad de superar el límite salen de los errores de esa comprobación.",
    ],
    formulas: [
      { latex: String.raw`\ln C = T_d + e\,\ln(1+F_{100}) + f\,\ln(1+F_{300})`, explica: "C: concentración estimada; T: ciclo anual; F₁₀₀ y F₃₀₀: detecciones de cinco días hasta 100 km del límite de la jurisdicción, incluida ella, y entre 100 y 300 km; e, f: coeficientes de la estación, por mínimos cuadrados." },
      { latex: String.raw`T_d = a + b\,\sin\!\left(\tfrac{2\pi d}{365{,}25}\right) + c\,\cos\!\left(\tfrac{2\pi d}{365{,}25}\right)`, explica: "d: día del año; a, b, c: coeficientes de la estación, ajustados junto con los anteriores." },
      { latex: String.raw`\text{Reducción del error}=1-\frac{\sum|C_e-C|}{\sum|C_t-C|}`, explica: "C: concentración medida; Cₑ: estimada; Cₜ: estimada con solo la temporada. Cero indica que los incendios no aportan." },
    ],
    grafica: "Línea negra: concentración medida. Línea azul: pronóstico emitido la víspera. Línea roja: nivel máximo permisible.",
    error: [
      "El error crece con la anticipación y se vuelve a medir con cada sincronización.",
      "En PM2.5, con los datos de septiembre de 2022 a diciembre de 2025, el error del mismo día fue de ±2,6 a ±3,3 µg/m³ y a cuatro días, de ±3,3 a ±4,0.",
      "El intervalo publicado contiene cerca del 75 % de los días comprobados, por debajo de su cobertura nominal de 80 %.",
      "Incertidumbre expandida de los equipos, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5 y ±1,78 en ozono.",
    ],
    limitaciones: [
      "No sirve para declarar prevención, alerta o emergencia.",
      "Supone persistencia de la actividad de incendios. No prevé focos nuevos, ni usa imágenes satelitales ni pronóstico de lluvia o de viento.",
      "No incluye la emisión local de tránsito, industria y obras, por lo que no anticipa aumentos por esas fuentes.",
      "El modelo subestima los valores extremos: en marzo de 2024 el promedio medido fue mayor que el estimado.",
      "Se probó también el modelo mundial de Copernicus y se descartó: con los datos de la CDMB de 2022 a 2026 solo reducía el error entre 2 y 5 %.",
      "Si la NASA no responde, la pantalla lo indica y no publica pronóstico.",
    ],
  },
  {
    clave: "incendios",
    nombre: "Incendios por satélite",
    ruta: "/red-monitoreo/avanzado/incendios",
    objeto: "Muestra los incendios de vegetación que detecta el satélite NOAA-20 (sensor VIIRS, sistema FIRMS de la NASA) en los 13 municipios de la jurisdicción y en su entorno, y en qué días altos de material particulado pudieron influir.",
    esquema: {
      entrada: "Puntos de calor del satélite NOAA-20 y material particulado que midió el SVCA en las mismas fechas.",
      calculo: "Se cuentan los incendios de los cinco días previos a cada día de material particulado alto y se comparan con los de otros días del mismo mes.",
      resultado: "Mapa, conteo por municipio y clasificación de cada periodo alto: compatible con incendios, no concluyente o sin señal.",
      aplicacion: "Sustentar si un aumento del material particulado pudo deberse a humo de la región. La coincidencia no prueba la causa.",
    },
    fuentes: [RED_AIRE, INCENDIOS, LIMITES],
    calculo: [
      "Lo habitual es la mediana de la estación en ese mes del año, con todos los años de la serie.",
      "Un día es alto si la red supera lo habitual en 50 % o más, en promedio de las estaciones que midieron, con dos estaciones o más.",
      "Cada detección se asigna al municipio donde cae. La distancia de las demás se mide en línea recta desde el límite de la jurisdicción.",
      "El mapa, los municipios, la comparación con el material particulado y la lista de días altos corresponden al periodo consultado. La comparación requiere un año o más con archivo de incendios.",
      "Los incendios de cada día son las detecciones de ese día y de los cuatro anteriores, en la jurisdicción y hasta 300 km. Se comparan con los demás días del mismo mes calendario.",
      "Compatible con incendios: detecciones por encima del percentil 80 del mes. Sin señal: por debajo de la mediana. Entre ambos, no concluyente.",
      "La relación de toda la serie se mide con la correlación de Spearman, después de descontar la temporada.",
    ],
    formulas: [{ latex: String.raw`v_t=\exp\!\left(\frac{1}{n}\sum_{i=1}^{n}\ln\frac{C_{i,t}}{\tilde{C}_{i,m}}\right)`, explica: "v: veces lo habitual; C: concentración de la estación i en el día t; C̃: mediana de esa estación en el mes m; n: estaciones que midieron ese día." }],
    grafica: "Las barras a la derecha corresponden a concentraciones por encima de lo habitual y a la izquierda, por debajo. Sin relación con los incendios, los cinco grupos tendrían anomalías similares.",
    error: [
      "Con el PM2.5 de la CDMB de 2022 a 2025, la correlación sin la temporada fue de 0,74 de enero a abril y de 0,49 de mayo a diciembre. El valor vigente está en la pantalla.",
      "Descontadas también la lluvia y la humedad del modelo ERA5, la correlación de todo el año bajó de 0,56 a 0,42: una parte de la asociación corresponde al tiempo seco.",
      "Las nubes y el humo denso ocultan incendios, por lo que el conteo es un mínimo.",
    ],
    limitaciones: [
      "Una detección cerca del límite entre dos municipios puede quedar asignada al vecino: el contorno está simplificado a unos 200 m y el sensor distingue áreas de unos 375 m.",
      "No mide el humo ni la composición de las partículas.",
      "El satélite pasa dos veces al día. Un incendio pequeño o breve puede no aparecer.",
      "No usa la dirección del viento. En las pruebas, seguir la trayectoria del aire no mejoró el resultado frente a contar los incendios por distancia.",
      "Las teas de gas, la industria y otras fuentes fijas de calor se excluyen según la clasificación de la NASA.",
    ],
  },
  {
    clave: "simulador",
    nombre: "Simulador del ICA7",
    ruta: "/red-monitoreo/avanzado/simulador",
    objeto: "Calcula cuánto cambia el ICA7 de una corriente si se reduce la contaminación en uno de sus puntos de monitoreo.",
    esquema: {
      entrada: "Concentraciones que midió la CDMB en los puntos de una corriente durante el periodo elegido.",
      calculo: "Se reduce la concentración de uno o varios contaminantes en un punto y se calcula de nuevo el ICA7 de ese punto y de los de aguas abajo.",
      resultado: "ICA7 y categoría que tendría cada punto con esa reducción, frente a los medidos.",
      aplicacion: "Dimensionar la reducción que requiere un tramo para subir de categoría o cumplir su objetivo de calidad.",
    },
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
      "El efecto se traslada de un punto al siguiente solo si las series de campañas de los dos están correlacionadas: ρ de Spearman de 0,3 o más, significativa (p < 0,05) y con ocho campañas o más. De lo contrario, se detiene en ese punto.",
      "En el oxígeno se reduce el déficit, es decir, lo que le falta a la saturación para llegar al 100 %.",
    ],
    formulas: [
      { latex: String.raw`r_{i+1}=r_i\cdot\min\!\left(1,\ \frac{C_i}{C_{i+1}}\right)`, explica: "r: reducción en cada punto; C: mediana de la concentración; i: punto, contado hacia aguas abajo." },
      { latex: String.raw`\mathrm{ICA7}=\sum_{j=1}^{7} w_j\, I_j\big(C_j\,(1-r_j)\big)`, explica: "w: peso de la variable; I: su subíndice; C: valor medido en la muestra." },
    ],
    grafica: "Cada fila es un punto de monitoreo, de aguas arriba a aguas abajo. El círculo blanco es el ICA7 medido y el círculo lleno, el simulado. La línea delgada une el valor más bajo y el más alto de las muestras simuladas. Las franjas de fondo son las categorías del ICA7.",
    error: [
      "La línea delgada de cada punto es el intervalo entre campañas. Con dos o tres muestras, la variabilidad está subestimada.",
      "El cálculo del ICA7 se comparó con el Informe Anual de Calidad de Agua 2025 de la CDMB: 200 de 218 resultados son iguales con dos decimales.",
      "La correlación entre cada punto y el siguiente se publica en la tabla de traslado. Un valor próximo a 1 respalda el efecto aguas abajo.",
    ],
    limitaciones: [
      "Es un escenario y no un pronóstico: no define la medida de intervención ni su plazo.",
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
    esquema: {
      entrada: "Datos de las tres redes en un mes y serie de los años anteriores de cada estación.",
      calculo: "Cinco reglas fijas: excedencia de la norma, récord, anomalía de 25 % o más, cambio de categoría y falta de datos.",
      resultado: "Estaciones que se apartan de lo usual, ordenadas por importancia, y diferencia de cada una con el promedio de los años anteriores.",
      aplicacion: "Priorizar la revisión técnica de datos y estaciones, y sustentar el informe mensual.",
    },
    fuentes: [RED_AIRE, RED_AGUA("ICA7 de cada muestra, calculado por el SIC."), RED_LLUVIA],
    calculo: [
      "Excedencia: uno o más días sobre el nivel máximo permisible de la Resolución 2254 de 2017.",
      "Récord: el promedio o el total del mes es el más alto o el más bajo de ese mismo mes en la estación, con cinco años anteriores o más.",
      "Anomalía: el mes se aparta 25 % o más del promedio del mismo mes en los años anteriores, con tres años o más.",
      "Cambio de categoría: el ICA7 de la muestra queda en una categoría distinta a la de la mediana de las muestras anteriores del punto, con cuatro muestras anteriores o más.",
      "Falta de datos: la estación midió en el mes o en los tres anteriores, y tiene dato válido en menos del 75 % de los días del mes.",
      "Los hallazgos se ordenan en ese orden y, dentro de cada tipo, por la magnitud del cambio.",
    ],
    grafica: "Cada barra es la diferencia porcentual entre el mes y el promedio de los años anteriores en una estación. Hacia la derecha el valor es mayor que el promedio y hacia la izquierda, menor. En gris, las diferencias menores de 25 %.",
    error: [
      "Incertidumbre expandida de los equipos del aire, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5; ±1,78 en ozono; ±2,64 en NO2; ±1,80 en SO2 y ±96 en CO. Una excedencia por un margen menor no es concluyente.",
      "Un mes con dato en el 75 % de los días puede diferir del promedio real por los días que faltan.",
      "El promedio de los años anteriores del PM2.5 se apoya en pocos años, porque la serie empieza en septiembre de 2022.",
    ],
    limitaciones: [
      "Las reglas son las mismas para todas las estaciones.",
      "Sin un mes elegido, cada red usa su último mes completo, que puede ser distinto. El mes analizado se indica en cada una.",
      "En corrientes, una sola muestra representa el día en que se tomó, no todo el mes.",
    ],
  },
];

export const metodo = (clave: string) => METODOS.find((m) => m.clave === clave)!;
