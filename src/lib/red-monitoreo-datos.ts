import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { obtenerPermisosUsuario, verificarSesion } from "@/lib/permisos";
import { accedeRedMonitoreo, puedeDescargarRed, puedeMineriaRed, puedeSincronizarRed } from "@/lib/red-monitoreo-permisos";
import {
  agrupaPorMes,
  diasPorDefecto,
  esRed,
  fechaValida,
  FRACCION_MES,
  HORAS_MINIMAS,
  PARAMETROS,
  parametroDe,
  sumarDias,
  type Parametro,
  type Red,
} from "@/lib/red-monitoreo";

export const ETIQUETA_CACHE = "red-monitoreo";

export type AccesoRed = { puede: boolean; descarga: boolean; mineria: boolean; sincroniza: boolean; publico: boolean; conSesion: boolean; esAdmin: boolean };

export const accesoRedMonitoreo = cache(async (): Promise<AccesoRed> => {
  const [config, sesion] = await Promise.all([getConfiguracionSitio(), verificarSesion()]);
  const publico = config.redMonitoreoSitioPublico === true;
  const permisos = sesion ? await obtenerPermisosUsuario(sesion.userId) : null;
  return {
    puede: publico || (permisos !== null && accedeRedMonitoreo(permisos)),
    descarga: publico || (permisos !== null && puedeDescargarRed(permisos)),
    mineria: publico || (permisos !== null && puedeMineriaRed(permisos)),
    sincroniza: permisos !== null && puedeSincronizarRed(permisos),
    publico,
    conSesion: sesion !== null,
    esAdmin: permisos?.esAdmin === true,
  };
});

export type EstacionRed = {
  id: string;
  red: Red;
  codigo: string;
  nombre: string;
  tipo: string | null;
  municipio: string | null;
  latitud: number | null;
  longitud: number | null;
};
export type SerieDisponible = { estacionId: string; parametro: string; desde: string; hasta: string; registros: number };

