import { parametroDe, type Red } from "@/lib/red-monitoreo";
import { PESOS_ICA7 } from "@/lib/red-monitoreo-ica7";

/** Qué es cada parámetro, cómo se obtiene y cómo se lee. */
type Explicacion = { es: string; dato: string; lectura: string };

const n = (x: number) => x.toLocaleString("es-CO");
const PROMEDIO = "Cada dato es el promedio de 24 horas; se exige medición en 18 horas o más.";
const MOVIL = "Cada dato es el promedio de 8 horas seguidas más alto del día.";
const HORARIO = "Cada dato es la hora con el promedio más alto del día.";
const MUESTRA = "Cada dato es el resultado de una muestra tomada en la corriente.";
const ESCALA_ICO = "Va de 0 (sin contaminación) a 1 (contaminación muy alta), al contrario del ICA7.";
const RAMIREZ = "(Ramírez, Restrepo y Viña, 1997)";

const EXPLICACIONES: Record<Red, Record<string, Explicacion>> = {
  AIRE: {
    PM25: { es: "Partículas de 2,5 micrómetros (µm) de diámetro o menos. Por lo general provienen de la combustión (vehículos, industria y quemas) o se forman en el aire a partir de gases.", dato: PROMEDIO, lectura: "Por su tamaño alcanzan los alvéolos pulmonares. Permanecen días en el aire; por esta razón, el viento puede transportarlas desde otras regiones. La concentración no identifica la fuente." },
    PM10: { es: "Partículas de 10 micrómetros (µm) de diámetro o menos. Reúne el PM2.5 y partículas más gruesas: polvo de vías, obras, canteras y suelo descubierto.", dato: PROMEDIO, lectura: "Las partículas gruesas se depositan cerca de donde se generan. La concentración aumenta en época seca." },
    O3: { es: "Gas que no se emite directamente: se forma en el aire cuando la radiación solar hace reaccionar óxidos de nitrógeno y compuestos orgánicos volátiles.", dato: PROMEDIO, lectura: "La norma no fija un límite de 24 horas. El cumplimiento se consulta en «Ozono, máximo de 8 horas»." },
    O38H: { es: "Gas que no se emite directamente: se forma en el aire cuando la radiación solar hace reaccionar óxidos de nitrógeno y compuestos orgánicos volátiles.", dato: MOVIL, lectura: "Es el tiempo de exposición que fija la norma. Cada dato es el mayor promedio de 8 horas seguidas del día: puede superar el límite con pocas horas de concentración muy alta." },
    NO2: { es: "Gas de combustión a alta temperatura, emitido por vehículos y calderas. Contribuye a formar ozono y PM2.5.", dato: PROMEDIO, lectura: "Con este dato se evalúa el límite anual. El de 1 hora se consulta en «Dióxido de nitrógeno, máximo de 1 hora»." },
    NO21H: { es: "Gas de combustión a alta temperatura, emitido por vehículos y calderas.", dato: HORARIO, lectura: "Indica la exposición de corta duración: es la hora más alta del día." },
    SO2: { es: "Gas que se emite al quemar combustibles con azufre, como el carbón y el diésel. Contribuye a formar PM2.5.", dato: PROMEDIO, lectura: "Los valores altos son compatibles con fuentes que queman combustibles con azufre. La concentración no identifica la fuente." },
    SO21H: { es: "Gas que se emite al quemar combustibles con azufre, como el carbón y el diésel.", dato: HORARIO, lectura: "Indica la exposición de corta duración. Una sola hora alta es compatible con una fuente cercana o con una falla del equipo." },
    CO: { es: "Gas de combustión incompleta, emitido principalmente por vehículos a gasolina.", dato: PROMEDIO, lectura: "La norma no fija un límite de 24 horas. El cumplimiento se consulta en «Monóxido de carbono, máximo de 1 hora» y «máximo de 8 horas»." },
    CO8H: { es: "Gas de combustión incompleta, emitido principalmente por vehículos a gasolina.", dato: MOVIL, lectura: "Reduce la capacidad de la sangre para transportar oxígeno. Con este dato se calcula el ICA del aire." },
    CO1H: { es: "Gas de combustión incompleta, emitido principalmente por vehículos a gasolina.", dato: HORARIO, lectura: "Indica la exposición de corta duración: es la hora más alta del día." },
    TEMP: { es: "Temperatura del aire, medida en la estación de calidad del aire.", dato: PROMEDIO, lectura: "Apoya la interpretación de los contaminantes: la temperatura alta favorece la formación de ozono y la mezcla vertical del aire." },
    HUMR: { es: "Vapor de agua en el aire, como porcentaje del máximo que admite a esa temperatura.", dato: PROMEDIO, lectura: "Con humedad alta las partículas absorben agua y su concentración medida puede aumentar." },
    PRECIP: { es: "Lluvia medida en la estación de calidad del aire. 1 mm equivale a 1 litro por metro cuadrado.", dato: "Cada dato es el total del día. Si el día tiene horas sin dato, el total es parcial.", lectura: "Permite evaluar cuánto disminuyen las partículas en los días con lluvia." },
  },
  MDC: {
    ICA7: { es: "Índice de calidad del agua del IDEAM. Resume en un solo valor siete variables: oxígeno disuelto (saturación), sólidos suspendidos, DQO, conductividad, relación entre nitrógeno y fósforo, pH y coliformes fecales.", dato: `Cada variable se convierte a una escala de 0 a 1. El oxígeno pesa ${n(PESOS_ICA7.oxigeno * 100)} % y cada una de las demás, ${n(PESOS_ICA7.sst * 100)} %.`, lectura: "Va de 0 (Muy mala) a 1 (Buena). Solo se calcula si la muestra tiene las siete variables." },
    ICOMI: { es: `Índice de contaminación por mineralización ${RAMIREZ}: cantidad de sales disueltas en el agua.`, dato: "Promedia los índices de conductividad, dureza y alcalinidad de la muestra.", lectura: ESCALA_ICO },
    ICOMO: { es: `Índice de contaminación por materia orgánica ${RAMIREZ}. Señala el nivel de contaminación, no su origen.`, dato: "Promedia los índices de DBO5, coliformes totales y saturación de oxígeno de la muestra.", lectura: ESCALA_ICO },
    ICOSUS: { es: `Índice de contaminación por sólidos suspendidos ${RAMIREZ}, como el sedimento que arrastra la lluvia.`, dato: "Se calcula con los sólidos suspendidos de la muestra: menos de 10 mg/L vale 0 y más de 340 mg/L vale 1.", lectura: ESCALA_ICO },
    OD: { es: "Oxígeno disponible en el agua para los peces y demás organismos acuáticos.", dato: MUESTRA, lectura: "Un valor bajo indica materia orgánica en descomposición, que lo consume. También disminuye con la temperatura y la altitud." },
    SATURACION: { es: "Oxígeno disuelto, como porcentaje del máximo que admite el agua a la temperatura y altitud del punto.", dato: "Se calcula con el oxígeno disuelto, la temperatura del agua y la altitud.", lectura: "Cerca de 100 % es la condición natural. Un valor bajo indica consumo de oxígeno por materia orgánica; por encima de 100 %, turbulencia o algas." },
    DBO5: { es: "Demanda bioquímica de oxígeno en cinco días: oxígeno que consumen las bacterias al degradar la materia orgánica del agua.", dato: MUESTRA, lectura: "Un valor alto indica carga orgánica biodegradable. Es compatible con aguas residuales domésticas y con otros vertimientos orgánicos." },
    DQO: { es: "Demanda química de oxígeno: oxígeno necesario para oxidar toda la materia orgánica del agua, biodegradable o no.", dato: MUESTRA, lectura: "Si es muy superior a la DBO5, la carga es poco biodegradable, como en algunos vertimientos industriales. Es una de las variables del ICA7." },
    PH: { es: "Grado de acidez del agua, en escala de 0 a 14: 7 es neutro, menos de 7 es ácido y más de 7 es alcalino.", dato: MUESTRA, lectura: "Fuera del rango natural aumenta la toxicidad de los metales y del amonio. Es una de las variables del ICA7." },
    CONDUCTIVIDAD: { es: "Capacidad del agua para conducir la electricidad, que aumenta con las sales disueltas.", dato: MUESTRA, lectura: "Un aumento entre dos puntos de la misma corriente es compatible con un vertimiento, un afluente o un cambio en el tipo de roca. Es variable del ICA7 y del ICOMI." },
    TEMPERATURAAGUA: { es: "Temperatura de la corriente al momento del muestreo.", dato: "Se mide en campo con cada muestra.", lectura: "El agua más cálida retiene menos oxígeno. Cambia con la altitud y con la hora del muestreo." },
    TURBIEDAD: { es: "Pérdida de transparencia del agua por el material en suspensión.", dato: MUESTRA, lectura: "Aumenta con la lluvia, la erosión y los vertimientos." },
    SOLIDOSSUSPENDIDOS: { es: "Material que queda en el filtro al pasar la muestra: sedimento y materia orgánica.", dato: MUESTRA, lectura: "Reducen el paso de la luz y transportan metales, fósforo y bacterias. Son variable del ICA7 y definen el ICOSUS." },
    COLIFORMESFECALES: { es: "Bacterias del intestino de personas y animales.", dato: "Cada dato es el número más probable (NMP) de bacterias en 100 mL.", lectura: "Indican contaminación fecal reciente, como la de aguas residuales. Un resultado puede ser miles de veces mayor que otro, por lo que se comparan medianas." },
    CAUDAL: { es: "Volumen de agua que pasa por el punto en un segundo, medido al tomar la muestra.", dato: "Cada dato es un aforo de ese momento. No es el promedio del mes.", lectura: "Multiplicado por la concentración de la misma muestra da la carga contaminante, en kilogramos por día." },
    COLIFORMESTOTALES: { es: "Grupo de bacterias que reúne las fecales y las propias del suelo y la vegetación.", dato: "Cada dato es el número más probable (NMP) de bacterias en 100 mL.", lectura: "Por sí solas no demuestran contaminación fecal: se interpretan junto con los coliformes fecales. Son variable del ICOMO." },
    DUREZA: { es: "Cantidad de calcio y magnesio en el agua, expresada como carbonato de calcio (CaCO₃).", dato: MUESTRA, lectura: "Depende sobre todo de las rocas de la cuenca. Es variable del ICOMI." },
    ALCALINIDAD: { es: "Capacidad del agua para neutralizar ácidos, expresada como carbonato de calcio (CaCO₃).", dato: MUESTRA, lectura: "Un valor alto indica que la corriente resiste mejor un vertimiento ácido. Es variable del ICOMI." },
    NITRATOS: { es: "Forma del nitrógeno procedente de fertilizantes, del suelo y de aguas residuales.", dato: `${MUESTRA} Se expresa como nitrógeno (mg N/L).`, lectura: "En exceso, junto con el fósforo, favorece el crecimiento de algas (eutrofización)." },
    NITROGENOTOTAL: { es: "Suma de todas las formas de nitrógeno en el agua: orgánico, amoniacal, nitritos y nitratos.", dato: "Si el laboratorio no lo reporta, se suman el nitrógeno Kjeldahl, los nitritos y los nitratos.", lectura: "Su relación con el fósforo total es una de las siete variables del ICA7." },
    FOSFOROTOTAL: { es: "Suma de todas las formas de fósforo en el agua, procedentes de aguas residuales, detergentes, fertilizantes y sedimento.", dato: MUESTRA, lectura: "En exceso favorece el crecimiento de algas. Define el ICOTRO: oligotrófico (menos de 0,01 mg/L), mesotrófico (0,01 a 0,02), eutrófico (hasta 1) e hipereutrófico (más de 1)." },
  },
  RHC: {
    PRECIPITACION: { es: "Cantidad de lluvia. 1 mm equivale a 1 litro por metro cuadrado.", dato: "Cada dato es el total del día. En periodos largos se muestra el total del mes.", lectura: "Los totales de cada mes definen las épocas de lluvia y seca, y permiten establecer si un mes fue más lluvioso o más seco de lo normal." },
    TEMPERATURA: { es: "Temperatura del aire en la estación meteorológica.", dato: "Cada dato es el promedio del día.", lectura: "Depende sobre todo de la altitud, por lo que cada estación se compara consigo misma." },
    HUMEDAD: { es: "Vapor de agua en el aire, como porcentaje del máximo que admite a esa temperatura.", dato: "Cada dato es el promedio del día.", lectura: "Aumenta en época de lluvias y disminuye cuando aumenta la temperatura." },
    CAUDAL: { es: "Volumen de agua que pasa por la corriente en una unidad de tiempo.", dato: "Cada dato es un aforo, es decir, una medición en campo de ese momento. No es el promedio del mes.", lectura: "Con un caudal alto la corriente diluye mejor los vertimientos. Se usa para calcular la carga contaminante." },
    NIVEL: { es: "Altura del agua, leída en la regla (limnímetro) de la estación.", dato: "Cada dato es el promedio del día.", lectura: "Muestra las crecientes y los periodos de aguas bajas. No se compara entre estaciones, porque cada regla tiene su propio cero." },
  },
};

