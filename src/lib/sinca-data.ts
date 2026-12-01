import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { parsePorPagina } from "@/lib/vista-lista";
import type { RangoPeriodo } from "@/lib/periodo-dashboard";

export async function getHistoricoDashboard(periodo: RangoPeriodo = null, tipos?: string[]) {
  const filtroFecha: Prisma.SincaResolucionWhereInput = {
    ...(periodo ? { fechaResolucion: { gte: periodo.desde, lt: periodo.hasta } } : {}),
    ...(tipos && tipos.length > 0 ? { tipoSolicitudCodigo: { in: tipos } } : {}),
  };
  const condicionTipoSql = tipos && tipos.length > 0 ? Prisma.sql`AND "tipoSolicitudCodigo" IN (${Prisma.join(tipos)})` : Prisma.empty;

  const [total, aprobadas, conResolucion, diasRaw, porAnioRaw, porTipoRaw, porEstadoRaw, porMunicipioRaw, recientes, ultimaSync] =
    await Promise.all([
      db.sincaResolucion.count({ where: filtroFecha }),
      db.sincaResolucion.count({ where: { ...filtroFecha, estado: "Aprobada" } }),
      db.sincaResolucion.count({ where: { ...filtroFecha, numeroResolucion: { not: null } } }),
      periodo
        ? db.$queryRaw<{ p50: number | null; con: bigint }[]>`
            SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "diasResolucion") p50,
                   COUNT("diasResolucion") con
            FROM "SincaResolucion"
            WHERE "fechaResolucion" >= ${periodo.desde} AND "fechaResolucion" < ${periodo.hasta} ${condicionTipoSql}`
        : db.$queryRaw<{ p50: number | null; con: bigint }[]>`
            SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY "diasResolucion") p50,
                   COUNT("diasResolucion") con
            FROM "SincaResolucion" ${tipos && tipos.length > 0 ? Prisma.sql`WHERE "tipoSolicitudCodigo" IN (${Prisma.join(tipos)})` : Prisma.empty}`,
      db.sincaResolucion.groupBy({
        by: ["anioResolucion"],
        _count: { _all: true },
        where: { ...filtroFecha, anioResolucion: { not: null } },
        orderBy: { anioResolucion: "asc" },
      }),
      db.sincaResolucion.groupBy({
        by: ["tipoSolicitudNombre"],
        where: filtroFecha,
        _count: { _all: true },
        orderBy: { _count: { tipoSolicitudNombre: "desc" } },
        take: 10,
      }),
      db.sincaResolucion.groupBy({
        by: ["estado"],
        where: filtroFecha,
        _count: { _all: true },
        orderBy: { _count: { estado: "desc" } },
      }),
      db.sincaResolucion.groupBy({
        by: ["municipio"],
        where: { ...filtroFecha, municipio: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { municipio: "desc" } },
        take: 10,
      }),
      db.sincaResolucion.findMany({
        where: filtroFecha,
        take: 8,
        orderBy: [{ fechaResolucion: { sort: "desc", nulls: "last" } }, { nroSolicitud: "desc" }],
        select: {
          nroSolicitud: true,
          numeroResolucion: true,
          fechaResolucion: true,
          tipoSolicitudNombre: true,
          municipio: true,
          expediente: true,
          proyecto: true,
        },
      }),
      db.sincaSincronizacion.findFirst({ orderBy: { iniciadoEn: "desc" } }),
    ]);

  const anios = porAnioRaw.map((a) => a.anioResolucion as number);
  const serieAnual: { label: string; value: number }[] = [];
  if (anios.length > 0) {
    const desde = Math.min(...anios);
    const hasta = Math.max(...anios);
    for (let y = desde; y <= hasta; y++) {
      const fila = porAnioRaw.find((a) => a.anioResolucion === y);
      serieAnual.push({ label: String(y), value: fila?._count._all ?? 0 });
    }
  }

  return {
    total,
    aprobadas,
    tasaAprobacion: total ? aprobadas / total : 0,
    conResolucion,
    diasResolucionP50: diasRaw[0]?.p50 != null ? Math.round(diasRaw[0].p50) : null,
    diasResolucionCobertura: total ? Number(diasRaw[0]?.con ?? 0) / total : 0,
    sinFechaValida: total - porAnioRaw.reduce((acc, a) => acc + a._count._all, 0),
    serieAnual,
    porTipo: porTipoRaw.map((t) => ({ label: t.tipoSolicitudNombre ?? "Sin clasificar", value: t._count._all })),
    porEstado: porEstadoRaw.map((e) => ({ label: e.estado ?? "Sin estado", value: e._count._all })),
    porMunicipio: porMunicipioRaw.map((m) => ({ label: m.municipio ?? "—", value: m._count._all })),
    recientes,
    ultimaSync,
  };
}

export async function getUltimaSincronizacion() {
  return db.sincaSincronizacion.findFirst({ orderBy: { iniciadoEn: "desc" } });
}

export type FiltrosHistorico = {
  q?: string;
  tipo?: string;
  municipio?: string;
  estado?: string;
  resolucion?: string;
  coordenadas?: string;
  /** "con" / "sin" coordenadas de visita (última visita de SINCA con coordenadas válidas). */
  visita?: string;
  page?: string;
  vista?: string;
};

