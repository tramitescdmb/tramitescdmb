import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { obtenerPermisosUsuario, verificarSesion } from "@/lib/permisos";
import { accedeRedMonitoreo, puedeConstruirRed, puedeDescargarRed, puedeMineriaRed, puedeSincronizarRed, puedeVerTablasRed } from "@/lib/red-monitoreo-permisos";
import { municipioEstacion } from "@/lib/red-monitoreo-municipios";
import { conCoordenadas } from "@/lib/red-monitoreo-rios";
import {
  agrupaPorMes,
  diasPorDefecto,
  esRed,
  FRACCION_MES,
  HORAS_MINIMAS,
  PARAMETROS,
  REDES,
  parametroDe,
  sumarDias,
  leerPeriodo,
  type ClavePeriodo,
  type Parametro,
  type Rango,
  type Red,
} from "@/lib/red-monitoreo";

export const ETIQUETA_CACHE = "red-monitoreo";

export type AccesoRed = { puede: boolean; descarga: boolean; mineria: boolean; construye: boolean; sincroniza: boolean; verTablas: boolean; publico: boolean; conSesion: boolean; esAdmin: boolean };

export const accesoRedMonitoreo = cache(async (): Promise<AccesoRed> => {
  const [config, sesion] = await Promise.all([getConfiguracionSitio(), verificarSesion()]);
  const publico = config.redMonitoreoSitioPublico === true;
  const permisos = sesion ? await obtenerPermisosUsuario(sesion.userId) : null;
  return {
    puede: publico || (permisos !== null && accedeRedMonitoreo(permisos)),
    descarga: publico || (permisos !== null && puedeDescargarRed(permisos)),
    mineria: publico || (permisos !== null && puedeMineriaRed(permisos)),
    construye: permisos !== null && puedeConstruirRed(permisos),
    sincroniza: permisos !== null && puedeSincronizarRed(permisos),
    verTablas: permisos !== null && puedeVerTablasRed(permisos),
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
  async (): Promise<{ estaciones: EstacionRed[]; series: SerieDisponible[]; meses: Record<Red, string[]>; actualizado: string | null }> => {
    const [estaciones, series, meses, sync] = await Promise.all([
      db.monitoreoEstacion.findMany({
        select: { id: true, red: true, codigo: true, nombre: true, tipo: true, municipio: true, latitud: true, longitud: true },
        orderBy: { nombre: "asc" },
      }),
      db.monitoreoDato.groupBy({ by: ["estacionId", "parametro"], _min: { fecha: true }, _max: { fecha: true }, _count: { _all: true } }),
      db.$queryRaw<{ red: string; mes: string }[]>`SELECT split_part("estacionId", ':', 1) AS red, to_char("fecha", 'YYYY-MM') AS mes FROM "MonitoreoDato" GROUP BY 1, 2 ORDER BY 1, 2`,
      db.monitoreoSincronizacion.findFirst({ where: { terminadoEn: { not: null }, error: null }, orderBy: { terminadoEn: "desc" }, select: { terminadoEn: true } }),
    ]);
    return {
      // El municipio sale de las coordenadas (el origen no lo trae para los puntos de agua): así dicen lo mismo todas las pantallas.
      estaciones: estaciones.filter((e): e is typeof e & { red: Red } => esRed(e.red)).map(conCoordenadas).map((e) => ({ ...e, municipio: municipioEstacion(e) ?? e.municipio })),
      series: series.map((s) => ({
        estacionId: s.estacionId,
        parametro: s.parametro,
        desde: s._min.fecha!.toISOString().slice(0, 10),
        hasta: s._max.fecha!.toISOString().slice(0, 10),
        registros: s._count._all,
      })),
      meses: Object.fromEntries((Object.keys(REDES) as Red[]).map((r) => [r, meses.filter((m) => m.red === r).map((m) => m.mes)])) as Record<Red, string[]>,
      actualizado: sync?.terminadoEn?.toISOString() ?? null,
    };
  },
  ["red-monitoreo-catalogo-4"],
  { revalidate: 3600, tags: [ETIQUETA_CACHE] },
);

export type Consulta = {
  red: Red;
  parametro: Parametro;
  parametros: Parametro[];
  /** La única estación elegida, si solo hay una. */
  estacion: EstacionRed | null;
  /** Las que entran en la consulta: las elegidas o, si no se eligió ninguna, todas. */
  elegidas: EstacionRed[];
  /** Las que tienen datos del parámetro. */
  estaciones: EstacionRed[];
  desde: string;
  hasta: string;
  clave: ClavePeriodo | null;
  disponible: Rango | null;
  /** Primer y último día con datos de cualquier parámetro de la red: fuera de ahí no se puede escoger. */
  limites: Rango;
  /** Meses de la red con algún dato, «AAAA-MM»: el calendario solo deja escoger esos. */
  meses: string[];
  /** Las que tienen datos de algún parámetro. La lista las muestra todas y deja en gris las que no sirven. */
  estacionesRed: EstacionRed[];
  porMes: boolean;
};

export type Busqueda = Record<string, string | string[] | undefined>;
/** Los parámetros de una dirección sin perder los que se repiten. */
export const busquedaDe = (sp: URLSearchParams): Busqueda => Object.fromEntries([...new Set(sp.keys())].map((k) => [k, sp.getAll(k)]));

export function disponibilidad(series: SerieDisponible[]): Rango | null {
  if (series.length === 0) return null;
  return {
    desde: series.reduce((m, s) => (s.desde < m ? s.desde : m), series[0].desde),
    hasta: series.reduce((m, s) => (s.hasta > m ? s.hasta : m), series[0].hasta),
  };
}

export type UltimoDato = { red: Red; fecha: string; parametro: string | null };

/** Fecha del último dato de cada red y, si no todos sus parámetros llegan hasta ese día, el parámetro que la da. */
export function ultimosDatos(series: SerieDisponible[]): UltimoDato[] {
  return (Object.keys(REDES) as Red[]).flatMap((red) => {
    const ultimos = PARAMETROS.filter((p) => p.red === red).flatMap((p) => {
      const rango = disponibilidad(series.filter((s) => s.parametro === p.codigo && s.estacionId.startsWith(`${red}:`)));
      return rango ? [{ red, fecha: rango.hasta, parametro: p.nombre }] : [];
    });
    if (ultimos.length === 0) return [];
    const ultimo = ultimos.reduce((m, u) => (u.fecha > m.fecha ? u : m));
    return [{ ...ultimo, parametro: ultimos.every((u) => u.fecha === ultimo.fecha) ? null : ultimo.parametro }];
  });
}

/** Dirección de una vista con los mismos filtros. `estacion` puede repetirse. */
export function direccionRed(q: Record<string, string | string[] | null | undefined>): string {
  return new URLSearchParams(Object.entries(q).flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).flatMap((x) => (x ? [[k, x]] : [])))).toString();
}

