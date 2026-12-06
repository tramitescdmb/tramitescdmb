// GECON · Avisos por correo de las solicitudes de prestación de servicios (radicada, devuelta y aceptada).
// Salen solo si el evento está activo en Administración → Correo (matriz de notificaciones), como los demás avisos.

import { db } from "@/lib/db";
import { claveMatriz, programarAvisos, type Aviso, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";

const LARGO_OBJETO = 220;

export function resumirObjeto(objeto: string): string {
  const t = objeto.replace(/\s+/g, " ").trim();
  return t.length > LARGO_OBJETO ? `${t.slice(0, LARGO_OBJETO - 1).trimEnd()}…` : t;
}

export function rutaSolicitud(expedienteId: string): string {
  return `/contratacion/prestacion-servicios/${expedienteId}`;
}

export function rutaExpedienteContractual(expedienteId: string): string {
  return `/contratacion/expedientes/${expedienteId}`;
}

/** Portal del oferente: su invitación, su propuesta y sus documentos (E5). */
export function rutaPropuesta(expedienteId: string): string {
  return `/contratacion/propuesta/${expedienteId}`;
}

type Base = { solicitud: string; objeto: string; ruta: string };

export function mensajeSolicitudRadicada(d: Base & { quien: string; dependencia: string; deNuevo: boolean }): Mensaje {
  return componerMensaje(
    "SOLICITUD_RADICADA",
    { QUIEN: d.quien, DEPENDENCIA: d.dependencia, SOLICITUD: d.solicitud, OBJETO: resumirObjeto(d.objeto), DE_NUEVO: d.deNuevo ? "sí" : "" },
    d.ruta
  );
}

export function mensajeSolicitudDevuelta(d: Base & { quien: string; motivo: string }): Mensaje {
  return componerMensaje("SOLICITUD_DEVUELTA", { QUIEN: d.quien, SOLICITUD: d.solicitud, OBJETO: resumirObjeto(d.objeto), MOTIVO: d.motivo.trim() }, d.ruta);
}

export function mensajeSolicitudAceptada(d: Base & { expediente: string; codigoProceso: string | null; profesional: string }): Mensaje {
  return componerMensaje(
    "SOLICITUD_ACEPTADA",
    { SOLICITUD: d.solicitud, OBJETO: resumirObjeto(d.objeto), EXPEDIENTE: d.expediente, CODIGO_PROCESO: d.codigoProceso ?? "", PROFESIONAL: d.profesional },
    d.ruta
  );
}

/** A quién le llega cada aviso, sin quien hizo la acción. */
export function destinatariosSinActor(ids: (string | null | undefined)[], actorId: string): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id) && id !== actorId))];
}

/** Servidores designados activos, con el módulo GECON y el rol vigente. */
export async function servidoresDesignados(): Promise<string[]> {
  const filas = await db.usuario.findMany({
    where: {
      activo: true,
      rolesContratacion: { has: "SERVIDOR_DESIGNADO" },
      modulosAcceso: { has: "GECON" },
      OR: [{ rolContratacionVigenteHasta: null }, { rolContratacionVigenteHasta: { gte: new Date() } }],
    },
    select: { id: true },
  });
  return filas.map((f) => f.id);
}

async function nombreDe(usuarioId: string): Promise<string> {
  return (await db.usuario.findUnique({ where: { id: usuarioId }, select: { nombre: true } }))?.nombre ?? "Un usuario";
}

type DatosSolicitudAviso = {
  expedienteId: string;
  numeroSolicitud: string;
  objeto: string;
  dependencia: string;
  creadaPorId: string;
};

export function avisarSolicitudRadicada(s: DatosSolicitudAviso & { vecesDevuelta: number }, actorId: string) {
  programarAvisos([claveMatriz("GECON", "SOLICITUD_RADICADA")], async (): Promise<Aviso | null> => {
    const usuarioIds = destinatariosSinActor(await servidoresDesignados(), actorId);
    if (usuarioIds.length === 0) return null;
    return {
      ...mensajeSolicitudRadicada({
        quien: await nombreDe(actorId),
        dependencia: s.dependencia,
        solicitud: s.numeroSolicitud,
        objeto: s.objeto,
        deNuevo: s.vecesDevuelta > 0,
        ruta: rutaSolicitud(s.expedienteId),
      }),
      evento: "SOLICITUD_RADICADA",
      modulo: "GECON",
      clave: `solicitud-radicada:${s.expedienteId}:${s.vecesDevuelta}`,
      usuarioIds,
    };
  });
}

