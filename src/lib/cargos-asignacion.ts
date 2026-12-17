import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { registrarAuditoria } from "@/lib/auditoria";
import { subir } from "@/lib/almacen";
import { nombreArchivo } from "@/lib/carpetas-almacen";
import { esCargoDePlanta } from "@/lib/denominacion-empleo";
import {
  CARGOS_UNICOS,
  CLAVES_CARGO_UNICO,
  cargoDePersona,
  cargosAlAplicar,
  debeAplicarse,
  debeTerminar,
  errorDatosAsignacion,
  esCargoUnico,
  fechaSola,
  filtroTitulares,
  hoyColombia,
  nombreCargo,
  textoActoCargo,
  type CargoDePersona,
  type DatosAsignacionCargo,
  type EstadoAnteriorCargo,
} from "@/lib/cargos-unicos";

const BUCKET = "documentos";
const PDF_MAX_BYTES = 20 * 1024 * 1024;
const SELECT_CARGO = {
  id: true,
  nombre: true,
  denominacionEmpleo: true,
  denominacionComplemento: true,
  denominacionEncargo: true,
  actoAdministrativoCargo: true,
  dependenciaId: true,
} as const;

/**
 * Para la ficha del usuario (crear, guardar, reactivar): ¿ya hay otra persona activa con este cargo único? Generaliza la
 * regla del Director General: uno solo, titular o encargado.
 */
export async function errorCargoUnico(denominacion: string | null | undefined, dependenciaId: string | null | undefined, usuarioId?: string | null) {
  if (!esCargoUnico(denominacion)) return null;
  const otro = await db.usuario.findFirst({
    where: { ...filtroTitulares(denominacion, dependenciaId ?? null), ...(usuarioId ? { id: { not: usuarioId } } : {}) },
    select: { nombre: true, dependencia: { select: { nombre: true } } },
  });
  if (!otro) return null;
  const donde = CARGOS_UNICOS[denominacion] === "ENTIDAD" ? "en la entidad" : `en ${otro.dependencia?.nombre ?? "esa dependencia"}`;
  return `Ya hay un ${nombreCargo(denominacion)} activo ${donde}: ${otro.nombre}. Solo puede haber uno, titular o encargado: registre el cambio en Usuarios → Cargos y encargos.`;
}

/**
 * Asignar un cargo único desde la ficha (crear o editar el usuario): se puede si nadie más lo tiene en esa dependencia (o
 * en la entidad, para el Director y el Secretario General) y con el acto administrativo escrito (tipo, número y año). Si
 * ya lo tiene otra persona, el reemplazo o el encargo se hacen en Cargos y encargos, con el PDF (ajuste del usuario,
 * 17-dic-2026: la restricción es por cargo y dependencia a la vez).
 */
export async function errorCargoUnicoEnFicha(p: { denominacion: string | null | undefined; dependenciaId: string | null | undefined; usuarioId?: string | null; acto: string | null | undefined }) {
  if (!esCargoUnico(p.denominacion)) return null;
  if (CARGOS_UNICOS[p.denominacion] === "DEPENDENCIA" && !p.dependenciaId) return `Para el cargo de ${nombreCargo(p.denominacion)} elija la dependencia.`;
  const ocupado = await errorCargoUnico(p.denominacion, p.dependenciaId, p.usuarioId);
  if (ocupado) return ocupado;
  if (!p.acto?.trim()) return `Para asignar el cargo de ${nombreCargo(p.denominacion)} escriba el acto administrativo del cargo (tipo, número y año).`;
  return null;
}

/** Deja en la auditoría la asignación de un cargo único hecha desde la ficha. */
export async function auditarCargoDesdeFicha(p: { actorId: string; actorNombre: string; usuarioNombre: string; denominacion: string; encargo: boolean; dependenciaId: string | null; acto: string | null }) {
  const dep = p.dependenciaId ? await db.dependencia.findUnique({ where: { id: p.dependenciaId }, select: { nombre: true } }) : null;
  await registrarAuditoria({
    tipo: "CARGO_ASIGNADO",
    descripcion: `${p.actorNombre} asignó desde la ficha a ${p.usuarioNombre} el cargo de ${nombreCargo(p.denominacion)}${p.encargo ? " (E)" : ""}${dep ? ` de ${dep.nombre}` : ""} (${p.acto ?? "sin acto"}).`,
    usuarioId: p.actorId,
  });
}

