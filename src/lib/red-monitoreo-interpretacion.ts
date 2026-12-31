import type { Admisible, PuntoCarga, Repeticion, TramoCarga } from "@/lib/red-monitoreo-cargas";
import { medidoYPermitido } from "@/lib/red-monitoreo-rios";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, plural, textoSinCalor } from "@/lib/red-monitoreo-formato";
import type { FilaMunicipio, Panorama, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { interpretarZonas, puntosPorVisitar, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";

/**
 * Lo que quiere decir cada cifra según lo elegido: vista, municipio, periodo, corriente o punto. Cada frase sale de los datos de la pantalla;
 * ninguna afirma quién causa la contaminación ni extiende una muestra a todo el año.
 */

const porciento = (parte: number) => `${Math.round(parte * 100)} %`;
const veces = (n: number) => numero(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

type Carga = { kg: number; admite: number | null; objetivo?: number | null; caudal: number; concentracion: number; menorQue: boolean };

/** Por qué la carga de un punto no se puede comparar con un límite. */
export const sinLimite = ({ objetivo, concentracion }: Pick<Carga, "objetivo" | "concentracion">, parametro = "DBO5") =>
  typeof objetivo === "number"
    ? `Resultado del laboratorio: menor que ${numero(concentracion)} mg/L; objetivo de calidad: ${numero(objetivo)} mg/L. El límite del método no permite evaluar el cumplimiento.`
    : `Punto sin objetivo de calidad para ${parametro}: no tiene carga máxima de referencia.`;

/** La carga de un punto frente a la que admite su objetivo de calidad. */
export function interpretarCarga(c: Carga, parametro = "DBO5"): string {
  const { kg, admite, menorQue } = c;
  if (admite === null) return `Carga contaminante de ${parametro}: ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día. ${sinLimite(c, parametro)}`;
  if (kg > admite) return `Carga superior a la máxima permitida: ${kg / admite >= 1.1 ? `equivale a ${veces(kg / admite)} veces ese valor` : "la diferencia es menor del 10 %"}. Con el caudal de la muestra, el exceso es de ${kilos(kg - admite)} kg/día, el ${porciento((kg - admite) / kg)} de la carga medida.`;
  if (menorQue) return `Concentración de ${parametro} inferior al límite de cuantificación, que es el valor mínimo que mide el método del laboratorio. En consecuencia, la carga es menor de ${kilos(kg)} kg/día y no supera la máxima permitida, de ${kilos(admite)} kg/día.`;
  return `Carga equivalente al ${porciento(kg / admite)} de la máxima permitida. Cumple el objetivo de calidad, con un margen disponible de ${kilos(admite - kg)} kg/día para el caudal de la muestra.`;
}

/** Un punto o una estación que se toca en el mapa. */
export function interpretarPunto(p: PuntoPanorama, enCarga: boolean, periodo: boolean): string[] {
  if (enCarga && p.carga) {
    const { caudal, concentracion, kg, menorQue, fecha } = p.carga;
    return [
      `Muestra del ${fechaTexto(fecha)}: caudal de ${numero(caudal)} L/s y concentración de DBO5 de ${menorQue ? "menos de " : ""}${numero(concentracion)} mg/L. Carga contaminante: ${numero(caudal)} × ${numero(concentracion)} × 0,0864 = ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día.`,
      interpretarCarga(p.carga),
    ];
  }
  if (p.red === "AIRE") return [`Concentración de PM2.5: ${numero(Math.round(p.medido * 10) / 10)} µg/m³ (${periodo ? "valor central, o mediana, del periodo" : `medición del ${fechaTexto(p.fecha)}`}), ${p.medido > 37 ? "superior" : "inferior o igual"} al nivel máximo permisible diario de 37 µg/m³. Índice de calidad del aire (ICA): ${p.valor}, categoría ${p.categoria.nombre.toLowerCase()}.`];
  if (p.valor === "–") return ["Datos insuficientes en el periodo para calcular el ICA7 del punto."];
  return [`ICA7 del punto: ${p.valor} (valor central de las muestras), categoría ${p.categoria.nombre.toLowerCase()}, en una escala de 0 (muy mala) a 1 (buena). Muestra más reciente: ${fechaTexto(p.fecha)}.`];
}

/** Las frases de cada vista de Panorama para la jurisdicción o el municipio elegido. */
export function interpretar(p: Panorama, f: FilaMunicipio): Record<ClaveVista, string[]> {
  const total = f.municipio === "";
  const lugar = f.municipio || "la jurisdicción";
  const propios = <T extends { municipio: string | null }>(xs: T[]) => xs.filter((x) => (total ? x.municipio : x.municipio === f.municipio));
  return {
    // Las cifras ya están en el panel; lo que significan, en «Situación por tema».
    relieve: [],
    zonas: interpretarZonas(zonasPorVisitar(puntosPorVisitar(p.puntos, p.prioridades)).filter((z) => total || z.puntos.some((x) => x.municipio === f.municipio)), lugar, propios(p.prioridades).length),
    agua: agua(p, f, lugar, propios(p.prioridades)[0]),
    // Depende del año que se elija para comparar: la arma la pantalla.
    avance: [],
    carga: cargaDe(f, lugar, propios(p.puntos)),
    // Depende de la distancia y del permiso para ver concesiones: también la arma la pantalla.
    caudal: [],
    lluvia: lluvia(p, f, lugar, total),
    incendios: incendios(p, f, lugar, total),
    territorio: f.paramo + f.protegida > f.conservacion ? [`${numero(f.paramo + f.protegida - f.conservacion)} hectáreas corresponden a la vez a páramo y a área protegida; por esta razón, en el total se contabilizan una sola vez.`] : [],
  };
}

function agua(p: Panorama, f: FilaMunicipio, lugar: string, peor: Panorama["prioridades"][number] | undefined): string[] {
  if (!f.agua) return [`Sin resultados de ICA7 en ${lugar} para el periodo: no es posible evaluar la calidad del agua.`];
  if (!f.agua.evaluados) return [`ICA7 de ${lugar}: ${textoIca7(f.agua.mediana)} (valor central), categoría ${f.agua.categoria.nombre.toLowerCase()}. Las corrientes muestreadas no tienen objetivo de calidad registrado; por esta razón, no se evalúa su cumplimiento.`];
  const { cumplen, evaluados } = f.agua;
  const fallan = evaluados - cumplen;
  /** Hacia abajo, como en el panel: 99,6 % no se muestra como 100 %. */
  const parte = (n: number, de: number) => `${Math.floor((n / de) * 100)} %`;
  return [
    fallan
      ? `Cumplimiento de los objetivos de calidad: ${numero(cumplen)} de ${numero(evaluados)} análisis de laboratorio y de campo (${parte(cumplen, evaluados)}). Análisis por fuera del objetivo: ${numero(fallan)}.`
      : `Cumplimiento de los objetivos de calidad: ${numero(evaluados)} de ${numero(evaluados)} análisis de laboratorio y de campo (100 %).`,
    ...(peor && peor.cumplen < peor.evaluados ? [`Punto de menor cumplimiento: ${peor.codigo} (${peor.corriente}), ${numero(peor.cumplen)} de ${numero(peor.evaluados)} análisis (${parte(peor.cumplen, peor.evaluados)}).${peor.peor ? ` Parámetro crítico: ${peor.peor.parametro}, ${medidoYPermitido(numero(peor.peor.valor), peor.peor.unidad, peor.peor.objetivo)}.${peor.peor.cuando ? ` ${peor.peor.cuando}.` : ""}` : ""}`] : []),
  ];
}

function cargaDe(f: FilaMunicipio, lugar: string, puntos: PuntoPanorama[]): string[] {
  if (!f.carga) return [`Sin muestras con caudal y DBO5 en ${lugar} para el periodo. La carga contaminante no se puede calcular sin la medición del caudal.`];
  const { mayor, pasan, evaluados } = f.carga;
  const peor = puntos.flatMap((x) => (x.carga && x.carga.admite !== null && x.carga.kg > x.carga.admite ? [{ ...x.carga, codigo: x.codigo, sobra: x.carga.kg - x.carga.admite }] : [])).sort((a, b) => b.sobra - a.sobra)[0];
  return [
    `Mayor carga de DBO5 en ${lugar}: ${mayor.menorQue ? "menos de " : ""}${kilos(mayor.kg)} kg/día en ${mayor.codigo} (${mayor.corriente}), muestra del ${fechaTexto(mayor.fecha)}.${mayor.admite !== null && mayor.kg <= mayor.admite ? " Cumple su carga máxima." : mayor.admite === null ? " Punto sin objetivo de calidad: no tiene carga máxima de referencia." : ""}`,
    !evaluados
      ? "Puntos sin objetivo de calidad para DBO5: no tienen carga máxima de referencia."
      : pasan
        ? `Cumplimiento de la carga máxima: ${evaluados - pasan} de ${plural(evaluados, "punto evaluado", "puntos evaluados")}. Mayor exceso: ${peor.codigo} (${peor.corriente}), con ${kilos(peor.kg)} kg/día frente a una carga máxima de ${kilos(peor.admite!)}. El exceso, de ${kilos(peor.sobra)} kg/día, equivale al ${porciento(peor.sobra / peor.kg)} de la carga medida. Muestra del ${fechaTexto(peor.fecha)}.`
        : `Cumplimiento de la carga máxima: ${evaluados} de ${plural(evaluados, "punto evaluado", "puntos evaluados")}.`,
    "Cada resultado corresponde a la fecha de muestreo y no representa el comportamiento anual. El origen de la carga se determina en visita técnica.",
  ];
}

function lluvia(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): string[] {
  if (!f.lluvia || !p.rangoLluvia) return [p.lluviaPedida ? "La NASA no respondió la consulta de lluvia." : "El periodo no incluye ningún mes completo del satélite."];
  const cambio = f.lluvia.mm / f.lluvia.normal - 1;
  const orden = p.municipios.flatMap((x) => (x.lluvia ? [{ m: x.municipio, c: x.lluvia.mm / x.lluvia.normal - 1 }] : [])).sort((a, b) => a.c - b.c);
  return [
    `Precipitación ${cambio < 0 ? "inferior" : "superior"} a la normal climatológica (promedio 1991-2020) en ${porciento(Math.abs(cambio))}: ${cambio < -0.2 ? "condición de déficit. Por lo general, el déficit reduce el caudal y, con él, la capacidad de dilución de los vertimientos; este efecto se verifica con los aforos del periodo" : cambio > 0.2 ? "condición de exceso. Por lo general, el exceso aumenta el caudal y el arrastre de sedimentos; este efecto se verifica con los aforos del periodo" : "condición normal, porque la diferencia no supera el 20 %"}.`,
    ...(total && orden.length > 1 ? [`Municipio con la precipitación más baja frente a su normal: ${orden[0].m}. Municipio con la más alta: ${orden.at(-1)!.m}.`] : []),
  ];
}

function incendios(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): string[] {
  if (f.incendios === null || !p.rangoIncendios) return [textoSinCalor(p.periodo?.desde, p.calor)];
  const orden = [...p.municipios].sort((a, b) => b.incendios! - a.incendios!);
  if (!f.incendios) return [`Sin detecciones de puntos de calor en ${lugar} durante el periodo.`];
  return [
    total
      ? `Municipio con mayor número de detecciones: ${orden[0].municipio}, con el ${porciento(orden[0].incendios! / f.incendios)} de los puntos de calor de la jurisdicción.`
      : `Participación de ${f.municipio} en los puntos de calor de la jurisdicción: ${porciento(f.incendios / p.focos.length)}${orden[0].municipio === f.municipio ? ", la más alta entre los municipios" : ""}.`,
    "Un punto de calor es un posible incendio, no confirmado: un mismo evento puede registrar varios puntos, y uno pequeño o cubierto por nubes puede no ser detectado por el satélite.",
  ];
}

/** La corriente elegida en Carga contaminante: a dónde llega y dónde aumenta, qué le sobra y qué tanto se repite. Una lectura por gráfica. */
export function interpretarCorriente({ nombre, parametro, puntos, mayor, comparables, admisibles, peor, repetido }: { nombre: string; parametro: string; puntos: PuntoCarga[]; mayor: TramoCarga | null; comparables: number; admisibles: Admisible[]; peor: Admisible | null; repetido: Repeticion | null }) {
  const final = puntos.at(-1)!;
  return {
    recorrido: [
      `Carga de ${parametro} en ${final.codigo}, el punto con caudal más aguas abajo de ${nombre}: ${final.menorQue ? "menos de " : ""}${kilos(final.carga)} kg/día. Muestra del ${fechaTexto(final.fecha)}.`,
      mayor
        ? `Mayor incremento de carga: entre ${mayor.de.codigo} y ${mayor.a.codigo}, de ${mayor.de.menorQue ? "menos de " : ""}${kilos(mayor.de.carga)} a ${kilos(mayor.a.carga)} kg/día (${mayor.de.menorQue ? "al menos " : ""}${kilos(mayor.cambio!)} kg/día adicionales). El incremento es compatible con vertimientos o afluentes en ese tramo.`
        : comparables
          ? "Sin incremento de carga entre los puntos comparables."
          : "Las muestras corresponden a días distintos: permiten conocer la carga de cada punto, pero no el tramo donde aumenta.",
    ],
    admite: peor
      ? [
          `Cumplimiento de la carga máxima de ${parametro}: ${admisibles.filter((x) => x.exceso <= 0).length} de ${plural(admisibles.length, "punto evaluado", "puntos evaluados")}.`,
          `Mayor exceso: ${peor.codigo}, con ${kilos(peor.exceso)} kg/día, el ${porciento(peor.exceso / peor.carga)} de la carga medida. Se calcula con el objetivo de calidad de ${numero(peor.objetivo)} mg/L y el caudal de la muestra.`,
        ]
      : [`Todos los puntos evaluados cumplen su carga máxima de ${parametro}.`],
    repeticion: repetido
      ? [repetido.veces / repetido.campanas > 0.5
          ? `Incremento recurrente entre ${repetido.de} y ${repetido.a}: fue el mayor en ${repetido.veces} de ${repetido.campanas} campañas de muestreo.`
          : `El tramo con mayor incremento de carga varía entre campañas de muestreo. El más frecuente es ${repetido.de} a ${repetido.a}, en ${repetido.veces} de ${repetido.campanas}.`]
      : [],
  };
}