/** Los filtros de una consulta, para pasarlos a otra vista o a la descarga. */
export function filtrosDe(c: Consulta) {
  return {
    red: c.red,
    parametro: c.parametro.codigo,
    estacion: c.elegidas.length < c.estaciones.length ? c.elegidas.map((e) => e.id) : [],
    ...(c.clave ? { periodo: c.clave } : { desde: c.desde, hasta: c.hasta }),
  };
}

export async function leerConsulta(sp: Busqueda, esAdmin: boolean, defecto?: ClavePeriodo): Promise<Consulta> {
  const uno = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const { estaciones, series, meses } = await catalogoRed();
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
  const pedidas = new Set([sp.estacion ?? []].flat());
  const marcadas = conParametro.filter((e) => pedidas.has(e.id));
  const elegidas = marcadas.length ? marcadas : conParametro;
  const enConsulta = new Set(elegidas.map((e) => e.id));
  const disponible = disponibilidad(propias.filter((s) => enConsulta.has(s.estacionId)));
  const deVisibles = deLaRed.filter((s) => parametros.some((p) => p.codigo === s.parametro));
  const conAlgo = new Set(deVisibles.map((s) => s.estacionId));
  const hoy = new Date().toISOString().slice(0, 10);
  const pedido = { periodo: uno("periodo"), desde: uno("desde"), hasta: uno("hasta") };
  const cubre = disponible ?? { desde: hoy, hasta: hoy };
  const { clave, desde, hasta } =
    defecto || pedido.periodo || pedido.desde || pedido.hasta
      ? leerPeriodo(pedido, cubre, defecto ?? "todo")
      : { clave: null, desde: sumarDias(cubre.hasta, 1 - diasPorDefecto(red)), hasta: cubre.hasta };
  return {
    red,
    parametro,
    parametros,
    estacion: marcadas.length === 1 ? marcadas[0] : null,
    elegidas,
    estaciones: conParametro,
    desde,
    hasta,
    clave,
    disponible,
    limites: disponibilidad(deVisibles) ?? cubre,
    meses: meses[red],
    estacionesRed: estaciones.filter((e) => conAlgo.has(e.id)),
    porMes: agrupaPorMes(red, parametro.codigo, desde, hasta),
  };
}

