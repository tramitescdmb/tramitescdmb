/** Análisis de los sismos: a qué profundidad empiezan, de qué tamaño son, cómo cambia cada año y dónde se mueve más el suelo. */
import { diaColombia, distinguible, NIVELES, nivelDe, type EnvioSismos, type EstacionVista, type SismoVista } from "@/lib/red-monitoreo-sismos";

export type Parte = { nombre: string; total: number; color?: string };

/** Desde esta profundidad, en km, se cuentan como muy profundos. */
export const PROFUNDO = 120;

const repartir = (cortes: [string, number][], valores: number[]): Parte[] => cortes.map(([nombre, hasta], i) => ({ nombre, total: valores.filter((v) => v < hasta && v >= (cortes[i - 1]?.[1] ?? -Infinity)).length }));

export const porProfundidad = (sismos: Pick<SismoVista, "profundidad">[]) =>
  repartir([["Menos de 30 km", 30], ["De 30 a 69 km", 70], ["De 70 a 119 km", PROFUNDO], [`${PROFUNDO} km o más`, Infinity]], sismos.map((s) => s.profundidad));

/** El catálogo del USGS casi no trae sismos menores de 4,0 en esta zona: ese grupo sale solo si hay alguno, para no leer que no ocurren. */
export const porMagnitud = (sismos: Pick<SismoVista, "magnitud">[]) =>
  repartir([["Menor de 4,0", 4], ["De 4,0 a 4,9", 5], ["De 5,0 a 5,9", 6], ["6,0 o más", Infinity]], sismos.map((s) => s.magnitud)).filter((p, i) => i > 0 || p.total > 0);

/** Por lo que más se movió el suelo en la jurisdicción; los niveles sin ningún sismo también salen. */
export function porNivel(sismos: Pick<SismoVista, "maxima">[]): Parte[] {
  const nombres = sismos.flatMap((s) => (s.maxima ? [nivelDe(s.maxima.pga).nombre] : []));
  const sin = sismos.length - nombres.length;
  return [
    ...(sin ? [{ nombre: "Sin movimiento distinguible", color: "#d6d3d1", total: sin }] : []),
    ...NIVELES.map((n) => ({ nombre: n.nombre, color: n.color, total: nombres.filter((x) => x === n.nombre).length })),
  ];
}

/** El municipio donde empezaron, de más a menos; al final, los de fuera. */
export function porEpicentro(sismos: Pick<SismoVista, "epicentro">[]): Parte[] {
  const cuenta = new Map<string, number>();
  for (const s of sismos) if (s.epicentro) cuenta.set(s.epicentro, (cuenta.get(s.epicentro) ?? 0) + 1);
  const fuera = sismos.filter((s) => !s.epicentro).length;
  return [
    ...[...cuenta].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([nombre, total]) => ({ nombre, total })),
    ...(fuera ? [{ nombre: "Fuera de la jurisdicción", total: fuera }] : []),
  ];
}

export type Anio = { anio: string; total: number; meses: number[]; magnitud: number; pga: number | null };

export function porAnio(sismos: Pick<SismoVista, "fecha" | "magnitud" | "maxima">[]): Anio[] {
  const anios = new Map<string, Anio>();
  for (const s of sismos) {
    const [anio, mes] = diaColombia(s.fecha).split("-") as [string, string];
    const a = anios.get(anio) ?? { anio, total: 0, meses: Array<number>(12).fill(0), magnitud: 0, pga: null };
    a.total++;
    a.meses[Number(mes) - 1]!++;
    a.magnitud = Math.max(a.magnitud, s.magnitud);
    if (s.maxima) a.pga = Math.max(a.pga ?? 0, s.maxima.pga);
    anios.set(anio, a);
  }
  return [...anios.values()].sort((a, b) => b.anio.localeCompare(a.anio));
}

/** Estaciones que enviaron registros en cada año: con menos estaciones se distinguen menos sismos. */
export function estacionesPorAnio(sismos: Pick<SismoVista, "fecha" | "lecturas">[], codigos: Set<string>): Map<string, number> {
  const anios = new Map<string, Set<string>>();
  for (const s of sismos) {
    const anio = diaColombia(s.fecha).slice(0, 4);
    const suyas = anios.get(anio) ?? new Set<string>();
    for (const l of s.lecturas) if (codigos.has(l.estacion)) suyas.add(l.estacion);
    anios.set(anio, suyas);
  }
  return new Map([...anios].map(([a, x]) => [a, x.size]));
}

/** Para comparar estaciones entre sí: el sismo debe distinguirse en estas estaciones o más. */
export const ESTACIONES_PARA_COMPARAR = 3;
/** Y cada estación debe tener al menos estos sismos comparables. */
export const SISMOS_PARA_COMPARAR = 5;
/** Solo sismos profundos: la distancia a cada estación de la jurisdicción es parecida. */
export const PROFUNDIDAD_PARA_COMPARAR = 70;