type Pdf = { contenido: Buffer; nombre: string };

function errorPdf(pdf: Pdf): string | null {
  if (pdf.contenido.length === 0) return "Adjunte el PDF del acto administrativo.";
  if (pdf.contenido.length > PDF_MAX_BYTES) return "El PDF del acto administrativo supera 20 MB.";
  if (pdf.contenido.subarray(0, 5).toString("latin1") !== "%PDF-") return "El acto administrativo debe ser un PDF.";
  return null;
}

/**
 * Registra un nombramiento o un encargo. Si ya rige (fecha desde hoy o antes), lo aplica de una vez; si no, queda
 * programado y lo aplica el proceso diario.
 */
export async function registrarAsignacionCargo(datos: DatosAsignacionCargo, pdf: Pdf, actorId: string, ahora: Date = new Date()) {
  const error = errorDatosAsignacion(datos) ?? errorPdf(pdf);
  if (error) throw new Error(error);
  const denominacion = datos.denominacion as keyof typeof CARGOS_UNICOS;
  const [persona, dependencia] = await Promise.all([
    db.usuario.findUnique({ where: { id: datos.usuarioId }, select: { ...SELECT_CARGO, activo: true } }),
    db.dependencia.findUnique({ where: { id: datos.dependenciaId }, select: { id: true, nombre: true, activo: true } }),
  ]);
  if (!persona || !persona.activo) throw new Error("La persona no existe o su cuenta no está habilitada.");
  if (!dependencia || !dependencia.activo) throw new Error("La dependencia no existe o está inactiva.");
  if (persona.denominacionEmpleo && !esCargoDePlanta(persona.denominacionEmpleo)) {
    throw new Error(`${persona.nombre} figura como contratista, judicante o practicante: un cargo único es de planta.`);
  }
  // Si la persona ya tiene el cargo, el nombramiento lo regulariza: queda su acto y, si había otra persona con el mismo
  // cargo (fichas anteriores a este control), esa lo deja.
  const mismoCargo: Prisma.AsignacionCargoWhereInput =
    CARGOS_UNICOS[denominacion] === "ENTIDAD" ? { denominacion } : { denominacion, dependenciaId: datos.dependenciaId };
  const pendiente = await db.asignacionCargo.findFirst({
    where: { ...mismoCargo, OR: [{ estado: "PROGRAMADA" }, { estado: "VIGENTE", tipo: "ENCARGO" }] },
    select: { tipo: true, estado: true, usuario: { select: { nombre: true } } },
  });
  if (pendiente) {
    throw new Error(
      `Ya hay ${pendiente.tipo === "ENCARGO" ? "un encargo" : "un nombramiento"} ${pendiente.estado === "PROGRAMADA" ? "programado" : "vigente"} para este cargo (${pendiente.usuario.nombre}). Anúlelo o espere a que termine antes de registrar otro.`
    );
  }

  const actoFecha = fechaSola(datos.actoFecha);
  const id = randomUUID().replace(/-/g, "").slice(0, 25);
  const ruta = `cargos/${actoFecha.getUTCFullYear()}/${id}-${nombreArchivo(pdf.nombre || "acto.pdf")}`;
  await subir(BUCKET, ruta, pdf.contenido, "application/pdf");
  const asignacion = await db.asignacionCargo.create({
    data: {
      id,
      tipo: datos.tipo,
      denominacion,
      dependenciaId: datos.dependenciaId,
      usuarioId: datos.usuarioId,
      actoTipo: datos.actoTipo,
      actoNumero: datos.actoNumero.trim(),
      actoFecha,
      desde: fechaSola(datos.desde),
      hasta: datos.hasta ? fechaSola(datos.hasta) : null,
      pdfStoragePath: ruta,
      pdfNombre: pdf.nombre || "acto.pdf",
      pdfHash: createHash("sha256").update(pdf.contenido).digest("hex"),
      registradaPorId: actorId,
    },
  });
  const acto = textoActoCargo(datos.actoTipo, datos.actoNumero, actoFecha);
  if (debeAplicarse(asignacion, hoyColombia(ahora))) {
    await aplicarAsignacionCargo(asignacion.id, actorId);
    return { id: asignacion.id, aplicada: true };
  }
  await registrarAuditoria({
    tipo: "CARGO_ASIGNADO",
    descripcion: `Programó ${datos.tipo === "ENCARGO" ? "el encargo" : "el nombramiento"} de ${persona.nombre} como ${nombreCargo(denominacion)} de ${dependencia.nombre} desde el ${datos.desde}${datos.hasta ? ` hasta el ${datos.hasta}` : ""} (${acto}).`,
    usuarioId: actorId,
  });
  return { id: asignacion.id, aplicada: false };
}

