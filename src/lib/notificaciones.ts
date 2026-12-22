import type { TipoActividadPaso, TipoNotificacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { CARGOS_PLANEADOR, obtenerPermisosUsuario, puedePlanearVisitas } from "@/lib/permisos";
import { cargosEnTexto } from "@/lib/cargos";
import { expedienteEnEjecucion } from "@/lib/planeador";
import { esPasoDeRealizarVisita, pasoPermiteVisita, tipoActividadEfectivo } from "@/lib/temas-visita";
import { rangoTexto } from "@/lib/planeador-db";
import { avisarEnSegundoPlano, esEventoAviso, type EventoAviso, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje, plantillaDeEvento } from "@/lib/plantillas-correo-base";

type DatosNotificacion = { tipo: TipoNotificacion; clave: string; titulo: string; mensaje: string; enlace: string; expedienteId?: string };

export async function notificar(usuarioIds: string[], datos: DatosNotificacion, opciones: { reenviarCorreo?: boolean } = {}) {
  const destinatarios = [...new Set(usuarioIds)];
  if (destinatarios.length === 0) return;
  const previas = opciones.reenviarCorreo
    ? []
    : await db.notificacion.findMany({
        where: { clave: datos.clave, usuarioId: { in: destinatarios } },
        select: { usuarioId: true, resueltaEn: true, tipo: true, titulo: true, mensaje: true },
      });
  const porCorreo = destinatarios.filter((usuarioId) => {
    const p = previas.find((x) => x.usuarioId === usuarioId);
    return !p || p.resueltaEn !== null || p.tipo !== datos.tipo || p.titulo !== datos.titulo || p.mensaje !== datos.mensaje;
  });
  await db.$transaction(
    destinatarios.map((usuarioId) =>
      db.notificacion.upsert({
        where: { usuarioId_clave: { usuarioId, clave: datos.clave } },
        create: { usuarioId, ...datos },
        update: { tipo: datos.tipo, titulo: datos.titulo, mensaje: datos.mensaje, enlace: datos.enlace, leidaEn: null, resueltaEn: null },
      })
    )
  );
  const evento = eventoDeNotificacion(datos.tipo);
  if (!evento || porCorreo.length === 0) return;
  avisarEnSegundoPlano({
    evento,
    modulo: "TRAMITES",
    clave: `notificacion:${datos.clave}:${Date.now()}`,
    usuarioIds: porCorreo,
    ...mensajeDeNotificacion(evento, datos),
  });
}

export function eventoDeNotificacion(tipo: TipoNotificacion) {
  const evento = tipo === "EQUIPO_VISITA" ? "VISITA_PROGRAMADA" : tipo;
  return esEventoAviso(evento) ? evento : null;
}

export function mensajeDeNotificacion(evento: EventoAviso, datos: { titulo: string; mensaje: string; enlace: string }): Mensaje {
  const partes = datos.titulo.split(" · ");
  return componerMensaje(
    plantillaDeEvento(evento),
    { TITULO_AVISO: datos.titulo, MENSAJE: datos.mensaje, EXPEDIENTE: partes.length > 1 ? partes[partes.length - 1]! : "" },
    datos.enlace
  );
}

export async function resolverNotificaciones(where: { clave?: string; claveEmpiezaPor?: string; expedienteId?: string; tipo?: TipoNotificacion; excepto?: string }) {
  await db.notificacion.updateMany({
    where: {
      resueltaEn: null,
      ...(where.clave ? { clave: where.clave } : {}),
      ...(where.claveEmpiezaPor ? { clave: { startsWith: where.claveEmpiezaPor } } : {}),
      ...(where.excepto ? { NOT: { clave: where.excepto } } : {}),
      ...(where.expedienteId ? { expedienteId: where.expedienteId } : {}),
      ...(where.tipo ? { tipo: where.tipo } : {}),
    },
    data: { resueltaEn: new Date() },
  });
}

/**
 * Quienes programan las visitas de un tipo de trámite: administradores activos y, con acceso a ese
 * tipo, el Coordinador(a) de Evaluación, el Subdirector(a) SEYCA y quien tenga por perfil o por
 * excepción el permiso «tramites.planeador» con ACTUALIZAR (misma regla que puedePlanearVisitas).
 */
export async function planificadoresConAcceso(tramiteTipoId: string): Promise<string[]> {
  const conPermisoPlaneador = { funcionalidad: "tramites.planeador", acciones: { has: "ACTUALIZAR" } };
  const usuarios = await db.usuario.findMany({
    where: {
      activo: true,
      OR: [
        { rol: "ADMIN" },
        {
          tramitesAcceso: { some: { tramiteTipoId } },
          OR: [
            { cargoAsignaciones: { some: { cargo: { nombre: { in: CARGOS_PLANEADOR } } } } },
            { perfiles: { some: { perfil: { activo: true, permisos: { some: conPermisoPlaneador } } } } },
            { excepcionesPermiso: { some: { ...conPermisoPlaneador, tipo: "CONCEDER" } } },
          ],
        },
      ],
    },
    select: { id: true, rol: true, cargoAsignaciones: { where: { cargo: { nombre: { in: CARGOS_PLANEADOR } } }, select: { id: true } } },
  });
  const ids: string[] = [];
  for (const u of usuarios) {
    if (u.rol === "ADMIN" || u.cargoAsignaciones.length > 0) {
      ids.push(u.id);
      continue;
    }
    try {
      if (puedePlanearVisitas(await obtenerPermisosUsuario(u.id))) ids.push(u.id);
    } catch (error) {
      console.error("[avisos] No se pudieron leer los permisos del planificador", u.id, error);
    }
  }
  return ids;
}

/**
 * Personas que trabajan el paso de visita: las asignadas al expediente; si no hay nadie asignado,
 * quienes tienen el cargo del paso (según sus responsables) y acceso al tipo de trámite.
 */
export async function equipoDelPasoVisita(
  e: { tramiteTipoId: string; usuariosAsignados: { id: string }[] },
  responsables: string[]
): Promise<string[]> {
  if (e.usuariosAsignados.length > 0) return e.usuariosAsignados.map((u) => u.id);
  const cargos = cargosEnTexto(responsables.join(" | "));
  if (cargos.length === 0) return [];
  const usuarios = await db.usuario.findMany({
    where: {
      activo: true,
      rol: { not: "ADMIN" },
      tramitesAcceso: { some: { tramiteTipoId: e.tramiteTipoId } },
      cargoAsignaciones: { some: { cargo: { nombre: { in: cargos } } } },
    },
    select: { id: true },
  });
  return usuarios.map((u) => u.id);
}

export async function sincronizarAvisoVisita(expedienteId: string): Promise<void> {
  const e = await db.expediente.findUnique({
    where: { id: expedienteId },
    select: {
      id: true,
      numero: true,
      estado: true,
      archivado: true,
      pasoActualNumero: true,
      tramiteTipoId: true,
      tramiteTipo: { select: { nombre: true } },
      flujo: { select: { pasos: { select: { numero: true, titulo: true, descripcion: true, esDecision: true, tipoActividad: true, responsables: true } } } },
      visitasProgramadas: { select: { estado: true, fechaHora: true }, orderBy: { fechaHora: "desc" } },
      visitasTecnicas: { select: { pasoNumero: true } },
      usuariosAsignados: { select: { id: true } },
    },
  });
  if (!e) return;

  const prefijo = `visita-sin-programar:${e.id}:`;
  const clave = `${prefijo}${e.pasoActualNumero}`;
  const paso = e.flujo.pasos.find((p) => p.numero === e.pasoActualNumero);
  await sincronizarAvisoConcepto(e, paso);
  const requiere =
    expedienteEnEjecucion(e) &&
    !!paso &&
    pasoPermiteVisita(paso.titulo, paso.descripcion, paso.tipoActividad) &&
    !e.visitasProgramadas.some((v) => v.estado === "PROGRAMADA") &&
    !e.visitasTecnicas.some((v) => v.pasoNumero === e.pasoActualNumero);

  if (!requiere || !paso) {
    await resolverNotificaciones({ claveEmpiezaPor: prefijo });
    return;
  }

  await resolverNotificaciones({ claveEmpiezaPor: prefijo, excepto: clave });
  const noRealizada = e.visitasProgramadas[0]?.estado === "NO_REALIZADA";
  const realizar = esPasoDeRealizarVisita(paso);
  const pasoTexto = `paso ${paso.numero} (${paso.titulo.toLowerCase()})`;
  const planificadores = await planificadoresConAcceso(e.tramiteTipoId);
  const equipo = (await equipoDelPasoVisita(e, paso.responsables)).filter((id) => !planificadores.includes(id));
  await db.notificacion.updateMany({
    where: { clave, resueltaEn: null, usuarioId: { notIn: [...planificadores, ...equipo] } },
    data: { resueltaEn: new Date() },
  });
  await notificar(planificadores, {
    tipo: noRealizada ? "VISITA_NO_REALIZADA" : "VISITA_SIN_PROGRAMAR",
    clave,
    titulo: noRealizada ? `Reprogramar visita · ${e.numero}` : `Programar visita técnica · ${e.numero}`,
    mensaje: noRealizada
      ? `La última visita del trámite ${e.tramiteTipo.nombre} no se pudo realizar y está en el ${pasoTexto}. Debe reprogramarse.`
      : `El trámite ${e.tramiteTipo.nombre} llegó al ${pasoTexto} y requiere visita técnica. Asigne el personal y programe la visita.`,
    enlace: `/expedientes/${e.id}#planeador`,
    expedienteId: e.id,
  });
  await notificar(equipo, {
    tipo: noRealizada ? "VISITA_NO_REALIZADA" : "VISITA_SIN_PROGRAMAR",
    clave,
    titulo: `Visita técnica pendiente · ${e.numero}`,
    mensaje: noRealizada
      ? `La última visita del trámite ${e.tramiteTipo.nombre} no se pudo realizar y está en el ${pasoTexto}. La coordinación debe reprogramarla.`
      : `El trámite ${e.tramiteTipo.nombre} llegó al ${pasoTexto} y requiere visita técnica. ${
          realizar ? "Registre la hoja de visita antes de completar el paso." : "La coordinación debe programarla en el Planeador."
        }`,
    enlace: realizar ? `/expedientes/${e.id}#aviso-visita` : `/expedientes/${e.id}`,
    expedienteId: e.id,
  });
}

async function sincronizarAvisoConcepto(
  e: { id: string; numero: string; estado: string; archivado: boolean; tramiteTipo: { nombre: string }; usuariosAsignados: { id: string }[] },
  paso: { numero: number; titulo: string; descripcion: string; esDecision: boolean; tipoActividad: TipoActividadPaso | null } | undefined
) {
  const prefijo = `concepto-por-elaborar:${e.id}:`;
  if (!paso || !expedienteEnEjecucion(e) || tipoActividadEfectivo(paso) !== "CONCEPTO_TECNICO" || e.usuariosAsignados.length === 0) {
    await resolverNotificaciones({ claveEmpiezaPor: prefijo });
    return;
  }
  const clave = `${prefijo}${paso.numero}`;
  await resolverNotificaciones({ claveEmpiezaPor: prefijo, excepto: clave });
  await db.notificacion.updateMany({
    where: { clave, resueltaEn: null, usuarioId: { notIn: e.usuariosAsignados.map((u) => u.id) } },
    data: { resueltaEn: new Date() },
  });
  const yaAvisados = await db.notificacion.findMany({ where: { clave, resueltaEn: null }, select: { usuarioId: true } });
  const nuevos = e.usuariosAsignados.filter((u) => !yaAvisados.some((n) => n.usuarioId === u.id));
  if (nuevos.length === 0) return;
  await notificar(
    nuevos.map((u) => u.id),
    {
      tipo: "CONCEPTO_POR_ELABORAR",
      clave,
      titulo: `Elaborar concepto técnico · ${e.numero}`,
      mensaje: `El trámite ${e.tramiteTipo.nombre} llegó al paso ${paso.numero} (${paso.titulo.toLowerCase()}). Le corresponde elaborar el concepto técnico.`,
      enlace: `/expedientes/${e.id}`,
      expedienteId: e.id,
    }
  );
}

const TEXTO_AVISO_PROFESIONAL: Record<"VISITA_PROGRAMADA" | "VISITA_REPROGRAMADA" | "VISITA_CANCELADA", { titulo: string; verbo: string }> = {
  VISITA_PROGRAMADA: { titulo: "Visita técnica asignada", verbo: "Se le programó la visita técnica" },
  VISITA_REPROGRAMADA: { titulo: "Visita técnica reprogramada", verbo: "Se reprogramó su visita técnica" },
  VISITA_CANCELADA: { titulo: "Visita técnica cancelada", verbo: "Se canceló su visita técnica" },
};

export async function avisarProfesionalVisita(
  visitaId: string,
  tipo: "VISITA_PROGRAMADA" | "VISITA_REPROGRAMADA" | "VISITA_CANCELADA",
  actorId: string
) {
  const v = await db.visitaProgramada.findUnique({
    where: { id: visitaId },
    select: {
      id: true,
      profesionalId: true,
      fechaHora: true,
      fechaHoraFin: true,
      lugar: true,
      motivoCambio: true,
      participantes: { select: { usuarioId: true } },
      expediente: { select: { id: true, numero: true, tramiteTipo: { select: { nombre: true } } } },
    },
  });
  if (!v) return;
  const clave = `visita:${v.id}`;
  const equipo = v.participantes.map((p) => p.usuarioId).filter((u) => u !== v.profesionalId && u !== actorId);
  if (equipo.length > 0) {
    const texto = TEXTO_AVISO_PROFESIONAL[tipo];
    await notificar(equipo, {
      tipo,
      clave: `equipo-visita:${v.id}`,
      titulo: `${texto.titulo} · ${v.expediente.numero}`,
      mensaje: `Visita del equipo en que participa (${v.expediente.tramiteTipo.nombre}): ${rangoTexto(v.fechaHora, v.fechaHoraFin)}, ${v.lugar}.${
        tipo === "VISITA_CANCELADA" && v.motivoCambio ? ` Motivo: ${v.motivoCambio}` : ""
      }`,
      enlace: tipo === "VISITA_CANCELADA" ? `/planeador` : `/expedientes/${v.expediente.id}/visitas/${v.id}`,
      expedienteId: v.expediente.id,
    });
  }
  if (v.profesionalId === actorId) {
    await resolverNotificaciones({ clave });
    return;
  }
  const texto = TEXTO_AVISO_PROFESIONAL[tipo];
  await notificar([v.profesionalId], {
    tipo,
    clave,
    titulo: `${texto.titulo} · ${v.expediente.numero}`,
    mensaje: `${texto.verbo} del trámite ${v.expediente.tramiteTipo.nombre}: ${rangoTexto(v.fechaHora, v.fechaHoraFin)}, ${v.lugar}.${
      tipo === "VISITA_CANCELADA" && v.motivoCambio ? ` Motivo: ${v.motivoCambio}` : ""
    }`,
    enlace: tipo === "VISITA_CANCELADA" ? `/expedientes/${v.expediente.id}#planeador` : `/expedientes/${v.expediente.id}/visitas/${v.id}`,
    expedienteId: v.expediente.id,
  });
}

/**
 * Tipos de aviso que NO van al «Buzón de visitas» del planeador: tienen su propio lugar
 * (la solicitud de VITAL se gestiona en /vital y sale aparte en la campana).
 */
export const TIPOS_FUERA_DEL_BUZON: TipoNotificacion[] = ["VITAL_NUEVA"];

export async function contarNoLeidas(usuarioId: string): Promise<number> {
  return db.notificacion.count({ where: { usuarioId, leidaEn: null, resueltaEn: null, tipo: { notIn: TIPOS_FUERA_DEL_BUZON } } });
}

export async function avisarConceptoVisita(solicitudId: string, actorId: string, rechazo?: string): Promise<void> {
  const s = await db.solicitudFirma.findUnique({ where: { id: solicitudId }, select: { documentoExpedienteId: true } });
  if (!s?.documentoExpedienteId) return;
  const vt = await db.visitaTecnica.findUnique({
    where: { documentoConceptoId: s.documentoExpedienteId },
    select: {
      conceptoNumero: true,
      finalizadaPorId: true,
      expedienteId: true,
      expediente: { select: { numero: true } },
      visitaProgramada: { select: { id: true, profesionalId: true, participantes: { where: { rol: "ELABORA" }, select: { usuarioId: true } } } },
      documentoConcepto: { select: { solicitudesFirma: { where: { rol: { not: "LECTURA" } }, select: { estado: true } } } },
    },
  });
  const v = vt?.visitaProgramada;
  if (!vt || !v) return;
  const destinatarios = [v.profesionalId, ...v.participantes.map((p) => p.usuarioId), ...(vt.finalizadaPorId ? [vt.finalizadaPorId] : [])].filter((u) => u !== actorId);
  const base = { clave: `concepto:${v.id}`, enlace: `/expedientes/${vt.expedienteId}/visitas/${v.id}/formato`, expedienteId: vt.expedienteId };
  if (rechazo !== undefined) {
    await notificar(destinatarios, {
      ...base,
      tipo: "CONCEPTO_RECHAZADO",
      titulo: `Concepto ${vt.conceptoNumero} rechazado · ${vt.expediente.numero}`,
      mensaje: `Se rechazó la firma del concepto técnico: ${rechazo} Quien planea las visitas puede reabrirlo para corrección.`,
    });
    return;
  }
  const firmas = vt.documentoConcepto?.solicitudesFirma ?? [];
  if (firmas.length === 0 || firmas.some((f) => f.estado !== "COMPLETADA")) return;
  await notificar(destinatarios, {
    ...base,
    tipo: "CONCEPTO_FIRMADO",
    titulo: `Concepto ${vt.conceptoNumero} firmado · ${vt.expediente.numero}`,
    mensaje: "Todas las personas del equipo firmaron o dieron visto bueno al concepto técnico.",
  });
}
