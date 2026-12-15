import { db } from "@/lib/db";

/** Subseries en las que una comunicación está además referenciada, sin copiar el documento (MoReq 1.33). */
export async function listarClasificacionesAdicionales(comunicacionId: string) {
  return db.clasificacionAdicional.findMany({
    where: { comunicacionId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      motivo: true,
      createdAt: true,
      subserie: { select: { codigo: true, nombre: true, serie: { select: { codigo: true, nombre: true } } } },
    },
  });
}

export async function agregarClasificacionAdicional(comunicacionId: string, subserieId: string, motivo: string, usuarioId: string) {
  const razon = motivo.trim();
  if (!subserieId) throw new Error("Seleccione la subserie.");
  if (razon.length < 3) throw new Error("Indique el motivo de la clasificación adicional.");
  const [c, subserie] = await Promise.all([
    db.comunicacion.findUnique({ where: { id: comunicacionId }, select: { radicado: true, tipo: true, subserieId: true, estado: true } }),
    db.subserieDocumental.findUnique({ where: { id: subserieId }, select: { id: true, activo: true, codigo: true, nombre: true, serie: { select: { codigo: true } } } }),
  ]);
  if (!c) throw new Error("La comunicación no existe.");
  if (c.tipo === "INTERNA") throw new Error("Los memorandos no hacen parte del SGDEA.");
  if (!subserie || !subserie.activo) throw new Error("La subserie no existe o está inactiva.");
  if (c.subserieId === subserie.id) throw new Error("Esa ya es la clasificación principal de la comunicación.");
  const existente = await db.clasificacionAdicional.findUnique({ where: { comunicacionId_subserieId: { comunicacionId, subserieId } }, select: { id: true } });
  if (existente) throw new Error("La comunicación ya está referenciada en esa subserie.");
  await db.clasificacionAdicional.create({ data: { comunicacionId, subserieId, motivo: razon.slice(0, 500), creadaPorId: usuarioId } });
  return { radicado: c.radicado, subserie: `${subserie.serie.codigo}-${subserie.codigo} ${subserie.nombre}` };
}

export async function quitarClasificacionAdicional(comunicacionId: string, clasificacionId: string) {
  const fila = await db.clasificacionAdicional.findFirst({
    where: { id: clasificacionId, comunicacionId },
    select: { id: true, subserie: { select: { codigo: true, nombre: true } }, comunicacion: { select: { radicado: true } } },
  });
  if (!fila) throw new Error("La clasificación adicional no existe.");
  await db.clasificacionAdicional.delete({ where: { id: fila.id } });
  return { radicado: fila.comunicacion.radicado, subserie: `${fila.subserie.codigo} ${fila.subserie.nombre}` };
}
