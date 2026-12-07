// GECON · Avisos por correo del informe del mes (CD-CPS, PR B): enviado (al supervisor), devuelto (al contratista) y
// revisado (a la Unidad Gestora y al contratista). Salen si el evento está activo en Administración → Correo.

import { db } from "@/lib/db";
import { claveMatriz, programarAvisos, type Aviso, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { destinatariosSinActor } from "@/lib/gecon-solicitudes-avisos";
import { dependenciaYGrupos } from "@/lib/gecon-alcance";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";

export type EventoInformeMes = "INFORME_MES_ENVIADO" | "INFORME_MES_DEVUELTO" | "INFORME_MES_REVISADO";

export function rutaInformeDelMes(expedienteId: string, clave: string): string {
  return `/contratacion/expedientes/${expedienteId}/informes/${clave}`;
}

export function mensajeInformeDelMes(evento: EventoInformeMes, d: { contratista: string; codigoProceso: string; mes: string; motivo?: string | null }, ruta: string): Mensaje {
  return componerMensaje(evento, { CONTRATISTA: d.contratista, CODIGO_PROCESO: d.codigoProceso, MES: d.mes, MOTIVO: d.motivo?.trim() || "Sin observaciones." }, ruta);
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

export function avisarInformeDelMes(evento: EventoInformeMes, expedienteId: string, clave: string, actorId: string) {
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
        select: { motivoDevolucion: true, enviadoEn: true, devueltoEn: true, revisadoEn: true },
      }),
    ]);
    if (!e || !informe) return null;
    const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
    const i = periodos.findIndex((p) => p.clave === clave);
    if (i < 0) return null;
    const ids =
      evento === "INFORME_MES_ENVIADO"
        ? e.supervisores.map((s) => s.usuarioId)
        : evento === "INFORME_MES_DEVUELTO"
          ? [e.contratista?.usuarioId]
          : [...(await unidadesGestorasDe(e.dependenciaSolicitanteId)), e.contratista?.usuarioId];
    const usuarioIds = destinatariosSinActor(ids, actorId);
    if (usuarioIds.length === 0) return null;
    const cuando = evento === "INFORME_MES_ENVIADO" ? informe.enviadoEn : evento === "INFORME_MES_DEVUELTO" ? informe.devueltoEn : informe.revisadoEn;
    return {
      ...mensajeInformeDelMes(
        evento,
        {
          contratista: e.contratista?.nombreORazonSocial ?? "El contratista",
          codigoProceso: e.codigoProceso ?? e.numero,
          mes: `mes ${i + 1} (${etiquetaRangoPeriodo(periodos[i]!)})`,
          motivo: informe.motivoDevolucion,
        },
        rutaInformeDelMes(expedienteId, clave)
      ),
      evento,
      modulo: "GECON",
      clave: `${evento.toLowerCase()}:${expedienteId}:${clave}:${cuando?.getTime() ?? 0}`,
      usuarioIds,
    };
  });
}
