/**
 * GECON · Quién carga cada documento (servidor): los papeles de la persona en el expediente y la comprobación que hace
 * la API antes de registrar un documento del catálogo. Las reglas están en gecon-quien-carga.ts.
 */
import type { EtapaContratacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { esJefeDe, esUnidadGestoraDe } from "@/lib/gecon-solicitud";
import {
  actuaComoContratacion,
  esSoloServidorDesignado,
  permisosEnExpediente,
  puedeEditarSinTrazaDocumentoContrato,
  tieneRolContratacion,
  type PermisosUsuario,
} from "@/lib/permisos";
import { mensajeQuienCarga, puedeCargarSegunQuien, quienCargaRequisito, type Cargador } from "@/lib/gecon-quien-carga";
import { comoSeFirmaRequisito, mensajeNoSeFirma, soloSeValida } from "@/lib/gecon-firma-requisito";

export type ExpedienteCargadores = { id: string; contratistaId: string | null; dependenciaSolicitanteId: string };

/** Los papeles con los que la persona puede cargar en este expediente (en su propio contrato, ninguno de estos). */
export function cargadoresDe(permisos: PermisosUsuario, expediente: ExpedienteCargadores): Set<Cargador> {
  const p = permisosEnExpediente(permisos, expediente);
  const suyos = new Set<Cargador>();
  if (actuaComoContratacion(p, expediente.id)) suyos.add("CONTRATACION");
  if (esSoloServidorDesignado(p)) suyos.add("SERVIDOR_DESIGNADO");
  if (esUnidadGestoraDe(p, expediente.dependenciaSolicitanteId)) suyos.add("UNIDAD_GESTORA");
  if (esJefeDe(p, expediente.dependenciaSolicitanteId)) suyos.add("JEFE_DEPENDENCIA");
  if (tieneRolContratacion(p, "TALENTO_HUMANO")) suyos.add("TALENTO_HUMANO");
  if (tieneRolContratacion(p, "BANCO_PROYECTOS")) suyos.add("BANCO_PROYECTOS");
  if (tieneRolContratacion(p, "PRESUPUESTO")) suyos.add("PRESUPUESTO");
  return suyos;
}

/**
 * CD-CPS, etapa precontractual: el motivo por el que la persona no puede cargar este requisito, o null si puede. El
 * Administrador o el Jefe de contratación (edición sin traza) puede cargar cualquiera para corregir.
 */
export async function problemaQuienCargaRequisito(
  expedienteId: string,
  requisitoId: string | null | undefined,
  etapa: EtapaContratacion,
  permisos: PermisosUsuario
): Promise<string | null> {
  if (!requisitoId || etapa !== "PRECONTRACTUAL") return null;
  const [expediente, requisito] = await Promise.all([
    db.expedienteContractual.findUnique({
      where: { id: expedienteId },
      select: {
        id: true,
        contratistaId: true,
        dependenciaSolicitanteId: true,
        modalidadSeleccion: true,
        causalContratacionDirecta: true,
        solicitud: { select: { id: true } },
      },
    }),
    db.requisitoDocumentoContratacion.findUnique({
      where: { id: requisitoId },
      select: { nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true },
    }),
  ]);
  if (!expediente || !requisito) return null;
  const quien = quienCargaRequisito(requisito, expediente, Boolean(expediente.solicitud));
  if (quien === null || puedeCargarSegunQuien(quien, cargadoresDe(permisos, expediente))) return null;
  if (puedeEditarSinTrazaDocumentoContrato(permisos, expediente)) return null;
  return mensajeQuienCarga(quien);
}

/**
 * CD-CPS, etapa precontractual: si el documento no va a firma en GECON (ya viene firmado, es externo o no lleva firma),
 * el motivo; si se firma o no hay regla, null. Ver gecon-firma-requisito.ts.
 */
export async function problemaFirmaDocumento(documentoId: string): Promise<string | null> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      requisito: { select: { nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true } },
      expediente: { select: { modalidadSeleccion: true, causalContratacionDirecta: true } },
    },
  });
  if (!doc?.requisito) return null;
  const regla = comoSeFirmaRequisito(doc.requisito, doc.expediente);
  return regla && soloSeValida(regla) ? mensajeNoSeFirma(regla) : null;
}

/** Si el requisito, en este expediente, solo se valida (no va a firma en GECON). */
export async function requisitoSoloSeValida(expedienteId: string, requisitoId: string | null): Promise<boolean> {
  if (!requisitoId) return false;
  const [expediente, requisito] = await Promise.all([
    db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: { modalidadSeleccion: true, causalContratacionDirecta: true } }),
    db.requisitoDocumentoContratacion.findUnique({
      where: { id: requisitoId },
      select: { nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true },
    }),
  ]);
  return Boolean(expediente && requisito && soloSeValida(comoSeFirmaRequisito(requisito, expediente)));
}
