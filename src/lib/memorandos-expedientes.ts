/**
 * Expedientes propios del módulo de Memorandos (menú Memorandos › Expedientes). Los memorandos no se
 * archivan en el SGDEA: cada expediente agrupa los memorandos entregados de una misma oficina
 * productora, subserie de la TRD y año, que es como los organiza la Tabla de Retención Documental.
 * No se guarda nada nuevo: el expediente se arma con los datos de cada memorando (oficina de origen,
 * subserie elegida al enviarlo y año de radicación), así sirve también para los memorandos anteriores.
 */
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { whereVerMemorando, type ContextoMemorandos } from "@/lib/memorandos";
import { WHERE_MEMORANDO_ENTREGADO } from "@/lib/memorandos-envio";

/** Identifica un expediente: oficina productora, subserie TRD (null = sin clasificar) y año. */
export type ClaveExpedienteMemorandos = { dependenciaId: string | null; subserieId: string | null; anio: number };

const SIN_OFICINA = "sin-oficina";
const SIN_TRD = "sin-trd";

/** Clave para la URL (los id son cuid: no llevan puntos). */
export function claveExpedienteMemorandos(k: ClaveExpedienteMemorandos): string {
  return `${k.dependenciaId ?? SIN_OFICINA}.${k.subserieId ?? SIN_TRD}.${k.anio}`;
}

export function leerClaveExpedienteMemorandos(texto: string): ClaveExpedienteMemorandos | null {
  const partes = decodeURIComponent(texto).split(".");
  if (partes.length !== 3) return null;
  const [dep, sub, anioTxt] = partes as [string, string, string];
  const valido = (v: string) => /^[A-Za-z0-9_-]{1,64}$/.test(v);
  if (!valido(dep) || !valido(sub) || !/^\d{4}$/.test(anioTxt)) return null;
  return { dependenciaId: dep === SIN_OFICINA ? null : dep, subserieId: sub === SIN_TRD ? null : sub, anio: Number(anioTxt) };
}

/**
 * Código legible del expediente: «<código de la oficina>-<serie>.<subserie>-<año>». Sale de los códigos
 * que cada entidad registra en sus dependencias y en su TRD; no hay valores fijos de ninguna entidad.
 */
export function codigoExpedienteMemorandos(e: {
  dependencia: { codigo: string } | null;
  subserie: { codigo: string; serie: { codigo: string } } | null;
  anio: number;
}): string {
  const oficina = e.dependencia?.codigo ?? "SIN-OFICINA";
  const trd = e.subserie ? `${e.subserie.serie.codigo}.${e.subserie.codigo}` : "SIN-TRD";
  return `${oficina}-${trd}-${e.anio}`;
}

/** Memorandos que van al archivo: los que la persona puede ver y que ya se entregaron (no los que esperan firmas). */
export function whereArchivoMemorandos(ctx: ContextoMemorandos): Prisma.ComunicacionWhereInput {
  return { AND: [whereVerMemorando(ctx), WHERE_MEMORANDO_ENTREGADO] };
}

export function whereDeExpediente(k: ClaveExpedienteMemorandos): Prisma.ComunicacionWhereInput {
  return { dependenciaOrigenId: k.dependenciaId, subserieId: k.subserieId, anio: k.anio };
}

export type FiltrosExpedientesMemorandos = { q?: string; anio?: string; dependenciaId?: string; subserieId?: string; page?: string };

