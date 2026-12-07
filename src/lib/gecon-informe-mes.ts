// GECON · Fase contractual del CD-CPS (decisiones del usuario del 6-dic-2026): estados del informe de cada mes.
//
// El contratista envía el informe del mes; el supervisor lo revisa (lo aprueba o lo devuelve con motivo); la Unidad
// Gestora carga el acta de pago parcial (A-BS-FO127) y el documento equivalente; el Subdirector aprueba o rechaza el
// pago. Una devolución o un rechazo vuelve al contratista, que corrige y envía otra vez. Las pantallas llegan en el PR B.

import type { EstadoInformeMensual } from "@/generated/prisma/client";

export type AccionInforme = "ENVIAR" | "DEVOLVER" | "REVISAR" | "APROBAR" | "RECHAZAR";

export const ETIQUETA_ESTADO_INFORME: Record<EstadoInformeMensual, string> = {
  PENDIENTE: "Pendiente",
  ENVIADO: "Enviado al supervisor",
  DEVUELTO: "Devuelto por el supervisor",
  REVISADO: "Revisado por el supervisor",
  APROBADO: "Pago aprobado",
  RECHAZADO: "Pago rechazado por el Subdirector",
};

/** Quién hace cada acción: el contratista envía, el supervisor devuelve o revisa, el Subdirector aprueba o rechaza. */
export const QUIEN_HACE: Record<AccionInforme, "Contratista" | "Supervisor" | "Subdirector"> = {
  ENVIAR: "Contratista",
  DEVOLVER: "Supervisor",
  REVISAR: "Supervisor",
  APROBAR: "Subdirector",
  RECHAZAR: "Subdirector",
};

const DESDE: Record<AccionInforme, readonly EstadoInformeMensual[]> = {
  ENVIAR: ["PENDIENTE", "DEVUELTO", "RECHAZADO"],
  DEVOLVER: ["ENVIADO"],
  REVISAR: ["ENVIADO"],
  APROBAR: ["REVISADO"],
  RECHAZAR: ["REVISADO"],
};

const HACIA: Record<AccionInforme, EstadoInformeMensual> = {
  ENVIAR: "ENVIADO",
  DEVOLVER: "DEVUELTO",
  REVISAR: "REVISADO",
  APROBAR: "APROBADO",
  RECHAZAR: "RECHAZADO",
};

/** Estado al que lleva la acción, o null si no se puede desde el estado actual. */
export function siguienteEstado(actual: EstadoInformeMensual, accion: AccionInforme): EstadoInformeMensual | null {
  return DESDE[accion].includes(actual) ? HACIA[accion] : null;
}

/** Devolver y rechazar exigen motivo: el contratista lo ve y corrige. */
export function requiereMotivo(accion: AccionInforme): boolean {
  return accion === "DEVOLVER" || accion === "RECHAZAR";
}

/** El contratista puede cargar y cambiar sus documentos mientras el informe no esté en manos de otro. */
export function contratistaPuedeEditar(estado: EstadoInformeMensual): boolean {
  return estado === "PENDIENTE" || estado === "DEVUELTO" || estado === "RECHAZADO";
}

/** N.º de planilla como lo pide SECOP II: 6 dígitos o más. */
export function esNumeroPlanilla(valor: string | null | undefined): boolean {
  return /^\d{6,}$/.test((valor ?? "").trim());
}
