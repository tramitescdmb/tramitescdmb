// GECON · Avisos por correo de la propuesta del oferente (E5): enviada (a los servidores designados, paso 15.1) y
// devuelta (al oferente y a la Unidad Gestora, paso 16). Salen si el evento está activo en Administración → Correo.

import { db } from "@/lib/db";
import { claveMatriz, programarAvisos, type Aviso, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { destinatariosSinActor, resumirObjeto, rutaExpedienteContractual, rutaPropuesta, servidoresDesignados } from "@/lib/gecon-solicitudes-avisos";
import { EVENTO_PROPUESTA_ENVIADA, esDevolucionAlOferente } from "@/lib/gecon-propuesta";

export function mensajePropuestaEnviada(d: { oferente: string; codigoProceso: string; objeto: string; observaciones: number }, ruta: string): Mensaje {
  return componerMensaje(
    "PROPUESTA_ENVIADA",
    { OFERENTE: d.oferente, CODIGO_PROCESO: d.codigoProceso, OBJETO: d.objeto.trim() ? resumirObjeto(d.objeto) : "", OBSERVACIONES: d.observaciones > 0 ? String(d.observaciones) : "" },
    ruta
  );
}

export function mensajePropuestaDevuelta(d: { oferente: string; codigoProceso: string; motivo: string }, ruta: string): Mensaje {
  return componerMensaje("PROPUESTA_DEVUELTA", { OFERENTE: d.oferente, CODIGO_PROCESO: d.codigoProceso, MOTIVO: d.motivo.trim() || "Sin observaciones." }, ruta);
}

async function datosProceso(expedienteId: string) {
  return db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      numero: true,
      codigoProceso: true,
      objeto: true,
      contratista: { select: { nombreORazonSocial: true, contactoEmail: true } },
      solicitud: { select: { oferenteCorreo: true, creadaPorId: true } },
      aceptacionesOferente: { where: { observacion: { not: null } }, select: { id: true } },
    },
  });
}

/** Paso 15.1: el oferente envió; les llega a los servidores designados. */
export function avisarPropuestaEnviada(expedienteId: string, actorId: string) {
  programarAvisos([claveMatriz("GECON", "PROPUESTA_ENVIADA")], async (): Promise<Aviso | null> => {
    const [e, servidores, envios] = await Promise.all([
      datosProceso(expedienteId),
      servidoresDesignados(),
      db.eventoContratacion.count({ where: { expedienteId, tipo: EVENTO_PROPUESTA_ENVIADA } }),
    ]);
    const usuarioIds = destinatariosSinActor(servidores, actorId);
    if (!e || usuarioIds.length === 0) return null;
    return {
      ...mensajePropuestaEnviada(
        { oferente: e.contratista?.nombreORazonSocial ?? "El oferente", codigoProceso: e.codigoProceso ?? e.numero, objeto: e.objeto ?? "", observaciones: e.aceptacionesOferente.length },
        rutaExpedienteContractual(expedienteId)
      ),
      evento: "PROPUESTA_ENVIADA",
      modulo: "GECON",
      clave: `propuesta-enviada:${expedienteId}:${envios}`,
      usuarioIds,
    };
  });
}

/**
 * Paso 16: si el paso que se acaba de completar en el flujo del contrato fue «Devolver al oferente», avisa al oferente
 * (a su portal) y a quien creó la solicitud (al expediente), con las observaciones.
 */
export async function avisarSiPropuestaDevuelta(expedienteId: string, actorId: string): Promise<boolean> {
  const ultimo = await db.pasoEjecutado.findFirst({
    where: { instancia: { expedienteContractualId: expedienteId } },
    orderBy: { completadoEn: "desc" },
    select: { id: true, resultado: true, comentario: true },
  });
  if (!ultimo || !esDevolucionAlOferente(ultimo.resultado)) return false;
  const e = await datosProceso(expedienteId);
  if (!e) return false;
  const base = { oferente: e.contratista?.nombreORazonSocial ?? "el oferente", codigoProceso: e.codigoProceso ?? e.numero, motivo: ultimo.comentario ?? "" };
  const correoOferente = e.solicitud?.oferenteCorreo ?? e.contratista?.contactoEmail ?? null;
  programarAvisos([claveMatriz("GECON", "PROPUESTA_DEVUELTA")], async (): Promise<Aviso[]> => {
    const avisos: Aviso[] = [];
    if (correoOferente) {
      avisos.push({ ...mensajePropuestaDevuelta(base, rutaPropuesta(expedienteId)), evento: "PROPUESTA_DEVUELTA", modulo: "GECON", clave: `propuesta-devuelta:${ultimo.id}:oferente`, correos: [correoOferente] });
    }
    const ug = destinatariosSinActor([e.solicitud?.creadaPorId], actorId);
    if (ug.length > 0) {
      avisos.push({ ...mensajePropuestaDevuelta(base, rutaExpedienteContractual(expedienteId)), evento: "PROPUESTA_DEVUELTA", modulo: "GECON", clave: `propuesta-devuelta:${ultimo.id}:ug`, usuarioIds: ug });
    }
    return avisos;
  });
  return true;
}
