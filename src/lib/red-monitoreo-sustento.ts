import { calcularIca, tramoIca } from "@/lib/red-monitoreo";
import { cargaAdmisible, DIAS_CAMPANA, type Admisible, type ParametroCarga, type PuntoCarga, type Repeticion, type TramoCarga } from "@/lib/red-monitoreo-cargas";
import { textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { PESOS_ICA7, subindicesIca7, type SubindicesIca7, type VariablesIca7 } from "@/lib/red-monitoreo-ica7";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import type { FilaMunicipio, Panorama } from "@/lib/red-monitoreo-panorama";
import { aniosComparables, avanceTotal, CAMBIO, MINIMO, type Avance } from "@/lib/red-monitoreo-avance";
import { AFOROS, ALTO, BAJO, type PuntoCaudal } from "@/lib/red-monitoreo-caudal";
import { reduccionMinima, textoMeses } from "@/lib/red-monitoreo-cargas-texto";
import { distanciaM } from "@/lib/negocios-verdes-medir";
import { puntosPorVisitar, RADIO_ZONA, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";
import { diasDelMes } from "@/lib/red-monitoreo-satelite-calculos";

/**
 * Sustento de Panorama, ficha ambiental y Carga contaminante: la fórmula de cada cifra, la misma fórmula con los datos reales y de
 * dónde sale cada valor. Las tablas y campos son los que lee scripts/red-monitoreo/extraer-red-monitoreo.sh: si cambia uno, cambia el otro.
 */

/** `tabla` y `campo` son de la base institucional; un dato de otra parte lleva `fuente`. Un valor calculado lleva los dos: qué cálculo es y con qué tablas. */
export type DatoFormula = { simbolo: string; que: string; tabla?: string; campo?: string; fuente?: string; valor: string };
/** `vista`: la de Panorama a la que pertenece. */
export type Calculo = { vista?: ClaveVista; titulo: string; algoritmo: string; mide: string; objetivo: string; formulas: { latex: string; explica: string }[]; ejemplo?: { titulo: string; latex: string }; datos: DatoFormula[]; notas?: string[] };

const tex = String.raw;
const exacto = (n: number, decimales = 3) => n.toLocaleString("es-CO", { maximumFractionDigits: decimales });
/** Cifra dentro de una fórmula: sin llaves, KaTeX separa la coma decimal como si fuera una lista. */
const cifra = (n: number, decimales = 3) => exacto(n, decimales).replace(",", "{,}");
const kilos = (n: number) => exacto(n, n >= 100 ? 0 : 1);

const CONSTANTE = "Constante de la fórmula";
const MUESTRA = "mdc_muestras";
const LABORATORIO = "mdc_resultmue";
const FECHA_MUESTRA = "fechatoma_mue; se une por codigo_mue";

const NITROGENO = "sigla_sus = «Nitrógeno Total»; si no está, la suma de «Nitrógeno Total Kjeldahl», «Nitritos» y «Nitratos»";
const SIGLA: Record<ParametroCarga, string> = {
  DBO5: "sigla_sus = «DBO5»",
  SOLIDOSSUSPENDIDOS: "sigla_sus = «Sólidos Suspendidos»",
  NITROGENOTOTAL: NITROGENO,
  FOSFOROTOTAL: "sigla_sus = «Fósforo Total»",
};

const datosPunto = (p: PuntoCarga, parametro: ParametroCarga, nombre: string, sub = ""): DatoFormula[] => [
  { simbolo: tex`Q${sub}`, que: `Caudal en ${p.codigo}. Se aforó en m³/s y se multiplica por 1.000 para pasarlo a L/s`, tabla: "mdc_datoscampo", campo: "valor_dca, con sigla_sus = «Caudal»", valor: `${exacto(p.caudal)} L/s` },
  { simbolo: tex`C${sub}`, que: `Concentración de ${nombre} en ${p.codigo}, del laboratorio`, tabla: LABORATORIO, campo: `valor_rem, con ${SIGLA[parametro]}`, valor: `${p.menorQue ? "< " : ""}${exacto(p.concentracion)} mg/L` },
];

export function sustentoCargas({ parametro, nombre, punto, tramo, admisible, repetido }: { parametro: ParametroCarga; nombre: string; punto: PuntoCarga; tramo: TramoCarga | null; admisible: Admisible | null; repetido: Repeticion | null }): Calculo[] {
  return [
    {
      titulo: "Carga en un punto",
      algoritmo: "Producto del caudal por la concentración, llevado a 24 horas",
      mide: `Kilogramos de ${nombre} que pasan por el punto en un día, si el caudal y la concentración de la muestra se mantuvieran.`,
      objetivo: "Expresar en una misma unidad la contaminación que transporta la corriente en puntos con caudales distintos.",
      formulas: [
        { latex: tex`C_c = Q \times C \times 0{,}0036 \times t`, explica: "Fórmula del artículo 2.2.9.7.2.1 del Decreto 1076 de 2015, en el texto del Decreto 1553 de 2024. Con t = 24 horas, 0,0036 × 24 = 0,0864." },
      ],
      ejemplo: { titulo: `Con los datos de ${punto.codigo}, ${fechaTexto(punto.fecha)}`, latex: tex`C_c = ${cifra(punto.caudal)} \times ${cifra(punto.concentracion)} \times 0{,}0036 \times 24 = ${cifra(punto.carga, punto.carga >= 100 ? 0 : 1)}\ \text{kg/día}` },
      datos: [
        { simbolo: "C_c", que: "Carga contaminante. No es una medición: la calcula el SIC con los datos de esta tabla", fuente: "Resultado del cálculo", valor: `${punto.menorQue ? "< " : ""}${kilos(punto.carga)} kg/día` },
        ...datosPunto(punto, parametro, nombre),
        { simbolo: tex`0{,}0036`, que: "Convierte L/s × mg/L en kg por hora", fuente: "Decreto 1553 de 2024", valor: "0,0036" },
        { simbolo: "t", que: "Horas del día. El río corre las 24 horas; en un vertimiento serían las horas que descarga", fuente: CONSTANTE, valor: "24 h" },
        { simbolo: tex`\text{Muestra}`, que: "Une el caudal y la concentración de una misma toma", tabla: MUESTRA, campo: `codigo_pun, ${FECHA_MUESTRA}`, valor: `${punto.codigo}, ${fechaTexto(punto.fecha)}` },
      ],
      notas: ["Si un punto tiene dos muestras el mismo día, se usa el promedio.", "«<»: el laboratorio reportó «menor que» y la carga es la máxima posible."],
    },
    ...(tramo
      ? [{
          titulo: "Cambio entre dos puntos",
          algoritmo: "Balance de carga entre puntos consecutivos",
          mide: `Kilogramos por día de ${nombre} que gana o pierde la corriente entre un punto y el siguiente.`,
          objetivo: "Señalar el tramo donde entra más contaminación, para dirigir allí las visitas de control.",
          formulas: [
            { latex: tex`\Delta C_c = C_{c,\,abajo} - C_{c,\,arriba}`, explica: `Se calcula si las dos muestras tienen ${DIAS_CAMPANA} días o menos de diferencia. El tramo señalado es el de mayor resultado.` },
          ],
          ejemplo: { titulo: `De ${tramo.de.codigo} a ${tramo.a.codigo}`, latex: tex`\Delta C_c = ${cifra(tramo.a.carga, 1)} - ${cifra(tramo.de.carga, 1)} = ${cifra(tramo.cambio!, 1)}\ \text{kg/día}` },
          datos: [
            ...datosPunto(tramo.de, parametro, nombre, "_{arriba}"),
            ...datosPunto(tramo.a, parametro, nombre, "_{abajo}"),
            { simbolo: tex`\text{Orden}`, que: "Qué punto está aguas arriba y cuál aguas abajo", fuente: "Orden de los puntos de cada corriente, definido en el SIC", valor: `${tramo.de.codigo}, ${tramo.a.codigo}` },
          ],
        }]
      : []),
    ...(admisible
      ? [{
          titulo: "Carga máxima de un punto",
          algoritmo: "Carga admisible con el objetivo de calidad del tramo",
          mide: `Kilogramos por día de ${nombre} de exceso sobre la carga máxima del punto, o de margen hasta alcanzarla.`,
          objetivo: "Convertir el objetivo de calidad en una meta en kilogramos por día.",
          formulas: [
            { latex: tex`C_{adm} = Q \times C_{obj} \times 0{,}0036 \times t`, explica: "La misma fórmula de la carga, con la concentración que fija el objetivo en lugar de la medida." },
            { latex: tex`E = C_c - C_{adm}`, explica: "Positivo: kilogramos de exceso. Negativo: margen disponible." },
          ],
          ejemplo: { titulo: `Con los datos de ${admisible.codigo}, ${fechaTexto(admisible.fecha)}`, latex: tex`\begin{aligned} C_{adm} &= ${cifra(admisible.caudal)} \times ${cifra(admisible.objetivo)} \times 0{,}0036 \times 24 = ${cifra(admisible.admite, 1)} \\ E &= ${cifra(admisible.carga, 1)} - ${cifra(admisible.admite, 1)} = ${cifra(admisible.exceso, 1)}\ \text{kg/día} \end{aligned}` },
          datos: [
            ...datosPunto(admisible, parametro, nombre),
            { simbolo: "C_{obj}", que: `Concentración máxima en el tramo ${admisible.tramo}`, fuente: admisible.norma, valor: `${exacto(admisible.objetivo)} mg/L` },
            { simbolo: "C_c", que: "Carga medida en el punto", fuente: "Resultado del primer cálculo", tabla: `mdc_datoscampo y ${LABORATORIO}`, campo: `valor_dca («Caudal») y valor_rem, con ${SIGLA[parametro]}`, valor: `${admisible.menorQue ? "< " : ""}${kilos(admisible.carga)} kg/día` },
          ],
          notas: ["Es válida para el caudal de la muestra. No fija la meta de carga de un usuario."],
        }]
      : []),
    ...(repetido
      ? [{
          titulo: "Repetición entre campañas",
          algoritmo: "Frecuencia relativa del tramo de mayor aumento",
          mide: "Parte de las campañas en las que un tramo tuvo el mayor aumento de carga de la corriente.",
          objetivo: "Distinguir un aumento que se repite de uno que ocurrió una sola vez.",
          formulas: [{ latex: tex`f = \frac{n_{mayor}}{N} \times 100`, explica: `Una campaña reúne las muestras tomadas en ${DIAS_CAMPANA} días o menos. Solo cuentan las que permiten comparar dos tramos o más.` }],
          ejemplo: { titulo: `De ${repetido.de} a ${repetido.a}`, latex: tex`f = \frac{${repetido.veces}}{${repetido.campanas}} \times 100 = ${cifra((repetido.veces / repetido.campanas) * 100, 0)}\ \%` },
          datos: [
            { simbolo: "n_{mayor}", que: "Campañas en las que el tramo tuvo el mayor aumento", fuente: "Se cuenta con las cargas calculadas de cada campaña", tabla: `mdc_datoscampo y ${LABORATORIO}`, campo: `valor_dca («Caudal») y valor_rem, con ${SIGLA[parametro]}`, valor: String(repetido.veces) },
            { simbolo: "N", que: "Campañas que muestrearon los dos puntos con caudal", tabla: MUESTRA, campo: `codigo_pun, ${FECHA_MUESTRA}`, valor: String(repetido.campanas) },
          ],
        }]
      : []),
  ];
}

/** Lo que pide el ICA7 y cómo se llama cada variable en la base institucional. */
const VARIABLES_ICA7: { indice: keyof SubindicesIca7; simbolo: string; que: string; tabla: string; campo: string; valor: (v: VariablesIca7) => string }[] = [
  { indice: "oxigeno", simbolo: "I_{OD}", que: "Saturación de oxígeno: oxígeno disuelto frente al máximo que admite el agua a esa temperatura y altura", tabla: "mdc_resultmue, mdc_datoscampo y mdc_puntos", campo: "valor_rem («O.D»), valor_dca («Temperatura agua») y altitud_pun", valor: (v) => `${exacto(v.saturacion, 1)} %` },
  { indice: "sst", simbolo: "I_{SST}", que: "Sólidos suspendidos", tabla: LABORATORIO, campo: "valor_rem, «Sólidos Suspendidos»", valor: (v) => `${exacto(v.sst)} mg/L` },
  { indice: "dqo", simbolo: "I_{DQO}", que: "Demanda química de oxígeno", tabla: LABORATORIO, campo: "valor_rem, «DQO»", valor: (v) => `${exacto(v.dqo)} mg/L` },
  { indice: "conductividad", simbolo: "I_{CE}", que: "Conductividad eléctrica", tabla: LABORATORIO, campo: "valor_rem, «Conductividad»", valor: (v) => `${exacto(v.conductividad)} µS/cm` },
  { indice: "nitrogenoFosforo", simbolo: "I_{N/P}", que: "Relación entre nitrógeno total y fósforo total", tabla: LABORATORIO, campo: `valor_rem, «Fósforo Total» y «Nitrógeno Total» (o la suma de Kjeldahl, nitritos y nitratos)`, valor: (v) => `${exacto(v.nitrogeno)} y ${exacto(v.fosforo)} mg/L` },
  { indice: "ph", simbolo: "I_{pH}", que: "pH", tabla: LABORATORIO, campo: "valor_rem, «pH»", valor: (v) => exacto(v.ph) },
  { indice: "coliformes", simbolo: "I_{CF}", que: "Coliformes fecales", tabla: LABORATORIO, campo: "valor_rem, «Coliformes Fecales»", valor: (v) => `${exacto(v.coliformes)} NMP/100 mL` },
];

export type EjemploIca7 = { codigo: string; fecha: string; variables: VariablesIca7 };

/** Las cifras de Panorama y de la ficha, para la jurisdicción o el municipio que se está viendo. */
export function sustentoPanorama(p: Panorama, f: FilaMunicipio, ejemplo: EjemploIca7 | null): Calculo[] {
  const lugar = f.municipio || "la jurisdicción";
  const delLugar = p.puntos.filter((x) => (f.municipio ? x.municipio === f.municipio : x.municipio));
  const estacion = delLugar.filter((x) => x.red === "AIRE").sort((a, b) => b.medido - a.medido)[0];
  const calculos: Calculo[] = [];

  if (estacion) {
    const t = tramoIca("PM25", estacion.medido);
    const ica = calcularIca("PM25", estacion.medido)!;
    calculos.push({
      vista: "relieve",
      titulo: "Calidad del aire: ICA de PM2.5",
      algoritmo: "Interpolación lineal por tramos (Resolución 2254 de 2017)",
      mide: "Índice de 0 a 500 que traduce la concentración de PM2.5 de 24 horas a una categoría de calidad.",
      objetivo: `Mostrar la condición más desfavorable: de las estaciones de ${lugar} se toma el índice más alto.`,
      formulas: [{ latex: tex`ICA = \frac{I_{alto} - I_{bajo}}{C_{alto} - C_{bajo}}\,(C - C_{bajo}) + I_{bajo}`, explica: "Los cuatro cortes son los del rango de la tabla 6 al que pertenece la concentración redondeada." }],
      ejemplo: t ? { titulo: `${estacion.nombre}, ${fechaTexto(estacion.fecha)}`, latex: tex`ICA = \frac{${t.ia} - ${t.ib}}{${t.ca} - ${t.cb}}\,(${t.c} - ${t.cb}) + ${t.ib} = ${ica}` } : undefined,
      datos: [
        { simbolo: "C", que: `${p.periodo ? "Mediana de las concentraciones" : "Concentración promedio"} de 24 horas, redondeada a entero`, tabla: "cai_depurar", campo: "prom_dep, con sigla_sus = «PM2.5SVCA»", valor: `${exacto(estacion.medido, 1)} µg/m³` },
        ...(t ? [{ simbolo: tex`C_{bajo},\ C_{alto}`, que: "Concentraciones que delimitan el rango", fuente: "Resolución 2254 de 2017, tabla 6", valor: `${t.cb} y ${t.ca} µg/m³` }, { simbolo: tex`I_{bajo},\ I_{alto}`, que: "Índices que delimitan el rango", fuente: "Resolución 2254 de 2017, tabla 6", valor: `${t.ib} y ${t.ia}` }] : []),
        { simbolo: tex`\text{Día}`, que: p.periodo ? "Días con 18 horas o más de medición. Con un periodo elegido se usa la mediana de esos días; el último es" : "Último día con 18 horas o más de medición", tabla: "cai_depurar", campo: "fecha_dep y porcentaje_dep (horas con dato)", valor: fechaTexto(estacion.fecha) },
        { simbolo: tex`\text{Estación}`, que: "Nombre y coordenadas; con ellas se ubica el municipio", tabla: "cai_estaciones_v2", campo: "nombre_est, latitud_est, longitud_est", valor: estacion.nombre },
      ],
    });
  }

  if (ejemplo && f.agua && p.rangoAgua) {
    const s = subindicesIca7(ejemplo.variables);
    const total = VARIABLES_ICA7.reduce((t, x) => t + PESOS_ICA7[x.indice] * s[x.indice], 0);
    calculos.push({
      vista: "agua",
      titulo: "Calidad del agua: ICA7",
      algoritmo: "Suma ponderada de siete subíndices (IDEAM) y mediana por punto",
      mide: "Calidad del agua de cada muestra, de 0 (muy mala) a 1 (buena).",
      objetivo: `Resumir en un valor el agua de ${lugar}: la mediana de cada punto en el periodo y, con ellas, la mediana de los puntos.`,
      formulas: [
        { latex: tex`ICA7 = 0{,}16\,I_{OD} + 0{,}14\,(I_{SST} + I_{DQO} + I_{CE} + I_{N/P} + I_{pH} + I_{CF})`, explica: "Cada I es un subíndice de 0 a 1 que se obtiene de la curva del IDEAM para esa variable. Si falta una, no se calcula el índice." },
        { latex: tex`ICA7_{lugar} = \operatorname{mediana}(M_1,\ M_2,\ \dots,\ M_n)`, explica: `M es la mediana del ICA7 de las muestras de cada punto. En ${lugar}: ${f.agua.puntos} ${f.agua.puntos === 1 ? "punto" : "puntos"}, muestras de ${intervalo(p.rangoAgua.desde, p.rangoAgua.hasta)}, resultado ${textoIca7(f.agua.mediana)}.` },
      ],
      ejemplo: { titulo: `Muestra de ${ejemplo.codigo}, ${fechaTexto(ejemplo.fecha)}`, latex: tex`\begin{aligned} ICA7 = {} & 0{,}16 \times ${cifra(s.oxigeno, 2)} \\ & + 0{,}14 \times (${VARIABLES_ICA7.slice(1).map((x) => cifra(s[x.indice], 2)).join(" + ")}) \\ = {} & ${textoIca7(total).replace(",", "{,}")} \end{aligned}` },
      datos: [
        ...VARIABLES_ICA7.map((x) => ({ simbolo: x.simbolo, que: x.que, tabla: x.tabla, campo: x.campo, valor: `${x.valor(ejemplo.variables)}, subíndice ${exacto(s[x.indice], 2)}` })),
        { simbolo: tex`0{,}16;\ 0{,}14`, que: "Peso de cada subíndice", fuente: "Hoja metodológica del ICA, IDEAM", valor: "Suman 1" },
        { simbolo: tex`\text{Muestra}`, que: "Punto y fecha de la toma", tabla: MUESTRA, campo: `codigo_pun, ${FECHA_MUESTRA}`, valor: `${ejemplo.codigo}, ${fechaTexto(ejemplo.fecha)}` },
      ],
      notas: ["El SIC calcula el ICA7; no usa el índice de la base institucional."],
    });
  }

  const cargas = p.puntos.filter((x) => (f.municipio ? x.municipio === f.municipio : x.municipio)).flatMap((x) => (x.carga ? [{ ...x.carga, codigo: x.codigo, carga: x.carga.kg }] : []));
  if (cargas.length) {
    const admisibles = cargaAdmisible(cargas, "DBO5").sort((a, b) => b.exceso - a.exceso);
    calculos.push(...sustentoCargas({ parametro: "DBO5", nombre: "DBO5", punto: admisibles[0] ?? cargas.reduce((a, b) => (b.carga > a.carga ? b : a)), tramo: null, admisible: admisibles[0] ?? null, repetido: null }).map((c) => ({ ...c, vista: "carga" as const, titulo: `Carga contaminante: ${c.titulo[0].toLowerCase()}${c.titulo.slice(1)}` })));
  }

  const conExceso = cargas.flatMap((c) => (c.admite !== null && c.kg > c.admite ? [{ ...c, admite: c.admite }] : [])).sort((a, b) => b.kg - b.admite - (a.kg - a.admite))[0];
  if (conExceso) {
    const { codigo, kg, admite } = conExceso;
    const necesita = reduccionMinima(kg, admite);
    calculos.push({
      vista: "carga",
      titulo: "Carga contaminante: escenario de reducción",
      algoritmo: "Simulación de escenario: carga reducida frente a la carga máxima",
      mide: "Porcentaje mínimo en que debe bajar la carga de DBO5 de un punto para quedar dentro de su objetivo de calidad.",
      objetivo: "Fijar metas de reducción y establecer en qué corrientes tendrían mayor efecto.",
      formulas: [
        { latex: tex`R_{min} = \left(1 - \frac{C_{adm}}{C_c}\right) \times 100`, explica: "Se aproxima al entero superior. Un punto que ya cumple necesita 0 %." },
        { latex: tex`\text{Cumple si}\quad R \ge R_{min}`, explica: "R es la reducción elegida en pantalla. Se aplica por igual a todos los puntos." },
      ],
      ejemplo: { titulo: `Con los datos de ${codigo}, ${fechaTexto(conExceso.fecha)}`, latex: tex`R_{min} = \left(1 - \frac{${cifra(admite, 1)}}{${cifra(kg, 1)}}\right) \times 100 \approx ${necesita}\ \%` },
      datos: [
        { simbolo: "C_c", que: "Carga medida en el punto, calculada con su caudal y su DBO5", fuente: "Resultado del cálculo de la carga", tabla: "mdc_datoscampo y mdc_resultmue", campo: "valor_dca («Caudal») y valor_rem («DBO5»)", valor: `${conExceso.menorQue ? "< " : ""}${kilos(kg)} kg/día` },
        { simbolo: "C_{adm}", que: "Carga máxima del punto con ese mismo caudal", fuente: "Resultado del cálculo de la carga máxima", tabla: "mdc_datoscampo y mdc_resultmue", campo: "valor_dca («Caudal») y valor_rem («DBO5»)", valor: `${kilos(admite)} kg/día` },
        { simbolo: "R", que: "Reducción de la carga", fuente: "La elige quien consulta", valor: "0 a 100 %" },
      ],
      notas: ["Usa el caudal de la última muestra. No modela el transporte ni la autodepuración entre puntos."],
    });
  }

  if (f.agua?.evaluados)
    calculos.push({
      vista: "agua",
      titulo: "Objetivos de calidad del agua",
      algoritmo: "Proporción de resultados que cumplen el objetivo de su tramo",
      mide: "Resultados de laboratorio y de campo que cumplen el valor fijado para el tramo, sobre los evaluados.",
      objetivo: "Ordenar los puntos según su cumplimiento y señalar dónde concentrar el control.",
      formulas: [{ latex: tex`P = \frac{n_{cumple}}{n_{evaluado}} \times 100`, explica: "Cada parámetro de cada muestra cuenta como un resultado. El porcentaje no se aproxima al entero superior." }],
      ejemplo: { titulo: `En ${lugar}`, latex: tex`P = \frac{${cifra(f.agua.cumplen)}}{${cifra(f.agua.evaluados)}} \times 100 = ${Math.floor((f.agua.cumplen / f.agua.evaluados) * 100)}\ \%` },
      datos: [
        { simbolo: "n_{cumple}", que: "Resultados dentro del objetivo", tabla: "mdc_resultmue y mdc_datoscampo", campo: "valor_rem y valor_dca, según el parámetro (sigla_sus)", valor: exacto(f.agua.cumplen) },
        { simbolo: "n_{evaluado}", que: "Resultados con objetivo fijado. No cuentan los «menor que» cuyo límite de laboratorio es mayor que el objetivo", tabla: LABORATORIO, campo: "valor_rem y tipvalor_rem", valor: exacto(f.agua.evaluados) },
        { simbolo: tex`\text{Objetivo}`, que: "Valor que debe cumplir cada parámetro en el tramo", fuente: "Acuerdos y resoluciones de la CDMB, en «Marco normativo»", valor: "Según el tramo" },
      ],
    });

  if (f.lluvia && p.rangoLluvia)
    calculos.push({
      vista: "lluvia",
      titulo: "Lluvia frente a lo normal",
      algoritmo: "Estimación por satélite ajustada con normales y anomalía porcentual",
      mide: `Lluvia de ${textoMeses(p.rangoLluvia)} en ${lugar}, en milímetros, y su diferencia con la normal 1991-2020 de esos mismos meses.`,
      objetivo: "Indicar si el periodo fue más seco o más lluvioso que lo normal en los 13 municipios, también donde no hay estación.",
      formulas: [
        { latex: tex`L = \frac{\sum_z a_z\,(S_z \times d \times k_z)}{\sum_z a_z}`, explica: "Promedio de las zonas de satélite que cubren el territorio, según la parte de cada una que se ubica en él. Con varios meses se suma el resultado de cada uno." },
        { latex: tex`A = \left(\frac{L}{L_{normal}} - 1\right) \times 100`, explica: "Positivo: más lluvia de lo normal. Negativo: menos." },
      ],
      ejemplo: { titulo: `En ${lugar}, ${textoMeses(p.rangoLluvia)}`, latex: tex`A = \left(\frac{${cifra(f.lluvia.mm, 1)}}{${cifra(f.lluvia.normal, 1)}} - 1\right) \times 100 = ${cifra((f.lluvia.mm / f.lluvia.normal - 1) * 100, 0)}\ \%` },
      datos: [
        { simbolo: "S_z", que: "Lluvia media diaria de la zona z en el mes", fuente: "NASA POWER, variable IMERG_PRECTOT", valor: "Un valor por zona de 11 × 11 km" },
        { simbolo: "d", que: "Días del mes", fuente: "Calendario", valor: p.rangoLluvia.desde === p.rangoLluvia.hasta ? String(diasDelMes(p.rangoLluvia.desde)) : "Los de cada mes" },
        { simbolo: "k_z", que: "Factor que corrige el satélite: normal del IDEAM dividida por el promedio 2001-2020 del satélite", fuente: "Normales 1991-2020 del IDEAM, 23 estaciones", valor: "Uno por zona y mes" },
        { simbolo: "a_z", que: "Parte de la zona ubicada en el territorio", fuente: "Límites municipales del Visor", valor: "De 0 a 1" },
        { simbolo: "L", que: "Lluvia estimada", fuente: "Resultado del cálculo", valor: `${exacto(f.lluvia.mm, 1)} mm` },
        { simbolo: "L_{normal}", que: "Lluvia normal de esos meses", fuente: "Normales 1991-2020 del IDEAM", valor: `${exacto(f.lluvia.normal, 1)} mm` },
      ],
    });

  if (f.incendios !== null && p.rangoIncendios)
    calculos.push({
      vista: "incendios",
      titulo: "Puntos de calor",
      algoritmo: "Conteo de detecciones dentro del límite municipal",
      mide: "Puntos de calor en vegetación que registró el satélite en el periodo.",
      objetivo: "Comparar en qué municipios se concentran los incendios.",
      formulas: [{ latex: tex`F = \sum_{i=1}^{n} \mathbf{1}\left[(lat_i, lon_i) \in \text{municipio}\right]`, explica: "Suma 1 por cada detección cuyas coordenadas están dentro del territorio." }],
      ejemplo: { titulo: `En ${lugar}`, latex: tex`F = ${cifra(f.incendios)}` },
      datos: [
        { simbolo: "lat_i,\\ lon_i", que: "Coordenadas de cada detección, sin las de confianza baja", fuente: "NASA FIRMS, sensor VIIRS del satélite NOAA-20: latitude, longitude, confidence", valor: `${exacto(f.incendios)} detecciones` },
        { simbolo: tex`\text{Periodo}`, que: "Fechas con archivo dentro del periodo", fuente: "NASA FIRMS: acq_date", valor: intervalo(p.rangoIncendios.desde, p.rangoIncendios.hasta) },
        { simbolo: tex`\text{Municipio}`, que: "Límite municipal", fuente: "Límites municipales del Visor", valor: f.municipio || "13 municipios" },
      ],
    });
  calculos.push({
      vista: "territorio",
      titulo: "Páramo y áreas protegidas",
      algoritmo: "Superposición de capas geográficas sobre una malla de 330 m",
      mide: "Parte del territorio que está en páramo y parte que está en áreas protegidas.",
      objetivo: "Cuantificar la superficie de conservación de cada municipio.",
      formulas: [
        { latex: tex`H_{\text{cons}} = H_{\text{páramo}} + H_{\text{protegida}} - H_{\text{ambas}}`, explica: "Las dos capas se cruzan. Lo que es páramo y área protegida a la vez se resta una vez, para no contarlo doble." },
        { latex: tex`P = \frac{H_{\text{cons}}}{H_{\text{total}}} \times 100`, explica: "Parte del territorio en páramo o en área protegida." },
      ],
      ejemplo: { titulo: `En ${lugar}`, latex: tex`P = \frac{${cifra(f.conservacion)}}{${cifra(f.hectareas)}} \times 100 = ${cifra((f.conservacion / f.hectareas) * 100, 1)}\ \%` },
      datos: [
        { simbolo: tex`H_{\text{páramo}},\ H_{\text{protegida}}`, que: "Hectáreas en páramo y en áreas protegidas", fuente: "Capas de páramos y áreas protegidas del Visor", valor: `${exacto(f.paramo)} y ${exacto(f.protegida)} ha` },
        { simbolo: tex`H_{\text{ambas}}`, que: "Hectáreas con las dos condiciones", fuente: "Cruce de las dos capas", valor: `${exacto(f.paramo + f.protegida - f.conservacion)} ha` },
        { simbolo: tex`H_{\text{total}}`, que: "Hectáreas del territorio", fuente: "Límites municipales del Visor", valor: `${exacto(f.hectareas)} ha` },
        { simbolo: tex`\text{Altura}`, que: "Alturas mínima y máxima, y relieve del mapa", fuente: "Modelo de elevación SRTM", valor: `${exacto(f.baja)} a ${exacto(f.alta)} m` },
      ],
  });
  return calculos;
}

/** El avance entre dos fechas. El ejemplo es la jurisdicción con el año más cercano. */
export function sustentoAvance(a: Avance): Calculo[] {
  const base = aniosComparables(a).at(-1);
  const total = base && avanceTotal(a.puntos.filter((p) => p.municipio), base);
  if (!total) return [];
  const p = (c: [number, number]) => tex`\frac{${cifra(c[0])}}{${cifra(c[1])}}`;
  return [{
    vista: "avance",
    titulo: "Cambio del cumplimiento entre dos fechas",
    algoritmo: "Diferencia de proporciones con puntos y parámetros pareados",
    mide: "Porcentaje de resultados que cumplen el objetivo de calidad en cada fecha, y su diferencia en puntos porcentuales.",
    objetivo: "Establecer si la calidad del agua mejoró en cada corriente.",
    formulas: [
      { latex: tex`\Delta P = \left(\frac{n_2}{N_2} - \frac{n_1}{N_1}\right) \times 100`, explica: "Solo se incluyen los puntos y parámetros medidos en las dos fechas. Positivo: mejora." },
      { latex: tex`\begin{cases} \text{Mejoró} & \Delta P \ge ${CAMBIO} \text{ y } p < 0{,}05 \\ \text{Desmejoró} & \Delta P \le -${CAMBIO} \text{ y } p < 0{,}05 \\ \text{Sin diferencia demostrada} & \text{en otro caso} \end{cases}`, explica: `Se concluye con ${MINIMO} resultados o más en cada fecha. p: probabilidad de una diferencia igual o mayor si el cumplimiento fuera el mismo en las dos fechas, según la prueba exacta de Fisher.` },
    ],
    ejemplo: { titulo: `Jurisdicción, ${base} frente a ${a.actual}`, latex: tex`\Delta P = \left(${p(total.ahora)} - ${p(total.antes)}\right) \times 100 = ${cifra(total.cambio, 1)}` },
    datos: [
      { simbolo: tex`n_1,\ n_2`, que: "Resultados que cumplen el objetivo en la fecha anterior y en la reciente", tabla: "mdc_resultmue y mdc_datoscampo", campo: "valor_rem y valor_dca, según el parámetro (sigla_sus)", valor: `${exacto(total.antes[0])} y ${exacto(total.ahora[0])}` },
      { simbolo: tex`N_1,\ N_2`, que: "Resultados evaluados en cada fecha. No cuentan los «menor que» cuyo límite de laboratorio es mayor que el objetivo", tabla: LABORATORIO, campo: "valor_rem y tipvalor_rem", valor: `${exacto(total.antes[1])} y ${exacto(total.ahora[1])}` },
      { simbolo: tex`\text{Fecha}`, que: "Punto y fecha de cada muestra", tabla: MUESTRA, campo: `codigo_pun, ${FECHA_MUESTRA}`, valor: `${base} y ${a.actual}` },
      { simbolo: tex`\text{Objetivo}`, que: "Valor que debe cumplir cada parámetro en el tramo. El vigente se aplica a las dos fechas", fuente: "Acuerdos y resoluciones de la CDMB, en «Marco normativo»", valor: "Según el tramo" },
    ],
    notas: [`Los cortes de ${CAMBIO} puntos y ${MINIMO} resultados son criterios definidos en el SIC, no límites de una norma. Las muestras de las dos fechas pueden ser de meses distintos, y los parámetros de una misma muestra no son independientes entre sí. No es una prueba de tendencia: para eso está Minería de datos.`],
  }];
}

/** El último aforo frente al habitual. El ejemplo es el punto con menor caudal relativo. */
export function sustentoCaudal(puntos: PuntoCaudal[]): Calculo[] {
  const p = puntos.filter((x) => x.municipio && x.habitual).sort((a, b) => a.caudal / a.habitual! - b.caudal / b.habitual!)[0];
  if (!p) return [];
  return [{
    vista: "caudal",
    titulo: "Caudal frente al habitual del punto",
    algoritmo: "Razón entre el último aforo y la mediana de los anteriores",
    mide: "Caudal del último aforo como porcentaje del caudal habitual del mismo punto.",
    objetivo: "Señalar los puntos donde corría menos agua de la habitual.",
    formulas: [
      { latex: tex`Q_{hab} = \text{mediana}(Q_1, Q_2, \dots, Q_n)`, explica: `Aforos anteriores del punto, con ${AFOROS} o más. Si hay ${AFOROS} del mismo trimestre del año, se usan solo esos; si no, todos, que son de distintas épocas. La mediana es el valor central: una creciente aislada no la cambia.` },
      { latex: tex`R = \frac{Q}{Q_{hab}} \times 100`, explica: `Menos de ${BAJO} %: por debajo de lo habitual. Más de ${ALTO} %: por encima.` },
    ],
    ejemplo: { titulo: `Con los datos de ${p.codigo}, ${fechaTexto(p.fecha)}`, latex: tex`R = \frac{${cifra(p.caudal)}}{${cifra(p.habitual!)}} \times 100 = ${cifra((p.caudal / p.habitual!) * 100, 1)}\ \%` },
    datos: [
      { simbolo: "Q", que: "Caudal del último aforo. Se mide en m³/s y se multiplica por 1.000 para pasarlo a L/s", tabla: "mdc_datoscampo", campo: "valor_dca, con sigla_sus = «Caudal»", valor: `${exacto(p.caudal)} L/s` },
      { simbolo: "Q_{hab}", que: `Mediana de ${p.anteriores} aforos anteriores del punto`, tabla: "mdc_datoscampo", campo: "valor_dca, con sigla_sus = «Caudal»", valor: `${exacto(p.habitual!)} L/s` },
      { simbolo: tex`\text{Fecha}`, que: "Punto y fecha de cada aforo", tabla: MUESTRA, campo: `codigo_pun, ${FECHA_MUESTRA}`, valor: `${p.codigo}, ${fechaTexto(p.fecha)}` },
      { simbolo: tex`\text{Concesiones}`, que: "Concesiones de aguas con resolución de fondo, por distancia en línea recta al punto. Solo las ven los funcionarios autorizados a consultar expedientes", fuente: "Trámites ambientales con resolución de fondo. Prevalece la coordenada de la visita y, en su ausencia, la de la solicitud", valor: "Según la distancia" },
    ],
    notas: [`Los cortes de ${BAJO} y ${ALTO} % y el mínimo de ${AFOROS} aforos son criterios definidos en el SIC, no límites de una norma. Los aforos en cero se excluyen. No es el índice de uso del agua, que requiere el caudal otorgado de cada concesión.`],
  }];
}

/** Las zonas por visitar: qué puntos entran, con qué prioridad y cómo se agrupan. El ejemplo es la primera zona. */
export function sustentoZonas(p: Panorama): Calculo[] {
  const [zona] = zonasPorVisitar(puntosPorVisitar(p.puntos, p.prioridades));
  if (!zona) return [];
  const [centro, vecino] = zona.puntos;
  const metros = vecino && distanciaM([centro.lat, centro.lon], [vecino.lat, vecino.lon]);
  const grados = (x: { lat: number; lon: number }) => `${exacto(x.lat, 5)}; ${exacto(x.lon, 5)}`;
  return [{
    vista: "zonas",
    titulo: "Prioridad y agrupación de las zonas",
    algoritmo: `Clasificación por reglas y agrupación por proximidad, ${RADIO_ZONA} km`,
    mide: "Qué puntos incumplen, con qué prioridad se visitan y cuáles quedan en la misma salida.",
    objetivo: "Ordenar las visitas de control según el incumplimiento medido.",
    formulas: [
      { latex: tex`\begin{cases} \text{Alta} & E > 0 \ \text{ o } \ P < 60 \\ \text{Media} & 60 \le P < 80 \\ \text{Baja} & P \ge 80 \ \text{ y } \ M \text{ fuera de } O \end{cases}`, explica: "Orden: prioridad, exceso de carga de mayor a menor y porcentaje de cumplimiento de menor a mayor." },
      { latex: tex`d = 2R\,\arcsin\sqrt{\sin^2\frac{\Delta\varphi}{2} + \cos\varphi_1 \cos\varphi_2 \sin^2\frac{\Delta\lambda}{2}} \le ${RADIO_ZONA}\ \text{km}`, explica: "Se toma el punto más crítico y se le unen los que cumplen esta distancia, en línea recta. Con los que quedan se repite hasta terminar." },
    ],
    ejemplo: { titulo: `Zona 1, ${centro.codigo}`, latex: tex`E = ${cifra(centro.exceso, 1)}\ \text{kg/día}, \quad P = \frac{${cifra(centro.cumplen)}}{${cifra(centro.evaluados)}} \times 100 = ${Math.floor((centro.cumplen / centro.evaluados) * 100)}\ \%${metros === undefined ? "" : tex`, \quad d = ${cifra(metros / 1000, 2)}\ \text{km}`}` },
    datos: [
      { simbolo: "E", que: "Exceso de carga de DBO5 en la última muestra con caudal. Su cálculo está más abajo", fuente: "Resultado del cálculo", tabla: "mdc_datoscampo y mdc_resultmue", campo: "valor_dca («Caudal») y valor_rem («DBO5»)", valor: `${exacto(centro.exceso, 1)} kg/día` },
      { simbolo: "P", que: "Porcentaje de resultados que cumplen el objetivo de su tramo", tabla: "mdc_resultmue y mdc_datoscampo", campo: "valor_rem y valor_dca, según el parámetro (sigla_sus)", valor: `${centro.cumplen} de ${centro.evaluados}` },
      { simbolo: tex`M,\ O`, que: "Valor central de cada parámetro y su objetivo. Se muestra el que más se aleja. El objetivo es de los acuerdos y resoluciones de la CDMB", tabla: "mdc_resultmue y mdc_datoscampo", campo: "valor_rem y valor_dca, según el parámetro (sigla_sus)", valor: centro.peor ? `${centro.peor.parametro}: ${exacto(centro.peor.valor)} frente a ${centro.peor.objetivo} ${centro.peor.unidad}` : "Todos dentro del objetivo" },
      { simbolo: tex`\varphi,\ \lambda`, que: `Latitud y longitud de ${vecino ? `${centro.codigo} y ${vecino.codigo}` : centro.codigo}`, fuente: "Informes de objetivos de calidad de la CDMB", valor: [centro, ...(vecino ? [vecino] : [])].map(grados).join(" y ") },
      { simbolo: "R", que: "Radio de la Tierra", fuente: CONSTANTE, valor: "6.371 km" },
    ],
    notas: ["El radio y los cortes de 60 y 80 % son criterios de programación definidos en el SIC, no límites de una norma."],
  }];
}

/** La muestra que ilustra la carga: la que cierra el tramo señalado o, sin él, la del punto más bajo. */
export const puntoDeEjemplo = (puntos: PuntoCarga[], mayor: TramoCarga | null): PuntoCarga => mayor?.a ?? puntos.at(-1)!;
