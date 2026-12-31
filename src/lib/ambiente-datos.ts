/**
 * Lo único que ve la ciudadanía en el micrositio del ambiente: un resumen pequeño que se arma una vez al día. Ninguna función de
 * aquí entrega series diarias, comparaciones entre años ni datos de los que falta verificar, y no hay ninguna ruta de descarga.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { CONTAMINANTES_PUBLICOS, KM_SISMOS, ultimoMesCompleto, type MesEstacion } from "@/lib/ambiente";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { puntoEnGeometria, type GeometriaPoligono } from "@/lib/jurisdiccion-cdmb";
import { distanciaM } from "@/lib/negocios-verdes-medir";
import { verificarSesion } from "@/lib/permisos";
import { calcularIca, categoriaIca, FRACCION_MES, HORAS_MINIMAS, sumarDias } from "@/lib/red-monitoreo";
import { repetidasDe } from "@/lib/red-monitoreo-calidad";
import { catalogoRed, ETIQUETA_CACHE } from "@/lib/red-monitoreo-datos";
import { diasDelMes } from "@/lib/red-monitoreo-satelite-calculos";
import { lluviaMeses, ultimosMeses } from "@/lib/red-monitoreo-satelite";
import { diaColombia, lugarEnEspanol } from "@/lib/red-monitoreo-sismos";
import { leerSismos } from "@/lib/red-monitoreo-sismos-datos";
import territorio from "@/lib/red-monitoreo-territorio.json";

const DIA = 86_400;

/** Con la casilla apagada solo entra el administrador, en vista previa. */
export const accesoAmbiente = cache(async (): Promise<{ puede: boolean; vistaPrevia: boolean }> => {
  if ((await getConfiguracionSitio()).ambienteSitioPublico === true) return { puede: true, vistaPrevia: false };
  const esAdmin = (await verificarSesion())?.rol === "ADMIN";
  return { puede: esAdmin, vistaPrevia: esAdmin };
});

export type EstacionAire = {
  nombre: string;
  municipio: string | null;
  lat: number;
  lon: number;
  ica: { valor: number; categoria: string; fondo: string; texto: string; fecha: string } | null;
  /** Promedio del mes de cada contaminante; null si faltan días o si el dato está en revisión. */
  promedios: { nombre: string; valor: number | null }[];
  enRevision: boolean;
};
export type ResumenAire = { mes: string; estaciones: EstacionAire[] };

