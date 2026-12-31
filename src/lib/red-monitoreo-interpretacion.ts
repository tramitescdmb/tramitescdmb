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
  if (admite === null) return `Carga de ${parametro}: ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día. ${sinLimite(c, parametro)}`;
  if (kg > admite) return `Lleva ${kg / admite >= 1.1 ? `${veces(kg / admite)} veces` : "un poco más de"} su carga máxima. En esa muestra y con ese caudal, el exceso es de ${kilos(kg - admite)} kg/día, el ${porciento((kg - admite) / kg)} de lo que llevaba.`;
  if (menorQue) return `La concentración de ${parametro} está por debajo de lo que mide el laboratorio. Lleva menos de ${kilos(kg)} kg/día y su carga máxima es ${kilos(admite)}: está dentro de ella.`;
  return `Lleva el ${porciento(kg / admite)} de su carga máxima. Cumple el objetivo y le quedan ${kilos(admite - kg)} kg/día de margen con ese caudal.`;
}

/** Un punto o una estación que se toca en el mapa. */
export function interpretarPunto(p: PuntoPanorama, enCarga: boolean, periodo: boolean): string[] {
  if (enCarga && p.carga) {
    const { caudal, concentracion, kg, menorQue, fecha } = p.carga;
    return [
      `El ${fechaTexto(fecha)} pasaban ${numero(caudal)} L/s con ${menorQue ? "menos de " : ""}${numero(concentracion)} mg/L de DBO5: ${numero(caudal)} × ${numero(concentracion)} × 0,0864 = ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día.`,
      interpretarCarga(p.carga),
    ];
  }
  if (p.red === "AIRE") return [`${periodo ? "En su día típico (mediana del periodo)" : `El ${fechaTexto(p.fecha)}`} midió ${numero(Math.round(p.medido * 10) / 10)} µg/m³ de PM2.5, ${p.medido > 37 ? "por encima" : "por debajo"} del límite diario de 37 µg/m³. El ICA es ${p.valor}, categoría ${p.categoria.nombre.toLowerCase()}.`];
  if (p.valor === "–") return ["En estas fechas no hay datos suficientes para calcular el ICA7 de este punto."];
  return [`El valor central del ICA7 es ${p.valor}, categoría ${p.categoria.nombre.toLowerCase()}. La escala va de 0 (muy mala) a 1 (buena). La muestra más reciente es del ${fechaTexto(p.fecha)}.`];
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
    territorio: f.paramo + f.protegida > f.conservacion ? [`${numero(f.paramo + f.protegida - f.conservacion)} hectáreas son páramo y área protegida a la vez. En el total se cuentan una sola vez.`] : [],
  };
}

function agua(p: Panorama, f: FilaMunicipio, lugar: string, peor: Panorama["prioridades"][number] | undefined): string[] {
  if (!f.agua) return [`Ningún punto de ${lugar} tiene ICA7 en estas fechas: no se puede evaluar la calidad del agua.`];
  if (!f.agua.evaluados) return [`El valor central del ICA7 en ${lugar} es ${textoIca7(f.agua.mediana)}, categoría ${f.agua.categoria.nombre.toLowerCase()}. Sus corrientes no tienen objetivo de calidad cargado, así que no se mide cumplimiento.`];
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
  if (!f.carga) return [`Ninguna muestra de ${lugar} en estas fechas trae caudal y DBO5. Sin caudal no se puede calcular la carga.`];
  const { mayor, pasan, evaluados } = f.carga;
  const peor = puntos.flatMap((x) => (x.carga && x.carga.admite !== null && x.carga.kg > x.carga.admite ? [{ ...x.carga, codigo: x.codigo, sobra: x.carga.kg - x.carga.admite }] : [])).sort((a, b) => b.sobra - a.sobra)[0];
  return [
    `Mayor carga de DBO5 en ${lugar}: ${mayor.menorQue ? "menos de " : ""}${kilos(mayor.kg)} kg/día en ${mayor.codigo} (${mayor.corriente}), muestra del ${fechaTexto(mayor.fecha)}.${mayor.admite !== null && mayor.kg <= mayor.admite ? " Cumple su carga máxima." : mayor.admite === null ? " Punto sin objetivo de calidad: no tiene carga máxima de referencia." : ""}`,
    !evaluados
      ? "Sus puntos no tienen objetivo de calidad para DBO5: no tienen carga máxima de referencia."
      : pasan
        ? `${pasan} de ${plural(evaluados, "punto evaluado supera", "puntos evaluados superan")} su carga máxima. Mayor exceso: ${peor.codigo} (${peor.corriente}), ${kilos(peor.kg)} kg/día frente a un máximo de ${kilos(peor.admite!)}; exceso de ${kilos(peor.sobra)} kg/día (${porciento(peor.sobra / peor.kg)}) con el caudal de esa muestra.`
        : `${evaluados === 1 ? "El punto evaluado cumple" : `Los ${evaluados} puntos evaluados cumplen`} su carga máxima.`,
    "Cada cifra corresponde a la fecha de muestreo y no representa el año completo. El origen de la carga se determina en visita técnica.",
  ];
}

