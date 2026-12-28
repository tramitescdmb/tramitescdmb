import type { Rango } from "@/lib/red-monitoreo";
import type { FilaMunicipio } from "@/lib/red-monitoreo-panorama";

/** Cómo se colorean los municipios en el relieve: el mismo color en el mapa, la tabla y la leyenda. */
export type ClaveVista = "relieve" | "agua" | "carga" | "lluvia" | "incendios" | "territorio";
type Paso = { fondo: string; nombre: string };
/** Del panorama, lo que hace falta para llevar los incendios a un año. */
type Contexto = { rangoIncendios: Rango | null };

const LLUVIA: [number, Paso][] = [
  [0.6, { fondo: "#f0a35e", nombre: "40 % o más por debajo de lo normal" }],
  [0.8, { fondo: "#f8d3a8", nombre: "20 a 40 % por debajo" }],
  [1.2, { fondo: "#e6efe3", nombre: "Normal (±20 %)" }],
  [1.4, { fondo: "#a9d3f0", nombre: "20 a 40 % por encima" }],
  [Infinity, { fondo: "#5fa8dc", nombre: "40 % o más por encima" }],
];
const INCENDIOS: [number, Paso][] = [
  [0, { fondo: "#e6efe3", nombre: "Ninguno" }],
  [5, { fondo: "#fbe0b5", nombre: "Hasta 5" }],
  [20, { fondo: "#f6b26b", nombre: "5 a 20" }],
  [Infinity, { fondo: "#e2774a", nombre: "Más de 20" }],
];
const TERRITORIO: [number, Paso][] = [
  [0, { fondo: "#efece2", nombre: "Sin páramo ni área protegida" }],
  [0.15, { fondo: "#d9ecd9", nombre: "Hasta 15 %" }],
  [0.4, { fondo: "#a5d6b4", nombre: "15 a 40 %" }],
  [Infinity, { fondo: "#5fb98a", nombre: "Más de 40 %" }],
];
const CARGA: [number, Paso][] = [
  [0, { fondo: "#8fd0b4", nombre: "Ninguno" }],
  [0.5, { fondo: "#f6d96b", nombre: "Hasta la mitad" }],
  [1, { fondo: "#ee9a7e", nombre: "Más de la mitad" }],
];
const pasoDe = (pasos: [number, Paso][], x: number) => pasos.find(([tope]) => x <= tope)![1];

/** La mayor de las dos proporciones: el páramo y las áreas protegidas se superponen, así que no se suman. */
export const conservacion = (f: FilaMunicipio) => Math.max(f.paramo, f.protegida) / f.hectareas;

export const VISTAS_RELIEVE: Record<ClaveVista, { nombre: string; mide: string; de: ((f: FilaMunicipio, p: Contexto) => Paso | null) | null; leyenda: Paso[] }> = {
  relieve: { nombre: "Relieve", mide: "Altura sobre el nivel del mar", de: null, leyenda: [] },
  agua: {
    nombre: "Calidad del agua",
    mide: "Resultados que cumplen el objetivo de calidad de su tramo",
    de: (f) => (f.agua?.evaluados ? { fondo: claseAgua(f.agua.cumplen / f.agua.evaluados).fondo, nombre: "" } : null),
    leyenda: [{ fondo: "#5fb98a", nombre: "80 % o más" }, { fondo: "#f6d96b", nombre: "60 a 80 %" }, { fondo: "#ee9a7e", nombre: "Menos de 60 %" }],
  },
  carga: {
    nombre: "Carga contaminante",
    mide: "Puntos que llevan más DBO5, en kg/día, de la que admite su objetivo de calidad",
    de: (f) => (f.carga?.evaluados ? { fondo: claseCarga(f.carga.pasan / f.carga.evaluados).fondo, nombre: "" } : null),
    leyenda: CARGA.map(([, p]) => p),
  },
  lluvia: { nombre: "Lluvia", mide: "Lluvia frente a lo normal 1991-2020", de: (f) => (f.lluvia ? pasoDe(LLUVIA, f.lluvia.mm / f.lluvia.normal) : null), leyenda: LLUVIA.map(([, p]) => p) },
  incendios: { nombre: "Incendios", mide: "Puntos de incendio por año, detectados por satélite", de: (f, { rangoIncendios: r }) => (f.incendios === null || !r ? null : pasoDe(INCENDIOS, f.incendios / Math.max(1, (Date.parse(r.hasta) - Date.parse(r.desde)) / 86_400_000 / 365))), leyenda: INCENDIOS.map(([, p]) => p) },
  territorio: { nombre: "Páramo y áreas protegidas", mide: "Parte del municipio en páramo o en área protegida, la mayor de las dos", de: (f) => pasoDe(TERRITORIO, conservacion(f)), leyenda: TERRITORIO.map(([, p]) => p) },
};

export const claseAgua = (parte: number) => (parte >= 0.8 ? { fondo: "#5fb98a" } : parte >= 0.6 ? { fondo: "#f6d96b" } : { fondo: "#ee9a7e" });
export const claseCarga = (parte: number) => pasoDe(CARGA, parte);
/** Colores de una columna de carga, los mismos de la pantalla Carga contaminante. */
export const COLUMNA = { pasa: "#e9825f", cabe: "#5fb98a", sin: "#b9b3a5" };
export const colorColumna = ({ kg, admite }: { kg: number; admite: number | null }) => (admite === null ? COLUMNA.sin : kg > admite ? COLUMNA.pasa : COLUMNA.cabe);