export const resumenAire = unstable_cache(
  async (): Promise<ResumenAire | null> => {
    const { estaciones, series } = await catalogoRed();
    const bases = CONTAMINANTES_PUBLICOS.map((c) => c.base as string);
    const indices = CONTAMINANTES_PUBLICOS.map((c) => c.indice as string);
    const ultimo = series.filter((s) => s.estacionId.startsWith("AIRE:") && bases.includes(s.parametro)).reduce((m, s) => (s.hasta > m ? s.hasta : m), "");
    if (!ultimo) return null;
    // Solo lo reciente: si el último mes está a medias, se usa el anterior.
    const filas = await db.$queryRaw<MesEstacion[]>`
      SELECT "estacionId", "parametro", to_char("fecha", 'YYYY-MM') AS mes, avg("valor")::float8 AS promedio, count(*)::int AS dias FROM "MonitoreoDato"
      WHERE "estacionId" LIKE 'AIRE:%' AND "parametro" = ANY(${bases}::text[]) AND "fecha" > ${sumarDias(ultimo, -100)}::date
        AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY 1, 2, 3`;
    const mes = ultimoMesCompleto(filas, diasDelMes, FRACCION_MES);
    if (!mes) return null;
    const rango = { desde: `${mes}-01`, hasta: `${mes}-${diasDelMes(mes)}` };
    const [diarios, repetidas] = await Promise.all([
      db.$queryRaw<{ estacionId: string; parametro: string; fecha: string; valor: number }[]>`
        SELECT DISTINCT ON ("estacionId", "parametro") "estacionId", "parametro", to_char("fecha", 'YYYY-MM-DD') AS fecha, "valor" FROM "MonitoreoDato"
        WHERE "estacionId" LIKE 'AIRE:%' AND "parametro" = ANY(${indices}::text[]) AND "fecha" BETWEEN ${rango.desde}::date AND ${rango.hasta}::date
          AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
        ORDER BY "estacionId", "parametro", "fecha" DESC`,
      repetidasDe(rango, null, null),
    ]);
    // Dos estaciones con los mismos valores: no se sabe de cuál son, así que ninguna se publica hasta verificarlas.
    const porRevisar = new Set(repetidas.flatMap((r) => [r.a, r.b]));
    return {
      mes,
      estaciones: estaciones.flatMap((e): EstacionAire[] => {
        const suyas = filas.filter((f) => f.estacionId === e.id && f.mes === mes);
        if (!suyas.length || e.latitud === null || e.longitud === null) return [];
        const enRevision = porRevisar.has(e.id);
        const propios = enRevision ? [] : diarios.filter((d) => d.estacionId === e.id);
        const fecha = propios.reduce((m, d) => (d.fecha > m ? d.fecha : m), "");
        // La norma informa el índice más alto entre los contaminantes del mismo día.
        const valor = propios.filter((d) => d.fecha === fecha).reduce<number | null>((m, d) => Math.max(m ?? 0, calcularIca(d.parametro, d.valor) ?? 0), null);
        const categoria = valor === null ? null : categoriaIca(valor);
        return [{
          nombre: e.nombre,
          municipio: e.municipio,
          lat: e.latitud,
          lon: e.longitud,
          ica: categoria && { valor: valor!, categoria: categoria.nombre, fondo: categoria.fondo, texto: categoria.texto, fecha },
          promedios: CONTAMINANTES_PUBLICOS.map((c) => {
            const f = suyas.find((x) => x.parametro === c.base);
            return { nombre: c.nombre, valor: !enRevision && f && f.dias >= FRACCION_MES * diasDelMes(mes) ? f.promedio : null };
          }),
          enRevision,
        }];
      }),
    };
  },
  ["ambiente-aire-1"],
  { revalidate: DIA, tags: [ETIQUETA_CACHE] },
);

export type ResumenLluvia = { mes: string; mm: number; normal: number };

/** Si la fuente no responde se lanza un error, para no guardar el vacío todo el día. */
const lluviaGuardada = unstable_cache(
  async (): Promise<ResumenLluvia> => {
    const { lluvia: mes } = await ultimosMeses();
    const l = await lluviaMeses(mes, mes);
    if (!l) throw new Error("Sin lluvia del mes");
    return { mes, mm: l.total.mm, normal: l.total.normal };
  },
  ["ambiente-lluvia-1"],
  { revalidate: DIA },
);
const ESPERA = 10 * 60_000;
const fallas = globalThis as typeof globalThis & { ambienteLluviaFalla?: number };

export async function resumenLluvia(): Promise<ResumenLluvia | null> {
  if (Date.now() - (fallas.ambienteLluviaFalla ?? 0) < ESPERA) return null;
  try {
    return await lluviaGuardada();
  } catch {
    fallas.ambienteLluviaFalla = Date.now();
    return null;
  }
}

export type SismoPublico = { fecha: string; magnitud: number; profundidad: number; lugar: string; lat: number; lon: number };
const SISMOS_MOSTRADOS = 20;
const BUCARAMANGA: [number, number] = [7.119, -73.122];

/** Los más recientes del catálogo del USGS cerca de Bucaramanga. Nada de las estaciones: ni su nombre, ni su ubicación, ni lo que registraron. */
export const resumenSismos = cache(async (): Promise<{ hasta: string; sismos: SismoPublico[] } | null> => {
  const envio = await leerSismos();
  if (!envio) return null;
  return {
    hasta: diaColombia(envio.generado),
    sismos: envio.sismos
      .filter((s) => distanciaM(BUCARAMANGA, [s.latitud, s.longitud]) <= KM_SISMOS * 1000)
      .sort((a, b) => b.fecha.localeCompare(a.fecha))
      .slice(0, SISMOS_MOSTRADOS)
      .map((s) => ({ fecha: s.fecha, magnitud: s.magnitud, profundidad: s.profundidad, lugar: lugarEnEspanol(s.lugar), lat: s.latitud, lon: s.longitud })),
  };
});

