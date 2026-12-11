/**
 * Archivo propio de GECON: los expedientes contractuales cerrados quedan archivados dentro de GECON
 * (no en el SGDEA) para su consulta posterior y la descarga de sus documentos. Incluye todos los
 * contratos cerrados, también los que se cerraron antes de separar GECON del SGDEA.
 */
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { PermisosUsuario } from "@/lib/permisos";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";
import { parsePorPagina } from "@/lib/vista-lista";

export type FiltrosArchivoContratos = {
  q?: string;
  dependenciaId?: string;
  anioCierre?: string;
  subserieId?: string;
  page?: string;
  vista?: string;
};

function rangoAnio(anio: string) {
  const n = Number(anio);
  return { gte: new Date(Date.UTC(n, 0, 1, 5)), lt: new Date(Date.UTC(n + 1, 0, 1, 5)) };
}

export function construirWhereArchivoContratos(f: FiltrosArchivoContratos, permisos: PermisosUsuario): Prisma.ExpedienteContractualWhereInput {
  const and: Prisma.ExpedienteContractualWhereInput[] = [
    construirWhereExpedienteContractual({ q: f.q, dependenciaId: f.dependenciaId }, permisos),
    { cerrado: true },
  ];
  if (f.anioCierre && /^\d{4}$/.test(f.anioCierre)) and.push({ fechaCierre: rangoAnio(f.anioCierre) });
  if (f.subserieId === "sin") and.push({ subserieId: null });
  else if (f.subserieId) and.push({ subserieId: f.subserieId });
  return { AND: and };
}

export async function listarArchivoContratos(f: FiltrosArchivoContratos, permisos: PermisosUsuario) {
  const page = Math.max(1, parseInt(f.page ?? "1", 10) || 1);
  const { porPagina } = parsePorPagina(f.vista);
  const where = construirWhereArchivoContratos(f, permisos);
  const [total, filas] = await Promise.all([
    db.expedienteContractual.count({ where }),
    db.expedienteContractual.findMany({
      where,
      orderBy: [{ fechaCierre: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * porPagina,
      take: porPagina,
      select: {
        id: true,
        numero: true,
        numeroContrato: true,
        codigoProceso: true,
        objeto: true,
        fechaCierre: true,
        nivelAcceso: true,
        dependenciaSolicitante: { select: { nombre: true } },
        contratista: { select: { nombreORazonSocial: true, identificacion: true } },
        subserie: { select: { codigo: true, nombre: true, serie: { select: { codigo: true } } } },
        _count: { select: { documentos: true } },
      },
    }),
  ]);
  return { filas, total, page, porPagina, totalPaginas: Math.max(1, Math.ceil(total / porPagina)) };
}

/** Años de cierre con contratos archivados (para el selector), del más reciente al más antiguo. */
export async function aniosDeCierre(permisos: PermisosUsuario): Promise<number[]> {
  const filas = await db.expedienteContractual.findMany({
    where: construirWhereArchivoContratos({}, permisos),
    select: { fechaCierre: true },
  });
  const anios = new Set<number>();
  for (const f of filas) if (f.fechaCierre) anios.add(Number(f.fechaCierre.toLocaleString("en-CA", { timeZone: "America/Bogota", year: "numeric" })));
  return [...anios].sort((a, b) => b - a);
}

/** Subseries TRD usadas por los contratos archivados (para el selector). */
export async function subseriesDelArchivo(permisos: PermisosUsuario) {
  const grupos = await db.expedienteContractual.groupBy({
    by: ["subserieId"],
    where: construirWhereArchivoContratos({}, permisos),
    _count: { _all: true },
  });
  const ids = grupos.map((g) => g.subserieId).filter((id): id is string => Boolean(id));
  const subseries = ids.length
    ? await db.subserieDocumental.findMany({
        where: { id: { in: ids } },
        select: { id: true, codigo: true, nombre: true, serie: { select: { codigo: true } } },
        orderBy: { codigo: "asc" },
      })
    : [];
  const sinClasificar = grupos.find((g) => g.subserieId === null)?._count._all ?? 0;
  return { subseries, sinClasificar };
}

/** Nombre seguro para una entrada del ZIP. */
export function nombreEnZip(nombre: string): string {
  const limpio = nombre.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/\s+/g, " ").trim();
  return limpio.slice(0, 150) || "documento";
}

const EXTENSION_POR_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/zip": ".zip",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

/**
 * Nombre del archivo dentro del ZIP, con su extensión. Los documentos del catálogo se llaman como su requisito
 * («Requerimiento técnico»), sin extensión: se la toma del archivo guardado (o del tipo) para que se abra al descomprimir.
 * `n` > 1 agrega « (n)» antes de la extensión, para no repetir nombres.
 */
export function archivoEnZip(d: { nombre: string; storagePath: string; mimeType?: string | null }, n = 1): string {
  const ext = (/(\.[A-Za-z0-9]{1,5})$/.exec(d.storagePath)?.[1] ?? EXTENSION_POR_MIME[d.mimeType ?? ""] ?? "").toLowerCase();
  const nombre = d.nombre.trim();
  const base = ext && nombre.toLowerCase().endsWith(ext) ? nombre.slice(0, -ext.length) : nombre;
  const sufijo = `${n > 1 ? ` (${n})` : ""}${ext}`;
  return `${nombreEnZip(base).slice(0, 150 - sufijo.length).trim() || "documento"}${sufijo}`;
}
