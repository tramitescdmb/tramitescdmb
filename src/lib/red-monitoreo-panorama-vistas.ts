import { CAPAS_CONTEXTO } from "@/lib/capas-contexto";
import { CATEGORIAS_ICA, type Rango } from "@/lib/red-monitoreo";
import { CLASES, ORDEN } from "@/lib/red-monitoreo-cruce";
import { CAMBIO, ORDEN_SENTIDO, SENTIDOS } from "@/lib/red-monitoreo-avance";
import { NIVELES_CAUDAL, ORDEN_CAUDAL } from "@/lib/red-monitoreo-caudal";
import { NIVELES, ORDEN_NIVEL } from "@/lib/red-monitoreo-zonas";
import { CATEGORIAS_AGUA } from "@/lib/red-monitoreo-estadistica";
import type { FilaMunicipio } from "@/lib/red-monitoreo-panorama";

/** Cómo se colorean los municipios en el mapa: el mismo color en el mapa, la tabla y la leyenda. */
export type ClaveVista = "relieve" | "zonas" | "agua" | "avance" | "carga" | "caudal" | "lluvia" | "incendios" | "territorio";
type Paso = { fondo: string; nombre: string };
/** Del panorama, lo que hace falta para llevar los incendios a un año. */
type Contexto = { rangoIncendios: Rango | null };

/** Color por altura: valle, ladera, bosque alto y páramo. Tonos claros, sin verdes oscuros. */
export const ALTURAS: [number, string][] = [
  [0, "#cfe8d6"],
  [700, "#b9dfc6"],
  [1500, "#d7e3b5"],
  [2400, "#ecdfb8"],
  [3200, "#e6cfae"],
  [4200, "#fbf7ef"],
];
const LLUVIA: [number, Paso][] = [
  [0.6, { fondo: "#f0a35e", nombre: "40 % o más por debajo de lo normal" }],
  [0.8, { fondo: "#f8d3a8", nombre: "De 20 % a menos de 40 % por debajo" }],
  [1.2, { fondo: "#e6efe3", nombre: "Normal: menos de 20 % por debajo y hasta 20 % por encima" }],
  [1.4, { fondo: "#a9d3f0", nombre: "Más de 20 % y hasta 40 % por encima" }],
  [Infinity, { fondo: "#5fa8dc", nombre: "Más de 40 % por encima" }],
];
const INCENDIOS: [number, Paso][] = [
  [0, { fondo: "#e6efe3", nombre: "Ninguno" }],
  [5, { fondo: "#fbe0b5", nombre: "1 a 5" }],
  [20, { fondo: "#f6b26b", nombre: "6 a 20" }],
  [Infinity, { fondo: "#e2774a", nombre: "Más de 20" }],
];
const TERRITORIO: [number, Paso][] = [
  [0, { fondo: "#efece2", nombre: "Sin páramo ni área protegida" }],
  [0.15, { fondo: "#d9ecd9", nombre: "Hasta 15 %" }],
  [0.4, { fondo: "#a5d6b4", nombre: "Más de 15 % y hasta 40 %" }],
  [Infinity, { fondo: "#5fb98a", nombre: "Más de 40 %" }],
];
const CARGA: [number, Paso][] = [
  [0, { fondo: "#8fd0b4", nombre: "Ninguno" }],
  [0.5, { fondo: "#f6d96b", nombre: "Hasta la mitad" }],
  [1, { fondo: "#ee9a7e", nombre: "Más de la mitad" }],
];
const pasoDe = (pasos: [number, Paso][], x: number) => pasos.find(([tope]) => x <= tope)![1];

/** Parte del territorio en páramo, en área protegida o en las dos. La superficie común se contabiliza una sola vez. */
export const conservacion = (f: FilaMunicipio) => f.conservacion / f.hectareas;