type Rasgo<P, G> = { properties: P; geometry: G };
const leerCapa = <P, G>(archivo: string): Rasgo<P, G>[] => JSON.parse(readFileSync(path.join(process.cwd(), "public", "geo", archivo), "utf8")).features;

export type RioPublico = { nombre: string; municipios: string[] };
/** Un tramo más corto que esto dentro de un municipio es el roce de un límite. */
const KM_MINIMO = 1;
const KM_RIO = 10;
let rios: RioPublico[] | null = null;

/** Los ríos con 10 km o más en la jurisdicción y los municipios que recorren, medidos sobre la capa del IDEAM. */
export function riosPublicos(): RioPublico[] {
  if (rios) return rios;
  const municipios = leerCapa<{ nombre: string }, GeometriaPoligono>("municipios_cdmb.geojson");
  const km = new Map<string, Map<string, number>>();
  for (const f of leerCapa<{ nombre: string }, { type: string; coordinates: unknown }>("hidrografia_cdmb.geojson")) {
    const nombre = f.properties.nombre.replace(/^Rio /, "Río ");
    if (!nombre.startsWith("Río ")) continue;
    // Los ríos anchos vienen como polígono: se recorre su orilla.
    const linea = (f.geometry.type === "Polygon" ? (f.geometry.coordinates as unknown[])[0] : f.geometry.coordinates) as [number, number][];
    const suyos = km.get(nombre) ?? new Map<string, number>();
    km.set(nombre, suyos);
    for (let i = 1; i < linea.length; i++) {
      const [[x1, y1], [x2, y2]] = [linea[i - 1]!, linea[i]!];
      const m = municipios.find((x) => puntoEnGeometria((y1 + y2) / 2, (x1 + x2) / 2, x.geometry))?.properties.nombre;
      if (m) suyos.set(m, (suyos.get(m) ?? 0) + Math.hypot(x2 - x1, y2 - y1) * 110.5);
    }
  }
  return (rios = [...km]
    .filter(([, m]) => [...m.values()].reduce((t, v) => t + v, 0) >= KM_RIO)
    .map(([nombre, m]) => ({ nombre, municipios: [...m].filter(([, v]) => v >= KM_MINIMO).map(([x]) => x).sort((a, b) => a.localeCompare(b, "es")) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));
}

const CATEGORIA_AREA: Record<string, string> = {
  "Distritos Regionales de Manejo Integrado": "Distrito regional de manejo integrado",
  "Parques Naturales Regionales": "Parque natural regional",
  "Distritos de Conservación de Suelos": "Distrito de conservación de suelos",
};
let areas: { nombre: string; categoria: string }[] | null = null;

/** Las áreas protegidas que administra la CDMB, según el RUNAP. */
export const areasPublicas = () =>
  (areas ??= leerCapa<{ nombre: string; tipo: string; administra: string }, unknown>("areas_protegidas_cdmb.geojson")
    .filter((f) => f.properties.administra === "CDMB")
    .map(({ properties: p }) => ({ nombre: p.nombre === "UMPALA - CAÑON DEL CHICAMOCHA" ? "Umpalá - Cañón del Chicamocha" : p.nombre, categoria: CATEGORIA_AREA[p.tipo] ?? p.tipo }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")));

const suma = (k: "paramo" | "protegida" | "conservacion") => Object.values(territorio.municipios).reduce((t, m) => t + m[k], 0);
/** Hectáreas dentro de la jurisdicción. Páramo y área protegida se cruzan: `total` cuenta una sola vez lo que está en las dos. */
export const HECTAREAS = { paramo: suma("paramo"), protegida: suma("protegida"), total: suma("conservacion") };

/** La malla del relieve de la entrada: la misma del Panorama, sin estaciones ni puntos. */
export const MALLA_RELIEVE = territorio.malla;
export const NOMBRES_RELIEVE = territorio.nombres;
