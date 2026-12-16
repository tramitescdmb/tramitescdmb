/**
 * Ajustes del catálogo de GECON según el Manual A-BS-MA01 (decisión del usuario, 15-dic-2026).
 *
 * El numeral 6.2.7.7 (pág. 104, capítulo 6, etapa precontractual) pone entre los «requisitos de ejecución del contrato»
 * la aprobación de las garantías, el registro presupuestal, los aportes al sistema de seguridad social y la designación
 * del supervisor. El catálogo sembrado tenía el RP y la designación en la etapa contractual: este ajuste los pasa a la
 * precontractual, con los documentos que ya estaban cargados en ellos. Repetirlo no hace nada.
 */
import type { EtapaContratacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";

export type RequisitoParaAjuste = { id: string; nombre: string; codigoFormato: string | null; etapa: EtapaContratacion; orden: number };

export type MovimientoCatalogo = {
  id: string;
  nombre: string;
  de: EtapaContratacion;
  a: EtapaContratacion;
  orden: number;
  /** Documentos ya cargados en ese requisito, que pasan con él. */
  documentos: number;
};

export type PlanAjustesManual = { mover: MovimientoCatalogo[] };

const normal = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Orden en Precontractual: después de la aprobación de garantías (orden 15), como en el 6.2.7.7. */
const ORDEN_RP = 16;
const ORDEN_DESIGNACION = 17;

/** ¿Es un requisito de ejecución que debe estar en Precontractual? Devuelve su orden allí, o null. */
export function ordenComoRequisitoDeEjecucion(r: Pick<RequisitoParaAjuste, "nombre" | "codigoFormato">): number | null {
  const nombre = normal(r.nombre);
  if (r.codigoFormato?.toUpperCase().includes("A-BS-FO74") || nombre.startsWith("designacion de supervisor")) return ORDEN_DESIGNACION;
  // El RP del contrato; el de la adición es de la etapa contractual y se queda.
  if (nombre.startsWith("registro presupuestal") && !nombre.includes("adicion")) return ORDEN_RP;
  return null;
}

export function planAjustesManual(requisitos: readonly RequisitoParaAjuste[], documentosPorRequisito: ReadonlyMap<string, number>): PlanAjustesManual {
  return {
    mover: requisitos.flatMap((r) => {
      if (r.etapa !== "CONTRACTUAL") return [];
      const orden = ordenComoRequisitoDeEjecucion(r);
      if (orden === null) return [];
      return [{ id: r.id, nombre: r.nombre, de: r.etapa, a: "PRECONTRACTUAL" as const, orden, documentos: documentosPorRequisito.get(r.id) ?? 0 }];
    }),
  };
}

// ───────────────────────── Con base de datos ─────────────────────────

type Cliente = Pick<typeof db, "requisitoDocumentoContratacion" | "documentoContrato">;

async function planCon(cliente: Cliente): Promise<PlanAjustesManual> {
  const requisitos = await cliente.requisitoDocumentoContratacion.findMany({
    where: { etapa: "CONTRACTUAL" },
    select: { id: true, nombre: true, codigoFormato: true, etapa: true, orden: true },
  });
  const candidatos = requisitos.filter((r) => ordenComoRequisitoDeEjecucion(r) !== null);
  const conteo = candidatos.length
    ? await cliente.documentoContrato.groupBy({
        by: ["requisitoId"],
        where: { requisitoId: { in: candidatos.map((r) => r.id) }, etapa: "CONTRACTUAL" },
        _count: { _all: true },
      })
    : [];
  return planAjustesManual(candidatos, new Map(conteo.map((c) => [c.requisitoId!, c._count._all])));
}

export function planAjustesManualActual(): Promise<PlanAjustesManual> {
  return planCon(db);
}

/** Pasa a Precontractual el RP y la designación del supervisor, con sus documentos ya cargados. */
export async function aplicarAjustesManual(): Promise<{ requisitos: number; documentos: number }> {
  return db.$transaction(async (tx) => {
    const plan = await planCon(tx);
    let documentos = 0;
    for (const m of plan.mover) {
      await tx.requisitoDocumentoContratacion.update({ where: { id: m.id }, data: { etapa: m.a, orden: m.orden } });
      const r = await tx.documentoContrato.updateMany({ where: { requisitoId: m.id, etapa: m.de }, data: { etapa: m.a } });
      documentos += r.count;
    }
    return { requisitos: plan.mover.length, documentos };
  });
}