function whereFiltros(f: FiltrosExpedientesMemorandos): Prisma.ComunicacionWhereInput[] {
  const and: Prisma.ComunicacionWhereInput[] = [];
  if (f.anio && /^\d{4}$/.test(f.anio)) and.push({ anio: Number(f.anio) });
  if (f.dependenciaId) and.push({ dependenciaOrigenId: f.dependenciaId });
  if (f.subserieId === SIN_TRD) and.push({ subserieId: null });
  else if (f.subserieId) and.push({ subserieId: f.subserieId });
  const q = f.q?.trim();
  if (q) {
    and.push({
      OR: [
        { asunto: { contains: q, mode: "insensitive" } },
        { radicado: { contains: q, mode: "insensitive" } },
        { datosMemorando: { path: ["numero"], string_contains: q } },
        { dependenciaOrigen: { nombre: { contains: q, mode: "insensitive" } } },
        { subserie: { nombre: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  return and;
}

export const EXPEDIENTES_POR_PAGINA = 50;

export async function listarExpedientesMemorandos(ctx: ContextoMemorandos, f: FiltrosExpedientesMemorandos) {
  const where: Prisma.ComunicacionWhereInput = { AND: [whereArchivoMemorandos(ctx), ...whereFiltros(f)] };
  const grupos = await db.comunicacion.groupBy({
    by: ["dependenciaOrigenId", "subserieId", "anio"],
    where,
    _count: { _all: true },
    _min: { fechaRadicacion: true },
    _max: { fechaRadicacion: true },
  });
  const depIds = [...new Set(grupos.map((g) => g.dependenciaOrigenId).filter((v): v is string => Boolean(v)))];
  const subIds = [...new Set(grupos.map((g) => g.subserieId).filter((v): v is string => Boolean(v)))];
  const [dependencias, subseries] = await Promise.all([
    depIds.length ? db.dependencia.findMany({ where: { id: { in: depIds } }, select: { id: true, codigo: true, nombre: true } }) : [],
    subIds.length
      ? db.subserieDocumental.findMany({ where: { id: { in: subIds } }, select: { id: true, codigo: true, nombre: true, serie: { select: { codigo: true, nombre: true } } } })
      : [],
  ]);
  const dep = new Map(dependencias.map((d) => [d.id, d]));
  const sub = new Map(subseries.map((s) => [s.id, s]));
  const todos = grupos
    .map((g) => {
      const dependencia = g.dependenciaOrigenId ? (dep.get(g.dependenciaOrigenId) ?? null) : null;
      const subserie = g.subserieId ? (sub.get(g.subserieId) ?? null) : null;
      return {
        clave: claveExpedienteMemorandos({ dependenciaId: g.dependenciaOrigenId, subserieId: g.subserieId, anio: g.anio }),
        codigo: codigoExpedienteMemorandos({ dependencia, subserie, anio: g.anio }),
        anio: g.anio,
        dependencia,
        subserie,
        memorandos: g._count._all,
        desde: g._min.fechaRadicacion,
        hasta: g._max.fechaRadicacion,
      };
    })
    .sort(
      (a, b) =>
        b.anio - a.anio ||
        (a.dependencia?.nombre ?? "~").localeCompare(b.dependencia?.nombre ?? "~", "es") ||
        (a.subserie ? `${a.subserie.serie.codigo}.${a.subserie.codigo}` : "~").localeCompare(b.subserie ? `${b.subserie.serie.codigo}.${b.subserie.codigo}` : "~", "es", { numeric: true })
    );
  const totalPaginas = Math.max(1, Math.ceil(todos.length / EXPEDIENTES_POR_PAGINA));
  const page = Math.min(totalPaginas, Math.max(1, parseInt(f.page ?? "1", 10) || 1));
  return {
    filas: todos.slice((page - 1) * EXPEDIENTES_POR_PAGINA, page * EXPEDIENTES_POR_PAGINA),
    total: todos.length,
    totalMemorandos: todos.reduce((s, e) => s + e.memorandos, 0),
    page,
    totalPaginas,
  };
}

/** Opciones de los filtros (años, oficinas y subseries que tienen memorandos visibles para la persona). */
export async function opcionesFiltroExpedientesMemorandos(ctx: ContextoMemorandos) {
  const grupos = await db.comunicacion.groupBy({ by: ["dependenciaOrigenId", "subserieId", "anio"], where: whereArchivoMemorandos(ctx), _count: { _all: true } });
  const anios = [...new Set(grupos.map((g) => g.anio))].sort((a, b) => b - a);
  const depIds = [...new Set(grupos.map((g) => g.dependenciaOrigenId).filter((v): v is string => Boolean(v)))];
  const subIds = [...new Set(grupos.map((g) => g.subserieId).filter((v): v is string => Boolean(v)))];
  const [dependencias, subseries] = await Promise.all([
    depIds.length ? db.dependencia.findMany({ where: { id: { in: depIds } }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }) : [],
    subIds.length
      ? db.subserieDocumental.findMany({ where: { id: { in: subIds } }, select: { id: true, codigo: true, nombre: true, serie: { select: { codigo: true } } }, orderBy: [{ serie: { codigo: "asc" } }, { codigo: "asc" }] })
      : [],
  ]);
  return { anios, dependencias, subseries, haySinTrd: grupos.some((g) => g.subserieId === null), SIN_TRD };
}

/** Cabecera del expediente (oficina, subserie con su retención y código). */
export async function cabeceraExpedienteMemorandos(k: ClaveExpedienteMemorandos) {
  const [dependencia, subserie] = await Promise.all([
    k.dependenciaId ? db.dependencia.findUnique({ where: { id: k.dependenciaId }, select: { id: true, codigo: true, nombre: true } }) : null,
    k.subserieId
      ? db.subserieDocumental.findUnique({
          where: { id: k.subserieId },
          select: {
            id: true,
            codigo: true,
            nombre: true,
            retencionGestionAnios: true,
            retencionCentralAnios: true,
            disposicionesFinal: true,
            serie: { select: { codigo: true, nombre: true } },
          },
        })
      : null,
  ]);
  return { dependencia, subserie, anio: k.anio, codigo: codigoExpedienteMemorandos({ dependencia, subserie, anio: k.anio }) };
}

/** Tope de memorandos en una descarga, para no agotar la memoria del servidor con un ZIP gigante. */
export const MAX_MEMORANDOS_ZIP = 300;
