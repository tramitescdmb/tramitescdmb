import type { Feature } from "geojson";
import type { CapaContexto } from "@/lib/capas-contexto";
import { enZona, poligonosDe, proyectar, type PuntoVisor, type Zona } from "@/lib/red-monitoreo-visor";

/** Relación de los puntos de monitoreo con las capas de contexto encendidas en el visor. */

type Par = [number, number];
type Caja = [sur: number, oeste: number, norte: number, este: number];
export type Forma = { nombre: string; tipo: string | null; poligonos: Par[][][]; linea: Par[] | null; caja: Caja };
export type CapaCargada = { capa: CapaContexto; formas: Forma[] };
export type RelacionCapa = CapaCargada & {
  /** Polígonos o cauces con puntos, del que más tiene al que menos. */
  grupos: { nombre: string; tipo: string | null; puntos: PuntoVisor[] }[];
  /** Polígonos de la capa, o de la parte que cae en la zona, donde no hay puntos. */
  sinPuntos: string[];
  /** Puntos que no están en ningún polígono de la capa. */
  fuera: number;
};

/** Un punto se asocia al cauce más cercano si está a esta distancia o menos, en metros. */
export const DISTANCIA_CAUCE = 500;
const GRADOS_CAUCE = DISTANCIA_CAUCE / 100_000;

const cajaDe = (ps: Par[]): Caja => ps.reduce<Caja>(([s, o, n, e], [lat, lon]) => [Math.min(s, lat), Math.min(o, lon), Math.max(n, lat), Math.max(e, lon)], [90, 180, -90, -180]);
const enCaja = ([s, o, n, e]: Caja, [lat, lon]: Par, margen = 0) => lat >= s - margen && lat <= n + margen && lon >= o - margen && lon <= e + margen;

export function cargarCapa(capa: CapaContexto, features: Feature[]): CapaCargada {
  const formas = features.flatMap((f): Forma[] => {
    const p = f.properties as { nombre?: string; municipio?: string; tipo?: string } | null;
    const poligonos = poligonosDe(f.geometry);
    const linea = f.geometry?.type === "LineString" ? f.geometry.coordinates.map(([lon, lat]): Par => [lat, lon]) : null;
    if (!poligonos.length && !linea) return [];
    const nombre = !p?.nombre || p.nombre === "<Null>" ? "" : [p.nombre, p.municipio].filter(Boolean).join(", ");
    // Solo en las áreas protegidas el tipo dice algo que el nombre de la capa no dice.
    return [{ nombre, tipo: capa.id === "areas" ? (p?.tipo ?? null) : null, poligonos, linea, caja: cajaDe(linea ?? poligonos.flatMap((x) => x[0])) }];
  });
  return { capa, formas };
}

const dentro = (f: Forma, p: Par) => enCaja(f.caja, p) && enZona({ nombre: null, poligonos: f.poligonos }, p);

/** Polígonos que contienen el punto; en la hidrografía, el cauce o cuerpo de agua con nombre más cercano. */
export function formasDelPunto({ capa, formas }: CapaCargada, { lat, lon }: { lat: number; lon: number }): Forma[] {
  const p: Par = [lat, lon];
  if (capa.id !== "hidro") return formas.filter((f) => f.nombre && dentro(f, p));
  const cercanas = formas.flatMap((f) => {
    if (!f.nombre || !enCaja(f.caja, p, GRADOS_CAUCE)) return [];
    const distancia = dentro(f, p) ? 0 : Math.min(...(f.linea ? [f.linea] : f.poligonos.flat()).map((l) => proyectar(l, p).distancia));
    return distancia <= DISTANCIA_CAUCE ? [{ f, distancia }] : [];
  });
  return cercanas.length ? [cercanas.reduce((m, x) => (x.distancia < m.distancia ? x : m)).f] : [];
}

const PASOS = 24;
/** Si comparten superficie. Con una malla y no con los vértices: dos polígonos vecinos comparten borde sin cruzarse. */
function seCruzan(f: Forma, zona: Zona, cajaZona: Caja): boolean {
  const [s, o] = [Math.max(f.caja[0], cajaZona[0]), Math.max(f.caja[1], cajaZona[1])];
  const [n, e] = [Math.min(f.caja[2], cajaZona[2]), Math.min(f.caja[3], cajaZona[3])];
  if (s >= n || o >= e) return false;
  for (let i = 0; i < PASOS; i++)
    for (let j = 0; j < PASOS; j++) {
      const p: Par = [s + ((i + 0.5) / PASOS) * (n - s), o + ((j + 0.5) / PASOS) * (e - o)];
      if (enZona(zona, p) && dentro(f, p)) return true;
    }
  return false;
}

export function relacionar(cargada: CapaCargada, puntos: PuntoVisor[], zona: Zona | null = null): RelacionCapa {
  const grupos = new Map<string, RelacionCapa["grupos"][number]>();
  let fuera = 0;
  for (const p of puntos) {
    const formas = formasDelPunto(cargada, p);
    if (formas.length === 0) fuera++;
    for (const nombre of new Set(formas.map((f) => f.nombre))) {
      const g = grupos.get(nombre) ?? { nombre, tipo: formas.find((f) => f.nombre === nombre)!.tipo, puntos: [] };
      g.puntos.push(p);
      grupos.set(nombre, g);
    }
  }
  const cajaZona = zona && cajaDe(zona.poligonos.flatMap((x) => x[0]));
  const libres = cargada.capa.id === "hidro" ? [] : cargada.formas.filter((f) => f.nombre && !grupos.has(f.nombre) && (!zona || seCruzan(f, zona, cajaZona!)));
  return {
    ...cargada,
    grupos: [...grupos.values()].sort((a, b) => b.puntos.length - a.puntos.length || a.nombre.localeCompare(b.nombre, "es")),
    sinPuntos: [...new Set(libres.map((f) => f.nombre))].sort((a, b) => a.localeCompare(b, "es")),
    fuera,
  };
}

/** Columna de cada capa en las descargas: el nombre de su archivo sin el sufijo. */
export const columnaCapa = (capa: CapaContexto) => capa.archivo.replace(/^.*\/|_cdmb\.geojson$/g, "");
export const nombresDelPunto = (cargada: CapaCargada, p: Pick<PuntoVisor, "lat" | "lon">) => [...new Set(formasDelPunto(cargada, p).map((f) => f.nombre))].join("; ");
