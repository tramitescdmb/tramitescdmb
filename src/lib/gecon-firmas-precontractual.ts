/**
 * GECON · Firmas de los documentos de Precontractual que se firman en GECON (CD-CPS), pedidas solas al cargar
 * (23-dic-2026), como las del RT en la solicitud. Quién firma sale de gecon-firma-requisito.ts (A-BS-MA01 y A-BS-PR29):
 *
 *   - n.º 4, 8, 10, 11 y 32 (análisis del sector, certificado PAA, estudios previos, anexo e idoneidad): Proyectó quien
 *     carga (el Profesional líder) y firma el Jefe de la Oficina de Contratación.
 *   - n.º 7 (solicitud del certificado PAA y del CDP): Proyectó el Profesional líder y firma el Director General.
 *   - n.º 37 (acta de aprobación de garantías, si el estudio previo la exige): firma el Jefe de la Oficina de Contratación
 *     (Manual A-BS-MA01, num. 6.2.7.7; decisión del usuario, 28-dic-2026).
 *   - n.º 40 (designación de supervisor): Proyectó quien carga y firma el jefe de la dependencia (el que firma el RT).
 *
 * Si quien carga es el mismo que firma, solo firma él. Si alguien no está definido (p. ej. hay dos Jefes de
 * Contratación), queda en el historial para pedirla desde el documento. Nunca impide la carga.
 */
import { db } from "@/lib/db";
import { registrarEventoContratacion } from "@/lib/contratacion";
import { usuariosConRolGecon } from "@/lib/flujos-responsables";
import { asignarFirmantes } from "@/lib/solicitudes-firma";
import { CAUSAL_CPS } from "@/lib/gecon-catalogo-cps";
import { numeroFo80 } from "@/lib/gecon-orden-fo80";
import { subdirectorDelContrato } from "@/lib/gecon-informe-mes-servidor";

export type FirmanteFo80 = "JEFE_CONTRATACION" | "DIRECTOR_GENERAL" | "QUIEN_CARGA" | "JEFE_DEPENDENCIA";

/** Quién firma (como principal) cada documento que se firma en GECON; antes, Proyectó quien carga si es otra persona. */
export const FIRMANTE_POR_FO80: Readonly<Record<number, FirmanteFo80>> = {
  4: "JEFE_CONTRATACION",
  7: "DIRECTOR_GENERAL",
  8: "JEFE_CONTRATACION",
  10: "JEFE_CONTRATACION",
  11: "JEFE_CONTRATACION",
  32: "JEFE_CONTRATACION",
  37: "JEFE_CONTRATACION",
  40: "JEFE_DEPENDENCIA",
};

export type FirmaPedida = { usuarioId: string; rol: "FIRMA"; calidad: "PROYECTO" | "PRINCIPAL"; orden: number };

/** La secuencia: Proyectó quien carga (si no es quien firma) y luego el firmante principal. */
export function secuenciaPrecontractual(cargaId: string, principalId: string | null, firmante: FirmanteFo80): FirmaPedida[] {
  if (firmante === "QUIEN_CARGA") return [{ usuarioId: cargaId, rol: "FIRMA", calidad: "PRINCIPAL", orden: 1 }];
  if (!principalId) return [];
  if (principalId === cargaId) return [{ usuarioId: cargaId, rol: "FIRMA", calidad: "PRINCIPAL", orden: 1 }];
  return [
    { usuarioId: cargaId, rol: "FIRMA", calidad: "PROYECTO", orden: 1 },
    { usuarioId: principalId, rol: "FIRMA", calidad: "PRINCIPAL", orden: 2 },
  ];
}

async function principal(firmante: FirmanteFo80, e: { id: string; dependenciaSolicitanteId: string }): Promise<{ id: string | null; falta: string | null }> {
  if (firmante === "JEFE_CONTRATACION") {
    const jefes = await usuariosConRolGecon("GECON:JEFE_CONTRATACION");
    if (jefes.length === 1) return { id: jefes[0]!, falta: null };
    return { id: null, falta: jefes.length === 0 ? "no hay Jefe de la Oficina de Contratación con el rol en GECON" : "hay más de un Jefe de la Oficina de Contratación" };
  }
  if (firmante === "DIRECTOR_GENERAL") {
    const directores = await db.usuario.findMany({ where: { activo: true, denominacionEmpleo: "DIRECTOR_GENERAL" }, select: { id: true } });
    if (directores.length === 1) return { id: directores[0]!.id, falta: null };
    return { id: null, falta: directores.length === 0 ? "no hay un usuario activo con el cargo Director(a) General" : "hay más de un usuario con el cargo Director(a) General" };
  }
  if (firmante === "JEFE_DEPENDENCIA") {
    const jefe = await subdirectorDelContrato(e);
    return jefe ? { id: jefe, falta: null } : { id: null, falta: "no se pudo definir el jefe de la dependencia que firma" };
  }
  return { id: null, falta: null };
}

/** Al cargar un documento de Precontractual del CD-CPS que se firma en GECON, pide sus firmas en orden. */
export async function pedirFirmasPrecontractuales(documentoId: string, actorId: string, ip: string | null = null, userAgent: string | null = null): Promise<void> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      nombre: true,
      etapa: true,
      subidoPorId: true,
      requiereFirma: true,
      cargadoEnSecop: true,
      requisito: { select: { nombre: true, etapa: true, orden: true, codigoFormato: true, causalContratacionDirecta: true } },
      firmas: { select: { usuarioId: true } },
      solicitudesFirma: { where: { rol: { not: "LECTURA" }, estado: { not: "RECHAZADA" } }, select: { usuarioAsignadoId: true } },
      expediente: { select: { id: true, modalidadSeleccion: true, causalContratacionDirecta: true, dependenciaSolicitanteId: true } },
    },
  });
  if (!doc?.requisito || doc.etapa !== "PRECONTRACTUAL") return;
  const e = doc.expediente;
  if (e.modalidadSeleccion !== "CONTRATACION_DIRECTA" || e.causalContratacionDirecta !== CAUSAL_CPS) return;
  const n = numeroFo80(doc.requisito);
  const firmante = n === null ? undefined : FIRMANTE_POR_FO80[n];
  if (!firmante) return;
  // Ya tiene firmas pedidas o hechas (p. ej. se asignaron a mano): no se repiten.
  if (doc.cargadoEnSecop || doc.firmas.length > 0 || doc.solicitudesFirma.length > 0) return;
  // Se firma en GECON: queda marcado así aunque en el formulario se haya desmarcado la casilla.
  if (!doc.requiereFirma) await db.documentoContrato.update({ where: { id: documentoId }, data: { requiereFirma: true } });

  const { id: principalId, falta } = await principal(firmante, e);
  const pedidas = secuenciaPrecontractual(doc.subidoPorId, principalId, firmante);
  const faltan: string[] = falta ? [falta] : [];
  try {
    if (pedidas.length > 0) {
      await asignarFirmantes({ tipo: "documentoContrato", id: documentoId }, actorId, pedidas, ip, userAgent, { exigidaPorElTramite: true, ordenDelTramite: true });
    }
  } catch (err) {
    faltan.push(err instanceof Error ? err.message : "error inesperado");
  }
  if (faltan.length > 0) {
    await registrarEventoContratacion(e.id, "FIRMAS_PRECONTRACTUAL_INCOMPLETAS", `GECON no pudo pedir todas las firmas de "${doc.nombre}": ${faltan.join("; ")}. Pídalas desde el documento con «Asignar firmantes».`, actorId);
  }
}