export const VISTAS_RELIEVE: Record<ClaveVista, { nombre: string; mide: string; de: ((f: FilaMunicipio, p: Contexto) => Paso | null) | null; leyenda: Paso[] }> = {
  relieve: { nombre: "Resumen", mide: "Calidad del aire y del agua", de: null, leyenda: [] },
  zonas: { nombre: "Zonas por visitar", mide: "Prioridad de la visita", de: null, leyenda: ORDEN_NIVEL.map((k) => ({ fondo: NIVELES[k].fondo, nombre: NIVELES[k].nombre })) },
  agua: {
    nombre: "Calidad del agua",
    mide: "Resultados que cumplen el objetivo de calidad de su tramo",
    de: (f) => (f.agua?.evaluados ? { fondo: claseAgua(f.agua.cumplen / f.agua.evaluados).fondo, nombre: "" } : null),
    leyenda: [{ fondo: "#5fb98a", nombre: "80 % o más" }, { fondo: "#f6d96b", nombre: "60 % a menos de 80 %" }, { fondo: "#ee9a7e", nombre: "Menos de 60 %" }],
  },
  avance: { nombre: "Avance entre años", mide: "Cambio del cumplimiento en cada punto", de: null, leyenda: ORDEN_SENTIDO.map((k) => ({ fondo: SENTIDOS[k].fondo, nombre: SENTIDOS[k].nombre })) },
  carga: {
    nombre: "Carga contaminante",
    mide: "Puntos que superan su carga máxima de DBO5",
    de: (f) => (f.carga?.evaluados ? { fondo: claseCarga(f.carga.pasan / f.carga.evaluados).fondo, nombre: "" } : null),
    leyenda: CARGA.map(([, p]) => p),
  },
  caudal: { nombre: "Caudal", mide: "Último caudal medido frente al habitual del punto", de: null, leyenda: ORDEN_CAUDAL.map((k) => ({ fondo: NIVELES_CAUDAL[k].fondo, nombre: NIVELES_CAUDAL[k].nombre })) },
  lluvia: { nombre: "Lluvia", mide: "Lluvia frente a lo normal 1991-2020", de: (f) => (f.lluvia ? pasoDe(LLUVIA, f.lluvia.mm / f.lluvia.normal) : null), leyenda: LLUVIA.map(([, p]) => p) },
  incendios: { nombre: "Puntos de calor", mide: "Puntos de calor por año, detectados por satélite", de: (f, { rangoIncendios: r }) => (f.incendios === null || !r ? null : pasoDe(INCENDIOS, f.incendios / Math.max(1, (Date.parse(r.hasta) - Date.parse(r.desde)) / 86_400_000 / 365))), leyenda: INCENDIOS.map(([, p]) => p) },
  territorio: { nombre: "Páramo y áreas protegidas", mide: "Parte del municipio en páramo o en área protegida. La superficie común se contabiliza una sola vez", de: (f) => pasoDe(TERRITORIO, conservacion(f)), leyenda: TERRITORIO.map(([, p]) => p) },
};

export const claseAgua = (parte: number) => (parte >= 0.8 ? { fondo: "#5fb98a" } : parte >= 0.6 ? { fondo: "#f6d96b" } : { fondo: "#ee9a7e" });
export const claseCarga = (parte: number) => pasoDe(CARGA, parte);
/** Colores de la carga de un punto, los mismos de la pantalla Carga contaminante. */
export const COLUMNA = { pasa: "#e9825f", cabe: "#5fb98a", sin: "#b9b3a5" };
export const colorColumna = ({ kg, admite }: { kg: number; admite: number | null }) => (admite === null ? COLUMNA.sin : kg > admite ? COLUMNA.pasa : COLUMNA.cabe);

export const SIN_DATO = "#dedbd2";

/** Capas que se dibujan con sus límites en la vista de páramo y áreas protegidas. */
export const CONSERVACION = CAPAS_CONTEXTO.filter((c) => c.id === "paramos" || c.id === "areas");

