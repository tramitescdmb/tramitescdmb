import { db } from "@/lib/db";
import type { TipoUbicacionArchivo, SoporteFisico } from "@/generated/prisma/client";
import { crearUbicacion, ETIQUETA_UBICACION, segmentoRuta, SEPARADOR_RUTA, tiposPermitidos, TIPOS_UBICACION } from "@/lib/ubicaciones-archivo";
import { generarNumeroExpediente } from "@/lib/expedientes-documentales";
import { guardarUbicacionExpediente, SOPORTES, textoUbicacion } from "@/lib/documentos-fisicos";

const MAX_LOTE = 200;

/** Crea varios lugares seguidos del mismo tipo («Estante 1» a «Estante 6», «Caja 21» a «Caja 30»…) continuando la numeración. */
export async function crearLugaresEnLote(parentId: string | null, tipo: string, cantidad: number, prefijoCodigo?: string | null) {
  const n = Math.floor(Number(cantidad));
  if (!Number.isFinite(n) || n < 1) throw new Error("Indique cuántos lugares crear.");
  if (n > MAX_LOTE) throw new Error(`Se pueden crear hasta ${MAX_LOTE} lugares a la vez.`);
  if (!(TIPOS_UBICACION as string[]).includes(tipo)) throw new Error("Elija el tipo de lugar.");
  const hermanos = await db.ubicacionArchivo.findMany({ where: { parentId, tipo: tipo as TipoUbicacionArchivo }, select: { nombre: true } });
  const mayor = hermanos.reduce((m, h) => {
    const v = /^\d+$/.test(h.nombre.trim()) ? Number(h.nombre.trim()) : 0;
    return v > m ? v : m;
  }, 0);
  const creados = [];
  for (let i = 1; i <= n; i++) {
    const numero = mayor + i;
    creados.push(await crearUbicacion({ tipo, nombre: String(numero), parentId, codigo: prefijoCodigo?.trim() ? `${prefijoCodigo.trim()}${numero}` : null }));
  }
  return creados;
}

export type ResultadoUbicar = { ubicados: string[]; omitidos: { numero: string; motivo: string }[]; lugar: string };

/** Pone uno o varios expedientes dentro de una caja, carpeta o cualquier lugar del armario. */
export async function ubicarExpedientes(ubicacionId: string, expedienteIds: string[], detalle?: string | null): Promise<ResultadoUbicar> {
  const lugar = await db.ubicacionArchivo.findUnique({ where: { id: ubicacionId }, select: { id: true, ruta: true, activa: true, bajaEn: true } });
  if (!lugar) throw new Error("El lugar elegido no existe en el armario.");
  if (!lugar.activa) throw new Error(lugar.bajaEn ? "Ese lugar fue dado de baja." : "Ese lugar está desactivado.");
  const ids = [...new Set(expedienteIds.filter(Boolean))];
  if (ids.length === 0) throw new Error("Elija al menos un expediente.");
  if (ids.length > 200) throw new Error("Se pueden ubicar hasta 200 expedientes a la vez.");
  const filas = await db.expedienteDocumental.findMany({ where: { id: { in: ids } }, select: { id: true, numero: true, origen: true, bajaFisicaEn: true } });
  const ubicados: string[] = [];
  const omitidos: { numero: string; motivo: string }[] = [];
  for (const f of filas) {
    if (f.origen !== "SGDEA") omitidos.push({ numero: f.numero, motivo: "se administra en su módulo de origen" });
    else if (f.bajaFisicaEn) omitidos.push({ numero: f.numero, motivo: "su parte física ya se dio de baja" });
    else {
      await guardarUbicacionExpediente(f.id, ubicacionId, detalle ?? null);
      ubicados.push(f.numero);
    }
  }
  return { ubicados, omitidos, lugar: lugar.ruta };
}

/** El expediente sale del lugar donde estaba (sigue siendo físico o híbrido, pero sin ubicación). */
export async function quitarDeLugar(expedienteId: string): Promise<string> {
  const e = await db.expedienteDocumental.findUnique({ where: { id: expedienteId }, select: { numero: true, ubicacion: { select: { ruta: true } } } });
  if (!e) throw new Error("El expediente no existe.");
  await guardarUbicacionExpediente(expedienteId, null, null);
  return e.numero;
}

