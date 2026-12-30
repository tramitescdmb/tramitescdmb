import { cercanos, type Permisos } from "@/lib/red-monitoreo-cruce";
import { mediana, numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";

/** Caudal aforado al tomar cada muestra, frente al habitual del mismo punto, y las concesiones de aguas que quedan cerca. */
export type PuntoCaudal = { id: string; codigo: string; nombre: string; municipio: string | null; lat: number; lon: number; corriente: string; /** El aforo más reciente, en L/s. */ caudal: number; fecha: string; /** Mediana de los aforos anteriores. Null si son menos de los que hacen falta. */ habitual: number | null; anteriores: number; /** Las mediciones comparadas son del mismo trimestre del año. */ mismaEpoca?: boolean };

/** Aforos anteriores que hacen falta para hablar de lo habitual, y cortes de la comparación. Son criterios del SIC. */
export const AFOROS = 5;
export const BAJO = 50;
export const ALTO = 150;

export type Nivel = "bajo" | "habitual" | "alto" | "poco";
export const NIVELES_CAUDAL: Record<Nivel, { nombre: string; fondo: string; criterio: string }> = {
  bajo: { nombre: "Por debajo de lo habitual", fondo: "#e9825f", criterio: `Menos del ${BAJO} % del caudal habitual del punto` },
  habitual: { nombre: "Dentro de lo habitual", fondo: "#9fd3ea", criterio: `Entre el ${BAJO} y el ${ALTO} % del caudal habitual` },
  alto: { nombre: "Por encima de lo habitual", fondo: "#2f9e8f", criterio: `Más del ${ALTO} % del caudal habitual` },
  poco: { nombre: "Sin caudal habitual", fondo: "#b9b3a5", criterio: `Menos de ${AFOROS} mediciones anteriores` },
};
export const ORDEN_CAUDAL: Nivel[] = ["bajo", "habitual", "alto", "poco"];

/** El último aforo del periodo frente a la mediana de los anteriores: los del mismo trimestre del año o, si son pocos, todos. */
export function resumirAforos(aforos: { fecha: string; valor: number }[], desde?: string | null): Pick<PuntoCaudal, "caudal" | "fecha" | "habitual" | "anteriores" | "mismaEpoca"> | null {
  const validos = aforos.filter((a) => a.valor > 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const ultimo = validos.at(-1);
  if (!ultimo || (desde && ultimo.fecha < desde)) return null;
  const previos = validos.slice(0, -1);
  const trimestre = (f: string) => Math.ceil(Number(f.slice(5, 7)) / 3);
  // Un caudal de temporada seca se compara con los de esa temporada, si hay suficientes.
  const deEpoca = previos.filter((a) => trimestre(a.fecha) === trimestre(ultimo.fecha));
  const mismaEpoca = deEpoca.length >= AFOROS;
  const antes = (mismaEpoca ? deEpoca : previos).map((a) => a.valor);
  return { caudal: ultimo.valor, fecha: ultimo.fecha, habitual: antes.length >= AFOROS ? mediana(antes) : null, anteriores: antes.length, mismaEpoca };
}

/** El caudal como porcentaje del habitual. */
export const relacion = (p: PuntoCaudal) => (p.habitual ? (p.caudal / p.habitual) * 100 : null);
export function nivelCaudal(p: PuntoCaudal): Nivel {
  const r = relacion(p);
  return r === null ? "poco" : r < BAJO ? "bajo" : r > ALTO ? "alto" : "habitual";
}
/** Hacia abajo, para que un 49,7 % no se lea «50 %» y quede en otro grupo. */
export const textoRelacion = (r: number) => `${r > ALTO ? Math.ceil(r) : Math.floor(r)} %`;
export const litros = (n: number) => `${numero(n)} L/s`;

export const concesionesDe = (p: { lat: number; lon: number }, permisos: Permisos, km: number) => cercanos(p, permisos.permisos.filter((x) => x.clase === "concesion"), km);

export type FilaCaudal = { punto: PuntoCaudal; nivel: Nivel; relacion: number | null; /** Null para quien no puede consultar SINCA. */ concesiones: number | null };
/** Primero los de menor caudal frente a lo habitual; a igual grupo «bajo», el que tiene más concesiones cerca. Al final, los que no tienen con qué compararse. */
export function filasCaudal(puntos: PuntoCaudal[], permisos: Permisos | null, km: number): FilaCaudal[] {
  return puntos
    .map((punto) => ({ punto, nivel: nivelCaudal(punto), relacion: relacion(punto), concesiones: permisos && concesionesDe(punto, permisos, km).length }))
    .sort((a, b) => ORDEN_CAUDAL.indexOf(a.nivel) - ORDEN_CAUDAL.indexOf(b.nivel) || (a.nivel === "bajo" ? (b.concesiones ?? 0) - (a.concesiones ?? 0) : 0) || (a.relacion ?? 0) - (b.relacion ?? 0) || a.punto.codigo.localeCompare(b.punto.codigo));
}

export const puntosDeCaudal = (puntos: PuntoCaudal[]): PuntoPanorama[] => puntos.map((p) => {
  const { nombre, fondo } = NIVELES_CAUDAL[nivelCaudal(p)];
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, red: "MDC", lat: p.lat, lon: p.lon, municipio: p.municipio, valor: litros(p.caudal), medido: p.caudal, fecha: p.fecha, categoria: { nombre, fondo, texto: "#1c1917" }, rotulo: "Caudal" };
});

const SIN_OTORGADO = "El SIC no tiene cuánta agua se autorizó en cada concesión: el conteo dice dónde revisar, no cuánta agua se toma.";

const EPOCA = (p: PuntoCaudal) => (p.mismaEpoca ? ", de la misma época del año" : ", tomadas en distintas épocas del año");

export function interpretarCaudal(lugar: string, filas: FilaCaudal[], km: number): string[] {
  if (!filas.length) return [`Ningún punto de ${lugar} tiene caudal aforado en estas fechas.`];
  const de = (n: Nivel) => filas.filter((f) => f.nivel === n);
  const [bajos, comparados] = [de("bajo"), filas.filter((f) => f.nivel !== "poco")];
  const conConcesion = bajos.filter((f) => f.concesiones);
  const primero = conConcesion[0] ?? bajos[0];
  const conPermiso = filas[0].concesiones !== null;
  return [
    ...(comparados.length ? [] : [`Ningún punto de ${lugar} tiene ${AFOROS} mediciones anteriores: se conoce el caudal, pero no si es bajo para ese punto.`]),
    ...(primero ? [`Uno de los puntos con menos agua frente a sus mediciones anteriores es ${primero.punto.codigo} (${primero.punto.corriente}). El ${fechaTexto(primero.punto.fecha)} llevaba ${litros(primero.punto.caudal)}, el ${textoRelacion(primero.relacion!)} del valor central de sus ${primero.punto.anteriores} mediciones anteriores${EPOCA(primero.punto)}.${primero.concesiones ? ` Tiene ${plural(primero.concesiones, "concesión de aguas", "concesiones de aguas")} a ${km} km o menos.` : ""}`] : []),
    ...(conPermiso && bajos.length ? [conConcesion.length ? `${conConcesion.length === bajos.length ? "Todos los puntos con caudal bajo tienen" : `${conConcesion.length} de los ${bajos.length} puntos con caudal bajo ${conConcesion.length === 1 ? "tiene" : "tienen"}`} concesiones cerca.` : `Ninguno de los puntos con caudal bajo tiene concesiones ubicadas a ${km} km o menos.`] : []),
    "Cada medición (aforo) es de un solo momento. La lluvia de los días anteriores y la época del año cambian el caudal.",
    ...(conPermiso ? [SIN_OTORGADO] : []),
  ];
}

export function interpretarPuntoCaudal({ punto: p, relacion: r, nivel, concesiones }: FilaCaudal, km: number): string[] {
  return [
    `El ${fechaTexto(p.fecha)} pasaban ${litros(p.caudal)} por ${p.codigo} (${p.corriente}). ${r === null ? `Tiene ${plural(p.anteriores, "medición anterior", "mediciones anteriores")}; hacen falta ${AFOROS} para establecer su caudal habitual.` : `El habitual es ${litros(p.habitual!)}, el valor central (mediana) de sus ${p.anteriores} mediciones anteriores${EPOCA(p)}: pasaba el ${textoRelacion(r)}.`}`,
    ...(concesiones === null ? [] : [concesiones ? `A ${km} km o menos hay ${plural(concesiones, "concesión de aguas", "concesiones de aguas")} con resolución.${nivel === "bajo" ? " Si una nueva medición confirma el caudal, conviene verificar cuánta agua toma cada una y si la toma antes de que el río llegue a este punto." : ""}` : `No hay concesiones de aguas ubicadas a ${km} km o menos.`, SIN_OTORGADO]),
  ];
}

