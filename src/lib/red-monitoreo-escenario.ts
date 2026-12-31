import { kilos, reduccionMinima } from "@/lib/red-monitoreo-cargas-texto";
import { lista, plural } from "@/lib/red-monitoreo-formato";
import type { CargaPunto, PuntoPanorama } from "@/lib/red-monitoreo-panorama";

/** Escenario: qué puntos quedarían dentro de su objetivo si la carga de DBO5 bajara un porcentaje. Con el caudal de la última muestra. */
export type PuntoEscenario = { codigo: string; corriente: string; municipio: string | null; kg: number; menorQue: boolean; admite: number; /** Reducción que necesita, en porcentaje entero hacia arriba. 0 si ya cumple. */ necesita: number };

const conLimite = (p: PuntoPanorama): p is PuntoPanorama & { carga: CargaPunto & { admite: number } } => p.carga !== undefined && p.carga.admite !== null;

/** Los puntos con objetivo, del que menos reducción necesita al que más. */
export const puntosEscenario = (puntos: PuntoPanorama[]): PuntoEscenario[] =>
  puntos.filter(conLimite).map(({ codigo, municipio, carga: { corriente, kg, admite, menorQue } }) => ({ codigo, corriente, municipio, kg, menorQue, admite, necesita: reduccionMinima(kg, admite) })).sort((a, b) => a.necesita - b.necesita || b.kg - a.kg);

export function simular(puntos: PuntoEscenario[], reduccion: number) {
  const exceden = puntos.filter((p) => p.necesita > 0);
  return { total: puntos.length, cumplian: puntos.length - exceden.length, cumplen: puntos.filter((p) => p.necesita <= reduccion).length, exceden, pasan: exceden.filter((p) => p.necesita <= reduccion), faltan: exceden.filter((p) => p.necesita > reduccion) };
}

/** La menor reducción con la que cumple esa parte de los puntos que hoy exceden. */
export function reduccionPara(exceden: PuntoEscenario[], parte: number): number {
  return exceden.length ? exceden[Math.ceil(exceden.length * parte) - 1].necesita : 0;
}

const corrientes = (ps: PuntoEscenario[]) => [...new Set(ps.map((p) => p.corriente))];

export function interpretarEscenario(lugar: string, puntos: PuntoEscenario[], reduccion: number): string[] {
  const r = simular(puntos, reduccion);
  if (!r.exceden.length) return [`Ningún punto de ${lugar} supera su carga máxima: no se requiere reducir la DBO5.`];
  const peor = r.exceden.at(-1)!;
  return [
    reduccion === 0
      ? `Sin reducir la carga, ${r.exceden.length} de ${plural(r.total, "punto evaluado", "puntos evaluados")} ${r.exceden.length === 1 ? "supera" : "superan"} su carga máxima: los kilogramos de DBO5 que la corriente puede transportar al día sin incumplir su objetivo de calidad.`
      : `Según la última muestra, ${r.cumplian} de ${plural(r.total, "punto", "puntos")} ${r.cumplian === 1 ? "está" : "están"} dentro de su carga máxima: los kilogramos de DBO5 que la corriente puede transportar al día sin incumplir su objetivo de calidad. Si la carga bajara ${reduccion} % en cada punto, serían ${r.cumplen}.`,
    ...(r.pasan.length ? [`Con esa reducción, ${plural(r.pasan.length, "punto más quedaría", "puntos más quedarían")} dentro de su carga máxima: ${lista(r.pasan.length > 8 ? corrientes(r.pasan) : r.pasan.map((p) => `${p.codigo} (${p.corriente})`))}.`] : []),
    ...(r.faltan.length
      ? [`${r.faltan.length === 1 ? "Un punto seguiría" : `${r.faltan.length} puntos seguirían`} por encima. ${peor.codigo} (${peor.corriente}) requiere la mayor reducción: el ${peor.necesita} %, de ${kilos(peor.kg)} a ${kilos(peor.admite)} kg de DBO5 al día.`]
      : ["Con esa reducción, ningún punto superaría su carga máxima."]),
    "El cálculo usa el caudal y la DBO5 de la última muestra de cada punto. No establece las obras necesarias para lograr la reducción ni su efecto aguas abajo.",
  ];
}
