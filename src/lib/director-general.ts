import { db } from "@/lib/db";

/**
 * Solo puede haber un Director General activo, titular o encargado (E): es quien firma por la entidad
 * y quien recibe los memorandos dirigidos a la Dirección. Para asignar un encargo, primero se le quita
 * la denominación al titular.
 */
export async function errorDirectorGeneralUnico(denominacionEmpleo: string | null | undefined, usuarioId?: string | null): Promise<string | null> {
  if (denominacionEmpleo !== "DIRECTOR_GENERAL") return null;
  const otro = await db.usuario.findFirst({
    where: { denominacionEmpleo: "DIRECTOR_GENERAL", activo: true, ...(usuarioId ? { id: { not: usuarioId } } : {}) },
    select: { nombre: true },
  });
  return otro
    ? `Ya hay un Director General activo: ${otro.nombre}. Solo puede existir uno, titular o encargado: quítele primero esa denominación en su ficha.`
    : null;
}