const historial = (tx: Prisma.TransactionClient, u: CargoDePersona & { id: string }, cambiadoPorId: string | null) =>
  tx.historialCargo.create({
    data: {
      usuarioId: u.id,
      denominacionEmpleo: u.denominacionEmpleo,
      denominacionComplemento: u.denominacionComplemento,
      denominacionEncargo: u.denominacionEncargo,
      actoAdministrativoCargo: u.actoAdministrativoCargo,
      cambiadoPorId,
    },
  });

/**
 * Aplica una asignación programada en un solo paso: el saliente (o el titular, en un encargo) deja el cargo y lo recibe
 * la persona nueva. Guarda el cargo anterior de los dos (HistorialCargo y estadoAnterior) y lo deja en la auditoría.
 */
export async function aplicarAsignacionCargo(id: string, actorId: string | null) {
  const r = await db.$transaction(async (tx) => {
    const a = await tx.asignacionCargo.findUnique({ where: { id }, include: { dependencia: { select: { nombre: true } } } });
    if (!a || a.estado !== "PROGRAMADA" || !esCargoUnico(a.denominacion)) return null;
    const persona = await tx.usuario.findUnique({ where: { id: a.usuarioId }, select: { ...SELECT_CARGO, activo: true } });
    if (!persona || !persona.activo) throw new Error("La persona ya no está habilitada.");
    const titulares = await tx.usuario.findMany({
      where: { ...filtroTitulares(a.denominacion, a.dependenciaId), id: { not: a.usuarioId } },
      select: SELECT_CARGO,
    });
    if (a.tipo === "ENCARGO" && titulares.length > 1) {
      throw new Error(`Hay ${titulares.length} personas con este cargo: deje solo al titular antes de aplicar el encargo.`);
    }
    const acto = textoActoCargo(a.actoTipo, a.actoNumero, a.actoFecha);
    const cambio = cargosAlAplicar({ tipo: a.tipo, denominacion: a.denominacion, dependenciaId: a.dependenciaId, acto });
    const estadoAnterior: EstadoAnteriorCargo = { nuevo: cargoDePersona(persona), anterior: titulares[0] ? cargoDePersona(titulares[0]) : null };

    for (const t of titulares) {
      await historial(tx, t, actorId);
      await tx.usuario.update({ where: { id: t.id }, data: cambio.anterior });
    }
    await historial(tx, persona, actorId);
    await tx.usuario.update({ where: { id: persona.id }, data: cambio.nuevo });
    if (a.tipo === "NOMBRAMIENTO") {
      // El nombramiento anterior del mismo cargo queda terminado: lo reemplaza este.
      await tx.asignacionCargo.updateMany({
        where: {
          id: { not: a.id },
          tipo: "NOMBRAMIENTO",
          estado: "VIGENTE",
          denominacion: a.denominacion,
          ...(CARGOS_UNICOS[a.denominacion] === "ENTIDAD" ? {} : { dependenciaId: a.dependenciaId }),
        },
        data: { estado: "TERMINADA", terminadaEn: new Date(), observacion: `Reemplazado por el nombramiento de ${persona.nombre}.` },
      });
    }
    await tx.asignacionCargo.update({
      where: { id: a.id },
      data: { estado: "VIGENTE", aplicadaEn: new Date(), anteriorId: titulares[0]?.id ?? null, estadoAnterior },
    });
    return { a, persona, titulares, acto };
  });
  if (!r) return false;
  const { a, persona, titulares, acto } = r;
  const sale = titulares.map((t) => t.nombre).join(" y ");
  await registrarAuditoria({
    tipo: "CARGO_ASIGNADO",
    descripcion:
      a.tipo === "ENCARGO"
        ? `Encargo: ${persona.nombre} queda como ${nombreCargo(a.denominacion)} (E) de ${a.dependencia.nombre} hasta el ${a.hasta?.toISOString().slice(0, 10)}${sale ? `; ${sale} lo deja mientras dure` : ""} (${acto}).`
        : `Nombramiento: ${persona.nombre} queda como ${nombreCargo(a.denominacion)} de ${a.dependencia.nombre}${sale ? `; ${sale} deja el cargo` : ""} (${acto}). Las firmas pendientes se quedan con quien estaban.`,
    usuarioId: actorId,
  });
  return true;
}

