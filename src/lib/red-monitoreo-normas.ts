/** Normas que aplica la Red de monitoreo: qué dispone cada artículo y dónde lo usa el SIC. */

type Uso = { texto: string; ruta?: string; vista?: string };
export type Norma = { nombre: string; fecha: string; objeto: string; enlace: { texto: string; url: string }; disposiciones: { cita: string; dispone: string; uso: Uso }[] };

const LIMITES = { ruta: "/red-monitoreo/limites", vista: "Niveles máximos permisibles del aire" };
const EPISODIOS = { ruta: "/red-monitoreo/niveles", vista: "Episodios de contaminación del aire" };
const OBJETIVOS = { ruta: "/red-monitoreo/rios", vista: "Objetivos de calidad del recurso hídrico" };
const CARGAS = { ruta: "/red-monitoreo/municipio?vista=carga", vista: "Ficha ambiental, carga contaminante" };
const INFORMES = { ruta: "/red-monitoreo/informes", vista: "Informes" };
const TABLERO = { ruta: "/red-monitoreo/tablero?red=AIRE", vista: "Tablero del aire" };
const ESTADO = { ruta: "/red-monitoreo/estado", vista: "Estado de la red" };

export const NORMAS_AIRE: Norma[] = [
  {
    nombre: "Resolución 2254 de 2017",
    fecha: "1 de noviembre de 2017, Ministerio de Ambiente y Desarrollo Sostenible",
    objeto: "Adopta la norma de calidad del aire ambiente. Rige desde el 1 de enero de 2018 y derogó las Resoluciones 601 de 2006 y 610 de 2010 (artículo 26).",
    enlace: { texto: "Texto oficial", url: "https://www.minambiente.gov.co/wp-content/uploads/2021/10/Resolucion-2254-de-2017.pdf" },
    disposiciones: [
      {
        cita: "Artículo 2, tabla 1 y parágrafo 1",
        dispone: "Niveles máximos permisibles de PM10, PM2.5, SO₂, NO₂, ozono y CO en cada tiempo de exposición. Los de PM10 y PM2.5 en 24 horas son de 75 y 37 µg/m³ desde el 1 de julio de 2018.",
        uso: { texto: "Días sobre el límite y media anual de cada estación.", ...LIMITES },
      },
      {
        cita: "Artículo 2, parágrafo 2",
        dispone: "El cumplimiento se verifica en cada punto de monitoreo. El promedio entre puntos no es válido para evaluarlo.",
        uso: { texto: "Cada estación se evalúa por separado.", ...LIMITES },
      },
      {
        cita: "Artículo 3, tabla 2",
        dispone: "Límites más estrictos que serán obligatorios a partir del 1 de enero de 2030: PM10 30, PM2.5 15 y NO₂ 40 µg/m³ anuales, y SO₂ 20 µg/m³ en 24 horas.",
        uso: { texto: "Comparación de lo medido hoy con esos niveles.", ...LIMITES },
      },
      {
        cita: "Artículos 9 y 10, tabla 4",
        dispone: "Rangos de concentración de prevención, alerta y emergencia. La declaratoria corresponde a la autoridad ambiental.",
        uso: { texto: "Fechas en que una estación alcanzó cada nivel.", ...EPISODIOS },
      },
      {
        cita: "Artículo 11",
        dispone: "El nivel se declara si, en las 48 horas siguientes al dato, las medias móviles siguen en el rango más del 75 % del tiempo.",
        uso: { texto: "Columna «Duró lo exigido para declararlo». También cuenta las horas en un nivel mayor.", ...EPISODIOS },
      },
      {
        cita: "Artículos 12 y 13",
        dispone: "Para declarar un nivel en todo un municipio se requiere la información del 50 % o más de sus estaciones. También fija cuándo termina.",
        uso: { texto: "No se calcula. El SIC evalúa cada estación." },
      },
      {
        cita: "Artículos 18 a 21, tablas 5 y 6",
        dispone: "Índice de Calidad del Aire (ICA): categorías, puntos de corte y ecuación. Con varios contaminantes se destaca el valor más alto.",
        uso: { texto: "ICA del aire en el tablero, el visor, los informes y el reporte semanal.", ...TABLERO },
      },
      {
        cita: "Artículo 24",
        dispone: "Las autoridades ambientales publican informes mensuales, trimestrales y anuales del estado de la calidad del aire.",
        uso: { texto: "Informe del periodo en Word.", ...INFORMES },
      },
    ],
  },
  {
    nombre: "Protocolo para el Monitoreo y Seguimiento de la Calidad del Aire",
    fecha: "Resolución 650 de 2010, ajustada por la Resolución 2154 del 2 de noviembre de 2010",
    objeto: "Procedimientos de diseño y operación de los sistemas de vigilancia de la calidad del aire (SVCA).",
    enlace: { texto: "Texto oficial de la Resolución 2154", url: "https://www.minambiente.gov.co/wp-content/uploads/2021/08/resolucion-2154-de-2010.pdf" },
    disposiciones: [
      {
        cita: "Manual de operación",
        dispone: "Los promedios y las comparaciones con la norma exigen el 75 % de los datos posibles o más.",
        uso: { texto: "Un día es válido con 18 de 24 horas. Un mes o un año, con el 75 % de los días.", ...ESTADO },
      },
    ],
  },
];