export const catalogoRed = unstable_cache(
  async (): Promise<{ estaciones: EstacionRed[]; series: SerieDisponible[]; actualizado: string | null }> => {
    const [estaciones, series, sync] = await Promise.all([
      db.monitoreoEstacion.findMany({
        select: { id: true, red: true, codigo: true, nombre: true, tipo: true, municipio: true, latitud: true, longitud: true },
        orderBy: { nombre: "asc" },
      }),
      db.monitoreoDato.groupBy({ by: ["estacionId", "parametro"], _min: { fecha: true }, _max: { fecha: true }, _count: { _all: true } }),
      db.monitoreoSincronizacion.findFirst({ where: { terminadoEn: { not: null }, error: null }, orderBy: { terminadoEn: "desc" }, select: { terminadoEn: true } }),
    ]);
    return {
      estaciones: estaciones.filter((e): e is typeof e & { red: Red } => esRed(e.red)),
      series: series.map((s) => ({
        estacionId: s.estacionId,
        parametro: s.parametro,
        desde: s._min.fecha!.toISOString().slice(0, 10),
        hasta: s._max.fecha!.toISOString().slice(0, 10),
        registros: s._count._all,
      })),
      actualizado: sync?.terminadoEn?.toISOString() ?? null,
    };
  },
  ["red-monitoreo-catalogo"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

export type Consulta = {
  red: Red;
  parametro: Parametro;
  parametros: Parametro[];
  estacion: EstacionRed | null;
  estaciones: EstacionRed[];
  desde: string;
  hasta: string;
  ultimoDato: string | null;
  porMes: boolean;
};

type Busqueda = Record<string, string | string[] | undefined>;

export async function leerConsulta(sp: Busqueda, esAdmin: boolean): Promise<Consulta> {
  const uno = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const { estaciones, series } = await catalogoRed();
  const pedida = uno("red");
  const red: Red = esRed(pedida) ? pedida : "AIRE";
  const deLaRed = series.filter((s) => s.estacionId.startsWith(`${red}:`));
  const visibles = PARAMETROS.filter((p) => p.red === red && (esAdmin || p.unidad !== null));
  const conDatos = visibles.filter((p) => deLaRed.some((s) => s.parametro === p.codigo));
  const parametros = conDatos.length ? conDatos : visibles;
  const parametro = parametros.find((p) => p.codigo === uno("parametro")) ?? parametros[0];
  const propias = deLaRed.filter((s) => s.parametro === parametro.codigo);
  const ids = new Set(propias.map((s) => s.estacionId));
  const conParametro = estaciones.filter((e) => ids.has(e.id));
  const estacion = conParametro.find((e) => e.id === uno("estacion")) ?? null;
  const ultimoDato = propias
    .filter((s) => !estacion || s.estacionId === estacion.id)
    .reduce<string | null>((m, s) => (!m || s.hasta > m ? s.hasta : m), null);
  const pedidaDesde = fechaValida(uno("desde"));
  let hasta = fechaValida(uno("hasta")) ?? ultimoDato ?? new Date().toISOString().slice(0, 10);
  let desde = pedidaDesde ?? sumarDias(hasta, 1 - diasPorDefecto(red));
  if (desde > hasta) [desde, hasta] = [hasta, desde];
  return { red, parametro, parametros, estacion, estaciones: conParametro, desde, hasta, ultimoDato, porMes: agrupaPorMes(red, parametro.codigo, desde, hasta) };
}

export type Punto = { fecha: string; valor: number; horas: number | null; menorQue: boolean };

const filtroDatos = (c: Consulta) => ({
  parametro: c.parametro.codigo,
  fecha: { gte: new Date(c.desde), lte: new Date(c.hasta) },
  estacionId: c.estacion ? c.estacion.id : { in: c.estaciones.map((e) => e.id) },
});

export async function serieConsulta(c: Consulta): Promise<Map<string, Punto[]>> {
  const salida = new Map<string, Punto[]>();
  const agregar = (id: string, p: Punto) => {
    const lista = salida.get(id);
    if (lista) lista.push(p);
    else salida.set(id, [p]);
  };
  const ids = c.estacion ? [c.estacion.id] : c.estaciones.map((e) => e.id);
  if (ids.length === 0) return salida;

  if (c.porMes) {
    const filas = await db.$queryRaw<{ estacionId: string; mes: string; promedio: number; suma: number }[]>`
      SELECT "estacionId", to_char(date_trunc('month', "fecha"), 'YYYY-MM-DD') AS mes, avg("valor")::float8 AS promedio, sum("valor")::float8 AS suma
      FROM "MonitoreoDato"
      WHERE "parametro" = ${c.parametro.codigo} AND "fecha" BETWEEN ${c.desde}::date AND ${c.hasta}::date
        AND "estacionId" = ANY(${ids}::text[]) AND ("horas" IS NULL OR "horas" >= ${HORAS_MINIMAS})
      GROUP BY 1, 2
      HAVING count(*) >= ${FRACCION_MES} * extract(day FROM min(date_trunc('month', "fecha")) + interval '1 month - 1 day')
      ORDER BY 2`;
    for (const f of filas) agregar(f.estacionId, { fecha: f.mes, valor: c.parametro.acumulado ? f.suma : f.promedio, horas: null, menorQue: false });
    return salida;
  }

  const filas = await db.monitoreoDato.findMany({
    where: filtroDatos(c),
    orderBy: { fecha: "asc" },
    select: { estacionId: true, fecha: true, valor: true, horas: true, menorQue: true },
  });
  for (const f of filas) agregar(f.estacionId, { fecha: f.fecha.toISOString().slice(0, 10), valor: f.valor, horas: f.horas, menorQue: f.menorQue });
  return salida;
}

export const MAX_FILAS_DESCARGA = 100_000;

export async function filasDescarga(c: Consulta) {
  return db.monitoreoDato.findMany({
    where: filtroDatos(c),
    orderBy: [{ estacionId: "asc" }, { fecha: "asc" }],
    take: MAX_FILAS_DESCARGA + 1,
    select: { estacionId: true, fecha: true, valor: true, horas: true, menorQue: true },
  });
}

export function seriesDeEstacion(series: SerieDisponible[], estacion: EstacionRed, esAdmin: boolean) {
  return series
    .filter((s) => s.estacionId === estacion.id)
    .map((s) => ({ ...s, definicion: parametroDe(estacion.red, s.parametro) }))
    .filter((s): s is typeof s & { definicion: Parametro } => s.definicion !== undefined && (esAdmin || s.definicion.unidad !== null));
}
