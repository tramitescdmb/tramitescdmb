import type { Prisma } from "@/generated/prisma/client";

/**
 * Contrato terminado en GECON: cerrado, en la etapa postcontractual o en la etapa contractual con el
 * plazo vencido. Un expediente que sigue en la etapa precontractual nunca cuenta como terminado (el
 * contrato aún no empieza), aunque tenga una fecha de fin ya pasada (p. ej. un contrato antiguo
 * cargado en GECON después). Es la misma regla en «Expedientes» y en «Panel → Contratos».
 */
export function whereContratoTerminado(hoy: Date): Prisma.ExpedienteContractualWhereInput {
  return {
    OR: [{ cerrado: true }, { etapaActual: "POSTCONTRACTUAL" }, { etapaActual: "CONTRACTUAL", fechaFinEstimada: { lt: hoy } }],
  };
}

export function esContratoTerminado(e: { cerrado: boolean; etapaActual: string; fechaFinEstimada: Date | null }, hoy: Date): boolean {
  if (e.cerrado || e.etapaActual === "POSTCONTRACTUAL") return true;
  return e.etapaActual === "CONTRACTUAL" && e.fechaFinEstimada !== null && e.fechaFinEstimada < hoy;
}
