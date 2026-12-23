// Carga del GeoJSON de límites municipales desde disco — SOLO para código de servidor (usa `fs`).
// Los componentes cliente usan `cargarJurisdiccionCdmb()` de jurisdiccion-cdmb.ts (fetch del archivo
// público) en vez de este módulo, para no arrastrar `fs` al bundle del navegador.
import { readFileSync } from "node:fs";
import path from "node:path";
import { distanciaAJurisdiccion, puntoDentroDeFeatures, puntoEnGeometria, type ColeccionPoligonos } from "@/lib/jurisdiccion-cdmb";

type Municipios = { features: (ColeccionPoligonos["features"][number] & { properties: { nombre: string } })[] };
let cache: Municipios | null = null;

function cargarJurisdiccionCdmbServidor(): Municipios {
  cache ??= JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", "municipios_cdmb.geojson"), "utf8"));
  return cache!;
}

export function puntoEnJurisdiccionCdmb(lat: number, lon: number): boolean {
  return puntoDentroDeFeatures(lat, lon, cargarJurisdiccionCdmbServidor());
}

/** Municipio de la jurisdicción donde cae el punto, sin tolerancia; null si está por fuera. */
export const municipioEnJurisdiccion = (lat: number, lon: number): string | null => cargarJurisdiccionCdmbServidor().features.find((f) => puntoEnGeometria(lat, lon, f.geometry))?.properties.nombre ?? null;

/** Kilómetros desde el límite de la jurisdicción; 0 adentro. */
export const kilometrosAJurisdiccion = (lat: number, lon: number) => distanciaAJurisdiccion(lat, lon, cargarJurisdiccionCdmbServidor());

/** Línea a `km` del límite de la jurisdicción, en [latitud, longitud], para dibujarla en un mapa. */
export function contornoJurisdiccion(km: number): [number, number][] {
  const vertices = cargarJurisdiccionCdmbServidor().features.flatMap((f) => (f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat()).flat());
  const medio = (k: 0 | 1) => (Math.min(...vertices.map((v) => v[k])) + Math.max(...vertices.map((v) => v[k]))) / 2;
  const [lon, lat] = [medio(0), medio(1)];
  return Array.from({ length: 73 }, (_, i) => {
    const angulo = (i * 5 * Math.PI) / 180;
    const a = (g: number): [number, number] => [lat + g * Math.sin(angulo), lon + g * Math.cos(angulo)];
    let [cerca, lejos] = [0, km / 111.32 + 2];
    for (let k = 0; k < 14; k++) {
      const g = (cerca + lejos) / 2;
      if (kilometrosAJurisdiccion(...a(g)) < km) cerca = g;
      else lejos = g;
    }
    return a(cerca);
  });
}
