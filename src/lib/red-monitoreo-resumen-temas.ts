import { avanceCorrientes, textoCambio, type PuntoAvance } from "@/lib/red-monitoreo-avance";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { textoRelacion, type FilaCaudal } from "@/lib/red-monitoreo-caudal";
import { corrientesConExceso } from "@/lib/red-monitoreo-decision";
import { plural } from "@/lib/red-monitoreo-formato";
import type { FilaMunicipio, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { lugarDeZona, motivo, type Zona } from "@/lib/red-monitoreo-zonas";

/** Los temas por fuera de la norma o de lo habitual: cuánto es, dónde es más crítico y qué seguimiento corresponde. */
export type Tema = { vista: ClaveVista; tema: string; cifra: string; situacion: string; critico: string; accion: string; nivel: "alto" | "medio" };

/** Lluvia por debajo de esta parte de lo normal. Es el corte de color de la lluvia. */
const SECO = 0.8;

type Datos = { /** El municipio elegido o la jurisdicción. */ lugar: FilaMunicipio; municipios: FilaMunicipio[]; zonas: Zona[]; puntos: PuntoPanorama[]; avance: PuntoAvance[]; base: string | null; caudal: FilaCaudal[] };

export function temasDe({ lugar, municipios, zonas, puntos, avance, base, caudal }: Datos): Tema[] {
  const altas = zonas.filter((z) => z.nivel === "alta");
  const [zona] = altas;
  const corrientes = corrientesConExceso(puntos);
  const [peor] = corrientes;
  const evaluados = puntos.filter((p) => p.carga && p.carga.admite !== null).length;
  const conExceso = corrientes.reduce((n, c) => n + c.pasan, 0);
  const desmejoran = base ? avanceCorrientes(avance, base).filter((c) => c.sentido === "desmejora") : [];
  const comparados = caudal.filter((f) => f.nivel !== "poco");
  const bajos = caudal.filter((f) => f.nivel === "bajo");
  const seco = municipios.filter((f) => f.lluvia).sort((a, b) => a.lluvia!.mm / a.lluvia!.normal - b.lluvia!.mm / b.lluvia!.normal)[0];
  const parteLluvia = lugar.lluvia && lugar.lluvia.mm / lugar.lluvia.normal;
  const quemado = municipios.filter((f) => f.incendios).sort((a, b) => b.incendios! - a.incendios!)[0];
  const falta = (f: FilaMunicipio) => `${Math.round((1 - f.lluvia!.mm / f.lluvia!.normal) * 100)} %`;
  const propio = Boolean(lugar.municipio);
  return [
    ...(lugar.aire && lugar.aire.ica > 100 ? [{ vista: "relieve" as const, tema: "Calidad del aire", cifra: `ICA ${lugar.aire.ica}`, situacion: `Categoría ${lugar.aire.categoria.nombre.toLowerCase()}`, critico: "La estación con el ICA más alto", accion: "Verificar el dato y evaluar la declaratoria de un nivel", nivel: "alto" as const }] : []),
    ...(zona ? [{ vista: "zonas" as const, tema: "Zonas por visitar", cifra: String(altas.length), situacion: `${altas.length === 1 ? "zona" : "zonas"} de prioridad alta, de ${zonas.length}`, critico: `Zona ${zona.n}, ${lugarDeZona(zona).corriente} (${lugarDeZona(zona).municipio}). ${motivo(zona.puntos[0])}`, accion: "Programar la visita de control y seguimiento", nivel: "alto" as const }] : []),
    ...(peor ? [{ vista: "carga" as const, tema: "Carga contaminante", cifra: `${conExceso} de ${evaluados}`, situacion: `${evaluados === 1 ? "punto supera" : "puntos superan"} su carga máxima`, critico: `${peor.corriente}, punto ${peor.peor.codigo}. Exceso de ${kilos(peor.peor.carga.kg - peor.peor.carga.admite!)} kg/día de DBO5`, accion: "Revisar los vertimientos con resolución aguas arriba del punto", nivel: "alto" as const }] : []),
    ...(desmejoran.length ? [{ vista: "avance" as const, tema: "Avance entre años", cifra: String(desmejoran.length), situacion: `${desmejoran.length === 1 ? "corriente desmejoró" : "corrientes desmejoraron"} frente a ${base}`, critico: `${desmejoran[0].corriente}. El cumplimiento pasó de ${textoCambio(desmejoran[0])}`, accion: "Establecer qué parámetro bajó y orientar el control a su causa", nivel: "medio" as const }] : []),
    ...(bajos.length ? [{ vista: "caudal" as const, tema: "Caudal", cifra: `${bajos.length} de ${comparados.length}`, situacion: `${comparados.length === 1 ? "punto" : "puntos"} con menos de la mitad del caudal habitual`, critico: `${bajos[0].punto.corriente}, punto ${bajos[0].punto.codigo}. ${textoRelacion(bajos[0].relacion!)} de lo habitual${bajos[0].concesiones ? `, con ${plural(bajos[0].concesiones, "concesión de aguas cerca", "concesiones de aguas cerca")}` : ""}`, accion: "Medir de nuevo el caudal y verificar las captaciones cercanas", nivel: "medio" as const }] : []),
    ...(parteLluvia !== null && parteLluvia < SECO ? [{ vista: "lluvia" as const, tema: "Lluvia", cifra: `${falta(lugar)}`, situacion: "por debajo de lo normal de la época", critico: propio ? `${Math.round(lugar.lluvia!.mm)} mm, de ${Math.round(lugar.lluvia!.normal)} mm normales` : `${seco.municipio}, ${falta(seco)} por debajo`, accion: "Reforzar el seguimiento del caudal y la prevención de incendios", nivel: "medio" as const }] : []),
    ...(lugar.incendios ? [{ vista: "incendios" as const, tema: "Incendios", cifra: lugar.incendios.toLocaleString("es-CO"), situacion: `${lugar.incendios === 1 ? "punto detectado" : "puntos detectados"} por el satélite`, critico: propio ? "La ubicación de cada punto está en «Incendios y calidad del aire»" : `${quemado.municipio}, con ${quemado.incendios!.toLocaleString("es-CO")}`, accion: "Verificar en campo las áreas afectadas", nivel: "medio" as const }] : []),
  ];
}