/**
 * Digitalización terminada: el expediente deja de tener lugar físico. Conserva su índice (los documentos físicos
 * siguen referenciados con su copia digital) y queda registrado cuándo, quién y de dónde se dio de baja.
 */
export async function darDeBajaFisico(expedienteId: string, usuarioId: string): Promise<{ numero: string; lugar: string }> {
  const e = await db.expedienteDocumental.findUnique({
    where: { id: expedienteId },
    select: {
      numero: true, origen: true, origenFisico: true, bajaFisicaEn: true, ubicacionId: true, ubicacionDetalle: true,
      ubicacion: { select: { ruta: true } },
      documentos: { where: { retiradoEn: null }, select: { id: true }, take: 1 },
      fisicos: { where: { retiradoEn: null }, select: { id: true }, take: 1 },
    },
  });
  if (!e) throw new Error("El expediente no existe.");
  if (e.origen !== "SGDEA") throw new Error("Este expediente se administra en su módulo de origen.");
  if (e.bajaFisicaEn) throw new Error("La parte física de este expediente ya se dio de baja.");
  if (!e.origenFisico && !e.ubicacionId && e.fisicos.length === 0) throw new Error("Este expediente no tiene parte física.");
  if (e.documentos.length === 0) throw new Error("Antes de dar de baja la parte física, suba al expediente las copias digitalizadas de sus documentos.");
  const lugar = textoUbicacion(e.ubicacion?.ruta, e.ubicacionDetalle) || "sin ubicación registrada";
  await db.$transaction([
    db.expedienteDocumental.update({ where: { id: expedienteId }, data: { ubicacionId: null, ubicacionDetalle: null, bajaFisicaEn: new Date(), bajaFisicaPorId: usuarioId, bajaFisicaDetalle: lugar.slice(0, 500) } }),
    db.documentoFisico.updateMany({ where: { expedienteDocumentalId: expedienteId }, data: { ubicacionId: null, ubicacionDetalle: null } }),
  ]);
  return { numero: e.numero, lugar };
}

/** Da de baja una unidad física vacía (caja, carpeta…): deja de verse en el armario y queda registrada. */
export async function darDeBajaUnidad(id: string): Promise<string> {
  const u = await db.ubicacionArchivo.findUnique({
    where: { id },
    select: { ruta: true, activa: true, bajaEn: true, hijos: { where: { activa: true }, select: { id: true }, take: 1 }, _count: { select: { expedientes: true, fisicos: true } } },
  });
  if (!u) throw new Error("El lugar no existe.");
  if (u.bajaEn) throw new Error("Esa unidad ya se dio de baja.");
  if (u._count.expedientes + u._count.fisicos > 0) throw new Error("Todavía hay expedientes o documentos físicos en ese lugar: dé de baja su parte física o muévalos primero.");
  if (u.hijos.length > 0) throw new Error("Todavía contiene otros lugares activos: dé de baja o quite primero lo que hay dentro.");
  await db.ubicacionArchivo.update({ where: { id }, data: { activa: false, bajaEn: new Date() } });
  return u.ruta;
}

export type EntradaExpedienteFisico = {
  asunto: string;
  descripcion?: string | null;
  dependenciaId: string;
  serieId?: string | null;
  subserieId?: string | null;
  numeroPropio?: string | null;
  fechaApertura?: string | null;
  ubicacionId?: string | null;
  ubicacionDetalle?: string | null;
  folios?: number | null;
  soporte?: string | null;
  creadoPorId: string;
};

