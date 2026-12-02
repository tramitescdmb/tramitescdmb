import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { fechaArchivoColombia } from "@/lib/fecha";

/**
 * Contrato vigente en GECON: el expediente contractual no está eliminado, está en la etapa
 * contractual, no está cerrado y hoy (fecha de Colombia) cae entre su fecha de inicio y su fecha de fin. Un contrato
 * sin alguna de las dos fechas no cuenta: sin ellas no se sabe si está en ejecución.
 *
 * Solo lo usa GECON: decide con qué cargo y dependencia firma un contratista los documentos de GECON.
 * Quien no tiene contrato vigente (por ejemplo, quien firma su propuesta en la etapa precontractual)
 * firma solo con su nombre e identificación. Los demás módulos no consultan contratos: la oficina de
 * una persona sale de su ficha (p. ej. memorandos-oficina.ts).
 */
export function hoyParaVigencia(ahora: Date = new Date()): Date {
  return new Date(`${fechaArchivoColombia(ahora)}T00:00:00Z`);
}

export function whereContratoVigente(hoy: Date = hoyParaVigencia()): Prisma.ExpedienteContractualWhereInput {
  return {
    eliminado: false,
    etapaActual: "CONTRACTUAL",
    cerrado: false,
    fechaInicio: { lte: hoy },
    fechaFinEstimada: { gte: hoy },
  };
}

export type ContratoVigente = { expedienteId: string; dependenciaId: string; dependencia: string };

/**
 * Contrato vigente de un contratista. Si se indica el expediente del documento que firma y ese
 * contrato está vigente, se usa ese; si no, el vigente que empezó más recientemente.
 */
export async function contratoVigenteDeContratista(
  contratistaId: string | null | undefined,
  opciones: { expedientePreferidoId?: string | null; hoy?: Date } = {},
): Promise<ContratoVigente | null> {
  if (!contratistaId) return null;
  const filas = await db.expedienteContractual.findMany({
    where: { contratistaId, ...whereContratoVigente(opciones.hoy ?? hoyParaVigencia()) },
    orderBy: [{ fechaInicio: "desc" }, { createdAt: "desc" }],
    take: 10,
    select: { id: true, dependenciaSolicitanteId: true, dependenciaSolicitante: { select: { nombre: true } } },
  });
  const elegido = filas.find((f) => f.id === opciones.expedientePreferidoId) ?? filas[0];
  return elegido ? { expedienteId: elegido.id, dependenciaId: elegido.dependenciaSolicitanteId, dependencia: elegido.dependenciaSolicitante.nombre } : null;
}
