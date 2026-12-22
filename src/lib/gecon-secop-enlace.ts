// Enlace del expediente con su contrato en SECOP II (decisiones del usuario del 6-dic-2026):
// - Para cerrar la etapa Precontractual el expediente debe estar enlazado con SECOP II.
// - Mientras GECON no tenga el número del contrato en SECOP II (id_contrato, «CO1.PCCNTR…»), la alerta se repite.
// El número del contrato de GECON (numeroContrato, p. ej. 210-17755-8) es otro campo: SECOP II no lo reemplaza.
//
// GECON se entera por los datos abiertos de SECOP II (datos.gov.co, conjunto jbjy-vk9h), que se actualizan a diario
// con unos días de retraso: el proceso diario de las 3:00 a. m. enlaza solo el contrato cuando aparece.

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Opción del paso «Proceso y contrato electrónico en SECOP II» de la plantilla CD-CPS: desde aquí el contrato existe en SECOP II. */
export const TRANSICION_CONTRATO_EN_SECOP = "Contrato aceptado y aprobado";

export function esTransicionContratoEnSecop(etiqueta: string | null | undefined): boolean {
  return (etiqueta ?? "").trim().toLowerCase() === TRANSICION_CONTRATO_EN_SECOP.toLowerCase();
}

/** N.º de proceso de SECOP II, como lo muestra la plataforma: CO1.BDOS.11256417. */
export function esNumeroProcesoSecop(valor: string | null | undefined): boolean {
  return /^CO1\.(BDOS|REQ|PPI)\.\d+$/i.test((valor ?? "").trim());
}

export const MENSAJE_FALTA_PROCESO_SECOP =
  "Registre primero el N.º de proceso de SECOP II (CO1.BDOS…) en «Editar datos generales»: con él GECON encuentra y enlaza el contrato en SECOP II.";

/** Motivo mínimo para cerrar Precontractual sin el enlace (solo Jefe o administrador). */
export const MOTIVO_MINIMO_SIN_ENLACE = 10;

export class SinEnlaceSecopError extends Error {
  constructor(mensaje?: string) {
    super(
      mensaje ??
        "El expediente aún no está enlazado con su contrato en SECOP II. GECON lo enlaza solo cuando el contrato aparece en los datos abiertos de SECOP II (llegan con unos días de retraso), o puede enlazarlo con «Enlazar con SECOP II». Para cerrar Precontractual sin el enlace, escriba el motivo."
    );
    this.name = "SinEnlaceSecopError";
  }
}

/**
 * Expedientes a los que les falta el enlace: el contrato ya debe existir en SECOP II (pasó «Contrato aceptado y
 * aprobado» en el flujo, o ya cerró Precontractual) y GECON todavía no tiene su número en SECOP II.
 */
export const WHERE_FALTA_ENLACE_SECOP: Prisma.ExpedienteContractualWhereInput = {
  eliminado: false,
  esSolicitud: false,
  cerrado: false,
  idContratoSecop: null,
  OR: [
    { instanciasFlujo: { some: { ejecuciones: { some: { resultado: TRANSICION_CONTRATO_EN_SECOP } } } } },
    { etapas: { some: { etapa: "PRECONTRACTUAL", completadaEn: { not: null } } } },
  ],
};

export type FaltaEnlace = {
  id: string;
  etiqueta: string;
  objeto: string;
  numeroProcesoSecop: string | null;
  desde: Date | null;
  cerradaSinEnlace: boolean;
  asignadosIds: string[];
};

/** Desde cuándo falta: la fecha de «Contrato aceptado y aprobado» o, si no la hay, la del cierre de Precontractual. */
export function desdeCuandoFalta(e: {
  instanciasFlujo: { ejecuciones: { resultado: string | null; completadoEn: Date }[] }[];
  etapas: { etapa: string; completadaEn: Date | null }[];
}): Date | null {
  const fechas = e.instanciasFlujo.flatMap((i) => i.ejecuciones.filter((x) => esTransicionContratoEnSecop(x.resultado)).map((x) => x.completadoEn));
  if (fechas.length) return new Date(Math.min(...fechas.map((f) => f.getTime())));
  return e.etapas.find((x) => x.etapa === "PRECONTRACTUAL")?.completadaEn ?? null;
}

export async function expedientesSinEnlaceSecop(alcance: Prisma.ExpedienteContractualWhereInput = {}): Promise<FaltaEnlace[]> {
  const filas = await db.expedienteContractual.findMany({
    where: { AND: [WHERE_FALTA_ENLACE_SECOP, alcance] },
    orderBy: { createdAt: "asc" },
    take: 500,
    select: {
      id: true,
      numero: true,
      numeroContrato: true,
      codigoProceso: true,
      objeto: true,
      numeroProcesoSecop: true,
      etapaActual: true,
      asignados: { select: { usuarioId: true } },
      etapas: { select: { etapa: true, completadaEn: true } },
      instanciasFlujo: { select: { ejecuciones: { where: { resultado: TRANSICION_CONTRATO_EN_SECOP }, select: { resultado: true, completadoEn: true } } } },
    },
  });
  return filas.map((e) => ({
    id: e.id,
    etiqueta: e.numeroContrato ? `Contrato ${e.numeroContrato}` : (e.codigoProceso ?? e.numero),
    objeto: e.objeto,
    numeroProcesoSecop: e.numeroProcesoSecop,
    desde: desdeCuandoFalta(e),
    cerradaSinEnlace: e.etapaActual !== "PRECONTRACTUAL",
    asignadosIds: e.asignados.map((a) => a.usuarioId),
  }));
}

export async function faltaEnlaceSecop(expedienteId: string): Promise<FaltaEnlace | null> {
  return (await expedientesSinEnlaceSecop({ id: expedienteId }))[0] ?? null;
}
