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
  if (!r.exceden.length) return [`Ningún punto de ${lugar} supera la carga que admite: no hace falta reducir la DBO5.`];
  const peor = r.exceden.at(-1)!;
  return [
    reduccion === 0
      ? `Sin reducción cumplen ${r.cumplian} de ${plural(r.total, "punto evaluado", "puntos evaluados")} y ${r.exceden.length === 1 ? "1 excede" : `${r.exceden.length} exceden`} la carga que ${r.exceden.length === 1 ? "admite" : "admiten"}.`
      : `Con una reducción de ${reduccion} % en cada punto cumplirían ${r.cumplen} de ${r.total}; hoy cumplen ${r.cumplian}.`,
    ...(r.pasan.length ? [`${r.pasan.length === 1 ? "Entraría" : "Entrarían"} en su objetivo ${plural(r.pasan.length, "punto", "puntos")} de ${lista(corrientes(r.pasan))}.`] : []),
    ...(r.faltan.length ? [`${r.faltan.length === 1 ? "Seguiría" : "Seguirían"} por fuera ${plural(r.faltan.length, "punto", "puntos")} de ${lista(corrientes(r.faltan))}. ${r.exceden.length > 1 ? "El que más necesita" : "Ese punto"}${r.exceden.length > 1 ? ` es ${peor.codigo} (${peor.corriente}): ${peor.necesita} %` : ` necesita ${peor.necesita} %`}, de ${kilos(peor.kg)} a ${kilos(peor.admite)} kg/día.`] : ["Todos los puntos evaluados quedarían dentro de su objetivo."]),
    ...(r.exceden.length > 3 ? [`Con ${reduccionPara(r.exceden, 0.5)} % de reducción cumpliría la mitad de los que hoy exceden.`] : []),
    "Es un cálculo sobre la última muestra de cada punto, con su caudal. No modela el recorrido del agua ni qué obra logra la reducción.",
  ];
}
