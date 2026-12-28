import { readFileSync } from "node:fs";
import path from "node:path";
import { municipioEnJurisdiccion, veredaEnJurisdiccion } from "@/lib/jurisdiccion-cdmb-servidor";
import { distanciaM, puntoEnPoligono } from "@/lib/negocios-verdes-medir";
import type { Limite } from "@/lib/red-monitoreo-visor";

/** Municipios y ríos de la jurisdicción, y en cuál municipio queda cada estación. Solo del servidor: lee los trazos del disco. */
export type Par = [number, number];
type Geo = { features: { properties: { nombre?: string }; geometry: { type: string; coordinates: unknown } }[] };
const leer = (archivo: string): Geo => JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", archivo), "utf8"));
const latLon = (linea: unknown) => (linea as Par[]).map(([lon, lat]): Par => [lat, lon]);
export const normal = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

let base: { limites: Limite[]; rios: Map<string, Par[][]> } | null = null;

export function geografia() {
  if (base) return base;
  const limites = leer("municipios_cdmb.geojson").features.map((f) => ({
    nombre: f.properties.nombre!,
    anillos: f.geometry.type === "MultiPolygon" ? (f.geometry.coordinates as unknown[][]).map((p) => latLon(p[0])) : [latLon((f.geometry.coordinates as unknown[])[0])],
  }));
  const rios = new Map<string, Par[][]>();
  for (const f of leer("hidrografia_cdmb.geojson").features) {
    if (f.geometry.type !== "LineString" || !f.properties.nombre) continue;
    const clave = normal(f.properties.nombre);
    rios.set(clave, [...(rios.get(clave) ?? []), latLon(f.geometry.coordinates)]);
  }
  return (base = { limites, rios });
}

/** Un punto sobre un río que sirve de límite puede quedar unos metros por fuera del polígono. */
const TOLERANCIA = 2000;

/** Municipio de la jurisdicción donde está el punto; null si queda por fuera de los 13. */
export function municipioDe(lat: number, lon: number): string | null {
  const { limites } = geografia();
  const dentro = limites.find((l) => l.anillos.some((a) => puntoEnPoligono([lat, lon], a)));
  if (dentro) return dentro.nombre;
  const cercano = limites.map((l) => ({ nombre: l.nombre, d: Math.min(...l.anillos.flat().map((v) => distanciaM(v, [lat, lon]))) })).sort((a, b) => a.d - b.d)[0];
  return cercano.d <= TOLERANCIA ? cercano.nombre : null;
}

/** Municipio de la estación por sus coordenadas; vacío sin coordenadas o por fuera de la jurisdicción. */
export const municipioEstacion = (e: { latitud: number | null; longitud: number | null }) => (e.latitud === null || e.longitud === null ? null : municipioDe(e.latitud, e.longitud));

const veredas = new Map<string, string | null>();
/** Vereda donde cae un punto. Las coordenadas de los trámites casi no cambian: cada una se busca una sola vez. */
export function veredaDe(lat: number, lon: number): string | null {
  const clave = `${lat},${lon}`;
  let v = veredas.get(clave);
  if (v === undefined) {
    const municipio = municipioEnJurisdiccion(lat, lon);
    v = municipio && veredaEnJurisdiccion(lat, lon, municipio);
    veredas.set(clave, v);
  }
  return v;
}
