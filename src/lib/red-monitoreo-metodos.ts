import { fechaTexto } from "@/lib/red-monitoreo-formato";
import { ARCHIVO } from "@/lib/red-monitoreo-incendios";

/** Documentación de los análisis de «Minería de datos»: de dónde sale la información de cada función, cómo se calcula, su margen de error y sus límites. */

export type Fuente = { nombre: string; entidad: string; lee: string; actualiza: string; condiciones?: string; enlace?: string };
export type Metodo = {
  clave: string;
  nombre: string;
  ruta: string;
  /** El algoritmo o los algoritmos que usa la función. Lo tienen las de minería de datos. */
  algoritmo?: string;
  /** Abre la pantalla: qué responde la función y, enseguida, para qué le sirve a la autoridad ambiental. */
  objeto: string;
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
  actualiza: `Del ${fechaTexto(ARCHIVO.desde)} al ${fechaTexto(ARCHIVO.hasta)}: archivos anuales de Colombia y Venezuela. Desde el día siguiente: se consulta a la NASA cada tres horas (todos los días con la clave gratuita de FIRMS; sin ella, solo los últimos siete).`,
  condiciones: "Datos abiertos, de uso libre con mención de la fuente.",
  enlace: "https://firms.modaps.eosdis.nasa.gov/",
};