/** Abre un expediente que existe solo en papel (u otro soporte físico) y lo ubica en el armario. */
export async function crearExpedienteFisico(d: EntradaExpedienteFisico) {
  const asunto = d.asunto.trim();
  if (!asunto) throw new Error("El asunto del expediente es obligatorio.");
  const dep = await db.dependencia.findUnique({ where: { id: d.dependenciaId }, select: { id: true } });
  if (!dep) throw new Error("Indique la dependencia dueña del expediente.");
  let apertura: Date | undefined;
  if (d.fechaApertura) {
    apertura = new Date(`${d.fechaApertura}T12:00:00Z`);
    if (Number.isNaN(apertura.getTime())) throw new Error("La fecha de apertura no es válida.");
  }
  let numero = d.numeroPropio?.trim().slice(0, 60) || "";
  if (numero) {
    const repetido = await db.expedienteDocumental.findUnique({ where: { numero }, select: { id: true } });
    if (repetido) throw new Error(`Ya existe un expediente con el número «${numero}».`);
  } else numero = await generarNumeroExpediente(apertura ? apertura.getUTCFullYear() : undefined);
  if (d.ubicacionId) {
    const u = await db.ubicacionArchivo.findUnique({ where: { id: d.ubicacionId }, select: { activa: true } });
    if (!u || !u.activa) throw new Error("El lugar elegido no existe o está desactivado.");
  }
  const folios = Math.floor(Number(d.folios) || 0);
  const soporte = (SOPORTES as string[]).includes(d.soporte ?? "") ? (d.soporte as SoporteFisico) : "PAPEL";
  return db.expedienteDocumental.create({
    data: {
      numero,
      asunto,
      descripcion: d.descripcion?.trim() || null,
      dependenciaId: d.dependenciaId,
      serieId: d.serieId || null,
      subserieId: d.subserieId || null,
      creadoPorId: d.creadoPorId,
      origenFisico: true,
      ...(apertura ? { fechaApertura: apertura } : {}),
      ubicacionId: d.ubicacionId || null,
      ubicacionDetalle: d.ubicacionDetalle?.trim().slice(0, 200) || null,
      ...(folios > 0
        ? { fisicos: { create: { orden: 1, titulo: "Contenido del expediente", soporte, numeroFolios: folios, ubicacionId: null, creadoPorId: d.creadoPorId } } }
        : {}),
    },
  });
}

/** Expedientes que se pueden poner en una caja: por número o asunto. */
export async function buscarExpedientesParaUbicar(q: string, soloSinLugar: boolean, limite = 15) {
  const texto = q.trim();
  if (texto.length < 2) return [];
  return db.expedienteDocumental.findMany({
    where: {
      origen: "SGDEA",
      bajaFisicaEn: null,
      ...(soloSinLugar ? { ubicacionId: null } : {}),
      OR: [{ numero: { contains: texto, mode: "insensitive" } }, { asunto: { contains: texto, mode: "insensitive" } }],
    },
    orderBy: { numero: "asc" },
    take: limite,
    select: {
      id: true, numero: true, asunto: true, estado: true, origenFisico: true,
      serie: { select: { codigo: true } },
      ubicacion: { select: { ruta: true } },
    },
  });
}

export const NOMBRE_TIPO = ETIQUETA_UBICACION;
export { SEPARADOR_RUTA };

function escaparLike(v: string): string {
  return v.replace(/[\\%_]/g, "\\$&");
}

export type ResultadoMover = { movidos: string[]; omitidos: { nombre: string; motivo: string }[]; destino: string };

/** Siguiente número libre entre los lugares del mismo tipo dentro de un lugar. */
async function siguienteNombre(parentId: string, tipo: TipoUbicacionArchivo): Promise<string> {
  const hermanos = await db.ubicacionArchivo.findMany({ where: { parentId, tipo }, select: { nombre: true } });
  const mayor = hermanos.reduce((m, h) => (/^\d+$/.test(h.nombre.trim()) ? Math.max(m, Number(h.nombre.trim())) : m), 0);
  return String(mayor + 1);
}

