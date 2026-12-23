import { parametroDe, type Red } from "@/lib/red-monitoreo";
import { PESOS_ICA7 } from "@/lib/red-monitoreo-ica7";

/** Qué es cada parámetro, cómo se obtiene y cómo se lee. */
type Explicacion = { es: string; dato: string; lectura: string };

const n = (x: number) => x.toLocaleString("es-CO");
const PROMEDIO = "El dato es el promedio de 24 horas de los registros horarios, válido con 18 horas o más.";
const MOVIL = "El dato es el máximo diario de los promedios móviles de 8 horas, con 6 horas válidas o más en cada uno.";
const HORARIO = "El dato es el máximo diario de los promedios de 1 hora.";
const MUESTRA = "El dato es el resultado de una muestra puntual de agua superficial.";
const RAMIREZ = "(Ramírez, Restrepo y Viña, 1997)";

const EXPLICACIONES: Record<Red, Record<string, Explicacion>> = {
  AIRE: {
    PM25: { es: "Fracción del material particulado con diámetro aerodinámico menor o igual a 2,5 µm. Reúne aerosol primario de combustión y aerosol secundario (sulfatos, nitratos y compuestos orgánicos).", dato: PROMEDIO, lectura: "Alcanza la región alveolar y tiene efecto cardiovascular y respiratorio. Su permanencia en la atmósfera es de días, lo que permite el transporte regional." },
    PM10: { es: "Fracción del material particulado con diámetro aerodinámico menor o igual a 10 µm. Incluye el PM2.5 y la fracción gruesa, de origen mecánico: resuspensión en vías, obras, canteras y suelo descubierto.", dato: PROMEDIO, lectura: "La fracción gruesa se deposita en la región torácica y sedimenta cerca de la fuente. Aumenta en periodo seco." },
    O3: { es: "Contaminante secundario que se forma por reacciones fotoquímicas entre óxidos de nitrógeno (NOₓ) y compuestos orgánicos volátiles (COV).", dato: PROMEDIO, lectura: "El nivel máximo permisible de la Resolución 2254 de 2017 es de 8 horas y se evalúa con «Ozono, máximo de 8 horas»." },
    O38H: { es: "Contaminante secundario que se forma por reacciones fotoquímicas entre óxidos de nitrógeno (NOₓ) y compuestos orgánicos volátiles (COV).", dato: MOVIL, lectura: "Corresponde al tiempo de exposición de la norma: un valor sobre el límite implica al menos un periodo de 8 horas en excedencia." },
    NO2: { es: "Gas de combustión a alta temperatura, emitido por fuentes móviles y calderas. Es precursor del ozono y de los nitratos del PM2.5.", dato: PROMEDIO, lectura: "Con esta serie se evalúa el límite anual. El de 1 hora se evalúa con «Dióxido de nitrógeno, máximo de 1 hora»." },
    NO21H: { es: "Gas de combustión a alta temperatura, emitido por fuentes móviles y calderas.", dato: HORARIO, lectura: "Registra la exposición aguda, asociada con las horas de mayor flujo vehicular." },
    SO2: { es: "Gas emitido en la combustión de carbón y de derivados del petróleo con azufre. Es precursor de los sulfatos del PM2.5.", dato: PROMEDIO, lectura: "Es indicador de fuentes fijas y de diésel con azufre." },
    SO21H: { es: "Gas emitido en la combustión de carbón y de derivados del petróleo con azufre.", dato: HORARIO, lectura: "Registra la exposición aguda. Un máximo horario aislado es compatible con una fuente próxima o con una condición del equipo." },
    CO: { es: "Gas de combustión incompleta, emitido principalmente por vehículos a gasolina.", dato: PROMEDIO, lectura: "Los niveles máximos permisibles de la Resolución 2254 de 2017 son de 1 y 8 horas y se evalúan con «Monóxido de carbono, máximo de 1 hora» y «máximo de 8 horas»." },
    CO8H: { es: "Gas de combustión incompleta, emitido principalmente por vehículos a gasolina.", dato: MOVIL, lectura: "Forma carboxihemoglobina y reduce el transporte de oxígeno en la sangre. Es el tiempo de exposición del ICA del aire." },
    CO1H: { es: "Gas de combustión incompleta, emitido principalmente por vehículos a gasolina.", dato: HORARIO, lectura: "Registra la exposición aguda, asociada con el tránsito próximo a la estación." },
    TEMP: { es: "Temperatura del aire ambiente, medida por el sensor meteorológico de la estación de calidad del aire.", dato: PROMEDIO, lectura: "Es variable de apoyo: interviene en la formación de ozono y en la altura de la capa de mezcla." },
    HUMR: { es: "Relación entre la presión de vapor del aire y la de saturación a la misma temperatura.", dato: PROMEDIO, lectura: "Con humedad alta, el aerosol higroscópico aumenta de masa y puede influir en la medición del material particulado." },
    PRECIP: { es: "Lámina de lluvia registrada por el pluviómetro de la estación de calidad del aire. 1 mm equivale a 1 L/m².", dato: "El dato es el acumulado del día.", lectura: "Se usa para evaluar la deposición húmeda y la supresión de la resuspensión." },
  },
  MDC: {
    ICA7: {
      es: "Indicador del IDEAM que integra siete variables fisicoquímicas y microbiológicas: saturación de oxígeno, sólidos suspendidos, DQO, conductividad, relación entre nitrógeno y fósforo, pH y coliformes fecales.",
      dato: `Es la suma ponderada de los subíndices de las siete variables, con peso de ${n(PESOS_ICA7.oxigeno)} para el oxígeno y de ${n(PESOS_ICA7.sst)} para cada una de las demás.`,
      lectura: "Escala de 0 (Muy mala) a 1 (Buena). Requiere las siete variables en la misma muestra.",
    },
    ICOMI: { es: `Índice de contaminación por mineralización ${RAMIREZ}. Estima la presencia de sales disueltas en el agua.`, dato: "Es el promedio de los subíndices de conductividad, dureza y alcalinidad de la muestra.", lectura: "Escala de 0 (sin contaminación) a 1 (muy alta), inversa a la del ICA7. Los valores altos corresponden a exceso de sales, por la litología o por vertimientos." },
    ICOMO: { es: `Índice de contaminación por materia orgánica ${RAMIREZ}. Estima la carga orgánica, como la de vertimientos domésticos y pecuarios.`, dato: "Es el promedio de los subíndices de DBO5, coliformes totales y saturación de oxígeno de la muestra.", lectura: "Escala de 0 (sin contaminación) a 1 (muy alta), inversa a la del ICA7." },
    ICOSUS: { es: `Índice de contaminación por sólidos suspendidos ${RAMIREZ}. Estima el efecto del material en suspensión.`, dato: "Se calcula solo con la concentración de sólidos suspendidos: menos de 10 mg/L vale 0 y más de 340 mg/L vale 1.", lectura: "Escala de 0 (sin contaminación) a 1 (muy alta), inversa a la del ICA7. Aumenta con la escorrentía, por el arrastre de sedimento." },
    OD: { es: "Concentración de oxígeno disuelto en la columna de agua, determinante para la biota acuática.", dato: MUESTRA, lectura: "Disminuye por la demanda de la materia orgánica, por el aumento de la temperatura y con la altitud." },
    SATURACION: { es: "Oxígeno disuelto como porcentaje de la concentración de equilibrio a la temperatura y altitud del punto.", dato: "Se calcula con el oxígeno disuelto, la temperatura del agua y la altitud del punto.", lectura: "Valores próximos a 100 % corresponden a equilibrio con la atmósfera; valores bajos, a demanda de oxígeno; por encima de 100 %, a turbulencia o fotosíntesis." },
    DBO5: { es: "Demanda bioquímica de oxígeno a cinco días y 20 °C: oxígeno consumido en la degradación biológica de la materia orgánica.", dato: MUESTRA, lectura: "Es el indicador de carga orgánica biodegradable, característica de los vertimientos domésticos." },
    DQO: { es: "Demanda química de oxígeno: oxígeno equivalente para oxidar químicamente la materia orgánica, biodegradable y no biodegradable.", dato: MUESTRA, lectura: "Una relación DQO/DBO5 alta indica carga poco biodegradable, frecuente en vertimientos industriales. Es variable del ICA7." },
    PH: { es: "Potencial de hidrógeno: logaritmo negativo de la actividad del ion hidrógeno, en escala de 0 a 14.", dato: MUESTRA, lectura: "Condiciona la solubilidad de los metales y la toxicidad del amonio. Es variable del ICA7." },
    CONDUCTIVIDAD: { es: "Capacidad del agua para conducir la corriente eléctrica, función de la concentración de iones disueltos.", dato: MUESTRA, lectura: "Un incremento entre dos puntos de la misma corriente indica un vertimiento o un cambio litológico. Es variable del ICA7 y del ICOMI." },
    TEMPERATURAAGUA: { es: "Temperatura de la corriente en el momento del muestreo.", dato: "El dato se mide en campo con cada muestra.", lectura: "Controla la solubilidad del oxígeno y la velocidad de degradación de la materia orgánica. Varía con la altitud y la hora de muestreo." },
    TURBIEDAD: { es: "Pérdida de transparencia del agua por material en suspensión, medida por dispersión de luz.", dato: MUESTRA, lectura: "Aumenta con la escorrentía, la erosión y los vertimientos." },
    SOLIDOSSUSPENDIDOS: { es: "Material retenido por filtración de la muestra: sedimento mineral y materia orgánica particulada.", dato: MUESTRA, lectura: "Reducen la penetración de la luz y transportan metales, fósforo y bacterias. Es variable del ICA7 y define el ICOSUS." },
    COLIFORMESFECALES: { es: "Bacterias termotolerantes de origen intestinal, de humanos y animales de sangre caliente.", dato: "El dato es el número más probable (NMP) por 100 mL.", lectura: "Indican contaminación fecal reciente y presencia potencial de patógenos. Varían en órdenes de magnitud, por lo que se comparan medianas." },
    COLIFORMESTOTALES: { es: "Grupo bacteriano que incluye las de origen fecal y las propias del suelo y la vegetación.", dato: "El dato es el número más probable (NMP) por 100 mL.", lectura: "No es prueba de contaminación fecal por sí solo: se interpreta con los coliformes fecales. Es variable del ICOMO." },
    DUREZA: { es: "Concentración de calcio y magnesio, expresada como carbonato de calcio (CaCO₃).", dato: MUESTRA, lectura: "Depende de la litología de la cuenca. Es variable del ICOMI." },
    ALCALINIDAD: { es: "Capacidad de neutralización de ácidos, dada principalmente por los bicarbonatos y expresada como carbonato de calcio (CaCO₃).", dato: MUESTRA, lectura: "Define la capacidad amortiguadora de la corriente frente a un vertimiento ácido. Es variable del ICOMI." },
    NITRATOS: { es: "Forma oxidada del nitrógeno, procedente de fertilizantes, del suelo y de la nitrificación de aguas residuales.", dato: `${MUESTRA} Se expresa como nitrógeno (mg N/L).`, lectura: "En exceso, junto con el fósforo, favorece la eutrofización." },
    NITROGENOTOTAL: { es: "Suma de las formas de nitrógeno en el agua: orgánico, amoniacal, nitritos y nitratos.", dato: "Si el laboratorio no lo reporta, es la suma de nitrógeno Kjeldahl, nitritos y nitratos.", lectura: "Con el fósforo total conforma la relación NT/PT, una de las siete variables del ICA7." },
    FOSFOROTOTAL: { es: "Suma de las formas de fósforo en el agua, procedente de aguas residuales, detergentes, fertilizantes y sedimento.", dato: MUESTRA, lectura: "Define el ICOTRO, índice de contaminación trófica: oligotrófico (menor de 0,01 mg/L), mesotrófico (0,01 a 0,02), eutrófico (hasta 1) e hipereutrófico (mayor de 1)." },
  },
  RHC: {
    PRECIPITACION: { es: "Lámina de lluvia acumulada sobre una superficie horizontal. 1 mm equivale a 1 L/m².", dato: "El dato es el acumulado del día. En periodos largos se muestra el total de cada mes.", lectura: "Los totales mensuales definen el régimen de lluvias y las anomalías frente al promedio del mismo mes." },
    TEMPERATURA: { es: "Temperatura del aire en la estación meteorológica.", dato: "El dato es la media del día.", lectura: "Varía principalmente con la altitud, por lo que cada estación se compara consigo misma." },
    HUMEDAD: { es: "Relación entre la presión de vapor del aire y la de saturación a la misma temperatura.", dato: "El dato es la media del día.", lectura: "Sigue el régimen de lluvias y es inversa a la temperatura." },
    CAUDAL: { es: "Volumen de agua que atraviesa la sección transversal de la corriente por unidad de tiempo.", dato: "El dato es el resultado de cada aforo, medición puntual que no representa el promedio del mes.", lectura: "Es la base del cálculo de carga contaminante y de la capacidad de dilución de la corriente." },
    NIVEL: { es: "Altura de la lámina de agua leída en el limnímetro de la estación.", dato: "El dato es la media del día.", lectura: "Registra crecientes y estiajes. No es comparable entre estaciones, porque cada limnímetro tiene su propio cero de referencia." },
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

/** Párrafo técnico del parámetro: qué es, cómo se obtiene el dato, cómo se lee y con qué se compara. */
export function explicarParametro(red: Red, codigo: string): string {
  const e = EXPLICACIONES[red][codigo];
  return e ? [e.es, e.dato, e.lectura, referencia(red, codigo)].filter(Boolean).join(" ") : "";
}
