import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { NOMBRE_TRAMITE_VITAL, nombreTramiteVital } from "@/lib/vital";
import { parsePorPagina } from "@/lib/vista-lista";
import type { RangoPeriodo } from "@/lib/periodo-dashboard";
import { compararFechaEfectivaDesc } from "@/lib/vital-fecha";

const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : Number(v ?? 0));
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MAX_MESES_SERIE = 120;

export type FiltrosVital = { q?: string; tramite?: string; documentos?: string; gestion?: string; page?: string; vista?: string };

export function construirWhereVital(f: FiltrosVital, rango: RangoPeriodo = null): Prisma.SolicitudVitalWhereInput {
  const and: Prisma.SolicitudVitalWhereInput[] = [];
  if (f.q?.trim()) {
    const q = f.q.trim();
    and.push({
      OR: [
        { idVital: { contains: q } },
        { solicitanteNombre: { contains: q, mode: "insensitive" } },
        { solicitanteIdentificacion: { contains: q } },
        { nombreActividad: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  const tramites = (f.tramite ?? "").split(",").filter((t) => /^\d+$/.test(t)).map((t) => parseInt(t, 10));
  if (tramites.length > 0) and.push({ idTramiteVital: { in: tramites } });
  if (f.documentos === "con") and.push({ OR: [{ documentos: { some: {} } }, { documentosReportados: { gt: 0 } }] });
  if (f.gestion === "nuevas") and.push({ gestion: "NUEVA" });
  if (f.gestion === "convertidas") and.push({ gestion: "CONVERTIDA" });
  if (f.gestion === "descartadas") and.push({ gestion: "DESCARTADA" });
  if (f.gestion === "sin-convertir") and.push({ expedienteId: null, OR: [{ gestion: null }, { gestion: "NUEVA" }] });
  if (rango) and.push(filtroFechaEfectiva(rango));
  return and.length ? { AND: and } : {};
}

/**
 * Rango sobre la fecha efectiva: la de radicación en VITAL o, si VITAL no la entregó, la de
 * ingreso al SIC (createdAt). Equivale a COALESCE("fechaRadicacion", "createdAt").
 */
export function filtroFechaEfectiva(rango: { desde: Date; hasta: Date }): Prisma.SolicitudVitalWhereInput {
  return {
    OR: [
      { fechaRadicacion: { gte: rango.desde, lt: rango.hasta } },
      { fechaRadicacion: null, createdAt: { gte: rango.desde, lt: rango.hasta } },
    ],
  };
}

/**
 * Ids que cumplen `where` ordenados por fecha efectiva (más reciente primero). Prisma no ordena
 * por COALESCE, así que se ordena aquí; son pocos cientos de filas y solo se leen 4 columnas.
 */
export async function idsVitalOrdenados(where: Prisma.SolicitudVitalWhereInput): Promise<string[]> {
  const claves = await db.solicitudVital.findMany({
    where,
    select: { id: true, fechaRadicacion: true, createdAt: true, ultimaSincronizacion: true },
  });
  return claves.sort(compararFechaEfectivaDesc).map((c) => c.id);
}

/** Devuelve `filas` en el orden de `ids`. */
export function enOrden<T extends { id: string }>(ids: string[], filas: T[]): T[] {
  const pos = new Map(ids.map((id, i) => [id, i]));
  return [...filas].sort((a, b) => (pos.get(a.id) ?? 0) - (pos.get(b.id) ?? 0));
}

export async function getVitalListado(filtros: FiltrosVital, rango: RangoPeriodo = null) {
  const page = Math.max(1, parseInt(filtros.page ?? "1", 10) || 1);
  const { porPagina, vista } = parsePorPagina(filtros.vista);
  const where = construirWhereVital(filtros, rango);

  const ids = await idsVitalOrdenados(where);
  const total = ids.length;
  const idsPagina = ids.slice((page - 1) * porPagina, page * porPagina);
  const filas = enOrden(
    idsPagina,
    await db.solicitudVital.findMany({
      where: { id: { in: idsPagina } },
      include: { _count: { select: { documentos: true } }, expediente: { select: { id: true, numero: true } } },
    })
  );

  return { filas, total, page, totalPaginas: Math.max(1, Math.ceil(total / porPagina)), porPagina, vista };
}

export async function getVitalOpcionesFiltro() {
  const tramites = await db.solicitudVital.groupBy({
    by: ["idTramiteVital"],
    _count: { _all: true },
    orderBy: { _count: { idTramiteVital: "desc" } },
  });
  return {
    tramites: tramites.map((t) => ({ id: t.idTramiteVital, nombre: NOMBRE_TRAMITE_VITAL[t.idTramiteVital] ?? `Trámite ${t.idTramiteVital}`, total: t._count._all })),
  };
}

export async function getVitalUltimasRadicadas(n = 10) {
  const ids = (await idsVitalOrdenados({})).slice(0, n);
  const filas = await db.solicitudVital.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      idVital: true,
      idTramiteVital: true,
      nombreActividad: true,
      solicitanteNombre: true,
      solicitanteIdentificacion: true,
      fechaRadicacion: true,
      createdAt: true,
      ultimaSincronizacion: true,
      documentosReportados: true,
      _count: { select: { documentos: true } },
    },
  });
  return enOrden(ids, filas);
}

export async function getVitalDashboard(periodo: RangoPeriodo = null, tramites?: number[]) {
  const filtroFecha: Prisma.SolicitudVitalWhereInput = {
    ...(periodo ? filtroFechaEfectiva(periodo) : {}),
    ...(tramites && tramites.length > 0 ? { idTramiteVital: { in: tramites } } : {}),
  };
  // Fecha efectiva: radicación en VITAL o, si falta, ingreso al SIC (createdAt nunca es nulo).
  const fechaSql = Prisma.sql`COALESCE("fechaRadicacion", "createdAt")`;
  const condicionMensualSql = periodo
    ? Prisma.sql`${fechaSql} >= ${periodo.desde} AND ${fechaSql} < ${periodo.hasta}`
    : Prisma.sql`${fechaSql} >= now() - interval '24 months'`;
  const condicionTramiteSql = tramites && tramites.length > 0 ? Prisma.sql`AND "idTramiteVital" IN (${Prisma.join(tramites)})` : Prisma.empty;

  const [total, conDocs, porTramiteRaw, porActividadRaw, mensualRaw, anualRaw, recurrentesRaw, ultimaSyncRaw] =
    await Promise.all([
      db.solicitudVital.count({ where: filtroFecha }),
      db.solicitudVital.count({ where: { AND: [filtroFecha, { OR: [{ documentos: { some: {} } }, { documentosReportados: { gt: 0 } }] }] } }),
      db.solicitudVital.groupBy({ by: ["idTramiteVital"], where: filtroFecha, _count: { _all: true }, orderBy: { _count: { idTramiteVital: "desc" } } }),
      db.solicitudVital.groupBy({
        by: ["nombreActividad"],
        where: { ...filtroFecha, nombreActividad: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { nombreActividad: "desc" } },
        take: 10,
      }),
      db.$queryRaw<{ mes: Date; c: bigint }[]>`
        SELECT date_trunc('month', ${fechaSql}) mes, COUNT(*) c
        FROM "SolicitudVital"
        WHERE ${condicionMensualSql} ${condicionTramiteSql}
        GROUP BY 1 ORDER BY 1`,
      db.$queryRaw<{ anio: number; c: bigint }[]>`
        SELECT EXTRACT(YEAR FROM ${fechaSql})::int anio, COUNT(*) c
        FROM "SolicitudVital" WHERE ${condicionMensualSql} ${condicionTramiteSql}
        GROUP BY 1 ORDER BY 1`,
      db.$queryRaw<{ nit: string; nombre: string | null; c: bigint; tramites: bigint }[]>`
        SELECT "solicitanteIdentificacion" nit, MAX("solicitanteNombre") nombre, COUNT(*) c,
               COUNT(DISTINCT "idTramiteVital") tramites
        FROM "SolicitudVital"
        WHERE "solicitanteIdentificacion" IS NOT NULL
          AND "solicitanteIdentificacion" NOT IN ('00000001', '0', '1', '9999999999')
          AND length("solicitanteIdentificacion") >= 5
          AND ${condicionMensualSql} ${condicionTramiteSql}
        GROUP BY 1 ORDER BY 3 DESC LIMIT 10`,
      db.solicitudVital.aggregate({ _max: { ultimaSincronizacion: true } }),
    ]);

  const hastaSerie = periodo ? new Date(periodo.hasta.getTime() - 1) : new Date();
  const desdeSerie = periodo ? periodo.desde : new Date(hastaSerie.getFullYear(), hastaSerie.getMonth() - 23, 1);
  const totalMeses = Math.min(
    MAX_MESES_SERIE,
    Math.max(1, (hastaSerie.getFullYear() - desdeSerie.getFullYear()) * 12 + (hastaSerie.getMonth() - desdeSerie.getMonth()) + 1)
  );
  const serieMensual: { label: string; value: number }[] = [];
  for (let i = 0; i < totalMeses; i++) {
    const d = new Date(desdeSerie.getFullYear(), desdeSerie.getMonth() + i, 1);
    const fila = mensualRaw.find((m) => {
      const md = new Date(m.mes);
      return md.getUTCFullYear() === d.getFullYear() && md.getUTCMonth() === d.getMonth();
    });
    serieMensual.push({ label: `${MESES_CORTOS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, value: fila ? num(fila.c) : 0 });
  }

  const aniosNums = anualRaw.map((a) => a.anio);
  const serieAnual: { anio: number; valor: number }[] = [];
  if (aniosNums.length) {
    for (let y = Math.min(...aniosNums); y <= Math.max(...aniosNums); y++) {
      serieAnual.push({ anio: y, valor: num(anualRaw.find((a) => a.anio === y)?.c) });
    }
  }

  return {
    total,
    conDocs,
    tramitesDistintos: porTramiteRaw.length,
    porTramite: porTramiteRaw.map((t) => ({ label: nombreTramiteVital(t.idTramiteVital), value: t._count._all })),
    porActividad: porActividadRaw.map((a) => ({ label: a.nombreActividad ?? "—", value: a._count._all })),
    serieMensual,
    serieAnual,
    recurrentes: recurrentesRaw.map((r) => ({ nit: r.nit, nombre: r.nombre, total: num(r.c), tramites: num(r.tramites) })),
    ultimaSync: ultimaSyncRaw._max.ultimaSincronizacion,
  };
}
