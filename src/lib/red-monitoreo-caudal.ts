import { partes, type Partes } from "@/lib/red-monitoreo-partes";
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

const SIN_OTORGADO = "El SIC no dispone del caudal otorgado en cada concesión; por esta razón, el conteo orienta la revisión y no representa el agua captada.";

const EPOCA = (p: PuntoCaudal) => (p.mismaEpoca ? ", de la misma época del año" : ", realizados en distintas épocas del año");

export function interpretarCaudal(lugar: string, filas: FilaCaudal[], km: number): Partes {
  if (!filas.length) return partes(`Sin aforos de caudal en ${lugar} para el periodo.`, "Por lo anterior, no es posible establecer si hay menos agua de la habitual.", "En consecuencia, se recomienda medir el caudal en cada muestreo.");
  const de = (n: Nivel) => filas.filter((f) => f.nivel === n);
  const [bajos, comparados] = [de("bajo"), filas.filter((f) => f.nivel !== "poco")];
  const conConcesion = bajos.filter((f) => f.concesiones);
  const primero = conConcesion[0] ?? bajos[0];
  const conPermiso = filas[0].concesiones !== null;
  return partes(
    [
      `En ${lugar} hay ${plural(filas.length, "punto con aforo", "puntos con aforo")}.`,
      comparados.length ? `${comparados.length === 1 ? "Del único" : `De los ${comparados.length}`} con caudal habitual establecido, ${bajos.length === 0 ? "ninguno presenta" : bajos.length === 1 ? "1 presenta" : `${bajos.length} presentan`} un caudal inferior a la mitad del habitual.` : `Ninguno tiene los ${AFOROS} aforos anteriores que se requieren para establecer su caudal habitual.`,
      primero ? `El prioritario es ${primero.punto.codigo} (${primero.punto.corriente}), con ${litros(primero.punto.caudal)} en el aforo del ${fechaTexto(primero.punto.fecha)}: el ${textoRelacion(primero.relacion!)} del valor central de sus ${primero.punto.anteriores} aforos anteriores${EPOCA(primero.punto)}.` : "",
    ].filter(Boolean).join(" "),
    bajos.length
      ? `Por lo anterior, en ${bajos.length === 1 ? "ese punto" : "esos puntos"} hay menos agua de la habitual.${conPermiso ? (conConcesion.length ? ` Hay concesiones de aguas a ${km} km o menos en ${conConcesion.length} de ${bajos.length}.` : ` No hay concesiones de aguas registradas a ${km} km o menos.`) : ""}`
      : comparados.length
        ? "Por lo anterior, ningún punto comparado tiene un caudal inferior a la mitad del habitual."
        : "Por lo anterior, se conoce el caudal, pero no es posible establecer si es inferior al habitual.",
    bajos.length
      ? `En consecuencia, se recomienda repetir el aforo y, si se confirma la reducción, verificar las captaciones cercanas.${conPermiso ? ` ${SIN_OTORGADO}` : ""}`
      : "En consecuencia, se recomienda continuar los aforos, porque cada uno corresponde a un momento puntual y cambia con la lluvia y la época del año.",
  );
}

export function interpretarPuntoCaudal({ punto: p, relacion: r, nivel, concesiones }: FilaCaudal, km: number): Partes {
  return partes(
    `Caudal de ${p.codigo} (${p.corriente}): ${litros(p.caudal)}, aforo del ${fechaTexto(p.fecha)}. ${r === null ? `El punto tiene ${plural(p.anteriores, "aforo anterior", "aforos anteriores")}; se requieren ${AFOROS} para establecer su caudal habitual.` : `Equivale al ${textoRelacion(r)} del caudal habitual, de ${litros(p.habitual!)}, que es el valor central (mediana) de sus ${p.anteriores} aforos anteriores${EPOCA(p)}.`}${concesiones === null ? "" : concesiones ? ` Concesiones de aguas con resolución a ${km} km o menos: ${concesiones}.` : ` Sin concesiones de aguas registradas a ${km} km o menos.`}`,
    {
      poco: "Por lo anterior, no es posible establecer si el caudal es inferior al habitual.",
      bajo: "Por lo anterior, en este punto hay menos de la mitad del agua habitual.",
      habitual: "Por lo anterior, el caudal está dentro de lo habitual para este punto.",
      alto: "Por lo anterior, hay más agua de la habitual en este punto.",
    }[nivel],
    nivel === "bajo"
      ? concesiones
        ? `En consecuencia, se recomienda repetir el aforo y, si se confirma, verificar el caudal que capta cada concesión y si la captación está aguas arriba. ${SIN_OTORGADO}`
        : "En consecuencia, se recomienda repetir el aforo y, si se confirma, revisar en campo las captaciones aguas arriba."
      : nivel === "poco"
        ? "En consecuencia, se recomienda continuar los aforos en este punto."
        : "En consecuencia, se recomienda mantener el seguimiento.",
  );
}
