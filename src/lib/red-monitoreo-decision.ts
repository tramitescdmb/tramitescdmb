import { partes, type Partes } from "@/lib/red-monitoreo-partes";
import { balance, kilos } from "@/lib/red-monitoreo-cargas-texto";
import { cercanos, porExceso, type Permisos } from "@/lib/red-monitoreo-cruce";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import type { CargaPunto, PuntoPanorama } from "@/lib/red-monitoreo-panorama";

/**
 * La carga contaminante en términos de decisión: cómo está el lugar, dónde actuar primero y qué hacer. Todo sale de la muestra más reciente
 * de cada punto; las acciones son sugeridas y ninguna señala a un responsable.
 */

type ConCarga = PuntoPanorama & { carga: CargaPunto };
export type Resumen = { lectura: Partes; datos: { rotulo: string; cifra: string; texto: string }[]; /** Null si no hay con qué comparar. */ sobra: boolean | null; acciones: string[] };
export type CorrienteConExceso = { corriente: string; pasan: number; evaluados: number; peor: ConCarga; /** Parte de la carga de esa muestra que está por encima de la máxima, en %. */ exceso: number };

const conCarga = (puntos: PuntoPanorama[]) => puntos.filter((p): p is ConCarga => Boolean(p.carga));
const ordenar = (puntos: ConCarga[]) => porExceso(puntos.map((p) => ({ p, kg: p.carga.kg, admite: p.carga.admite }))).map((x) => x.p);
const pasa = ({ carga: { kg, admite } }: ConCarga) => admite !== null && kg > admite;
const donde = (p: ConCarga) => [p.carga.corriente, p.municipio].filter(Boolean).join(", ");

const parteExceso = ({ kg, admite }: ConCarga["carga"]) => Math.round((1 - admite! / kg) * 100);

/** Las corrientes con puntos que llevan más de lo que admiten. Primero, la del punto con mayor exceso. */
export function corrientesConExceso(puntos: PuntoPanorama[]): CorrienteConExceso[] {
  const evaluados = ordenar(conCarga(puntos).filter((p) => p.carga.admite !== null));
  return [...new Set(evaluados.map((p) => p.carga.corriente))].flatMap((corriente) => {
    const suyos = evaluados.filter((p) => p.carga.corriente === corriente);
    const pasan = suyos.filter(pasa);
    return pasan.length ? [{ corriente, pasan: pasan.length, evaluados: suyos.length, peor: pasan[0], exceso: parteExceso(pasan[0].carga) }] : [];
  });
}

function accionesDe(p: ConCarga, permisos: Permisos | null, km: number): string[] {
  const { concentracion, objetivo } = p.carga;
  const n = permisos && cercanos(p, permisos.permisos, km).filter((x) => x.clase === "vertimiento").length;
  return [
    `Programar una visita de control aguas arriba de ${p.codigo} (${donde(p)}).`,
    n === null
      ? "Revisar los permisos de vertimiento registrados aguas arriba de ese punto."
      : n
        ? `Revisar ${n === 1 ? "el vertimiento" : `los ${n} vertimientos`} con resolución a ${km} km o menos: si ${n === 1 ? "cumple" : "cumplen"} lo autorizado y si ${n === 1 ? "descarga" : "descargan"} aguas arriba.`
        : `Determinar en la visita el origen de la carga: no hay permisos de vertimiento registrados a ${km} km o menos.`,
    `Repetir la muestra con caudal después de la visita. El objetivo de calidad es una DBO5 de ${numero(objetivo!)} mg/L o menos; la última muestra registró ${numero(concentracion)} mg/L.`,
  ];
}

