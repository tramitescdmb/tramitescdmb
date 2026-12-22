import { db } from "@/lib/db";
import type { TipoUbicacionArchivo } from "@/generated/prisma/client";

export const TIPOS_UBICACION: TipoUbicacionArchivo[] = ["SEDE", "DEPOSITO", "ARMARIO", "ESTANTE", "CAJA", "CARPETA"];

export const ETIQUETA_UBICACION: Record<TipoUbicacionArchivo, string> = {
  SEDE: "Sede",
  DEPOSITO: "Depósito",
  ARMARIO: "Armario",
  ESTANTE: "Estante",
  CAJA: "Caja",
  CARPETA: "Carpeta",
};

export const SEPARADOR_RUTA = " › ";

const nivel = (t: TipoUbicacionArchivo) => TIPOS_UBICACION.indexOf(t);

/** Tipos que se pueden crear dentro de un lugar: solo niveles más internos que el del padre. Sin padre, cualquiera. */
export function tiposPermitidos(padre: TipoUbicacionArchivo | null): TipoUbicacionArchivo[] {
  return padre ? TIPOS_UBICACION.filter((t) => nivel(t) > nivel(padre)) : TIPOS_UBICACION;
}

export function segmentoRuta(tipo: TipoUbicacionArchivo, nombre: string): string {
  return `${ETIQUETA_UBICACION[tipo]} ${nombre.trim()}`;
}

/**
 * Una caja siempre se crea diciendo en qué armario o estante va, y una carpeta en qué caja: solo pueden quedar sueltas
 * mientras todavía no exista ningún armario (o ninguna caja) donde ponerlas.
 */
export async function exigirDestino(tipo: TipoUbicacionArchivo, tipoPadre: TipoUbicacionArchivo | null): Promise<void> {
  if (tipo === "CAJA" && tipoPadre !== "ARMARIO" && tipoPadre !== "ESTANTE") {
    if ((await db.ubicacionArchivo.count({ where: { tipo: "ARMARIO", activa: true, bajaEn: null } })) > 0) {
      throw new Error("Una caja va dentro de un armario o de un estante: elija en cuál.");
    }
  }
  if (tipo === "CARPETA" && tipoPadre !== "CAJA") {
    if ((await db.ubicacionArchivo.count({ where: { tipo: "CAJA", activa: true, bajaEn: null } })) > 0) {
      throw new Error("Una carpeta va dentro de una caja: elija en cuál.");
    }
  }
}

export type EntradaUbicacion = { tipo: string; nombre: string; codigo?: string | null; parentId?: string | null; observaciones?: string | null };

export async function crearUbicacion(entrada: EntradaUbicacion) {
  const nombre = entrada.nombre.trim().slice(0, 120);
  if (!nombre) throw new Error("El nombre del lugar es obligatorio.");
  if (!(TIPOS_UBICACION as string[]).includes(entrada.tipo)) throw new Error("Elija el tipo de lugar.");
  const tipo = entrada.tipo as TipoUbicacionArchivo;
  const padre = entrada.parentId ? await db.ubicacionArchivo.findUnique({ where: { id: entrada.parentId }, select: { tipo: true, ruta: true, activa: true } }) : null;
  if (entrada.parentId && !padre) throw new Error("El lugar superior no existe.");
  if (padre && !padre.activa) throw new Error("El lugar superior está desactivado.");
  if (padre && !tiposPermitidos(padre.tipo).includes(tipo)) {
    throw new Error(`Dentro de ${ETIQUETA_UBICACION[padre.tipo].toLowerCase()} solo se pueden crear: ${tiposPermitidos(padre.tipo).map((t) => ETIQUETA_UBICACION[t].toLowerCase()).join(", ") || "ningún nivel más"}.`);
  }
  await exigirDestino(tipo, padre?.tipo ?? null);
  const ruta = (padre ? `${padre.ruta}${SEPARADOR_RUTA}` : "") + segmentoRuta(tipo, nombre);
  const repetido = await db.ubicacionArchivo.findFirst({ where: { ruta: { equals: ruta, mode: "insensitive" } }, select: { id: true } });
  if (repetido) throw new Error(`Ya existe «${ruta}».`);
  return db.ubicacionArchivo.create({
    data: { tipo, nombre, codigo: entrada.codigo?.trim().slice(0, 40) || null, parentId: entrada.parentId || null, ruta, observaciones: entrada.observaciones?.trim() || null },
  });
}

/** Cambia nombre, código u observaciones; si cambia el nombre, actualiza el camino de todo lo que está dentro. */
export async function editarUbicacion(id: string, datos: { nombre: string; codigo?: string | null; observaciones?: string | null }) {
  const nombre = datos.nombre.trim().slice(0, 120);
  if (!nombre) throw new Error("El nombre del lugar es obligatorio.");
  const u = await db.ubicacionArchivo.findUnique({ where: { id }, select: { tipo: true, ruta: true, parent: { select: { ruta: true } } } });
  if (!u) throw new Error("El lugar no existe.");
  const rutaNueva = (u.parent ? `${u.parent.ruta}${SEPARADOR_RUTA}` : "") + segmentoRuta(u.tipo, nombre);
  if (rutaNueva !== u.ruta) {
    const repetido = await db.ubicacionArchivo.findFirst({ where: { ruta: { equals: rutaNueva, mode: "insensitive" }, id: { not: id } }, select: { id: true } });
    if (repetido) throw new Error(`Ya existe «${rutaNueva}».`);
  }
  await db.$transaction(async (tx) => {
    await tx.ubicacionArchivo.update({ where: { id }, data: { nombre, ruta: rutaNueva, codigo: datos.codigo?.trim().slice(0, 40) || null, observaciones: datos.observaciones?.trim() || null } });
    if (rutaNueva !== u.ruta) {
      // Un solo UPDATE reemplaza el prefijo del camino en todos los descendientes.
      await tx.$executeRaw`UPDATE "UbicacionArchivo" SET "ruta" = ${rutaNueva} || substr("ruta", ${u.ruta.length + 1}) WHERE "ruta" LIKE ${u.ruta.replace(/[\\%_]/g, "\\$&") + SEPARADOR_RUTA + "%"} ESCAPE '\\'`;
    }
  });
  return rutaNueva;
}

export async function alternarUbicacion(id: string) {
  const u = await db.ubicacionArchivo.findUnique({ where: { id }, select: { activa: true, ruta: true } });
  if (!u) throw new Error("El lugar no existe.");
  await db.ubicacionArchivo.update({ where: { id }, data: { activa: !u.activa } });
  return { ruta: u.ruta, activa: !u.activa };
}

export async function eliminarUbicacion(id: string) {
  const u = await db.ubicacionArchivo.findUnique({ where: { id }, select: { ruta: true, _count: { select: { hijos: true, expedientes: true, fisicos: true } } } });
  if (!u) throw new Error("El lugar no existe.");
  if (u._count.hijos > 0) throw new Error("Ese lugar contiene otros lugares: quítelos primero.");
  if (u._count.expedientes + u._count.fisicos > 0) throw new Error("Hay expedientes o documentos físicos ubicados allí: cámbieles el lugar o desactive este lugar en vez de quitarlo.");
  await db.ubicacionArchivo.delete({ where: { id } });
  return u.ruta;
}

export async function buscarUbicaciones(q: string, limite = 20) {
  const texto = q.trim();
  return db.ubicacionArchivo.findMany({
    where: { activa: true, ...(texto ? { ruta: { contains: texto, mode: "insensitive" } } : {}) },
    orderBy: { ruta: "asc" },
    take: limite,
    select: { id: true, ruta: true, tipo: true },
  });
}