/** Qué parte de una descarga no existe. La pantalla muestra otro parámetro cuando el pedido no sirve; un archivo no puede traer algo distinto sin decirlo. */
export async function pedidoInexistente(sp: Busqueda, esAdmin: boolean): Promise<string | null> {
  const varios = (k: string) => [sp[k] ?? []].flat().map((v) => v.trim()).filter(Boolean);
  const [pedida] = varios("red");
  if (pedida && !esRed(pedida)) return `La red «${pedida.slice(0, 20)}» no existe. Las redes son ${Object.keys(REDES).join(", ")}.`;
  const red = (pedida ?? "AIRE") as Red;
  const { series } = await catalogoRed();
  const propias = series.filter((s) => s.estacionId.startsWith(`${red}:`));
  const disponibles = PARAMETROS.filter((p) => p.red === red && (esAdmin || p.unidad !== null) && propias.some((s) => s.parametro === p.codigo));
  const [parametro] = varios("parametro");
  if (parametro && !disponibles.some((p) => p.codigo === parametro)) return `El parámetro «${parametro.slice(0, 40)}» no está disponible en la red ${REDES[red].nombre}. Los disponibles son ${disponibles.map((p) => p.codigo).join(", ")}.`;
  const codigo = parametro ?? disponibles[0]?.codigo;
  const faltan = varios("estacion").filter((id) => !propias.some((s) => s.estacionId === id && s.parametro === codigo));
  if (faltan.length) return `Sin datos de ${codigo} en la estación ${faltan.slice(0, 5).map((id) => id.slice(0, 20)).join(", ")}.`;
  return null;
}

export type Punto = { fecha: string; valor: number; horas: number | null; menorQue: boolean };

const filtroDatos = (c: Consulta) => ({
  parametro: c.parametro.codigo,
  fecha: { gte: new Date(c.desde), lte: new Date(c.hasta) },
  estacionId: { in: c.elegidas.map((e) => e.id) },
});

export async function serieConsulta(c: Consulta): Promise<Map<string, Punto[]>> {
  const salida = new Map<string, Punto[]>();
  const agregar = (id: string, p: Punto) => {
    const lista = salida.get(id);
    if (lista) lista.push(p);
    else salida.set(id, [p]);
  };
  const ids = c.elegidas.map((e) => e.id);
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

/** Los datos de la consulta, estación por estación: la serie completa de una red no cabe en una sola consulta. */
export async function* filasDescarga(c: Consulta) {
  for (const estacion of c.elegidas) {
    const filas = await db.monitoreoDato.findMany({
      where: { ...filtroDatos(c), estacionId: estacion.id },
      orderBy: { fecha: "asc" },
      select: { fecha: true, valor: true, horas: true, menorQue: true },
    });
    if (filas.length) yield { estacion, filas };
  }
}

export function seriesDeEstacion(series: SerieDisponible[], estacion: EstacionRed, esAdmin: boolean) {
  return series
    .filter((s) => s.estacionId === estacion.id)
    .map((s) => ({ ...s, definicion: parametroDe(estacion.red, s.parametro) }))
    .filter((s): s is typeof s & { definicion: Parametro } => s.definicion !== undefined && (esAdmin || s.definicion.unidad !== null));
}