const mismoCargoDe = (u: CargoDePersona, c: CargoDePersona) =>
  u.denominacionEmpleo === c.denominacionEmpleo && u.dependenciaId === c.dependenciaId && u.denominacionEncargo === c.denominacionEncargo;

/**
 * Termina un encargo: el encargado vuelve a su cargo anterior y el titular recupera el suyo. Si alguno cambió a mano
 * mientras tanto, a ese no se le toca y queda anotado.
 */
export async function terminarEncargoCargo(id: string, actorId: string | null, motivo?: string) {
  const r = await db.$transaction(async (tx) => {
    const a = await tx.asignacionCargo.findUnique({ where: { id }, include: { dependencia: { select: { nombre: true } } } });
    if (!a || a.estado !== "VIGENTE" || a.tipo !== "ENCARGO" || !esCargoUnico(a.denominacion)) return null;
    const previo = a.estadoAnterior as EstadoAnteriorCargo | null;
    const acto = textoActoCargo(a.actoTipo, a.actoNumero, a.actoFecha);
    const comoQuedo = cargosAlAplicar({ tipo: "ENCARGO", denominacion: a.denominacion, dependenciaId: a.dependenciaId, acto });
    const notas: string[] = [];
    const encargado = await tx.usuario.findUnique({ where: { id: a.usuarioId }, select: SELECT_CARGO });
    if (encargado && previo && mismoCargoDe(encargado, comoQuedo.nuevo)) {
      await historial(tx, encargado, actorId);
      await tx.usuario.update({ where: { id: encargado.id }, data: previo.nuevo });
    } else if (encargado) {
      notas.push(`${encargado.nombre} ya no tenía el cargo (E): no se le cambió nada.`);
    }
    let titular: { nombre: string } | null = null;
    if (a.anteriorId && previo?.anterior) {
      const t = await tx.usuario.findUnique({ where: { id: a.anteriorId }, select: { ...SELECT_CARGO, activo: true } });
      const otro = await tx.usuario.findFirst({ where: { ...filtroTitulares(a.denominacion, a.dependenciaId), id: { notIn: [a.anteriorId, a.usuarioId] } }, select: { nombre: true } });
      if (t && t.activo && t.denominacionEmpleo === null && !otro) {
        await historial(tx, t, actorId);
        await tx.usuario.update({ where: { id: t.id }, data: previo.anterior });
        titular = t;
      } else if (t) {
        notas.push(`${t.nombre} no recuperó el cargo: ${otro ? `ya lo tiene ${otro.nombre}` : !t.activo ? "su cuenta no está habilitada" : "su ficha cambió durante el encargo"}.`);
      }
    }
    const observacion = [motivo ? `Terminado antes de la fecha: ${motivo}` : null, ...notas].filter(Boolean).join(" ") || null;
    await tx.asignacionCargo.update({ where: { id: a.id }, data: { estado: "TERMINADA", terminadaEn: new Date(), observacion } });
    return { a, encargado, titular, acto, observacion };
  });
  if (!r) return false;
  const { a, encargado, titular, acto, observacion } = r;
  await registrarAuditoria({
    tipo: "CARGO_DEVUELTO",
    descripcion: `Terminó el encargo de ${encargado?.nombre ?? "la persona"} como ${nombreCargo(a.denominacion)} de ${a.dependencia.nombre} (${acto})${titular ? `; ${titular.nombre} recupera el cargo` : ""}.${observacion ? ` ${observacion}` : ""}`,
    usuarioId: actorId,
  });
  return true;
}