export const METODOS: Metodo[] = [
  {
    clave: "hallazgos",
    nombre: "Hallazgos del mes",
    ruta: "/red-monitoreo/avanzado/hallazgos",
    algoritmo: "Reglas de comparación: norma, récord del mes, anomalía porcentual, categoría del ICA7 y cobertura de datos",
    objeto: "Cruza el último mes completo con datos de cada estación con sus meses anteriores y con la norma, y señala las que se apartaron de lo usual en las tres redes. No es un seguimiento en tiempo real: sirve de insumo para el informe mensual y la revisión de los datos.",
    fuentes: [RED_AIRE, RED_AGUA("ICA7 de cada muestra, calculado por el SIC."), RED_LLUVIA],
    calculo: [
      "Excedencia: uno o más días sobre el nivel máximo permisible de la Resolución 2254 de 2017.",
      "Récord: el promedio o el total del mes es el más alto o el más bajo de ese mismo mes en la estación, con cinco años anteriores o más.",
      "Anomalía: el mes se aparta del promedio del mismo mes en los años anteriores 25 % o más (50 % en la lluvia, que varía más) y queda por fuera de los valores de esos años, con tres años o más.",
      "Cambio de categoría: el ICA7 de la muestra queda en una categoría distinta a la de la mediana de las muestras anteriores del punto, con cuatro muestras anteriores o más.",
      "Falta de datos: la estación midió en el mes o en los tres anteriores, y tiene dato válido en menos del 75 % de los días del mes.",
      "Verificación: cuando un valor es cinco veces el límite o cinco veces lo usual, o más, se pide verificar la medición antes de concluir.",
      "«Menos favorable» y «más favorable» comparan un solo mes o una sola muestra con lo usual. No indican un deterioro ni una mejora sostenidos.",
      "Los hallazgos se ordenan en ese orden y, dentro de cada tipo, por la magnitud del cambio.",
    ],
    grafica: "Cada barra es la diferencia porcentual entre el mes y el promedio de los años anteriores en una estación. Hacia la derecha el valor es mayor que el promedio y hacia la izquierda, menor. En gris, las diferencias menores de 25 %, o de 50 % en la lluvia.",
    error: [
      "Incertidumbre expandida de los equipos del aire, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5; ±1,78 en ozono; ±2,64 en NO2; ±1,80 en SO2 y ±96 en CO. Una excedencia por un margen menor no es concluyente.",
      "Un mes con dato en el 75 % de los días puede diferir del promedio real por los días que faltan.",
      "El promedio de los años anteriores del PM2.5 se calcula con pocos años, porque la serie inicia en septiembre de 2022.",
    ],
    limitaciones: [
      "Las reglas son las mismas para todas las estaciones.",
      "Sin un mes elegido, cada red usa su último mes completo, que puede ser distinto. El mes analizado se indica en cada una.",
      "En corrientes, una sola muestra representa el día en que se tomó, no todo el mes.",
    ],
  },
  {
    clave: "incendios",
    nombre: "Incendios y calidad del aire",
    ruta: "/red-monitoreo/avanzado/incendios",
    algoritmo: "Cruce espacial de detecciones satelitales, comparación con la mediana del mes y correlación de Spearman",
    objeto: "Cruza los posibles incendios que registró el satélite con el material particulado que mide el SVCA, para establecer si los días de aire más contaminado coincidieron con más puntos de calor. Un punto de calor es un posible incendio, no un incendio confirmado. No es una alerta: el SIC no detecta incendios en tiempo real, muestra días ya terminados. El mapa y las tablas cubren los 13 municipios de la jurisdicción.",
    fuentes: [RED_AIRE, INCENDIOS, LIMITES],
    calculo: [
      "Lo habitual es la mediana de la estación en ese mes del año, con todos los años de la serie.",
      "Un día es alto si la red supera lo habitual en 50 % o más, en promedio de las estaciones que midieron, con dos estaciones o más.",
      "Cada detección se asigna al municipio donde se ubica. La distancia de las demás se mide en línea recta desde el límite de la jurisdicción.",
      "El mapa, los municipios, la comparación con el material particulado y la lista de días altos corresponden al periodo consultado. La comparación requiere un año o más con archivo de incendios.",
      "Los incendios de cada día son las detecciones de ese día y de los cuatro anteriores, en la jurisdicción y hasta 300 km. Se comparan con los demás días del mismo mes calendario.",
      "Más puntos de calor de lo usual: detecciones desde el percentil 80 del mes. Menos de lo usual: por debajo de la mediana. Entre ambos, cantidad usual.",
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
      "No mide el humo ni la composición de las partículas. La influencia de los incendios de fuera de la jurisdicción depende del viento y del tiempo, y requiere una evaluación propia.",
      "Dos puntos de la misma vereda, fecha y hora son detecciones distintas, con coordenadas distintas: el satélite divide el terreno en áreas de unos 375 m y un incendio puede ocupar varias.",
      "El satélite pasa dos veces al día. Un incendio pequeño o breve puede no aparecer.",
      "No usa la dirección del viento. En las pruebas, seguir la trayectoria del aire no mejoró el resultado frente a contar los incendios por distancia.",
      "Las teas de gas, la industria y otras fuentes fijas de calor se excluyen según la clasificación de la NASA.",
    ],
  },
  {
    clave: "pronostico",
    nombre: "Pronóstico del aire",
    ruta: "/red-monitoreo/avanzado/pronostico",
    algoritmo: "Regresión por mínimos cuadrados con incendios y ciclo anual, comprobada mes a mes",
    objeto: "Cruza el material particulado medido con los posibles incendios que registra el satélite, para estimar si el aire superará la norma hoy y hasta en los cuatro días siguientes.",
    fuentes: [RED_AIRE, INCENDIOS, LIMITES, { nombre: "Resolución 2254 de 2017", entidad: "Ministerio de Ambiente", lee: "Niveles máximos permisibles y puntos de corte del ICA del aire.", actualiza: "Cuando se expide una norma nueva." }],
    calculo: [
      "Se usan dos grupos de datos. Las mediciones del SVCA desde 2022 permiten establecer el cambio de cada estación según el número de incendios. Los incendios de los últimos cinco días completos, hasta la víspera, se usan para estimar el día de hoy y los cuatro siguientes.",
      "Solo se usan las mediciones de los días que tienen datos de incendios.",
      "Se suman las detecciones de cinco días en dos zonas: la jurisdicción con los 100 km que la rodean, y la franja entre 100 y 300 km de su límite.",
      "En cada estación se ajusta una regresión entre la concentración diaria, esos dos conteos y el ciclo anual. Hay un ajuste para cada día de anticipación, que usa solo los incendios conocidos hasta la víspera.",
      "El ajuste se comprueba mes a mes: cada mes se estima solo con los meses anteriores a él y se compara con lo medido.",
      "Se publica el día con seis meses comprobados o más en que los incendios reducen el error 10 % o más frente al mismo ajuste sin ellos.",
      "El intervalo y la probabilidad de superar el límite se obtienen de los errores de esa comprobación. El intervalo se ensancha hasta que, en los días ya comprobados, contenga al menos 8 de cada 10 valores medidos.",
    ],
    formulas: [
      { latex: String.raw`\ln C = T_d + e\,\ln(1+F_{100}) + f\,\ln(1+F_{300})`, explica: "C: concentración estimada; T: ciclo anual; F₁₀₀ y F₃₀₀: detecciones de cinco días hasta 100 km del límite de la jurisdicción, incluida ella, y entre 100 y 300 km; e, f: coeficientes de la estación, por mínimos cuadrados." },
      { latex: String.raw`T_d = a + b\,\sin\!\left(\tfrac{2\pi d}{365{,}25}\right) + c\,\cos\!\left(\tfrac{2\pi d}{365{,}25}\right)`, explica: "d: día del año; a, b, c: coeficientes de la estación, ajustados junto con los anteriores." },
      { latex: String.raw`\text{Reducción del error}=1-\frac{\sum|C_e-C|}{\sum|C_t-C|}`, explica: "C: concentración medida; Cₑ: estimada; Cₜ: estimada con solo la temporada. Cero indica que los incendios no aportan." },
    ],
    grafica: "Línea negra: concentración medida. Línea azul: concentración estimada con los datos anteriores a ese día. Línea roja: nivel máximo permisible.",
    error: [
      "El error crece con la anticipación y se vuelve a medir con cada sincronización.",
      "En PM2.5, con los datos de septiembre de 2022 a diciembre de 2025, el error del mismo día fue de ±2,6 a ±3,3 µg/m³ y a cuatro días, de ±3,3 a ±4,0.",
      "Incertidumbre expandida de los equipos, según el informe del SVCA de abril a junio de 2026: ±0,62 µg/m³ en PM10; ±0,57 en PM2.5 y ±1,78 en ozono.",
    ],
    limitaciones: [
      "No usa mediciones de hoy y no reemplaza las mediciones del SVCA. No es válido para declarar prevención, alerta o emergencia.",
      "Supone que los incendios siguen como en los últimos cinco días. No anticipa incendios nuevos ni usa pronóstico de lluvia o de viento.",
      "No incluye la emisión local de tránsito, industria y obras, por lo que no anticipa aumentos por esas fuentes.",
      "El modelo subestima los valores extremos: en marzo de 2024 el promedio medido fue mayor que el estimado.",
      "Se probó también el modelo mundial de Copernicus y se descartó: con los datos de la CDMB de 2022 a 2026 solo reducía el error entre 2 y 5 %.",
      "Si la NASA no responde, la pantalla lo indica y no publica la estimación.",
    ],
  },
  {
    clave: "simulador",
    nombre: "Simulador del ICA7",
    ruta: "/red-monitoreo/avanzado/simulador",
    algoritmo: "Recálculo del ICA7 del IDEAM con la carga reducida, y mediana de las muestras de cada punto",
    objeto: "Aplica la fórmula del ICA7 a las muestras medidas en cada punto y calcula la reducción de la contaminación necesaria para que el tramo mejore de categoría o cumpla su objetivo de calidad. Es un cálculo sobre esas muestras: no indica el tiempo de recuperación de la corriente.",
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
      "La cantidad que se reduce en un punto se resta también en los siguientes, aguas abajo. Si allí la concentración es mayor, la diferencia corresponde a otros aportes y se mantiene; por esta razón, el efecto se atenúa.",
      "El efecto se traslada de un punto al siguiente solo si las series de campañas de los dos están correlacionadas: ρ de Spearman de 0,3 o más, significativa (p < 0,05) y con ocho campañas o más. De lo contrario, se detiene en ese punto.",
      "En el oxígeno se reduce el déficit, es decir, la diferencia entre la saturación y el 100 %.",
    ],
    formulas: [
      { latex: String.raw`r_{i+1}=r_i\cdot\min\!\left(1,\ \frac{C_i}{C_{i+1}}\right)`, explica: "r: reducción en cada punto; C: mediana de la concentración; i: punto, contado hacia aguas abajo." },
      { latex: String.raw`\mathrm{ICA7}=\sum_{j=1}^{7} w_j\, I_j\big(C_j\,(1-r_j)\big)`, explica: "w: peso de la variable; I: su subíndice; C: valor medido en la muestra." },
    ],
    grafica: "Cada fila es un punto de monitoreo, de aguas arriba a aguas abajo. El círculo blanco es el ICA7 medido y el círculo lleno, el simulado. La línea delgada une el valor más bajo y el más alto de las muestras simuladas. Las franjas de fondo son las categorías del ICA7.",
    error: [
      "La línea delgada de cada punto es el intervalo entre campañas. Con dos o tres muestras, la variabilidad está subestimada.",
      "El cálculo del ICA7 se comparó con el Informe Anual de Calidad de Agua 2025 de la CDMB: 200 de 218 resultados son iguales con dos decimales.",
      "La tabla de traslado muestra la correlación entre cada punto y el siguiente. Un valor más cercano a 1 indica mayor confiabilidad del efecto aguas abajo.",
    ],
    limitaciones: [
      "Es un escenario y no un pronóstico: no define la medida de intervención ni su plazo.",
      "No usa caudales, porque la red no los registra en las mismas muestras. Por esta razón, no calcula cargas en kilogramos por día ni la dilución de cada afluente.",
      "Reducir la DQO no aumenta el oxígeno en la simulación. Los dos se modifican por separado.",
      "El subíndice de la DQO cambia por rangos, con cortes en 20, 25, 40 y 80 mg/L. Una reducción que no cambia de rango no modifica el ICA7. Los coliformes fecales por encima de 1.600 NMP/100 mL y la conductividad por encima de 271 µS/cm tampoco lo modifican. Debajo de cada control se indica cuando esto ocurre.",
      "El subíndice de nutrientes depende de la relación entre nitrógeno y fósforo. Reducir uno solo puede bajar el ICA7.",
      "Los resultados por debajo del límite de detección entran con el valor registrado: la base institucional no los identifica.",
    ],
  },
];