/** Un punto elegido o, sin él, todos los del lugar. Null si ninguno tiene carga. */
export function resumirDecision(puntos: PuntoPanorama[], permisos: Permisos | null, km: number, foco?: string): Resumen | null {
  const suyos = ordenar(conCarga(puntos));
  const p = suyos.find((x) => x.codigo === foco);
  if (p) {
    const { kg, admite, objetivo, concentracion, menorQue } = p.carga;
    const medida = `Última muestra: ${menorQue ? "menos de " : ""}${numero(concentracion)} mg/L.`;
    const enPunto = `En ${p.codigo} (${donde(p)}), muestra del ${fechaTexto(p.carga.fecha)}:`;
    if (admite === null)
      return {
        lectura: objetivo === null
          ? partes(`${enPunto} carga de DBO5 de ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día.`, "Por lo anterior, no es posible evaluar el cumplimiento, porque los actos administrativos de la CDMB registrados en el SIC no fijan un objetivo de calidad de DBO5 para esta corriente.", "En consecuencia, se recomienda evaluar si la corriente requiere ese objetivo y mantener la medición con caudal.")
          : partes(`${enPunto} el laboratorio reporta menos de ${numero(concentracion)} mg/L y el objetivo es de ${numero(objetivo)} mg/L.`, "Por lo anterior, no es posible evaluar el cumplimiento, porque el método del laboratorio no mide valores tan bajos como el objetivo.", "En consecuencia, se requiere un método con un límite de cuantificación menor."),
        sobra: null,
        datos: [
          { rotulo: "Estado", cifra: `${menorQue ? "< " : ""}${kilos(kg)} kg/día`, texto: objetivo === null ? "No se calcula la carga máxima: la corriente no tiene un objetivo de calidad de DBO5 fijado." : "El límite del método no permite evaluar el cumplimiento." },
          objetivo === null ? { rotulo: "Meta", cifra: "Sin definir", texto: `Los actos administrativos de la CDMB registrados en el SIC no fijan un objetivo de calidad de DBO5 para esta corriente. ${medida}` } : { rotulo: "Meta", cifra: `${numero(objetivo)} mg/L o menos`, texto: medida },
        ],
        acciones: objetivo === null
          ? ["Evaluar si esta corriente requiere un objetivo de calidad para DBO5.", "Mantener la toma de muestras con caudal, para disponer de datos de comparación."]
          : [`Solicitar al laboratorio un método con límite de cuantificación inferior a ${numero(objetivo)} mg/L, para evaluar el cumplimiento del punto.`],
      };
    const sobra = pasa(p);
    return {
      lectura: sobra
        ? partes(`${enPunto} ${balance(p.carga).toLowerCase()}, el ${Math.round((1 - admite / kg) * 100)} % de la carga medida.`, "Por lo anterior, el punto no cumple su objetivo de calidad de DBO5.", "En consecuencia, se recomienda programar una visita de control aguas arriba del punto.")
        : partes(`${enPunto} carga de DBO5 de ${menorQue ? "menos de " : ""}${kilos(kg)} kg/día, frente a una máxima de ${kilos(admite)} kg/día.`, "Por lo anterior, el punto cumple su carga máxima.", "En consecuencia, no se requiere visita prioritaria por materia orgánica; se recomienda mantener el muestreo."),
      sobra,
      datos: [
        { rotulo: "Estado", cifra: balance(p.carga), texto: sobra ? `El exceso equivale al ${Math.round((1 - admite / kg) * 100)} % de la carga medida en la última muestra.` : "No supera su carga máxima; por esta razón, no requiere visita prioritaria por DBO5." },
        { rotulo: "Meta", cifra: `${numero(objetivo!)} mg/L o menos`, texto: medida },
      ],
      acciones: sobra ? accionesDe(p, permisos, km) : ["Mantener la toma de muestras con caudal para detectar si el margen se reduce.", "Revisar en «Zonas por visitar» si el punto incumple otros parámetros."],
    };
  }
  if (!suyos.length) return null;
  const evaluados = suyos.filter((x) => x.carga.admite !== null);
  if (!evaluados.length)
    return {
      lectura: partes(`${plural(suyos.length, "punto tiene", "puntos tienen")} carga de DBO5 medida.`, "Por lo anterior, no es posible evaluar el cumplimiento, porque estas corrientes no tienen un objetivo de calidad de DBO5 fijado.", "En consecuencia, se recomienda evaluar si requieren ese objetivo y mantener la medición con caudal."),
      sobra: null,
      datos: [{ rotulo: "Estado", cifra: plural(suyos.length, "punto con carga", "puntos con carga"), texto: "Sin objetivo de calidad de DBO5 fijado para estas corrientes: no se calcula la carga máxima." }],
      acciones: ["Evaluar si estas corrientes requieren un objetivo de calidad para DBO5.", "Mantener la toma de muestras con caudal, para disponer de datos de comparación."],
    };
  const pasan = evaluados.filter(pasa);
  const estado = { rotulo: "Estado", cifra: `${pasan.length} de ${plural(evaluados.length, "punto", "puntos")}`, texto: pasan.length === 1 ? "Supera su carga máxima de DBO5." : pasan.length ? "Superan su carga máxima de DBO5." : "Ninguno supera su carga máxima de DBO5." };
  if (!pasan.length)
    return { lectura: partes(`De ${plural(evaluados.length, "punto evaluado", "puntos evaluados")}, ninguno supera su carga máxima de DBO5.`, "Por lo anterior, el agua cumple el objetivo de calidad en materia orgánica, con el caudal del día de la muestra.", "En consecuencia, no se requiere reducir la carga; se recomienda repetir la medición en época seca, cuando el caudal es menor."), sobra: false, datos: [estado], acciones: ["Mantener la toma de muestras con caudal para detectar si el margen se reduce.", "Consultar «Zonas por visitar»: un punto puede cumplir en DBO5 y no cumplir en otro parámetro."] };
  const peor = pasan[0];
  return {
    lectura: partes(`De ${plural(evaluados.length, "punto evaluado", "puntos evaluados")}, ${pasan.length} ${pasan.length === 1 ? "supera" : "superan"} su carga máxima de DBO5. El mayor exceso está en ${peor.codigo} (${donde(peor)}): ${balance(peor.carga).toLowerCase()}, muestra del ${fechaTexto(peor.carga.fecha)}.`, `Por lo anterior, en ${pasan.length === 1 ? "ese punto" : "esos puntos"} la corriente transporta más materia orgánica de la que admite su objetivo de calidad.`, `En consecuencia, se recomienda iniciar las visitas de control por ${peor.codigo}.`),
    sobra: true,
    datos: [estado, { rotulo: "Prioridad", cifra: `${peor.codigo}, ${peor.carga.corriente}`, texto: `${balance(peor.carga)}. El exceso equivale al ${parteExceso(peor.carga)} % de la carga medida en esa muestra.` }],
    acciones: accionesDe(peor, permisos, km),
  };
}
