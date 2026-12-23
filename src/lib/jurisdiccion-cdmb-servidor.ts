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

let veredas: { features: (ColeccionPoligonos["features"][number] & { properties: { nombre: string; municipio: string } })[] } | null = null;
/** Vereda del DANE donde cae un punto del municipio; null en los cascos urbanos y donde la capa no tiene vereda. */
export function veredaEnJurisdiccion(lat: number, lon: number, municipio: string): string | null {
  veredas ??= JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", "veredas_cdmb.geojson"), "utf8"));
  return veredas!.features.find((f) => f.properties.municipio === municipio && puntoEnGeometria(lat, lon, f.geometry))?.properties.nombre ?? null;
}

/** Kilómetros desde el límite de la jurisdicción; 0 adentro. */
export const kilometrosAJurisdiccion = (lat: number, lon: number) => distanciaAJurisdiccion(lat, lon, cargarJurisdiccionCdmbServidor());