/** Solicitudes cuya última visita en SINCA tiene coordenadas válidas (tabla SincaVisita). */
export async function nrosConCoordenadasDeVisita(): Promise<number[]> {
  const filas = await db.sincaVisita.findMany({
    where: { esUltima: true, lat: { not: null }, lon: { not: null } },
    select: { nroSolicitud: true },
    distinct: ["nroSolicitud"],
  });
  return filas.map((f) => f.nroSolicitud);
}

export function construirWhereHistorico(
  filtros: FiltrosHistorico,
  rango: RangoPeriodo = null,
  nrosConVisita: number[] = []
): Prisma.SincaResolucionWhereInput {
  const where: Prisma.SincaResolucionWhereInput = {};
  const and: Prisma.SincaResolucionWhereInput[] = [];

  if (filtros.q?.trim()) {
    const q = filtros.q.trim();
    const comoNumero = parseInt(q.replace(/\D/g, ""), 10);
    and.push({
      OR: [
        { proyecto: { contains: q, mode: "insensitive" } },
        { expediente: { contains: q, mode: "insensitive" } },
        { numeroResolucion: { contains: q, mode: "insensitive" } },
        { representanteLegal: { contains: q, mode: "insensitive" } },
        ...(Number.isFinite(comoNumero) ? [{ nroSolicitud: comoNumero }] : []),
      ],
    });
  }
  if (rango) and.push({ fechaResolucion: { gte: rango.desde, lt: rango.hasta } });
  const tipos = (filtros.tipo ?? "").split(",").map((t) => t.trim()).filter(Boolean);
  if (tipos.length > 0) and.push({ tipoSolicitudCodigo: { in: tipos } });
  if (filtros.resolucion === "con") and.push({ numeroResolucion: { not: null } });
  if (filtros.municipio?.trim()) and.push({ municipio: filtros.municipio.trim() });
  if (filtros.estado?.trim()) and.push({ estado: filtros.estado.trim() });
  if (filtros.coordenadas === "con") and.push({ lat: { not: null }, lon: { not: null } });
  if (filtros.coordenadas === "sin") and.push({ OR: [{ lat: null }, { lon: null }] });
  if (filtros.visita === "con") and.push({ nroSolicitud: { in: nrosConVisita } });
  if (filtros.visita === "sin" && nrosConVisita.length > 0) and.push({ nroSolicitud: { notIn: nrosConVisita } });
  if (and.length > 0) where.AND = and;
  return where;
}

export async function getHistoricoListado(filtros: FiltrosHistorico, rango: RangoPeriodo = null) {
  const page = Math.max(1, parseInt(filtros.page ?? "1", 10) || 1);
  const { porPagina, vista } = parsePorPagina(filtros.vista);
  const nrosConVisita = await nrosConCoordenadasDeVisita();
  const where = construirWhereHistorico(filtros, rango, nrosConVisita);
  // Cuántas de las que cumplen los filtros tienen coordenadas de visita.
  const whereConVisita: Prisma.SincaResolucionWhereInput = { AND: [where, { nroSolicitud: { in: nrosConVisita } }] };

  const [total, totalConVisita, filas] = await Promise.all([
    db.sincaResolucion.count({ where }),
    filtros.visita === "sin" || nrosConVisita.length === 0 ? Promise.resolve(0) : db.sincaResolucion.count({ where: whereConVisita }),
    db.sincaResolucion.findMany({
      where,
      orderBy: [{ fechaResolucion: { sort: "desc", nulls: "last" } }, { nroSolicitud: "desc" }],
      skip: (page - 1) * porPagina,
      take: porPagina,
      select: {
        nroSolicitud: true,
        numeroResolucion: true,
        fechaResolucion: true,
        tipoSolicitudNombre: true,
        tipoSolicitudCodigo: true,
        estado: true,
        municipio: true,
        expediente: true,
        proyecto: true,
        solicitanteNit: true,
      },
    }),
  ]);

  const conVisita = new Set(nrosConVisita);
  return {
    filas: filas.map((f) => ({ ...f, conVisita: conVisita.has(f.nroSolicitud) })),
    total,
    totalConVisita,
    page,
    totalPaginas: Math.max(1, Math.ceil(total / porPagina)),
    porPagina,
    vista,
  };
}

export async function getHistoricoOpcionesFiltro() {
  const [tipos, municipios, estados] = await Promise.all([
    db.sincaResolucion.groupBy({
      by: ["tipoSolicitudCodigo", "tipoSolicitudNombre"],
      _count: { _all: true },
      where: { tipoSolicitudCodigo: { not: null } },
      orderBy: { _count: { tipoSolicitudCodigo: "desc" } },
    }),
    db.sincaResolucion.groupBy({
      by: ["municipio"],
      where: { municipio: { not: null } },
      _count: { _all: true },
      orderBy: { municipio: "asc" },
    }),
    db.sincaResolucion.groupBy({
      by: ["estado"],
      where: { estado: { not: null } },
      _count: { _all: true },
      orderBy: { estado: "asc" },
    }),
  ]);

  return {
    tipos: tipos.map((t) => ({ codigo: t.tipoSolicitudCodigo!, nombre: t.tipoSolicitudNombre ?? t.tipoSolicitudCodigo!, total: t._count._all })),
    municipios: municipios.map((m) => ({ nombre: m.municipio!, total: m._count._all })),
    estados: estados.map((e) => ({ nombre: e.estado!, total: e._count._all })),
  };
}

export async function getHistoricoResolucion(nroSolicitud: number) {
  return db.sincaResolucion.findUnique({ where: { nroSolicitud } });
}
