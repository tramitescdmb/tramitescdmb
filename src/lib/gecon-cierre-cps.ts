// GECON · Fase postcontractual del CD-CPS, PR E (decisiones del usuario del 9-dic-2026):
// - D5: para pasar de Contractual a Postcontractual, todos los meses del contrato deben tener el pago aprobado por el
//   Subdirector y estar pagados en SECOP II. Si el contrato no está enlazado con SECOP II, GECON no puede ver los pagos:
//   el Jefe de Contratación lo pasa con un motivo escrito, como en Precontractual.
// - D6: al día siguiente de vencer el plazo, GECON avisa al supervisor, a la Unidad Gestora y al Jefe de Contratación con
//   lo que falta para cerrar (alertas-correo.ts, evento PLAZO_VENCIDO).

import type { EstadoInformeMensual } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { ETIQUETA_ESTADO_INFORME } from "@/lib/gecon-informe-mes";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";

export type MesParaCierre = { numero: number; rango: string; estado: EstadoInformeMensual; pagado: boolean };

/** Los meses del contrato con el estado de su informe y si SECOP II ya lo muestra pagado. */
export function mesesDelContrato(
  fechas: { fechaInicio: Date | null; fechaFinEstimada: Date | null },
  informes: readonly { periodo: string; estado: EstadoInformeMensual; pagoConfirmadoEn: Date | null }[]
): MesParaCierre[] {
  return calcularPeriodosInforme(fechas.fechaInicio, fechas.fechaFinEstimada).map((p, i) => {
    const inf = informes.find((x) => x.periodo === p.clave);
    return { numero: i + 1, rango: etiquetaRangoPeriodo(p), estado: inf?.estado ?? "PENDIENTE", pagado: Boolean(inf?.pagoConfirmadoEn) };
  });
}

export const FALTA_PAGO_SECOP = "falta que SECOP II lo muestre pagado";

/**
 * Lo que falta en los meses para pasar a Postcontractual (D5): cada mes con el pago aprobado por el Subdirector y, si
 * GECON puede verlo (contrato enlazado con SECOP II), pagado allá.
 */
export function faltantesDeLosMeses(meses: readonly MesParaCierre[], verificaPagos: boolean): string[] {
  if (meses.length === 0) return ["el contrato no tiene fechas de inicio y terminación: regístrelas para saber cuáles son sus meses"];
  return meses.flatMap((m) => {
    if (m.estado !== "APROBADO") return [`mes ${m.numero} (${m.rango}): «${ETIQUETA_ESTADO_INFORME[m.estado]}»; falta que el Subdirector apruebe el pago`];
    if (verificaPagos && !m.pagado) return [`mes ${m.numero} (${m.rango}): pago aprobado; ${FALTA_PAGO_SECOP}`];
    return [];
  });
}

/** Los meses de un expediente, leídos de la base. */
export async function mesesParaCierre(expedienteId: string): Promise<MesParaCierre[]> {
  const e = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { fechaInicio: true, fechaFinEstimada: true, informesMensuales: { select: { periodo: true, estado: true, pagoConfirmadoEn: true } } },
  });
  return e ? mesesDelContrato(e, e.informesMensuales) : [];
}

/** Resumen para el aviso de plazo vencido (D6): qué falta o si ya se puede pasar a Postcontractual. */
export function resumenParaCierre(meses: readonly MesParaCierre[], enlazado: boolean): string {
  const faltan = faltantesDeLosMeses(meses, enlazado);
  if (faltan.length === 0) {
    return enlazado
      ? "todos los meses están aprobados y pagados: el Jefe de Contratación ya puede pasarlo a Postcontractual"
      : "todos los meses están aprobados; sin enlace con SECOP II, el Jefe de Contratación lo pasa a Postcontractual con un motivo";
  }
  const sinAprobar = meses.filter((m) => m.estado !== "APROBADO").length;
  const sinPagar = enlazado ? meses.filter((m) => m.estado === "APROBADO" && !m.pagado).length : 0;
  return [sinAprobar > 0 && `${sinAprobar} mes(es) sin pago aprobado`, sinPagar > 0 && `${sinPagar} mes(es) aprobados sin pago en SECOP II`]
    .filter(Boolean)
    .join(" y ");
}

/** Mensaje para pasar a Postcontractual sin el enlace con SECOP II (D5): se pide el motivo. */
export const MENSAJE_SIN_PAGOS_SECOP =
  "El expediente no está enlazado con su contrato en SECOP II, así que GECON no puede ver si los meses están pagados. Para pasar a Postcontractual sin esa verificación, escriba el motivo.";
