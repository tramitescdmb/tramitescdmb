/** Siglas y unidades de las pantallas del módulo, en palabras corrientes. El orden es el de la lista: primero lo que se mide, después las unidades y las entidades. */
export type Sigla = { sigla: string; nombre: string; significado: string };

/** Que no haya letras, cifras ni guiones pegados: «CO» no es el comienzo de «CO-01» ni de «CO₂». */
const sola = (x: string) => new RegExp(`(?<![\\p{L}\\p{N}-])(?:${x})(?![\\p{L}\\p{N}₀-₉]|-\\d)`, "u");

const SIGLAS: (Sigla & { donde: RegExp })[] = [
  { sigla: "PM2.5", donde: sola("PM2[.,]5"), nombre: "material particulado de 2,5 micras o menos", significado: "Polvo y humo de 2,5 micras o menos, que alcanzan los alvéolos pulmonares. Provienen principalmente de vehículos, industria y quemas." },
  { sigla: "PM10", donde: sola("PM10"), nombre: "material particulado de 10 micras o menos", significado: "Partículas de polvo, humo y tierra que se pueden respirar. Incluye las de PM2.5." },
  { sigla: "O₃", donde: sola("O[3₃]"), nombre: "ozono", significado: "Gas que se forma en el aire con el sol y los gases de los vehículos. Irrita los ojos y las vías respiratorias." },
  { sigla: "NO₂", donde: sola("NO[2₂]"), nombre: "dióxido de nitrógeno", significado: "Gas emitido principalmente por los motores. Irrita las vías respiratorias." },
  { sigla: "SO₂", donde: sola("SO[2₂]"), nombre: "dióxido de azufre", significado: "Gas emitido al quemar combustibles con azufre, como el carbón. Irrita las vías respiratorias." },
  { sigla: "CO", donde: sola("CO"), nombre: "monóxido de carbono", significado: "Gas sin olor emitido por los motores y las quemas." },
  { sigla: "ICA", donde: sola("ICA"), nombre: "índice de calidad", significado: "Resume las mediciones en un número y una categoría. En el aire va de 0 a 500 y un valor mayor indica peor calidad. En el agua va de 0 a 1 y un valor mayor indica mejor calidad." },
  { sigla: "ICA7", donde: sola("ICA7"), nombre: "índice de calidad del agua con siete mediciones", significado: "Va de 0, la peor calidad, a 1, la mejor. Reúne oxígeno, sólidos, DQO, conductividad, nutrientes, pH y coliformes fecales." },
  { sigla: "DBO5", donde: sola("DBO[5₅]?"), nombre: "demanda bioquímica de oxígeno en cinco días", significado: "Mide la materia orgánica del agua, como la de las aguas residuales. Un valor mayor implica menos oxígeno disponible para la vida acuática." },
  { sigla: "DQO", donde: sola("DQO"), nombre: "demanda química de oxígeno", significado: "Mide toda la materia del agua que consume oxígeno, tanto orgánica como química." },
  { sigla: "pH", donde: sola("pH"), nombre: "acidez del agua", significado: "Va de 0 a 14. Siete es neutro, menos es ácido y más es alcalino." },
  { sigla: "ICOMI", donde: sola("ICOMI"), nombre: "índice de contaminación por mineralización", significado: "Sales y minerales disueltos en el agua. Va de 0, sin contaminación, a 1, muy alta." },
  { sigla: "ICOMO", donde: sola("ICOMO"), nombre: "índice de contaminación por materia orgánica", significado: "Aguas residuales y otros restos orgánicos. Va de 0, sin contaminación, a 1, muy alta." },
  { sigla: "ICOSUS", donde: sola("ICOSUS"), nombre: "índice de contaminación por sólidos suspendidos", significado: "Tierra y partículas que enturbian el agua. Va de 0, sin contaminación, a 1, muy alta." },
  { sigla: "ICOTRO", donde: sola("ICOTRO"), nombre: "índice de contaminación por exceso de nutrientes", significado: "Se mide con el fósforo, que hace crecer algas y consume el oxígeno del agua." },
  { sigla: "ONI", donde: sola("ONI"), nombre: "índice oceánico de El Niño", significado: "Temperatura del océano Pacífico que se usa para identificar los episodios de El Niño y La Niña." },
  { sigla: "µg/m³", donde: /[µμ]g\/m³/, nombre: "microgramos por metro cúbico", significado: "Cantidad de contaminante en cada metro cúbico de aire. Un microgramo es la millonésima parte de un gramo." },
  { sigla: "mg/L", donde: /mg\/L/, nombre: "miligramos por litro", significado: "Cantidad de una sustancia en cada litro de agua." },
  { sigla: "kg/día", donde: /kg\/día/, nombre: "kilogramos por día", significado: "Cantidad de contaminante que transporta la corriente en un día." },
  { sigla: "L/s", donde: /(?<!\p{L})L\/s/u, nombre: "litros por segundo", significado: "Cantidad de agua que pasa por un punto en un segundo." },
  { sigla: "NMP/100 mL", donde: sola("NMP"), nombre: "número más probable en 100 mililitros", significado: "Cantidad estimada de bacterias, como los coliformes, en ese volumen de agua." },
  { sigla: "ND", donde: sola("ND"), nombre: "no disponible", significado: "No hay muestras con todos los datos que se necesitan para el cálculo." },
  { sigla: "SVCA", donde: sola("SVCA"), nombre: "Sistema de Vigilancia de Calidad del Aire", significado: "Las estaciones de la CDMB que miden el aire." },
  { sigla: "cm/s²", donde: /cm\/s²/, nombre: "centímetros por segundo al cuadrado", significado: "Aceleración: cambio de la velocidad del suelo en cada segundo. La gravedad es de 981 cm/s²." },
  { sigla: "USGS", donde: sola("USGS"), nombre: "Servicio Geológico de los Estados Unidos", significado: "Publica en datos abiertos los sismos de todo el mundo." },
  { sigla: "SGC", donde: sola("SGC"), nombre: "Servicio Geológico Colombiano", significado: "Entidad nacional que opera la Red Sismológica Nacional." },
  { sigla: "UDES", donde: sola("UDES"), nombre: "Universidad de Santander", significado: "Opera con la CDMB el Observatorio Sismológico del Nororiente." },
  { sigla: "IDEAM", donde: sola("IDEAM"), nombre: "Instituto de Hidrología, Meteorología y Estudios Ambientales", significado: "Entidad nacional que mide el clima y publica la lluvia y la temperatura normales de cada mes." },
  { sigla: "NASA", donde: sola("NASA"), nombre: "agencia espacial de los Estados Unidos", significado: "Publica datos abiertos de sus satélites sobre incendios, lluvia, temperatura y viento." },
  { sigla: "NOAA", donde: sola("NOAA(?:-\\d+)?"), nombre: "agencia del océano y la atmósfera de los Estados Unidos", significado: "Opera el satélite que detecta los incendios y publica el estado de El Niño y La Niña." },
  { sigla: "FIRMS", donde: sola("FIRMS"), nombre: "servicio de incendios de la NASA", significado: "Publica los puntos de calor que detectan los satélites." },
  { sigla: "VIIRS", donde: sola("VIIRS"), nombre: "sensor del satélite", significado: "Detecta el calor de los incendios en áreas de unos 375 metros." },
  { sigla: "IMERG", donde: sola("IMERG"), nombre: "lluvia por satélite de la NASA", significado: "Estima la lluvia en zonas de unos 11 por 11 kilómetros." },
  { sigla: "MERRA-2", donde: sola("MERRA-2"), nombre: "modelo del clima de la NASA", significado: "Calcula la temperatura y el viento de la región a partir de observaciones de satélite." },
  { sigla: "CAMS", donde: sola("CAMS"), nombre: "servicio europeo de la atmósfera", significado: "Modelo que estima el polvo procedente de otras regiones." },
  { sigla: "CERES", donde: sola("CERES"), nombre: "sensor de la NASA", significado: "De él se toman los aerosoles: el polvo, el humo y la sal que hay en toda la columna de aire." },
];

/** Los códigos de los puntos de agua, como LI-03: se explica el primero que aparece. */
const CODIGO = /(?<![\p{L}\p{N}-])[A-Z]{2,4}\d?-[A-Z]{0,2}-?\d{1,2}[A-Z]{0,2}(?![\p{L}\p{N}])/u;

/** Las siglas que aparecen en un texto. */
export function siglasDe(texto: string): Sigla[] {
  const codigo = texto.replace(/PM\d+|MERRA-2|NOAA-\d+/g, "").match(CODIGO)?.[0];
  return [
    ...SIGLAS.filter((s) => s.donde.test(texto)).map(({ sigla, nombre, significado }) => ({ sigla, nombre, significado })),
    ...(codigo ? [{ sigla: codigo, nombre: "código de un punto de monitoreo", significado: "Con códigos como este se identifica cada lugar de un río o una quebrada donde la CDMB toma muestras de agua." }] : []),
  ];
}