export function avisarSolicitudDevuelta(s: DatosSolicitudAviso & { vecesDevuelta: number; motivo: string }, actorId: string) {
  programarAvisos([claveMatriz("GECON", "SOLICITUD_DEVUELTA")], async (): Promise<Aviso | null> => {
    const usuarioIds = destinatariosSinActor([s.creadaPorId], actorId);
    if (usuarioIds.length === 0) return null;
    return {
      ...mensajeSolicitudDevuelta({ quien: await nombreDe(actorId), solicitud: s.numeroSolicitud, objeto: s.objeto, motivo: s.motivo, ruta: rutaSolicitud(s.expedienteId) }),
      evento: "SOLICITUD_DEVUELTA",
      modulo: "GECON",
      clave: `solicitud-devuelta:${s.expedienteId}:${s.vecesDevuelta}`,
      usuarioIds,
    };
  });
}

export function avisarSolicitudAceptada(
  s: DatosSolicitudAviso & { numero: string; codigoProceso: string | null; profesionalId: string; profesional: string },
  actorId: string
) {
  programarAvisos([claveMatriz("GECON", "SOLICITUD_ACEPTADA")], async (): Promise<Aviso | null> => {
    const usuarioIds = destinatariosSinActor([s.creadaPorId, s.profesionalId], actorId);
    if (usuarioIds.length === 0) return null;
    return {
      ...mensajeSolicitudAceptada({
        solicitud: s.numeroSolicitud,
        objeto: s.objeto,
        expediente: s.numero,
        codigoProceso: s.codigoProceso,
        profesional: s.profesional,
        ruta: rutaExpedienteContractual(s.expedienteId),
      }),
      evento: "SOLICITUD_ACEPTADA",
      modulo: "GECON",
      clave: `solicitud-aceptada:${s.expedienteId}`,
      usuarioIds,
    };
  });
}

/** Muestra para el correo de prueba de Administración → Correo: la última solicitud real o datos de ejemplo. */
export async function muestraSolicitud(evento: "SOLICITUD_RADICADA" | "SOLICITUD_DEVUELTA" | "SOLICITUD_ACEPTADA", quien: string): Promise<{ mensaje: Mensaje; referencia: string | null }> {
  const estado = evento === "SOLICITUD_ACEPTADA" ? "ACEPTADA" : evento === "SOLICITUD_DEVUELTA" ? "DEVUELTA" : "RADICADA";
  const s = await db.solicitudContrato.findFirst({
    where: { estado, expediente: { eliminado: false } },
    orderBy: { updatedAt: "desc" },
    select: {
      expedienteId: true,
      motivoDevolucion: true,
      vecesDevuelta: true,
      expediente: {
        select: {
          numero: true,
          codigoProceso: true,
          objeto: true,
          dependenciaSolicitante: { select: { nombre: true } },
          asignados: { take: 1, orderBy: { asignadoEn: "asc" }, select: { usuario: { select: { nombre: true } } } },
        },
      },
    },
  });
  const e = s?.expediente;
  // Al aceptarla, la solicitud toma el número del expediente: su número provisional ya no se conoce.
  const solicitud = estado === "ACEPTADA" ? "" : (e?.numero ?? "SOL-2026-EJEMPLO");
  const objeto = e?.objeto ?? "Objeto de ejemplo: apoyo profesional en la evaluación de trámites ambientales";
  const ruta = s ? (estado === "ACEPTADA" ? rutaExpedienteContractual(s.expedienteId) : rutaSolicitud(s.expedienteId)) : "/contratacion/prestacion-servicios";
  const referencia = e?.numero ?? null;
  if (evento === "SOLICITUD_RADICADA") {
    return {
      referencia,
      mensaje: mensajeSolicitudRadicada({ quien, dependencia: e?.dependenciaSolicitante?.nombre ?? "Dependencia de ejemplo", solicitud, objeto, deNuevo: (s?.vecesDevuelta ?? 0) > 0, ruta }),
    };
  }
  if (evento === "SOLICITUD_DEVUELTA") {
    return { referencia, mensaje: mensajeSolicitudDevuelta({ quien, solicitud, objeto, motivo: s?.motivoDevolucion || "Falta la tarjeta profesional del oferente.", ruta }) };
  }
  return {
    referencia,
    mensaje: mensajeSolicitudAceptada({
      solicitud,
      objeto,
      expediente: e?.numero ?? "CDMB-CTO-2026-000000",
      codigoProceso: e?.codigoProceso ?? "CD-CPS-0000-2026",
      profesional: e?.asignados[0]?.usuario.nombre ?? "Profesional de ejemplo",
      ruta,
    }),
  };
}
