import { parametroDe, type Red } from "@/lib/red-monitoreo";
import { PESOS_ICA7 } from "@/lib/red-monitoreo-ica7";

/** Qué es cada parámetro, cómo se obtiene y cómo se lee. */
type Explicacion = { es: string; dato: string; lectura: string };

const n = (x: number) => x.toLocaleString("es-CO");
const PROMEDIO = "El dato es el promedio de las horas válidas del día, que los equipos de la estación registran de forma continua.";
const MOVIL = "El dato es el mayor promedio móvil de 8 horas del día. Cada promedio exige 6 horas válidas o más.";
const HORARIO = "El dato es el mayor promedio de 1 hora del día.";
const MUESTRA = "El dato es el resultado de cada muestra tomada en la corriente.";
const RAMIREZ = "(Ramírez, Restrepo y Viña, 1997)";

const EXPLICACIONES: Record<Red, Record<string, Explicacion>> = {
  AIRE: {
    PM25: { es: "Partículas suspendidas en el aire con diámetro aerodinámico de 2,5 micrómetros o menos. Provienen sobre todo de la combustión de vehículos, industria y quemas, y de reacciones entre gases.", dato: PROMEDIO, lectura: "Por su tamaño llegan a los alvéolos pulmonares. A mayor concentración, mayor riesgo respiratorio y cardiovascular." },
    PM10: { es: "Partículas suspendidas en el aire con diámetro aerodinámico de 10 micrómetros o menos. Incluyen el PM2.5 y partículas más gruesas, como el polvo de vías, obras y canteras.", dato: PROMEDIO, lectura: "La fracción gruesa se retiene en las vías respiratorias superiores. Los valores suelen subir en días secos." },
    O3: { es: "Gas que se forma en la atmósfera cuando los óxidos de nitrógeno y los compuestos orgánicos volátiles reaccionan con la luz solar. No sale directamente de una fuente.", dato: PROMEDIO, lectura: "Suele ser mayor en horas de sol. El límite de la Resolución 2254 de 2017 es de 8 horas: se evalúa con «Ozono, máximo de 8 horas»." },
    O38H: { es: "Gas que se forma en la atmósfera cuando los óxidos de nitrógeno y los compuestos orgánicos volátiles reaccionan con la luz solar.", dato: MOVIL, lectura: "Es el tiempo de exposición de la norma. Un valor sobre el límite indica al menos un periodo de 8 horas con exceso en ese día." },
    NO2: { es: "Gas que se produce en combustiones a alta temperatura, principalmente en motores de vehículos y calderas. Participa en la formación de ozono y de partículas finas.", dato: PROMEDIO, lectura: "Con estos promedios se evalúa el límite anual. El de 1 hora se evalúa con «Dióxido de nitrógeno, máximo de 1 hora»." },
    NO21H: { es: "Gas que se produce en combustiones a alta temperatura, principalmente en motores de vehículos y calderas.", dato: HORARIO, lectura: "Muestra los picos de corta duración, asociados con las horas de mayor tráfico." },
    SO2: { es: "Gas que se produce al quemar combustibles que contienen azufre, como el carbón y algunos derivados del petróleo.", dato: PROMEDIO, lectura: "Irrita las vías respiratorias y contribuye a formar partículas de sulfato." },
    SO21H: { es: "Gas que se produce al quemar combustibles que contienen azufre, como el carbón y algunos derivados del petróleo.", dato: HORARIO, lectura: "Muestra los picos de corta duración. Una hora alta aislada puede deberse a una fuente cercana o a una falla del equipo." },
    CO: { es: "Gas sin color ni olor que se produce en la combustión incompleta, sobre todo en vehículos de gasolina.", dato: PROMEDIO, lectura: "Los límites de la Resolución 2254 de 2017 son de 1 y 8 horas: se evalúan con «Monóxido de carbono, máximo de 1 hora» y «máximo de 8 horas»." },
    CO8H: { es: "Gas sin color ni olor que se produce en la combustión incompleta, sobre todo en vehículos de gasolina.", dato: MOVIL, lectura: "Reduce la capacidad de la sangre para transportar oxígeno. Este tiempo de exposición también se usa en el ICA del aire." },
    CO1H: { es: "Gas sin color ni olor que se produce en la combustión incompleta, sobre todo en vehículos de gasolina.", dato: HORARIO, lectura: "Muestra los picos de corta duración, asociados con el tráfico cercano a la estación." },
    TEMP: { es: "Temperatura del aire ambiente, medida por el sensor meteorológico de cada estación de calidad del aire.", dato: PROMEDIO, lectura: "Ayuda a interpretar los contaminantes: el calor y la radiación favorecen la formación de ozono." },
    HUMR: { es: "Vapor de agua que contiene el aire, como porcentaje del máximo que admite a esa temperatura.", dato: PROMEDIO, lectura: "Cerca de 100 % el aire está saturado. La humedad alta hace crecer las partículas y puede influir en su medición." },
    PRECIP: { es: "Lluvia que registra el pluviómetro de cada estación de calidad del aire. Un milímetro equivale a un litro de agua por metro cuadrado.", dato: "El dato es la suma de la lluvia del día.", lectura: "La lluvia arrastra partículas del aire, por lo que el material particulado suele bajar en los días lluviosos." },
  },
  MDC: {
    ICA7: {
      es: "Índice de calidad del agua del IDEAM. Resume en un número siete variables: saturación de oxígeno, sólidos suspendidos, DQO, conductividad, relación entre nitrógeno y fósforo, pH y coliformes fecales.",
      dato: `Cada variable se convierte en un subíndice de 0 a 1. El ICA7 es la suma ponderada: el oxígeno pesa ${n(PESOS_ICA7.oxigeno)} y las otras seis, ${n(PESOS_ICA7.sst)} cada una.`,
      lectura: "Va de 0 (muy mala) a 1 (buena). A mayor valor, mejor calidad. Si falta una variable, la muestra no tiene ICA7.",
    },
    ICOMI: { es: `Índice de contaminación por mineralización ${RAMIREZ}. Estima la presencia de sales disueltas en el agua.`, dato: "Es el promedio de los subíndices de conductividad, dureza y alcalinidad de la muestra.", lectura: "Va de 0 (ninguna contaminación) a 1 (muy alta), al contrario del ICA7. Valores altos indican exceso de sales, por la geología o por vertimientos." },
    ICOMO: { es: `Índice de contaminación por materia orgánica ${RAMIREZ}. Estima la carga orgánica, como la de vertimientos domésticos y pecuarios.`, dato: "Es el promedio de los subíndices de DBO5, coliformes totales y saturación de oxígeno de la muestra.", lectura: "Va de 0 (ninguna contaminación) a 1 (muy alta), al contrario del ICA7." },
    ICOSUS: { es: `Índice de contaminación por sólidos suspendidos ${RAMIREZ}. Estima el efecto del material en suspensión.`, dato: "Se calcula solo con la concentración de sólidos suspendidos: menos de 10 mg/L vale 0 y más de 340 mg/L vale 1.", lectura: "Va de 0 (ninguna contaminación) a 1 (muy alta), al contrario del ICA7. Suele subir con las lluvias, por el arrastre de sedimentos." },
    OD: { es: "Oxígeno presente en el agua, del que dependen los peces y los demás organismos acuáticos.", dato: MUESTRA, lectura: "A mayor valor, mejor condición. Baja cuando los microorganismos consumen oxígeno al descomponer materia orgánica, y también con la temperatura y la altitud." },
    SATURACION: { es: "Oxígeno disuelto como porcentaje del máximo que el agua admite a su temperatura y altitud.", dato: "Se calcula con el oxígeno disuelto, la temperatura del agua y la altitud del punto.", lectura: "Cerca de 100 % indica buena aireación. Valores bajos indican consumo de oxígeno; por encima de 100 %, turbulencia o fotosíntesis de algas." },
    DBO5: { es: "Demanda bioquímica de oxígeno: oxígeno que consumen los microorganismos durante cinco días, a 20 °C, al descomponer la materia orgánica del agua.", dato: MUESTRA, lectura: "A mayor valor, más materia orgánica biodegradable. Es el indicador habitual de los vertimientos domésticos." },
    DQO: { es: "Demanda química de oxígeno: oxígeno equivalente que se requiere para oxidar con un reactivo químico la materia orgánica del agua, biodegradable o no.", dato: MUESTRA, lectura: "A mayor valor, más carga contaminante. Una DQO muy superior a la DBO5 indica sustancias poco biodegradables, frecuentes en vertimientos industriales." },
    PH: { es: "Acidez o basicidad del agua, en una escala logarítmica de 0 a 14.", dato: MUESTRA, lectura: "7 es neutro, menos es ácido y más es básico. Una unidad equivale a un cambio de diez veces en la acidez." },
    CONDUCTIVIDAD: { es: "Capacidad del agua para conducir la corriente eléctrica. Depende de las sales disueltas.", dato: MUESTRA, lectura: "A mayor valor, más sales. Un aumento entre dos puntos de la misma corriente puede indicar un vertimiento o un cambio en la geología." },
    TEMPERATURAAGUA: { es: "Temperatura de la corriente en el momento del muestreo.", dato: "El dato se mide en campo con cada muestra.", lectura: "El agua más caliente retiene menos oxígeno y acelera la descomposición de la materia orgánica. Varía con la altitud y la hora." },
    TURBIEDAD: { es: "Pérdida de transparencia del agua por partículas en suspensión, medida por la luz que dispersan.", dato: MUESTRA, lectura: "A mayor valor, agua menos transparente. Suele subir con las lluvias, la erosión y los vertimientos." },
    SOLIDOSSUSPENDIDOS: { es: "Partículas del agua que quedan retenidas en un filtro, como sedimentos y materia orgánica.", dato: MUESTRA, lectura: "A mayor valor, más material en suspensión. Reducen el paso de la luz y transportan otros contaminantes." },
    COLIFORMESFECALES: { es: "Bacterias que viven en el intestino de las personas y de otros animales de sangre caliente.", dato: "El dato es el número más probable (NMP), una estimación estadística por cada 100 mL de muestra.", lectura: "Indican contaminación fecal reciente y posible presencia de patógenos. Varían en órdenes de magnitud: por eso conviene comparar medianas y no promedios." },
    COLIFORMESTOTALES: { es: "Grupo de bacterias que incluye las de origen fecal y otras propias del suelo y la vegetación.", dato: "El dato es el número más probable (NMP), una estimación estadística por cada 100 mL de muestra.", lectura: "Un valor alto no prueba por sí solo contaminación fecal: se interpreta junto con los coliformes fecales. Entra en el ICOMO." },
    DUREZA: { es: "Contenido de calcio y magnesio en el agua, expresado como carbonato de calcio.", dato: MUESTRA, lectura: "A mayor valor, agua más dura. Depende sobre todo de las rocas de la cuenca. Entra en el ICOMI." },
    ALCALINIDAD: { es: "Capacidad del agua para neutralizar ácidos, dada principalmente por los bicarbonatos. Se expresa como carbonato de calcio.", dato: MUESTRA, lectura: "Con alcalinidad alta, el pH cambia menos ante un vertimiento ácido. Entra en el ICOMI." },
    NITRATOS: { es: "Forma más oxidada del nitrógeno en el agua. Proviene de fertilizantes, del suelo y de la descomposición de aguas residuales.", dato: `${MUESTRA} Se expresa como nitrógeno (mg N/L).`, lectura: "A mayor valor, más nutrientes. En exceso, junto con el fósforo, favorecen el crecimiento de algas." },
    NITROGENOTOTAL: { es: "Suma de todas las formas de nitrógeno en el agua: orgánico, amoniacal, nitritos y nitratos.", dato: "Si el laboratorio no lo reporta, es la suma de nitrógeno Kjeldahl, nitritos y nitratos.", lectura: "Con el fósforo total forma una de las siete variables del ICA7." },
    FOSFOROTOTAL: { es: "Suma de todas las formas de fósforo en el agua. Proviene de aguas residuales, detergentes, fertilizantes y sedimentos.", dato: MUESTRA, lectura: "Define el ICOTRO, índice de contaminación trófica: oligotrófico (menor de 0,01 mg/L), mesotrófico (0,01 a 0,02), eutrófico (hasta 1) e hipereutrófico (mayor de 1)." },
  },
  RHC: {
    PRECIPITACION: { es: "Lluvia que cae sobre una superficie plana. Un milímetro equivale a un litro de agua por metro cuadrado.", dato: "El dato es la suma del día. En periodos largos se muestra el total de cada mes.", lectura: "Con los totales mensuales se reconocen las temporadas secas y lluviosas, y los meses fuera de lo habitual." },
    TEMPERATURA: { es: "Temperatura del aire en la estación meteorológica.", dato: "El dato es la media del día.", lectura: "En la jurisdicción cambia sobre todo con la altitud, por lo que cada estación se compara consigo misma." },
    HUMEDAD: { es: "Vapor de agua que contiene el aire, como porcentaje del máximo que admite a esa temperatura.", dato: "El dato es la media del día.", lectura: "Cerca de 100 % el aire está saturado." },
    CAUDAL: { es: "Volumen de agua que pasa por una sección de la corriente en una unidad de tiempo.", dato: "El dato es el resultado de cada aforo, que es una medición puntual y no un promedio del mes.", lectura: "Permite relacionar la concentración de un contaminante con su carga: con más caudal, la misma descarga se diluye más." },
    NIVEL: { es: "Altura de la lámina de agua leída en la regla graduada (limnímetro) de la estación.", dato: "El dato es la media del día.", lectura: "Sigue las crecientes y los estiajes. No es comparable entre estaciones, porque cada regla tiene su propio cero." },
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
