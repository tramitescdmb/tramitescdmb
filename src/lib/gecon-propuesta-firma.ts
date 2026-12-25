import { db } from "@/lib/db";
import { numeroFo80 } from "@/lib/gecon-orden-fo80";

/** A-BS-FO80, n.º 12: carta de presentación de la propuesta. */
const FO80_PROPUESTA = 12;

/**
 * Excepción a «el contratista no firma documentos de la etapa precontractual»: en CD-CPS el oferente firma su propia
 * propuesta (especificación, paso 14). Solo la propuesta de su expediente, y solo él. No depende de gecon-propuesta.ts
 * para que solicitudes-firma.ts la pueda usar sin dependencias circulares.
 */
export async function esFirmaDePropuestaPropia(documentoContratoId: string | null | undefined, usuarioId: string): Promise<boolean> {
  if (!documentoContratoId) return false;
  const d = await db.documentoContrato.findUnique({
    where: { id: documentoContratoId },
    select: {
      etapa: true,
      requisito: { select: { nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true } },
      expediente: { select: { eliminado: true, esSolicitud: true, causalContratacionDirecta: true, contratista: { select: { usuarioId: true } } } },
    },
  });
  if (!d?.requisito || d.etapa !== "PRECONTRACTUAL") return false;
  const e = d.expediente;
  if (e.eliminado || e.esSolicitud || e.causalContratacionDirecta !== "SERVICIOS_PROFESIONALES_APOYO") return false;
  if (!e.contratista?.usuarioId || e.contratista.usuarioId !== usuarioId) return false;
  return numeroFo80(d.requisito) === FO80_PROPUESTA;
}

/**
 * Otra excepción: quien es contratista firma como Proyectó lo que él mismo cargó en Precontractual. En la solicitud, la
 * Unidad Gestora con el RT o el A-BS-FO86 (Manual A-BS-MA01, num. 2.7.2); en el expediente, el Profesional líder con los
 * documentos que proyecta y firma el Jefe de Contratación o el Director General (25-dic-2026). Solo con la calidad
 * Proyectó y solo sobre lo que cargó: el firmante principal sigue siendo un servidor de planta.
 */
export async function esProyectoPropioEnSolicitud(solicitudFirmaId: string, usuarioId: string): Promise<boolean> {
  const s = await db.solicitudFirma.findUnique({
    where: { id: solicitudFirmaId },
    select: {
      usuarioAsignadoId: true,
      calidad: true,
      documentoContrato: { select: { etapa: true, subidoPorId: true, expediente: { select: { esSolicitud: true, eliminado: true } } } },
    },
  });
  const d = s?.documentoContrato;
  if (!s || !d || s.calidad !== "PROYECTO" || s.usuarioAsignadoId !== usuarioId) return false;
  return d.etapa === "PRECONTRACTUAL" && d.subidoPorId === usuarioId && !d.expediente.eliminado;
}
