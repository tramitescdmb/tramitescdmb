// GECON · Avisos por correo del informe del mes (CD-CPS): enviado (al supervisor), devuelto (al contratista), revisado (a
// la Unidad Gestora y al contratista) y, en el PR C, pago aprobado (contratista, supervisor y Unidad Gestora) y pago
// rechazado (contratista y supervisor); en el PR C2, pago confirmado en SECOP II (contratista y supervisor); y la cuenta
// aprobada para pago, a Tesorería (9-dic-2026). Salen si el evento está activo en Administración → Correo.

import { db } from "@/lib/db";
import { claveMatriz, programarAvisos, type Aviso, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { destinatariosSinActor } from "@/lib/gecon-solicitudes-avisos";
import { dependenciaYGrupos } from "@/lib/gecon-alcance";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";
import { numeroCuenta } from "@/lib/gecon-informe-mes";

export type EventoInformeMes =
  | "INFORME_MES_ENVIADO"
  | "INFORME_MES_DEVUELTO"
  | "INFORME_MES_REVISADO"
  | "INFORME_MES_APROBADO"
  | "INFORME_MES_RECHAZADO"
  | "INFORME_MES_PAGADO"
  | "INFORME_MES_POR_PAGAR";

export const EVENTOS_INFORME_MES: readonly EventoInformeMes[] = [
  "INFORME_MES_ENVIADO",
  "INFORME_MES_DEVUELTO",
  "INFORME_MES_REVISADO",
  "INFORME_MES_APROBADO",
  "INFORME_MES_RECHAZADO",
  "INFORME_MES_PAGADO",
  "INFORME_MES_POR_PAGAR",
];

/** Bandeja de Tesorería, a donde lleva el aviso de cuenta aprobada para pago. */
export const RUTA_CUENTAS_POR_PAGAR = "/contratacion/panel/cuentas-por-pagar";

export function esEventoInformeMes(evento: string): evento is EventoInformeMes {
  return (EVENTOS_INFORME_MES as readonly string[]).includes(evento);
}

export function rutaInformeDelMes(expedienteId: string, clave: string): string {
  return `/contratacion/expedientes/${expedienteId}/informes/${clave}`;
}

export function mensajeInformeDelMes(
  evento: EventoInformeMes,
  d: { contratista: string; codigoProceso: string; mes: string; motivo?: string | null; numeroCuenta?: string | null },
  ruta: string
): Mensaje {
  return componerMensaje(
    evento,
    { CONTRATISTA: d.contratista, CODIGO_PROCESO: d.codigoProceso, MES: d.mes, MOTIVO: d.motivo?.trim() || "Sin observaciones.", NUMERO_CUENTA: d.numeroCuenta ?? "" },
    ruta
  );
}

/** A quién le llega cada aviso del informe del mes. */
export function destinatariosInformeDelMes(
  evento: EventoInformeMes,
  d: { contratistaId: string | null | undefined; supervisoresIds: readonly string[]; unidadGestoraIds: readonly string[]; tesoreriaIds?: readonly string[] }
): (string | null | undefined)[] {
  switch (evento) {
    case "INFORME_MES_ENVIADO":
      return [...d.supervisoresIds];
    case "INFORME_MES_DEVUELTO":
      return [d.contratistaId];
    case "INFORME_MES_REVISADO":
      return [...d.unidadGestoraIds, d.contratistaId];
    case "INFORME_MES_APROBADO":
      return [d.contratistaId, ...d.supervisoresIds, ...d.unidadGestoraIds];
    case "INFORME_MES_RECHAZADO":
    case "INFORME_MES_PAGADO":
      return [d.contratistaId, ...d.supervisoresIds];
    case "INFORME_MES_POR_PAGAR":
      return [...(d.tesoreriaIds ?? [])];
  }
}

/** Quienes reciben las cuentas aprobadas: rol Tesorería vigente y GECON habilitado. */
export async function usuariosTesoreria(): Promise<string[]> {
  const u = await db.usuario.findMany({
    where: {
      activo: true,
      rolesContratacion: { has: "TESORERIA" },
      modulosAcceso: { has: "GECON" },
      OR: [{ rolContratacionVigenteHasta: null }, { rolContratacionVigenteHasta: { gte: new Date() } }],
    },
    select: { id: true },
  });
  return u.map((x) => x.id);
}

/** Unidad Gestora de una dependencia: quienes tienen el rol en ella o en la oficina de la que es grupo. */
export async function unidadesGestorasDe(dependenciaId: string): Promise<string[]> {
  const arbol = await db.dependencia.findMany({ select: { id: true, parentId: true, nivel: true } });
  const porId = new Map(arbol.map((d) => [d.id, d]));
  const candidatas: string[] = [];
  for (let actual = porId.get(dependenciaId); actual && candidatas.length < 10; actual = actual.parentId ? porId.get(actual.parentId) : undefined) {
    candidatas.push(actual.id);
  }
  const usuarios = await db.usuario.findMany({
    where: {
      activo: true,
      rolesContratacion: { has: "UNIDAD_GESTORA" },
      modulosAcceso: { has: "GECON" },
      dependenciaId: { in: candidatas },
      OR: [{ rolContratacionVigenteHasta: null }, { rolContratacionVigenteHasta: { gte: new Date() } }],
    },
    select: { id: true, dependenciaId: true },
  });
  return usuarios.filter((u) => u.dependenciaId && dependenciaYGrupos(arbol, u.dependenciaId).has(dependenciaId)).map((u) => u.id);
}

/** `actorId` null: lo hizo GECON solo (p. ej. el pago visto en SECOP II), y el aviso le llega a todos. */
export function avisarInformeDelMes(evento: EventoInformeMes, expedienteId: string, clave: string, actorId: string | null) {
  programarAvisos([claveMatriz("GECON", evento)], async (): Promise<Aviso | null> => {
    const [e, informe] = await Promise.all([
      db.expedienteContractual.findUnique({
        where: { id: expedienteId },
        select: {
          numero: true,
          codigoProceso: true,
          fechaInicio: true,
          fechaFinEstimada: true,
          dependenciaSolicitanteId: true,
          contratista: { select: { nombreORazonSocial: true, usuarioId: true } },
          supervisores: { select: { usuarioId: true } },
        },
      }),
      db.informeMensualContrato.findUnique({
        where: { expedienteId_periodo: { expedienteId, periodo: clave } },
        select: { motivoDevolucion: true, enviadoEn: true, devueltoEn: true, revisadoEn: true, aprobadoEn: true, pagoConfirmadoEn: true },
      }),
    ]);
    if (!e || !informe) return null;
    const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
    const i = periodos.findIndex((p) => p.clave === clave);
    if (i < 0) return null;
    const conUnidadGestora = evento === "INFORME_MES_REVISADO" || evento === "INFORME_MES_APROBADO";
    const ids = destinatariosInformeDelMes(evento, {
      contratistaId: e.contratista?.usuarioId,
      supervisoresIds: e.supervisores.map((s) => s.usuarioId),
      unidadGestoraIds: conUnidadGestora ? await unidadesGestorasDe(e.dependenciaSolicitanteId) : [],
      tesoreriaIds: evento === "INFORME_MES_POR_PAGAR" ? await usuariosTesoreria() : [],
    });
    const usuarioIds = destinatariosSinActor(ids, actorId ?? "");
    if (usuarioIds.length === 0) return null;
    const cuando = {
      INFORME_MES_ENVIADO: informe.enviadoEn,
      INFORME_MES_DEVUELTO: informe.devueltoEn,
      INFORME_MES_REVISADO: informe.revisadoEn,
      INFORME_MES_APROBADO: informe.aprobadoEn,
      INFORME_MES_RECHAZADO: informe.devueltoEn,
      INFORME_MES_PAGADO: informe.pagoConfirmadoEn,
      INFORME_MES_POR_PAGAR: informe.aprobadoEn,
    }[evento];
    return {
      ...mensajeInformeDelMes(
        evento,
        {
          contratista: e.contratista?.nombreORazonSocial ?? "El contratista",
          codigoProceso: e.codigoProceso ?? e.numero,
          mes: `mes ${i + 1} (${etiquetaRangoPeriodo(periodos[i]!)})`,
          motivo: informe.motivoDevolucion,
          numeroCuenta: numeroCuenta(i + 1),
        },
        evento === "INFORME_MES_POR_PAGAR" ? RUTA_CUENTAS_POR_PAGAR : rutaInformeDelMes(expedienteId, clave)
      ),
      evento,
      modulo: "GECON",
      clave: `${evento.toLowerCase()}:${expedienteId}:${clave}:${cuando?.getTime() ?? 0}`,
      usuarioIds,
    };
  });
}
