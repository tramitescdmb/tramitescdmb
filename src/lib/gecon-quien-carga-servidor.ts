/**
 * GECON · Quién carga cada documento (servidor): los papeles de la persona en el expediente y la comprobación que hace
 * la API antes de registrar un documento del catálogo. Las reglas están en gecon-quien-carga.ts.
 */
import type { EtapaContratacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { esJefeDe, esUnidadGestoraDe } from "@/lib/gecon-solicitud";
import {
  actuaComoContratacion,
  permisosEnExpediente,
  puedeEditarSinTrazaDocumentoContrato,
  tieneRolContratacion,
  type PermisosUsuario,
} from "@/lib/permisos";
import { mensajeQuienCarga, puedeCargarSegunQuien, quienCargaRequisito, type Cargador } from "@/lib/gecon-quien-carga";

export type ExpedienteCargadores = { id: string; contratistaId: string | null; dependenciaSolicitanteId: string };

/** Los papeles con los que la persona puede cargar en este expediente (en su propio contrato, ninguno de estos). */
export function cargadoresDe(permisos: PermisosUsuario, expediente: ExpedienteCargadores): Set<Cargador> {
  const p = permisosEnExpediente(permisos, expediente);
  const suyos = new Set<Cargador>();
  if (actuaComoContratacion(p, expediente.id)) suyos.add("CONTRATACION");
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