export const NORMAS_AGUA: Norma[] = [
  {
    nombre: "Decreto 1076 de 2015",
    fecha: "26 de mayo de 2015, Decreto Único Reglamentario del Sector Ambiente",
    objeto: "Reglamenta el ordenamiento del recurso hídrico.",
    enlace: { texto: "Texto oficial del Decreto 50 de 2018", url: "https://www.funcionpublica.gov.co/eva/gestornormativo/norma.php?i=85084" },
    disposiciones: [
      {
        cita: "Artículo 2.2.3.3.1.4, modificado por el artículo 3 del Decreto 50 de 2018",
        dispone: "En el ordenamiento del recurso hídrico, la autoridad ambiental define los objetivos de calidad a corto, mediano y largo plazo.",
        uso: { texto: "Es la base de los objetivos que fijó la CDMB.", ...OBJETIVOS },
      },
    ],
  },
  {
    nombre: "Decreto 1553 de 2024",
    fecha: "23 de diciembre de 2024, vigente desde el 1 de enero de 2025",
    objeto: "Sustituye el capítulo de la tasa retributiva por vertimientos puntuales del Decreto 1076 de 2015 (libro 2, parte 2, título 9, capítulo 7).",
    enlace: { texto: "Texto oficial del Decreto 1553", url: "https://www.minambiente.gov.co/wp-content/uploads/2025/01/DECRETO-1553-DE-23-DE-DICIEMBRE-DE-2024-1.pdf" },
    disposiciones: [
      {
        cita: "Artículo 2.2.9.7.2.1",
        dispone: "Carga contaminante de un vertimiento (kg/día) = caudal (L/s) × concentración (mg/L) × 0,0036 × horas de vertimiento al día.",
        uso: { texto: "La misma fórmula se aplica a la corriente, con 24 horas: caudal × concentración × 0,0864.", ...CARGAS },
      },
      {
        cita: "Artículo 2.2.9.7.5.2",
        dispone: "La autoridad ambiental monitorea las aguas superficiales al menos una vez al año: caudal, temperatura, DBO5, sólidos suspendidos, DQO, oxígeno disuelto, conductividad y pH.",
        uso: { texto: "Son parámetros de la red de corrientes hídricas. Con el caudal, la DBO5 y los sólidos se calcula la carga.", ...CARGAS },
      },
    ],
  },
];

/** Dónde fija los objetivos cada acto de la CDMB. La clave es la `norma` de UNIDADES. */
export const ACTOS_OBJETIVOS: Record<string, { fecha: string; cita: string; objeto: string }> = {
  "Acuerdo CDMB 1075 de 2006": { fecha: "15 de diciembre de 2006", cita: "artículo primero y anexo", objeto: "Objetivos de calidad de las corrientes de la jurisdicción" },
  "Acuerdo CDMB 1368 de 2018": { fecha: "30 de noviembre de 2018", cita: "artículo tercero", objeto: "Modifica el Acuerdo 1075 en el río de Oro" },
  "Resolución CDMB 1910 de 2022": { fecha: "28 de diciembre de 2022", cita: "artículo tercero", objeto: "Plan de ordenamiento del recurso hídrico del río Frío" },
  "Resolución CDMB 1901 de 2023": { fecha: "28 de diciembre de 2023", cita: "artículo cuarto", objeto: "Plan de ordenamiento del recurso hídrico del río Tona" },
  "Resolución CDMB 1687 de 2025": { fecha: "24 de diciembre de 2025", cita: "artículo cuarto", objeto: "Plan de ordenamiento del recurso hídrico del río Playonero" },
  "Resolución CDMB 1688 de 2025": { fecha: "24 de diciembre de 2025", cita: "artículo cuarto", objeto: "Plan de ordenamiento del recurso hídrico del río Manco" },
  "Resolución CDMB 1689 de 2025": { fecha: "24 de diciembre de 2025", cita: "artículo cuarto", objeto: "Plan de ordenamiento del recurso hídrico del río Sucio" },
};

/** «Acuerdo CDMB 1368 de 2018, artículo tercero». */
export const citaActo = (norma: string) => `${norma}, ${ACTOS_OBJETIVOS[norma].cita}`;

export const METODOS_SIN_LIMITE = [
  { nombre: "ICA7", fuente: "Índice de calidad del agua del IDEAM, con siete variables", alcance: "Clasifica el agua de muy mala a buena. No fija un valor que deba cumplirse." },
  { nombre: "ICOMI, ICOMO e ICOSUS", fuente: "Ramírez, Restrepo y Viña (1997)", alcance: "Miden el grado de contaminación por sales, materia orgánica y sólidos. Ninguna de estas normas les fija un límite." },
  { nombre: "ICOTRO", fuente: "Ramírez, Restrepo y Viña (1997)", alcance: "Indica el estado trófico según el fósforo total. Ninguna de estas normas le fija un límite." },
];
