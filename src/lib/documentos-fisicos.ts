import { db } from "@/lib/db";
import type { SoporteFisico } from "@/generated/prisma/client";

export const SOPORTES: SoporteFisico[] = ["PAPEL", "PLANO", "FOTOGRAFIA", "MEDIO_MAGNETICO", "OTRO"];

export const ETIQUETA_SOPORTE: Record<SoporteFisico, string> = {
  PAPEL: "Papel",
  PLANO: "Plano o mapa",
  FOTOGRAFIA: "Fotografía",
  MEDIO_MAGNETICO: "Medio magnético u óptico",
  OTRO: "Otro soporte",
};

/** «Sede Principal › Estante 3 › Caja 12 (carpeta 4)»: el lugar del armario más el detalle libre. */
export function textoUbicacion(ruta: string | null | undefined, detalle: string | null | undefined): string {
  const d = detalle?.trim();
  if (ruta && d) return `${ruta} (${d})`;
  return ruta || d || "";
}

export type EntradaDocumentoFisico = {
  titulo: string;
  descripcion?: string | null;
  soporte?: string | null;
  numeroFolios?: number | null;
  fechaDocumento?: string | null;
  ubicacionId?: string | null;
  ubicacionDetalle?: string | null;
  digitalizadoId?: string | null;
};

async function expedienteAbierto(expedienteId: string) {
  const e = await db.expedienteDocumental.findUnique({ where: { id: expedienteId }, select: { estado: true, origen: true } });
  if (!e) throw new Error("El expediente no existe.");
  if (e.origen !== "SGDEA") throw new Error("Este expediente se administra en su módulo de origen.");
  if (e.estado === "CERRADO") throw new Error("Este expediente está cerrado: reábralo para modificar sus documentos físicos.");
}

async function ubicacionValida(ubicacionId: string | null | undefined) {
  if (!ubicacionId) return null;
  const u = await db.ubicacionArchivo.findUnique({ where: { id: ubicacionId }, select: { id: true, activa: true } });
  if (!u) throw new Error("El lugar elegido no existe en el armario.");
  if (!u.activa) throw new Error("El lugar elegido está desactivado.");
  return u.id;
}

export async function agregarDocumentoFisico(expedienteId: string, datos: EntradaDocumentoFisico, usuarioId: string) {
  await expedienteAbierto(expedienteId);
  const titulo = datos.titulo.trim();
  if (!titulo) throw new Error("El título del documento físico es obligatorio.");
  const soporte = (SOPORTES as string[]).includes(datos.soporte ?? "") ? (datos.soporte as SoporteFisico) : "PAPEL";
  const folios = Math.max(1, Math.floor(Number(datos.numeroFolios) || 1));
  let fecha: Date | null = null;
  if (datos.fechaDocumento) {
    fecha = new Date(`${datos.fechaDocumento}T12:00:00Z`);
    if (Number.isNaN(fecha.getTime())) throw new Error("La fecha del documento no es válida.");
  }
  if (datos.digitalizadoId) {
    const d = await db.documentoArchivo.findUnique({ where: { id: datos.digitalizadoId }, select: { expedienteDocumentalId: true, retiradoEn: true } });
    if (!d || d.expedienteDocumentalId !== expedienteId || d.retiradoEn) throw new Error("La copia digitalizada debe ser un documento del mismo expediente.");
  }
  const ubicacionId = await ubicacionValida(datos.ubicacionId);
  const ultimo = await db.documentoFisico.findFirst({ where: { expedienteDocumentalId: expedienteId }, orderBy: { orden: "desc" }, select: { orden: true } });
  return db.documentoFisico.create({
    data: {
      expedienteDocumentalId: expedienteId,
      orden: (ultimo?.orden ?? 0) + 1,
      titulo: titulo.slice(0, 300),
      descripcion: datos.descripcion?.trim() || null,
      soporte,
      numeroFolios: folios,
      fechaDocumento: fecha,
      ubicacionId,
      ubicacionDetalle: datos.ubicacionDetalle?.trim().slice(0, 200) || null,
      digitalizadoId: datos.digitalizadoId || null,
      creadoPorId: usuarioId,
    },
  });
}

export async function retirarDocumentoFisico(expedienteId: string, documentoId: string, motivo: string, usuarioId: string) {
  await expedienteAbierto(expedienteId);
  if (!motivo.trim()) throw new Error("Indique el motivo del retiro.");
  const d = await db.documentoFisico.findUnique({ where: { id: documentoId }, select: { expedienteDocumentalId: true, retiradoEn: true, titulo: true } });
  if (!d || d.expedienteDocumentalId !== expedienteId) throw new Error("El documento físico no existe en este expediente.");
  if (d.retiradoEn) throw new Error("Ese documento físico ya fue retirado del índice.");
  await db.documentoFisico.update({ where: { id: documentoId }, data: { retiradoEn: new Date(), retiradoPorId: usuarioId, motivoRetiro: motivo.trim() } });
  return d.titulo;
}

/**
 * Fija dónde está la parte física del expediente. Devuelve el camino del lugar (null si se quitó).
 * El lugar no forma parte del índice firmado, así que también se puede cambiar en expedientes cerrados.
 */
export async function guardarUbicacionExpediente(expedienteId: string, ubicacionId: string | null, detalle: string | null) {
  const e = await db.expedienteDocumental.findUnique({ where: { id: expedienteId }, select: { origen: true } });
  if (!e) throw new Error("El expediente no existe.");
  if (e.origen !== "SGDEA") throw new Error("Este expediente se administra en su módulo de origen.");
  const id = await ubicacionValida(ubicacionId);
  await db.expedienteDocumental.update({ where: { id: expedienteId }, data: { ubicacionId: id, ubicacionDetalle: detalle?.trim().slice(0, 200) || null } });
  return id ? (await db.ubicacionArchivo.findUnique({ where: { id }, select: { ruta: true } }))?.ruta ?? null : null;
}