const CON_OBJETIVO = new Set(["OD", "DBO5", "DQO", "PH", "SOLIDOSSUSPENDIDOS", "NITRATOS", "COLIFORMESFECALES"]);

/** El límite del aire sale de la tabla de parámetros, para no repetir cifras. */
function referencia(red: Red, codigo: string): string | null {
  const p = parametroDe(red, codigo);
  if (red === "MDC" && CON_OBJETIVO.has(codigo)) return "El valor que debe cumplir es el objetivo de calidad que la CDMB fijó para cada tramo.";
  const partes = [p?.limite && `${n(p.limite.valor)} ${p.unidad} en ${p.exposicion ?? "24 horas"}`, p?.limiteAnual && `${n(p.limiteAnual)} ${p.unidad} en el año`].filter(Boolean);
  return partes.length ? `Nivel máximo permisible: ${partes.join(" y ")} (Resolución 2254 de 2017, artículo 2).` : null;
}

/** Solo la definición, para donde no cabe el párrafo. */
export const definicionParametro = (red: Red, codigo: string): string => EXPLICACIONES[red][codigo]?.es ?? "";

/** Párrafo del parámetro, técnico y en frases cortas: qué es, cómo se obtiene el dato, cómo se lee y con qué se compara. */
export function explicarParametro(red: Red, codigo: string): string {
  const e = EXPLICACIONES[red][codigo];
  return e ? [e.es, e.dato, e.lectura, referencia(red, codigo)].filter(Boolean).join(" ") : "";
}