const POWER: Fuente = { nombre: "NASA POWER", entidad: "NASA, Centro de Investigación Langley", lee: "Archivos abiertos en la nube, sin clave. La consulta no envía datos de la CDMB.", actualiza: "Un mes queda completo en los primeros días del mes siguiente. Se consulta al abrir la pantalla y se guarda seis horas.", condiciones: "Datos abiertos, de uso libre con mención de la fuente.", enlace: "https://power.larc.nasa.gov/" };
const ESTACIONES_IDEAM = (conjunto: string, lee: string): Fuente => ({ nombre: "Estaciones automáticas, datos abiertos", entidad: "IDEAM, en datos.gov.co. Incluye estaciones de la CDMB y de otras entidades que le transmiten", lee, actualiza: "Cada pocos días. Son datos sin validar por el IDEAM.", condiciones: "Datos abiertos.", enlace: `https://www.datos.gov.co/d/${conjunto}` });
const NORMALES: Fuente = { nombre: "Normales climatológicas 1991-2020", entidad: "IDEAM, en datos.gov.co", lee: "Promedio de cada mes en las estaciones de la jurisdicción.", actualiza: "Cada diez años.", enlace: "https://www.datos.gov.co/d/nsz2-kzcq" };

METODOS.push(
  {
    clave: "sat-lluvia",
    nombre: "Lluvia por satélite",
    ruta: "/red-monitoreo/satelite",
    objeto: "Estima la lluvia de cada mes en los 13 municipios con el satélite, ajustada con las normales del IDEAM, y la compara con lo normal y con lo que midieron las estaciones. No reemplaza el dato de una estación ni es válido para alertas.",
    fuentes: [{ ...POWER, nombre: "IMERG, vía NASA POWER", lee: "Lluvia media diaria de cada mes, desde 2001, con un valor por cada zona de 0,1° (unos 11 por 11 km)." }, NORMALES, ESTACIONES_IDEAM("s54a-sgyg", "Suma de la lluvia del mes y días con registro de cada estación."), LIMITES],
    calculo: [
      "El satélite sobrestima la lluvia en la jurisdicción. El valor de cada zona se multiplica por un factor por mes: la normal del IDEAM dividida por el promedio 2001-2020 del satélite en las 23 estaciones con normal, dando más peso a las cercanas.",
      "La lluvia de un municipio es el promedio de las zonas que lo cubren, según la parte de cada una que se ubica en él.",
      "La diferencia frente a lo normal es la lluvia estimada dividida por la normal del mes.",
    ],
    grafica: "Cada barra es la lluvia de un mes en la jurisdicción y la raya negra, lo normal de ese mes.",
    error: [
      "Total mensual de la jurisdicción, valor central de la diferencia: 22 % frente a 26 pluviómetros de la CDMB (2021, 2024 y 2025) y 31 % frente a las estaciones automáticas del IDEAM (35 meses de 2018 a 2025). Sin el ajuste era 48 % y 107 %.",
      "Un punto en un mes: 36 %.",
      "Más seco o más lluvioso que lo normal, frente al aeropuerto Palonegro (89 meses): coincide en 7 de cada 10 meses y en 8 de cada 10 cuando el satélite se aparta más de 30 %.",
    ],
    limitaciones: ["Cada zona de 11 por 11 km promedia laderas y valles: un aguacero local puede no aparecer.", "California, Floridablanca y Vetas son más pequeños que una zona: su cifra incluye parte del entorno. El margen de error no se ha medido por municipio.", "Las estaciones del IDEAM con días sin registro suman menos de lo que llovió."],
  },
  {
    clave: "sat-temperatura",
    nombre: "Temperatura del aire",
    ruta: "/red-monitoreo/satelite/temperatura",
    objeto: "Compara la temperatura de cada mes en la jurisdicción con lo normal (promedio del mismo mes de 1991 a 2020), estima la temperatura de cada municipio según su altura y muestra los grados que midieron las estaciones.",
    fuentes: [{ ...POWER, nombre: "MERRA-2, vía NASA POWER", lee: "Temperatura del aire a 2 m de cada mes, desde 1991, en las cuatro zonas del modelo que cubren la jurisdicción." }, ESTACIONES_IDEAM("sbwg-7ju4", "Media, mínima y máxima del mes y días con registro."), NORMALES, { nombre: "Modelo de elevación SRTM", entidad: "NASA, en los archivos abiertos «Terrain Tiles» de AWS", lee: "La altura de la cabecera, del territorio de cada municipio y de cada estación. Se leyó una vez y quedó guardada.", actualiza: "No cambia.", condiciones: "Dato abierto.", enlace: "https://registry.opendata.aws/terrain-tiles/" }],
    calculo: ["La diferencia del modelo es la temperatura del mes menos el promedio del mismo mes de 1991 a 2020.", "La diferencia frente a lo normal es una cifra de la región. Se presenta como el rango entre la del modelo y las de las estaciones con normal publicada; si no coinciden en el sentido, no se afirma que el mes fue más cálido ni más frío.", "En las estaciones con normal publicada, la diferencia es la media medida menos la normal 1991-2020 del IDEAM.", "Temperatura por municipio (gradiente altitudinal): cada estación de la jurisdicción con registro en la mitad del mes o más se lleva al nivel del mar sumando 5,8 °C por cada 1.000 m; se toma el valor central (mediana) y se ajusta de nuevo a la altitud de la cabecera y del territorio. Con menos de 5 estaciones no se estima.", "«La mayor parte del municipio» va de las alturas que dejan por fuera el 10 % más bajo y el 10 % más alto de su territorio."],
    grafica: "Cada barra es la diferencia de un mes frente a lo normal: en rojo por encima y en azul por debajo.",
    error: ["Frente al aeropuerto Palonegro (281 meses, 2001 a 2025): signo acertado en 76 % de los meses y en 89 % cuando la diferencia superó 0,5 °C. Error medio 0,47 °C.", "Frente a la estación Vivero Suratá (18 meses, 2024 a 2026): signo acertado en 6 de cada 10 meses y en 3 de cada 4 cuando la diferencia superó 0,5 °C. Error medio 0,7 °C.", "Temperatura por municipio, dejando por fuera una estación a la vez (2024 a 2026): error de 0,3 °C (valor central) y menor de 0,8 °C en 9 de cada 10 casos. En tierras de menos de 200 m de altura, 0,5 °C."],
    limitaciones: ["El modelo de la NASA proporciona un solo valor por cada zona de unos 55 por 70 km, que abarca varios municipios; por esta razón, solo se muestra la diferencia de toda la jurisdicción.", "No hay una normal medida para cada municipio: el IDEAM solo la publica en dos sitios de la jurisdicción (aeropuerto Palonegro y Vivero Suratá). Por esta razón, no se presenta una diferencia propia de cada municipio.", "La cifra por municipio es una estimación según la altura: no recoge el calor propio de la zona urbana ni el efecto local de un valle o de las nubes.", "Por encima de 3.400 m (partes altas de Tona y Vetas) no hay estaciones para comprobarla.", "Los registros del IDEAM se publican sin validar."],
  },
  {
    clave: "sat-viento",
    nombre: "Viento",
    ruta: "/red-monitoreo/satelite/viento",
    objeto: "Muestra la dirección de procedencia y la velocidad del viento en las estaciones de la jurisdicción cada mes, y aparte el viento regional del modelo de la NASA.",
    fuentes: [ESTACIONES_IDEAM("sgfv-3yp8", "Velocidad y dirección del viento del mes en cada estación."), { ...POWER, nombre: "MERRA-2, vía NASA POWER", lee: "Dirección y velocidad del viento a 10 m, hora por hora, con un solo valor para una zona de 0,5° por 0,625° (unos 55 por 70 km)." }],
    calculo: ["La dirección se agrupa en ocho sectores de 45° y se cuenta el porcentaje de registros de cada uno.", "La velocidad es el promedio y el máximo de los registros del mes."],
    grafica: "Rosa de los vientos: cada sector señala la dirección de procedencia del viento y su longitud es el porcentaje del tiempo.",
    error: ["Modelo de la NASA frente a los anemómetros del SVCA (2024 y 2025): la dirección difirió entre 41° y 76° (valor central) y la velocidad fue cerca de la mitad."],
    limitaciones: ["Los registros del IDEAM se publican sin validar.", "La frecuencia por sector incluye los momentos de calma.", "Por municipio solo hay viento donde una estación publicó registro en el mes; el modelo de la NASA es regional."],
  },
  {
    clave: "sat-polvo",
    nombre: "Polvo y aerosoles",
    ruta: "/red-monitoreo/satelite/polvo",
    objeto: "Muestra el polvo mineral que estima un modelo sobre la jurisdicción y los aerosoles totales que mide la NASA. Es un contexto regional: no es una medición de la calidad del aire.",
    fuentes: [
      { nombre: "CAMS, composición de la atmósfera", entidad: "Copernicus (Unión Europea), servido por Open-Meteo", lee: "Concentración de polvo mineral cerca del suelo, hora por hora, desde agosto de 2022, en el centro de la jurisdicción. La consulta solo envía esas coordenadas.", actualiza: "Diaria.", condiciones: "Uso no comercial con mención de la fuente.", enlace: "https://open-meteo.com/en/docs/air-quality-api" },
      { ...POWER, nombre: "CERES, vía NASA POWER", lee: "Espesor óptico de aerosoles a 550 nm de cada mes, desde 2001, con un valor por cada zona de 1° (unos 110 km)." },
    ],
    calculo: ["El polvo de un día es el promedio de sus horas y el del mes, el promedio de sus días.", "Los aerosoles de un mes se comparan con el promedio del mismo mes de 2001 a 2020."],
    grafica: "Barras de cada día y de cada mes. En aerosoles, la raya negra es el promedio del mes.",
    error: ["No hay medición de polvo mineral en la jurisdicción; por esta razón, no se dispone de su error.", "Frente al PM10 medido en 2024 y 2025 no se halló relación: los días de más polvo no tuvieron más PM10."],
    limitaciones: ["No hay cifra por municipio: las fuentes dan un solo valor para zonas de 40 km o más.", "El espesor óptico suma polvo, humo y sal a cualquier altura y no equivale a una concentración que se respire.", "Los aerosoles de la NASA se publican con cerca de tres meses de retraso."],
  },
);

export const metodo = (clave: string) => METODOS.find((m) => m.clave === clave)!;