const mediana = (v: number[]) => {
  const o = [...v].sort((a, b) => a - b);
  const m = o.length >> 1;
  return o.length % 2 ? o[m]! : (o[m - 1]! + o[m]!) / 2;
};

export type Comparada = { estacion: EstacionVista; veces: number; sismos: number };

/**
 * Con el mismo sismo, cuántas veces se mueve el suelo en cada estación frente a la estación del medio.
 * Se toma el valor central de todos los sismos comparables. De más a menos.
 */
export function compararEstaciones(envio: Pick<EnvioSismos, "sismos">, estaciones: EstacionVista[]): Comparada[] {
  const porCodigo = new Map(estaciones.map((e) => [e.codigo, e]));
  const veces = new Map<string, number[]>();
  for (const s of envio.sismos) {
    if (s.profundidad < PROFUNDIDAD_PARA_COMPARAR) continue;
    const vistas = s.lecturas.filter((l) => porCodigo.has(l.estacion) && distinguible(l));
    if (vistas.length < ESTACIONES_PARA_COMPARAR) continue;
    const centro = mediana(vistas.map((l) => l.pga));
    if (centro <= 0) continue;
    for (const l of vistas) veces.set(l.estacion, [...(veces.get(l.estacion) ?? []), l.pga / centro]);
  }
  return [...veces]
    .filter(([, v]) => v.length >= SISMOS_PARA_COMPARAR)
    .map(([codigo, v]) => ({ estacion: porCodigo.get(codigo)!, veces: mediana(v), sismos: v.length }))
    .sort((a, b) => b.veces - a.veces);
}

// ---------- filtros ----------

/** Cada parámetro del sismo y las opciones con que se puede acotar. La primera no acota. */
export const FILTROS_SISMOS = {
  magnitud: { rotulo: "Magnitud", opciones: [["", "Todas"], ["menor5", "Menor de 5,0"], ["5", "5,0 o más"]] },
  profundidad: { rotulo: "Profundidad", opciones: [["", "Todas"], ["menos70", "Menos de 70 km"], ["70", "70 km o más"]] },
  movimiento: { rotulo: "Movimiento del suelo", opciones: [["", "Todos"], ["debil", "Débil o más"], ["leve", "Leve o más"]] },
  zona: { rotulo: "Epicentro", opciones: [["", "Todos"], ["dentro", "Dentro de la jurisdicción"]] },
} as const;
export type ClaveFiltro = keyof typeof FILTROS_SISMOS;
export type FiltrosSismos = Record<ClaveFiltro, string | null>;

/** Lo que no sea una opción conocida no acota. */
export const leerFiltrosSismos = (q: Partial<Record<ClaveFiltro, unknown>>): FiltrosSismos =>
  Object.fromEntries(Object.entries(FILTROS_SISMOS).map(([k, f]) => [k, f.opciones.find(([v]) => v && v === q[k as ClaveFiltro])?.[0] ?? null])) as FiltrosSismos;

export function filtrarSismos<T extends Pick<SismoVista, "magnitud" | "profundidad" | "maxima" | "epicentro">>(sismos: T[], f: FiltrosSismos): T[] {
  const desde = f.movimiento ? NIVELES.findIndex((n) => n.nombre === (f.movimiento === "debil" ? "Débil" : "Leve")) : 0;
  return sismos.filter(
    (s) =>
      (!f.magnitud || (f.magnitud === "5" ? s.magnitud >= 5 : s.magnitud < 5)) &&
      (!f.profundidad || (f.profundidad === "70" ? s.profundidad >= 70 : s.profundidad < 70)) &&
      (!desde || (s.maxima !== null && NIVELES.indexOf(nivelDe(s.maxima.pga)) >= desde)) &&
      (!f.zona || s.epicentro !== null),
  );
}

export type PorEstacion = { estacion: EstacionVista; sismos: number; pga: number | null; veces: number | null };

/** Qué midió cada estación: cuántos sismos distinguió, lo que más se movió y la comparación con el mismo sismo. */
export function porEstacion(sismos: Pick<SismoVista, "lecturas">[], estaciones: EstacionVista[], comparadas: Comparada[]): PorEstacion[] {
  return estaciones
    .map((estacion) => {
      const suyas = sismos.flatMap((s) => s.lecturas.filter((l) => l.estacion === estacion.codigo && distinguible(l)));
      return { estacion, sismos: suyas.length, pga: suyas.length ? Math.max(...suyas.map((l) => l.pga)) : null, veces: comparadas.find((c) => c.estacion.codigo === estacion.codigo)?.veces ?? null };
    })
    .sort((a, b) => (b.veces ?? -1) - (a.veces ?? -1) || b.sismos - a.sismos || a.estacion.nombre.localeCompare(b.estacion.nombre, "es"));
}
