// GECON · Tesorería (pago mensual del CD-CPS, decisión del usuario del 9-dic-2026): la bandeja «Cuentas por pagar».
//
// La señal para pagar la da GECON en el momento: cuando el Subdirector aprueba el pago del mes, a Tesorería le llega el
// aviso y la cuenta entra a su bandeja. SECOP II solo confirma después (sus datos abiertos de facturas se publican una
// vez al día, hacia las 2:00 a. m.): cuenta radicada y luego «Pagado», con lo que la cuenta sale sola de la bandeja.
// Para no esperar a la sincronización de la noche, al abrir la bandeja GECON vuelve a consultar SECOP II los contratos
// cuya última consulta tiene más de una hora.

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { construirWhereExpedienteContractual, sincronizarExpedienteSecop } from "@/lib/contratacion";
import { enSegundoPlano } from "@/lib/avisos-correo";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";
import { numeroCuenta } from "@/lib/gecon-informe-mes";
import { CODIGO_CERTIFICACION_BANCARIA } from "@/lib/gecon-catalogo-cps";
import type { PermisosUsuario } from "@/lib/permisos";
export { usuariosTesoreria } from "@/lib/gecon-informe-mes-avisos";

const whereCuentasPorPagar = (permisos: PermisosUsuario): Prisma.InformeMensualContratoWhereInput => ({
  estado: "APROBADO",
  pagoConfirmadoEn: null,
  expediente: construirWhereExpedienteContractual({}, permisos),
});

export async function contarCuentasPorPagar(permisos: PermisosUsuario): Promise<number> {
  return db.informeMensualContrato.count({ where: whereCuentasPorPagar(permisos) });
}

export type CuentaPorPagar = {
  expedienteId: string;
  clave: string;
  contrato: string;
  objeto: string;
  dependencia: string;
  contratista: string;
  identificacion: string | null;
  supervisores: string;
  mes: number;
  rango: string;
  numeroCuenta: string;
  aprobadoEn: Date | null;
  /** Días corridos desde la aprobación del Subdirector. */
  diasDesdeAprobacion: number | null;
  /** Lo que muestra SECOP II del mes (factura, radicado y estado), o null si aún no aparece. */
  secop: string | null;
  enlazadoSecop: boolean;
  consultadoSecopEn: Date | null;
  certificacionBancariaId: string | null;
};

const UNA_HORA = 60 * 60 * 1000;
const MAXIMO_POR_CONSULTA = 15;

/**
 * Las cuentas aprobadas por el Subdirector que SECOP II aún no muestra pagadas, de los contratos que la persona ve; las
 * más antiguas primero. Si `refrescar`, consulta SECOP II en segundo plano los contratos con la consulta vencida.
 */
export async function cuentasPorPagar(permisos: PermisosUsuario, refrescar = false): Promise<CuentaPorPagar[]> {
  const informes = await db.informeMensualContrato.findMany({
    where: whereCuentasPorPagar(permisos),
    orderBy: [{ aprobadoEn: "asc" }, { periodo: "asc" }],
    take: 500,
    select: {
      periodo: true,
      aprobadoEn: true,
      pagoReferencia: true,
      expediente: {
        select: {
          id: true,
          numero: true,
          numeroContrato: true,
          codigoProceso: true,
          objeto: true,
          fechaInicio: true,
          fechaFinEstimada: true,
          idContratoSecop: true,
          dependenciaSolicitante: { select: { nombre: true } },
          contratista: { select: { nombreORazonSocial: true, identificacion: true } },
          supervisores: { select: { usuario: { select: { nombre: true } } } },
          secop: { select: { sincronizadoEn: true } },
        },
      },
    },
  });
  const ids = [...new Set(informes.map((i) => i.expediente.id))];
  const certificaciones = ids.length
    ? await db.documentoContrato.findMany({
        where: { expedienteId: { in: ids }, estadoValidacion: { not: "RECHAZADO" }, requisito: { codigoFormato: CODIGO_CERTIFICACION_BANCARIA } },
        orderBy: { createdAt: "desc" },
        select: { id: true, expedienteId: true },
      })
    : [];
  const filas: CuentaPorPagar[] = [];
  const ahora = Date.now();
  for (const i of informes) {
    const e = i.expediente;
    const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
    const n = periodos.findIndex((p) => p.clave === i.periodo);
    if (n < 0) continue;
    filas.push({
      expedienteId: e.id,
      clave: i.periodo,
      contrato: e.numeroContrato ?? e.codigoProceso ?? e.numero,
      objeto: e.objeto,
      dependencia: e.dependenciaSolicitante.nombre,
      contratista: e.contratista?.nombreORazonSocial ?? "—",
      identificacion: e.contratista?.identificacion ?? null,
      supervisores: e.supervisores.map((s) => s.usuario.nombre).join(", ") || "Sin supervisor",
      mes: n + 1,
      rango: etiquetaRangoPeriodo(periodos[n]!),
      numeroCuenta: numeroCuenta(n + 1),
      aprobadoEn: i.aprobadoEn,
      diasDesdeAprobacion: i.aprobadoEn ? Math.floor((ahora - i.aprobadoEn.getTime()) / (24 * 60 * 60 * 1000)) : null,
      secop: i.pagoReferencia,
      enlazadoSecop: Boolean(e.idContratoSecop),
      consultadoSecopEn: e.secop?.sincronizadoEn ?? null,
      certificacionBancariaId: certificaciones.find((c) => c.expedienteId === e.id)?.id ?? null,
    });
  }
  if (refrescar) refrescarSecopVencidos(filas);
  return filas;
}

/** Contratos de la bandeja cuya última consulta a SECOP II tiene más de una hora (se consultan en segundo plano). */
export function contratosPorConsultar(filas: readonly Pick<CuentaPorPagar, "expedienteId" | "enlazadoSecop" | "consultadoSecopEn">[], ahora = Date.now()): string[] {
  const ids = filas
    .filter((f) => f.enlazadoSecop && (!f.consultadoSecopEn || ahora - f.consultadoSecopEn.getTime() > UNA_HORA))
    .map((f) => f.expedienteId);
  return [...new Set(ids)].slice(0, MAXIMO_POR_CONSULTA);
}

function refrescarSecopVencidos(filas: readonly CuentaPorPagar[]) {
  const ids = contratosPorConsultar(filas);
  if (ids.length === 0) return;
  enSegundoPlano(async () => {
    for (const id of ids) await sincronizarExpedienteSecop(id, null).catch((err) => console.error(`Tesorería: no se pudo consultar SECOP II (${id}):`, err));
  });
}