/** Anula una asignación programada que todavía no se aplicó. */
export async function anularAsignacionCargo(id: string, actorId: string, motivo: string) {
  if (motivo.trim().length < 5) throw new Error("Escriba el motivo de la anulación.");
  const a = await db.asignacionCargo.findUnique({ where: { id }, include: { usuario: { select: { nombre: true } }, dependencia: { select: { nombre: true } } } });
  if (!a || a.estado !== "PROGRAMADA") throw new Error("Solo se anula una asignación programada que no ha empezado a regir.");
  await db.asignacionCargo.update({ where: { id }, data: { estado: "ANULADA", terminadaEn: new Date(), observacion: `Anulada: ${motivo.trim()}` } });
  await registrarAuditoria({
    tipo: "CARGO_DEVUELTO",
    descripcion: `Anuló ${a.tipo === "ENCARGO" ? "el encargo" : "el nombramiento"} programado de ${a.usuario.nombre} como ${nombreCargo(a.denominacion)} de ${a.dependencia.nombre}: ${motivo.trim()}.`,
    usuarioId: actorId,
  });
}

/**
 * Proceso diario: aplica las asignaciones programadas que ya rigen y termina los encargos vencidos (el día siguiente a su
 * fecha de fin). Si una falla, la deja anotada y sigue con las demás.
 */
export async function procesarCargosDelDia(ahora: Date = new Date()) {
  const hoy = hoyColombia(ahora);
  const errores: string[] = [];
  let aplicadas = 0;
  let terminadas = 0;
  const pendientes = await db.asignacionCargo.findMany({
    where: { OR: [{ estado: "PROGRAMADA", desde: { lte: hoy } }, { estado: "VIGENTE", tipo: "ENCARGO", hasta: { lt: hoy } }] },
    orderBy: { desde: "asc" },
    select: { id: true, estado: true, tipo: true, desde: true, hasta: true },
  });
  // Primero se terminan los encargos vencidos: así un encargo nuevo que empieza hoy encuentra al titular en su cargo.
  for (const a of pendientes.filter((x) => debeTerminar(x, hoy))) {
    try {
      if (await terminarEncargoCargo(a.id, null)) terminadas++;
    } catch (err) {
      errores.push(`${a.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  for (const a of pendientes.filter((x) => debeAplicarse(x, hoy))) {
    try {
      if (await aplicarAsignacionCargo(a.id, null)) aplicadas++;
    } catch (err) {
      const mensaje = err instanceof Error ? err.message : String(err);
      errores.push(`${a.id}: ${mensaje}`);
      await db.asignacionCargo.update({ where: { id: a.id }, data: { observacion: `No se pudo aplicar: ${mensaje}` } }).catch(() => {});
    }
  }
  return { ok: errores.length === 0, aplicadas, terminadas, errores };
}

/** Quiénes ocupan hoy los cargos únicos, por dependencia; marca dónde hay más de uno. */
export async function titularesActuales() {
  const usuarios = await db.usuario.findMany({
    where: { activo: true, denominacionEmpleo: { in: CLAVES_CARGO_UNICO } },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, denominacionEmpleo: true, denominacionEncargo: true, actoAdministrativoCargo: true, dependencia: { select: { id: true, nombre: true } } },
  });
  const grupos = new Map<string, { cargo: string; dependencia: string; personas: typeof usuarios }>();
  for (const u of usuarios) {
    const cargo = u.denominacionEmpleo as keyof typeof CARGOS_UNICOS;
    const entidad = CARGOS_UNICOS[cargo] === "ENTIDAD";
    const clave = entidad ? cargo : `${cargo}:${u.dependencia?.id ?? "-"}`;
    const g = grupos.get(clave) ?? { cargo, dependencia: entidad ? "Entidad" : (u.dependencia?.nombre ?? "Sin dependencia"), personas: [] };
    g.personas.push(u);
    grupos.set(clave, g);
  }
  return [...grupos.values()].sort((x, y) => x.dependencia.localeCompare(y.dependencia, "es") || x.cargo.localeCompare(y.cargo));
}

export function asignacionesRecientes(take = 60) {
  return db.asignacionCargo.findMany({
    orderBy: { createdAt: "desc" },
    take,
    include: {
      usuario: { select: { nombre: true } },
      anterior: { select: { nombre: true } },
      registradaPor: { select: { nombre: true } },
      dependencia: { select: { nombre: true } },
    },
  });
}