function lluvia(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): string[] {
  if (!f.lluvia || !p.rangoLluvia) return [p.lluviaPedida ? "La NASA no respondió la consulta de lluvia." : "El periodo no incluye ningún mes completo del satélite."];
  const cambio = f.lluvia.mm / f.lluvia.normal - 1;
  const orden = p.municipios.flatMap((x) => (x.lluvia ? [{ m: x.municipio, c: x.lluvia.mm / x.lluvia.normal - 1 }] : [])).sort((a, b) => a.c - b.c);
  return [
    cambio < -0.2 ? "Llovió mucho menos de lo normal. Por lo general, con menos lluvia baja el caudal y una misma descarga se diluye menos: se verifica con los aforos del mes." : cambio > 0.2 ? "Llovió mucho más de lo normal. Por lo general, con más lluvia aumentan el caudal y los sedimentos: se verifica con los aforos del mes." : "La lluvia está dentro de lo normal, que va hasta 20 % por encima o por debajo.",
    ...(total && orden.length > 1 ? [`Comparado con lo normal de cada municipio, ${orden[0].m} es donde más faltó lluvia y ${orden.at(-1)!.m}, donde menos.`] : []),
  ];
}

function incendios(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): string[] {
  if (f.incendios === null || !p.rangoIncendios) return [textoSinCalor(p.periodo?.desde, p.calor)];
  const orden = [...p.municipios].sort((a, b) => b.incendios! - a.incendios!);
  if (!f.incendios) return [`El satélite no detectó puntos de calor en ${lugar}.`];
  return [
    total
      ? `El municipio con más puntos de calor es ${orden[0].municipio}, con el ${porciento(orden[0].incendios! / f.incendios)} del total.`
      : `${f.municipio} tiene el ${porciento(f.incendios / p.focos.length)} de los puntos de calor de la jurisdicción${orden[0].municipio === f.municipio ? ". Es el municipio con más" : ""}.`,
    "Un incendio grande puede dejar varios puntos. El satélite puede no ver un incendio pequeño o cubierto por nubes.",
  ];
}

/** La corriente elegida en Carga contaminante: a dónde llega y dónde aumenta, qué le sobra y qué tanto se repite. Una lectura por gráfica. */
export function interpretarCorriente({ nombre, parametro, puntos, mayor, comparables, admisibles, peor, repetido }: { nombre: string; parametro: string; puntos: PuntoCarga[]; mayor: TramoCarga | null; comparables: number; admisibles: Admisible[]; peor: Admisible | null; repetido: Repeticion | null }) {
  const final = puntos.at(-1)!;
  return {
    recorrido: [
      `${nombre} lleva ${final.menorQue ? "menos de " : ""}${kilos(final.carga)} kg de ${parametro} al día en ${final.codigo}, su punto más bajo con caudal, el ${fechaTexto(final.fecha)}.`,
      mayor
        ? `El mayor aumento está entre ${mayor.de.codigo} y ${mayor.a.codigo}: pasa de ${mayor.de.menorQue ? "menos de " : ""}${kilos(mayor.de.carga)} a ${kilos(mayor.a.carga)} kg/día, ${mayor.de.menorQue ? "al menos " : ""}${kilos(mayor.cambio!)} más. Es compatible con vertimientos o afluentes que entran en ese tramo.`
        : comparables
          ? "La carga no aumenta entre los puntos que se pueden comparar."
          : "Las muestras no son de los mismos días: se conoce la carga de cada punto, pero no en qué tramo aumenta.",
    ],
    admite: peor
      ? [
          `${admisibles.filter((x) => x.exceso > 0).length} de ${plural(admisibles.length, "punto evaluado supera", "puntos evaluados superan")} su carga máxima de ${parametro}.`,
          `El mayor exceso está en ${peor.codigo}. Frente al objetivo de ${numero(peor.objetivo)} mg/L, y con el caudal de esa muestra, el exceso es de ${kilos(peor.exceso)} kg/día, el ${porciento(peor.exceso / peor.carga)} de lo que llevaba.`,
        ]
      : [`Ningún punto evaluado supera su carga máxima de ${parametro}.`],
    repeticion: repetido
      ? [repetido.veces / repetido.campanas > 0.5
          ? `El aumento entre ${repetido.de} y ${repetido.a} se repite: fue el mayor en ${repetido.veces} de ${repetido.campanas} campañas.`
          : `El tramo donde más aumenta la carga cambia de una campaña a otra. El que más se repite es ${repetido.de} a ${repetido.a}, en ${repetido.veces} de ${repetido.campanas} campañas.`]
      : [],
  };
}
