// GECON · Informe del mes (CD-CPS), PR C2: el cierre de cada mes con las facturas de SECOP II (datos abiertos,
// conjunto ibyt-yi2f), que GECON ya trae al espejo del contrato en cada sincronización con SECOP II (cada noche y con
// «Sincronizar»). Decisión del usuario (9-dic-2026): todo automático, sin marca manual de «cargada en SECOP II»; cuando la
// cuenta del mes queda «Pagado», avisa al contratista y al supervisor.
//
// Cada factura se asigna a un mes del contrato por el consecutivo de la cuenta: el n.º de la factura si es un número
// (p. ej. «002»), si no el radicado (en la CDMB, «005»), y si no el n.º del pago en el plan de pagos de SECOP II.

import { db } from "@/lib/db";
import { aplicaInformeDelMes } from "@/lib/gecon-informe-mes";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";
import { avisarInformeDelMes } from "@/lib/gecon-informe-mes-avisos";

export type FacturaSecop = {
  idPago: number | null;
  numeroFactura: string | null;
  radicado: string | null;
  /** AAAA-MM-DD */
  fechaFactura: string | null;
  estado: string | null;
  pagoConfirmado: boolean;
};

const texto = (v: unknown): string | null => {
  const s = typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
  return s && !/^no definido$/i.test(s) ? s : null;
};

const consecutivo = (v: string | null | undefined): number | null => {
  const m = /^\s*0*(\d{1,3})\s*$/.exec(v ?? "");
  return m ? Number(m[1]) : null;
};

/** Una fila del conjunto de facturas de SECOP II, como la guarda el espejo del contrato. */
export function facturaDesdeFila(f: Record<string, unknown>): FacturaSecop {
  const fecha = texto(f.fecha_factura);
  return {
    idPago: consecutivo(texto(f.id_pago)),
    numeroFactura: texto(f.numero_de_factura),
    radicado: texto(f.radicado),
    fechaFactura: fecha && /^\d{4}-\d{2}-\d{2}/.test(fecha) ? fecha.slice(0, 10) : null,
    estado: texto(f.estado),
    pagoConfirmado: f.pago_confirmado === true || f.pago_confirmado === "true",
  };
}

/** El mes del contrato al que corresponde la factura (1 = el primero), o null si no se puede saber. */
export function mesDeFactura(f: FacturaSecop, totalMeses: number): number | null {
  for (const n of [consecutivo(f.numeroFactura), consecutivo(f.radicado), f.idPago]) {
    if (n !== null && n >= 1 && n <= totalMeses) return n;
  }
  return null;
}

/** «Pagado» en SECOP II. Las demás («En Gestión», «Registro») son cuentas radicadas o en trámite. */
export function estaPagada(f: FacturaSecop): boolean {
  return /^pagad/i.test(f.estado ?? "");
}

/** Una factura sin datos («Registro» con todo «No definido») todavía no es una cuenta radicada. */
function tieneDatos(f: FacturaSecop): boolean {
  return Boolean(f.numeroFactura || f.radicado || f.fechaFactura);
}

/** Lo que GECON anota del mes: factura, radicado, pago y estado en SECOP II. */
export function referenciaFactura(f: FacturaSecop): string {
  return [
    f.numeroFactura && `Factura ${f.numeroFactura}`,
    f.radicado && f.radicado !== f.numeroFactura && `radicado ${f.radicado}`,
    f.idPago !== null && `pago ${f.idPago} del plan de pagos`,
    f.fechaFactura && `del ${f.fechaFactura}`,
    `estado «${f.estado ?? "sin estado"}»`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const rango = (f: FacturaSecop) => (estaPagada(f) ? 0 : /gesti/i.test(f.estado ?? "") ? 1 : 2);

/** La factura de cada mes: si hay varias (p. ej. una rechazada y otra radicada de nuevo), la pagada o la más reciente. */
export function facturasPorMes(filas: readonly unknown[], totalMeses: number): Map<number, FacturaSecop> {
  const porMes = new Map<number, FacturaSecop>();
  for (const fila of filas) {
    if (!fila || typeof fila !== "object") continue;
    const f = facturaDesdeFila(fila as Record<string, unknown>);
    if (!tieneDatos(f)) continue;
    const mes = mesDeFactura(f, totalMeses);
    if (mes === null) continue;
    const actual = porMes.get(mes);
    if (!actual || rango(f) < rango(actual) || (rango(f) === rango(actual) && (f.fechaFactura ?? "") > (actual.fechaFactura ?? ""))) porMes.set(mes, f);
  }
  return porMes;
}

/**
 * Anota en el informe de cada mes la cuenta radicada en SECOP II y, cuando queda «Pagado», la fecha en que GECON lo vio.
 * Deja el movimiento en el historial del mes y avisa del pago. Se llama después de guardar el espejo de SECOP II.
 */
export async function registrarPagosDelMes(expedienteId: string, facturas: readonly unknown[]): Promise<{ radicadas: number; pagadas: number }> {
  const e = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { eliminado: true, modalidadSeleccion: true, causalContratacionDirecta: true, fechaInicio: true, fechaFinEstimada: true },
  });
  const resultado = { radicadas: 0, pagadas: 0 };
  if (!e || e.eliminado || !aplicaInformeDelMes(e)) return resultado;
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const porMes = facturasPorMes(facturas, periodos.length);
  if (porMes.size === 0) return resultado;
  const informes = await db.informeMensualContrato.findMany({ where: { expedienteId }, select: { periodo: true, pagoReferencia: true, pagoConfirmadoEn: true } });
  for (const [mes, f] of porMes) {
    const periodo = periodos[mes - 1]!;
    const actual = informes.find((i) => i.periodo === periodo.clave);
    const referencia = referenciaFactura(f);
    const pagada = estaPagada(f);
    const nuevaPagada = pagada && !actual?.pagoConfirmadoEn;
    if (actual?.pagoReferencia === referencia && !nuevaPagada) continue;
    const data = { pagoReferencia: referencia, ...(nuevaPagada ? { pagoConfirmadoEn: new Date() } : {}) };
    await db.informeMensualContrato.upsert({
      where: { expedienteId_periodo: { expedienteId, periodo: periodo.clave } },
      create: { expedienteId, periodo: periodo.clave, ...data },
      update: data,
    });
    const etiqueta = `mes ${mes} (${etiquetaRangoPeriodo(periodo)}) [${periodo.clave}]`;
    if (!actual?.pagoReferencia) {
      resultado.radicadas++;
      await db.eventoContratacion.create({
        data: { expedienteId, tipo: "INFORME_MES_SECOP", detalle: `SECOP II muestra la cuenta de cobro del ${etiqueta}: ${referencia}.`, usuarioId: null },
      });
    }
    if (nuevaPagada) {
      resultado.pagadas++;
      await db.eventoContratacion.create({
        data: { expedienteId, tipo: "INFORME_MES_PAGADO", detalle: `SECOP II marca pagada la cuenta de cobro del ${etiqueta}: ${referencia}.`, usuarioId: null },
      });
      avisarInformeDelMes("INFORME_MES_PAGADO", expedienteId, periodo.clave, null);
    }
  }
  return resultado;
}
