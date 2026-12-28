import type { Admisible, PuntoCarga, Repeticion, TramoCarga } from "@/lib/red-monitoreo-cargas";
import { cambioLluvia, kilos, textoMeses } from "@/lib/red-monitoreo-cargas-texto";
import { numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import type { FilaMunicipio, Panorama, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { interpretarZonas, puntosPorVisitar, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";

/**
 * Lo que quiere decir cada cifra según lo elegido: vista, municipio, periodo, corriente o punto. Cada frase sale de los datos de la pantalla;
 * ninguna afirma quién causa la contaminación ni extiende una muestra a todo el año.
 */

const porciento = (parte: number) => `${Math.round(parte * 100)} %`;
const entero = (n: number) => Math.round(n).toLocaleString("es-CO");
const veces = (n: number) => numero(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

type Carga = { kg: number; admite: number | null; objetivo?: number | null; caudal: number; concentracion: number; menorQue: boolean };

/** Por qué la carga de un punto no se puede comparar con un límite. */
export const sinLimite = ({ objetivo, concentracion }: Pick<Carga, "objetivo" | "concentracion">, parametro = "DBO5") =>
  typeof objetivo === "number"
    ? `El laboratorio reportó menos de ${numero(concentracion)} mg/L y el objetivo de calidad es ${numero(objetivo)} mg/L: con ese dato no se puede establecer si lo pasa.`
    : `Este punto no tiene objetivo de calidad para ${parametro}: se conoce la carga, pero no hay un límite con qué compararla.`;

/** La carga de un punto frente a la que admite su objetivo de calidad. */
export function interpretarCarga(c: Carga, parametro = "DBO5"): string {
  const { kg, admite, menorQue } = c;
  if (admite === null) return `Pasan ${menorQue ? "menos de " : ""}${kilos(kg)} kg de ${parametro} al día. ${sinLimite(c, parametro)}`;
  if (kg > admite) return `Lleva ${kg / admite >= 1.1 ? `${veces(kg / admite)} veces` : "un poco más de"} la carga que admite. Para cumplir el objetivo, con ese caudal, habría que reducir ${kilos(kg - admite)} kg/día, el ${porciento((kg - admite) / kg)}.`;
  if (menorQue) return `La concentración de ${parametro} está por debajo de lo que mide el laboratorio. Lleva menos de ${kilos(kg)} kg/día y admite ${kilos(admite)}: no pasa la carga que admite.`;
  return `Lleva el ${porciento(kg / admite)} de la carga que admite. Cumple el objetivo y le quedan ${kilos(admite - kg)} kg/día de margen con ese caudal.`;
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
    relieve: [
      `${total ? "La jurisdicción" : f.municipio} va de ${entero(f.baja)} a ${entero(f.alta)} m de altura.`,
      f.aire
        ? `Aire: el ICA de PM2.5 más alto es ${f.aire.ica}, categoría ${f.aire.categoria.nombre.toLowerCase()}. ${f.aire.sobre ? `El límite diario se superó en ${plural(f.aire.sobre, "día de estación", "días de estación")}.` : "Ningún día superó el límite diario."}`
        : "Aire: sin estación con datos en estas fechas.",
      ...(f.agua ? [`Agua: el ICA7 central es ${textoIca7(f.agua.mediana)}, categoría ${f.agua.categoria.nombre.toLowerCase()}, en ${plural(f.agua.puntos, "punto", "puntos")}.`] : []),
    ],
    zonas: interpretarZonas(zonasPorVisitar(puntosPorVisitar(p.puntos, p.prioridades)).filter((z) => total || z.puntos.some((x) => x.municipio === f.municipio)), lugar, propios(p.prioridades).length),
    agua: agua(p, f, lugar, propios(p.prioridades)[0]),
    // Depende del año que se elija para comparar: la arma la pantalla.
    avance: [],
    carga: cargaDe(f, lugar, propios(p.puntos)),
    // Depende de la distancia y del permiso para ver concesiones: también la arma la pantalla.
    caudal: [],
    lluvia: lluvia(p, f, lugar, total),
    incendios: incendios(p, f, lugar, total),
    territorio: [
      f.paramo ? `${total ? "La jurisdicción" : f.municipio} tiene ${entero(f.paramo)} hectáreas de páramo, el ${numero(Math.round((f.paramo / f.hectareas) * 1000) / 10)} % de su territorio.` : `${f.municipio} no tiene páramo.`,
      f.protegida ? `En áreas protegidas hay ${entero(f.protegida)} hectáreas, el ${numero(Math.round((f.protegida / f.hectareas) * 1000) / 10)} %.` : "No tiene áreas protegidas en las capas cargadas.",
      ...(f.paramo && f.protegida ? ["Una parte puede ser páramo y área protegida a la vez, por eso no se suman."] : []),
    ],
  };
}

function agua(p: Panorama, f: FilaMunicipio, lugar: string, peor: Panorama["prioridades"][number] | undefined): string[] {
  if (!f.agua) return [`Ningún punto de ${lugar} tiene ICA7 en estas fechas: no se puede evaluar la calidad del agua.`];
  if (!f.agua.evaluados) return [`El ICA7 central de ${lugar} es ${textoIca7(f.agua.mediana)}, categoría ${f.agua.categoria.nombre.toLowerCase()}. Sus corrientes no tienen objetivo de calidad cargado, así que no se mide cumplimiento.`];
  const parte = f.agua.cumplen / f.agua.evaluados;
  return [
    `En ${lugar} cumple el ${Math.floor(parte * 100)} % de los resultados: ${entero(f.agua.cumplen)} de ${entero(f.agua.evaluados)}, ${intervalo(p.rangoAgua!.desde, p.rangoAgua!.hasta)}. ${parte >= 0.8 ? "Al menos ocho de cada diez resultados están dentro de lo fijado para los usos del agua." : parte >= 0.6 ? "Entre dos y cuatro de cada diez resultados incumplen." : "Más de cuatro de cada diez resultados incumplen."}`,
    ...(peor && peor.cumplen < peor.evaluados ? [`El punto con menor cumplimiento es ${peor.codigo} (${peor.corriente}), con ${Math.floor((peor.cumplen / peor.evaluados) * 100)} %.${peor.peor ? ` Lo que más se aleja es ${peor.peor.parametro}: ${numero(peor.peor.valor)} frente a ${peor.peor.objetivo} ${peor.peor.unidad}.` : ""}`] : []),
  ];
}

function cargaDe(f: FilaMunicipio, lugar: string, puntos: PuntoPanorama[]): string[] {
  if (!f.carga) return [`Ninguna muestra de ${lugar} en estas fechas trae caudal y DBO5. Sin caudal no se puede calcular la carga.`];
  const { mayor, pasan, evaluados } = f.carga;
  const peor = puntos.flatMap((x) => (x.carga && x.carga.admite !== null && x.carga.kg > x.carga.admite ? [{ ...x.carga, codigo: x.codigo, sobra: x.carga.kg - x.carga.admite }] : [])).sort((a, b) => b.sobra - a.sobra)[0];
  return [
    `La mayor carga de ${lugar} pasa por ${mayor.codigo} (${mayor.corriente}): ${mayor.menorQue ? "menos de " : ""}${kilos(mayor.kg)} kg de DBO5 al día, medida el ${fechaTexto(mayor.fecha)}.${mayor.admite !== null && mayor.kg <= mayor.admite ? " La concentración está dentro del objetivo de calidad: esa carga se debe al caudal." : mayor.admite === null ? " Ese punto no tiene objetivo de calidad comparable, así que no se puede establecer si es más de la que admite." : ""}`,
    !evaluados
      ? "Sus puntos no tienen objetivo de calidad para DBO5: se conoce la carga, pero no si es más de la que admiten."
      : pasan
        ? `${pasan} de ${plural(evaluados, "punto evaluado lleva", "puntos evaluados llevan")} más de lo que ${evaluados === 1 ? "admite" : "admiten"}. El mayor exceso está en ${peor.codigo} (${peor.corriente}): lleva ${kilos(peor.kg)} y admite ${kilos(peor.admite!)} kg/día. Habría que reducir ${kilos(peor.sobra)} kg/día, el ${porciento(peor.sobra / peor.kg)}. Conviene revisar primero los vertimientos aguas arriba de ese punto.`
        : `${evaluados === 1 ? "El punto evaluado lleva" : `Los ${evaluados} puntos evaluados llevan`} menos carga de la que admite su objetivo de calidad.`,
    "El valor corresponde al día de cada muestra. No representa la carga anual ni identifica al responsable.",
  ];
}

function lluvia(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): string[] {
  if (!f.lluvia || !p.rangoLluvia) return [p.lluviaPedida ? "La NASA no respondió la consulta de lluvia." : "El periodo no incluye ningún mes completo del satélite."];
  const cambio = f.lluvia.mm / f.lluvia.normal - 1;
  const orden = p.municipios.flatMap((x) => (x.lluvia ? [{ m: x.municipio, c: x.lluvia.mm / x.lluvia.normal - 1 }] : [])).sort((a, b) => a.c - b.c);
  const texto = (c: number) => `${c > 0 ? "+" : c < 0 ? "−" : ""}${porciento(Math.abs(c))}`;
  return [
    `En ${lugar} cayeron unos ${entero(f.lluvia.mm)} mm ${p.rangoLluvia.desde === p.rangoLluvia.hasta ? "en" : "de"} ${textoMeses(p.rangoLluvia)}, ${cambioLluvia(f.lluvia)}. ${cambio < -0.2 ? "Es un periodo seco: con menos lluvia los ríos tienden a llevar menos caudal y admiten menos carga contaminante." : cambio > 0.2 ? "Es un periodo lluvioso: los ríos tienden a llevar más caudal y a arrastrar más sólidos." : "Está dentro de lo normal, que va hasta 20 % por encima o por debajo."}`,
    ...(total && orden.length > 1 ? [`Frente a su propio normal, donde menos llovió fue en ${orden[0].m} (${texto(orden[0].c)}) y donde más, en ${orden.at(-1)!.m} (${texto(orden.at(-1)!.c)}).`] : []),
    "Es una estimación por satélite, no la lectura de un pluviómetro.",
  ];
}

function incendios(p: Panorama, f: FilaMunicipio, lugar: string, total: boolean): string[] {
  if (f.incendios === null || !p.rangoIncendios) return ["El periodo queda por fuera del archivo de incendios, que empieza en 2022."];
  const fechas = intervalo(p.rangoIncendios.desde, p.rangoIncendios.hasta);
  const orden = [...p.municipios].sort((a, b) => b.incendios! - a.incendios!);
  if (!f.incendios) return [`El satélite no detectó puntos de incendio en ${lugar}, ${fechas}.`];
  return [
    `El satélite detectó ${plural(f.incendios, "punto de incendio", "puntos de incendio")} en ${lugar}, ${fechas}.`,
    total
      ? `Donde más hubo fue en ${orden[0].municipio}: ${entero(orden[0].incendios!)}, el ${porciento(orden[0].incendios! / f.incendios)} del total.`
      : `Es el ${porciento(f.incendios / p.focos.length)} de los de la jurisdicción${orden[0].municipio === f.municipio ? ", el municipio con más" : ""}.`,
    "Un mismo incendio puede dejar varios puntos, y uno pequeño o bajo las nubes puede no detectarse.",
  ];
}

/** La corriente elegida en Carga contaminante: a dónde llega y dónde aumenta, qué le sobra y qué tanto se repite. Una lectura por gráfica. */
export function interpretarCorriente({ nombre, parametro, puntos, mayor, comparables, admisibles, peor, repetido }: { nombre: string; parametro: string; puntos: PuntoCarga[]; mayor: TramoCarga | null; comparables: number; admisibles: Admisible[]; peor: Admisible | null; repetido: Repeticion | null }) {
  const final = puntos.at(-1)!;
  return {
    recorrido: [
      `${nombre} lleva ${final.menorQue ? "menos de " : ""}${kilos(final.carga)} kg de ${parametro} al día en ${final.codigo}, su punto más bajo con caudal, el ${fechaTexto(final.fecha)}.`,
      mayor
        ? `El mayor aumento está entre ${mayor.de.codigo} y ${mayor.a.codigo}: pasa de ${mayor.de.menorQue ? "menos de " : ""}${kilos(mayor.de.carga)} a ${kilos(mayor.a.carga)} kg/día, ${mayor.de.menorQue ? "al menos " : ""}${kilos(mayor.cambio!)} más. Incluye los vertimientos y los afluentes de ese tramo: es donde conviene buscar descargas en esta corriente.`
        : comparables
          ? "La carga no aumenta entre los puntos que se pueden comparar."
          : "Las muestras no son de los mismos días: se conoce la carga de cada punto, pero no dónde aumenta.",
    ],
    admite: peor
      ? [
          `${admisibles.filter((x) => x.exceso > 0).length} de ${plural(admisibles.length, "punto evaluado lleva", "puntos evaluados llevan")} más ${parametro} del que ${admisibles.length === 1 ? "admite" : "admiten"}.`,
          `El mayor exceso está en ${peor.codigo}. Para cumplir el objetivo de ${numero(peor.objetivo)} mg/L, con el caudal de esa muestra, habría que reducir ${kilos(peor.exceso)} kg/día, el ${porciento(peor.exceso / peor.carga)} de lo que lleva.`,
        ]
      : [`Ningún punto evaluado lleva más ${parametro} del que admite su objetivo de calidad.`],
    repeticion: repetido
      ? [repetido.veces / repetido.campanas > 0.5
          ? `El aumento entre ${repetido.de} y ${repetido.a} se repite: fue el mayor en ${repetido.veces} de ${repetido.campanas} campañas.`
          : `El tramo que más veces tuvo el mayor aumento, ${repetido.de} a ${repetido.a}, lo tuvo en ${repetido.veces} de ${repetido.campanas} campañas: el lugar de la mayor entrada cambia de una campaña a otra.`]
      : [],
  };
}
