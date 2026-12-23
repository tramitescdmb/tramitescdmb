/**
 * GECON · Primer paso del Profesional líder en el CD-CPS: validar la documentación que cargó la Unidad Gestora
 * (23-dic-2026). «Documentación validada» no avanza mientras quede un documento suyo pendiente o devuelto sin corregir.
 */
import { db } from "@/lib/db";
import { quienCargaRequisito, type ExpedienteQuienCarga } from "@/lib/gecon-quien-carga";
import type { RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";

export const ETIQUETA_DOCUMENTACION_VALIDADA = "Documentación validada";

export function esEtiquetaDocumentacionValidada(etiqueta: string | null | undefined): boolean {
  return (etiqueta ?? "").trim() === ETIQUETA_DOCUMENTACION_VALIDADA;
}

export type DocumentoParaValidar = {
  id: string;
  requisitoId: string | null;
  estadoValidacion: string;
  createdAt: Date;
  requisito: (RequisitoOrdenableFo80 & { nombre: string }) | null;
};

/**
 * Los requisitos que carga la Unidad Gestora con algo sin validar: un archivo pendiente de revisión, o la casilla cuyo
 * último archivo fue devuelto y aún no tiene la versión corregida. Devuelve el nombre de cada requisito, una vez.
 */
export function requisitosSinValidarDeLaUnidadGestora(docs: readonly DocumentoParaValidar[], expediente: ExpedienteQuienCarga): string[] {
  const deUg = docs.filter((d) => d.requisito && (quienCargaRequisito(d.requisito, expediente, true) ?? []).includes("UNIDAD_GESTORA"));
  const ultimoPorRequisito = new Map<string, DocumentoParaValidar>();
  for (const d of deUg) {
    const u = ultimoPorRequisito.get(d.requisitoId!);
    if (!u || d.createdAt > u.createdAt) ultimoPorRequisito.set(d.requisitoId!, d);
  }
  const nombres = new Set<string>();
  for (const d of deUg) {
    if (d.estadoValidacion === "PENDIENTE" || (d.estadoValidacion === "RECHAZADO" && ultimoPorRequisito.get(d.requisitoId!) === d)) nombres.add(d.requisito!.nombre);
  }
  return [...nombres];
}

export async function sinValidarDeLaUnidadGestora(expedienteId: string): Promise<string[]> {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: { modalidadSeleccion: true, causalContratacionDirecta: true } });
  if (!e) return [];
  const docs = await db.documentoContrato.findMany({
    where: { expedienteId, etapa: "PRECONTRACTUAL", requisitoId: { not: null } },
    select: {
      id: true,
      requisitoId: true,
      estadoValidacion: true,
      createdAt: true,
      requisito: { select: { nombre: true, etapa: true, orden: true, codigoFormato: true, causalContratacionDirecta: true } },
    },
  });
  return requisitosSinValidarDeLaUnidadGestora(docs, e);
}

export function mensajeFaltaValidar(nombres: readonly string[]): string {
  const lista = nombres.slice(0, 5).join("; ");
  return `Antes de «${ETIQUETA_DOCUMENTACION_VALIDADA}» valide o devuelva lo que cargó la Unidad Gestora. Falta: ${lista}${nombres.length > 5 ? ` y ${nombres.length - 5} más` : ""}.`;
}