/** Pasa cajas (o estantes, carpetas…) a otro lugar —por ejemplo, las cajas sueltas a un estante de un armario— con todo lo que contienen. */
export async function moverLugares(ids: string[], destinoId: string): Promise<ResultadoMover> {
  const destino = await db.ubicacionArchivo.findUnique({ where: { id: destinoId }, select: { id: true, tipo: true, ruta: true, activa: true, bajaEn: true } });
  if (!destino) throw new Error("El lugar de destino no existe.");
  if (!destino.activa) throw new Error(destino.bajaEn ? "Ese lugar fue dado de baja." : "Ese lugar está desactivado.");
  const lista = [...new Set(ids.filter(Boolean))];
  if (lista.length === 0) throw new Error("Elija al menos una caja.");
  if (lista.length > 100) throw new Error("Se pueden mover hasta 100 lugares a la vez.");
  const movidos: string[] = [];
  const omitidos: { nombre: string; motivo: string }[] = [];
  for (const id of lista) {
    const u = await db.ubicacionArchivo.findUnique({ where: { id }, select: { id: true, tipo: true, nombre: true, ruta: true, parentId: true, bajaEn: true } });
    if (!u) continue;
    const etiqueta = `${ETIQUETA_UBICACION[u.tipo]} ${u.nombre}`;
    if (u.bajaEn) omitidos.push({ nombre: etiqueta, motivo: "fue dada de baja" });
    else if (u.id === destino.id || destino.ruta.startsWith(`${u.ruta}${SEPARADOR_RUTA}`)) omitidos.push({ nombre: etiqueta, motivo: "no puede ir dentro de sí misma" });
    else if (u.parentId === destino.id) omitidos.push({ nombre: etiqueta, motivo: "ya estaba allí" });
    else if (!tiposPermitidos(destino.tipo).includes(u.tipo)) omitidos.push({ nombre: etiqueta, motivo: `${ETIQUETA_UBICACION[u.tipo].toLowerCase()} no se puede poner dentro de ${ETIQUETA_UBICACION[destino.tipo].toLowerCase()}` });
    else {
      let nombre = u.nombre;
      let rutaNueva = `${destino.ruta}${SEPARADOR_RUTA}${segmentoRuta(u.tipo, nombre)}`;
      const repetido = await db.ubicacionArchivo.findFirst({ where: { ruta: { equals: rutaNueva, mode: "insensitive" } }, select: { id: true } });
      if (repetido) {
        nombre = await siguienteNombre(destino.id, u.tipo);
        rutaNueva = `${destino.ruta}${SEPARADOR_RUTA}${segmentoRuta(u.tipo, nombre)}`;
      }
      await db.$transaction(async (tx) => {
        await tx.ubicacionArchivo.update({ where: { id: u.id }, data: { parentId: destino.id, nombre, ruta: rutaNueva } });
        await tx.$executeRaw`UPDATE "UbicacionArchivo" SET "ruta" = ${rutaNueva} || substr("ruta", ${u.ruta.length + 1}) WHERE "ruta" LIKE ${escaparLike(u.ruta) + SEPARADOR_RUTA + "%"} ESCAPE '\\'`;
      });
      movidos.push(nombre === u.nombre ? etiqueta : `${etiqueta} (ahora ${ETIQUETA_UBICACION[u.tipo].toLowerCase()} ${nombre})`);
    }
  }
  return { movidos, omitidos, destino: destino.ruta };
}

/** Arma un armario de una vez: sus estantes y, en cada uno, sus cajas numeradas seguidas en todo el armario. */
export async function armarArmario(armarioId: string, estantes: number, cajasPorEstante: number) {
  const armario = await db.ubicacionArchivo.findUnique({ where: { id: armarioId }, select: { id: true, tipo: true, ruta: true, activa: true } });
  if (!armario || armario.tipo !== "ARMARIO") throw new Error("Solo se arma un armario.");
  if (!armario.activa) throw new Error("Ese armario está desactivado.");
  const e = Math.floor(Number(estantes));
  const c = Math.floor(Number(cajasPorEstante));
  if (!Number.isFinite(e) || e < 1 || e > 30) throw new Error("Indique entre 1 y 30 estantes.");
  if (!Number.isFinite(c) || c < 0 || c > 50) throw new Error("Indique entre 0 y 50 cajas por estante.");
  if (e * c > 300) throw new Error("Se pueden crear hasta 300 cajas a la vez.");
  const existentes = await db.ubicacionArchivo.findMany({ where: { tipo: "CAJA", ruta: { startsWith: `${armario.ruta}${SEPARADOR_RUTA}` } }, select: { nombre: true } });
  let numero = existentes.reduce((m, x) => (/^\d+$/.test(x.nombre.trim()) ? Math.max(m, Number(x.nombre.trim())) : m), 0);
  const creadosEstantes = await crearLugaresEnLote(armario.id, "ESTANTE", e);
  let cajas = 0;
  for (const est of creadosEstantes) {
    for (let i = 0; i < c; i++) {
      numero++;
      await crearUbicacion({ tipo: "CAJA", nombre: String(numero), parentId: est.id });
      cajas++;
    }
  }
  return { estantes: creadosEstantes.length, cajas };
}