/** Todas las escalas de color de Panorama: qué se colorea y qué quiere decir cada color. */
export const ESCALAS = {
  zonas: { nombre: "Zonas: prioridad de la visita", mide: "Objetivos de calidad del agua y carga de DBO5", pasos: ORDEN_NIVEL.map((k) => ({ fondo: NIVELES[k].fondo, nombre: `${NIVELES[k].nombre}: ${NIVELES[k].criterio[0].toLowerCase()}${NIVELES[k].criterio.slice(1)}` })) },
  altura: { nombre: "Terreno", mide: "Altura sobre el nivel del mar. El color cambia de forma gradual", pasos: ALTURAS.map(([m, fondo]) => ({ fondo, nombre: `${m.toLocaleString("es-CO")} m` })) },
  aire: { nombre: "Aire: índice de calidad (ICA)", mide: "PM2.5, Resolución 2254 de 2017", pasos: CATEGORIAS_ICA.map((c) => ({ fondo: c.fondo, nombre: `${c.rango}: ${c.nombre}` })) },
  ica7: { nombre: "Agua: índice de calidad (ICA7)", mide: "Siete variables del punto, metodología del IDEAM", pasos: [...CATEGORIAS_AGUA].reverse().map((c) => ({ fondo: c.fondo, nombre: `${c.rango}: ${c.nombre}` })) },
  avance: { nombre: "Puntos: cambio entre las dos fechas", mide: `Resultados que cumplen el objetivo de calidad. Hay cambio desde ${CAMBIO} puntos porcentuales, si el número de resultados lo respalda`, pasos: ORDEN_SENTIDO.map((k) => ({ fondo: SENTIDOS[k].fondo, nombre: `${SENTIDOS[k].nombre}: ${SENTIDOS[k].criterio[0].toLowerCase()}${SENTIDOS[k].criterio.slice(1)}` })) },
  agua: { nombre: "Objetivos de calidad del agua", mide: VISTAS_RELIEVE.agua.mide, pasos: VISTAS_RELIEVE.agua.leyenda },
  carga: { nombre: "Carga contaminante del municipio", mide: VISTAS_RELIEVE.carga.mide, pasos: VISTAS_RELIEVE.carga.leyenda },
  columna: { nombre: "Círculos: carga de cada punto", mide: "El tamaño es proporcional a los kg/día de DBO5. El color la compara con la carga máxima del punto", pasos: [{ fondo: COLUMNA.pasa, nombre: "Supera su carga máxima" }, { fondo: COLUMNA.cabe, nombre: "No la supera" }, { fondo: COLUMNA.sin, nombre: "Sin objetivo de calidad para comparar" }] },
  concesiones: { nombre: "Concesiones de aguas", mide: "Círculos alrededor del punto elegido", pasos: [{ fondo: CLASES.concesion.color, nombre: "Concesión con resolución" }] },
  tramites: { nombre: "Trámites con resolución", mide: "Círculos, los primeros con número", pasos: ORDEN.map((c) => ({ fondo: CLASES[c].color, nombre: CLASES[c].nombre })) },
  caudal: { nombre: "Puntos: caudal frente al habitual", mide: "Última medición, en litros por segundo, frente al valor central de las anteriores", pasos: ORDEN_CAUDAL.map((k) => ({ fondo: NIVELES_CAUDAL[k].fondo, nombre: `${NIVELES_CAUDAL[k].nombre}: ${NIVELES_CAUDAL[k].criterio[0].toLowerCase()}${NIVELES_CAUDAL[k].criterio.slice(1)}` })) },
  lluvia: { nombre: "Lluvia", mide: VISTAS_RELIEVE.lluvia.mide, pasos: VISTAS_RELIEVE.lluvia.leyenda },
  incendios: { nombre: "Puntos de calor", mide: VISTAS_RELIEVE.incendios.mide, pasos: VISTAS_RELIEVE.incendios.leyenda },
  territorio: { nombre: "Páramo y áreas protegidas", mide: VISTAS_RELIEVE.territorio.mide, pasos: VISTAS_RELIEVE.territorio.leyenda },
  conservacion: { nombre: "Páramo y áreas protegidas", mide: "Límites oficiales. Donde coinciden, el sector tiene las dos condiciones", pasos: CONSERVACION.map((c) => ({ fondo: c.color, nombre: `${c.etiqueta} (${c.fuente})` })) },
};
export type ClaveEscala = keyof typeof ESCALAS;
