/**
 * GECON · Guardar los datos de un registro de la hoja de vida (educación, idiomas o experiencia) y saber cuáles faltan
 * (23-dic-2026). Las reglas y los textos están en gecon-registros-hv.ts.
 */
import { db } from "@/lib/db";
import { registrarEventoContratacion } from "@/lib/contratacion";
import { registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { puedeSubirDocumentoContrato, puedeValidarDocumentoContrato, type PermisosUsuario } from "@/lib/permisos";
import { obtenerSolicitud, paraPermisos } from "@/lib/gecon-solicitudes";
import { puedeCargarEnRanura, ranuraDeDocumento } from "@/lib/gecon-solicitud";
import { normalizarDatosRegistro, resumenRegistro } from "@/lib/gecon-registros-hv";
import { ranuraConRegistroDe } from "@/lib/gecon-registros-hv-casillas";

/** Hoy en Bogotá, AAAA-MM-DD. */
export function hoyBogota(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

/**
 * Guarda (o corrige) los datos de un registro. En la solicitud los diligencia quien puede cargar en la casilla (la Unidad
 * Gestora); en el expediente, quien carga o valida en Precontractual. Lo validado no se cambia: primero se quita la
 * validación.
 */
export async function guardarDatosRegistro(documentoId: string, entrada: unknown, permisos: PermisosUsuario, usuarioId: string, peticion: { ip: string | null; userAgent: string | null }) {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      id: true,
      nombre: true,
      etapa: true,
      categoria: true,
      estadoValidacion: true,
      expedienteId: true,
      requisito: { select: { nombre: true, codigoFormato: true } },
      expediente: { select: { id: true, esSolicitud: true, cerrado: true, eliminado: true, etapaActual: true, contratistaId: true, dependenciaSolicitanteId: true } },
    },
  });
  if (!doc || doc.expediente.eliminado) throw new Error("El documento no existe.");
  const ranura = ranuraConRegistroDe(doc);
  if (!ranura || doc.etapa !== "PRECONTRACTUAL") throw new Error("Este documento no es un registro de educación, idiomas o experiencia.");
  if (doc.expediente.cerrado) throw new Error("El expediente está cerrado.");
  if (doc.estadoValidacion === "APROBADO") throw new Error("Este registro ya está validado: quite la validación para cambiar sus datos.");

  if (doc.expediente.esSolicitud) {
    const s = await obtenerSolicitud(doc.expedienteId);
    const r = s ? ranuraDeDocumento(doc) : undefined;
    if (!s || !r || !puedeCargarEnRanura(permisos, paraPermisos(s), r)) throw new Error("Los datos los diligencia la Unidad Gestora mientras la solicitud está en preparación o devuelta.");
  } else {
    const e = doc.expediente;
    if (e.etapaActual !== "PRECONTRACTUAL") throw new Error("La etapa Precontractual ya se aprobó: los registros ya no se cambian.");
    if (!puedeSubirDocumentoContrato(permisos, e, "PRECONTRACTUAL") && !puedeValidarDocumentoContrato(permisos, e, "PRECONTRACTUAL")) {
      throw new Error("Los datos los diligencia la Unidad Gestora o el personal de contratación del expediente.");
    }
  }

  const r = normalizarDatosRegistro(ranura, entrada, hoyBogota());
  if ("error" in r) throw new Error(r.error);
  await db.documentoContrato.update({ where: { id: documentoId }, data: { datosSoporte: r.datos } });
  const detalle = `Datos del registro "${doc.nombre}": ${resumenRegistro(r.datos)}`;
  await registrarEventoContratacion(doc.expedienteId, "DOCUMENTO_REGISTRO_DATOS", detalle, usuarioId);
  await registrarAuditoriaDoc({ entidad: "DocumentoContrato", entidadId: documentoId, accion: "MODIFICA", usuarioId, ip: peticion.ip, userAgent: peticion.userAgent, detalle });
  return r.datos;
}
