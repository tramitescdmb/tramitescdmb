// Paso 4 de GECON (PR B): «Prestación de servicios → Seguimiento CD-CPS». Dónde va cada contrato de prestación de servicios
// (A-BS-PR29), quién lo tiene y desde cuándo, con un semáforo por el término del paso. Solo lee: no cambia el esquema.
//
// Quién ve qué (decisiones del usuario del 6-dic): los expedientes salen con la misma visibilidad del resto de GECON
// (construirWhereExpedienteContractual). La carga por responsable solo la ven quienes ven todo: administrador, Jefe y
// Administrador de Contratación, Servidor designado y Consulta.
//
// Fase contractual (PR C del pago mensual): por cada contrato en ejecución, el mes más antiguo ya empezado cuyo pago no
// está aprobado, con su estado y quién lo tiene.

import type { EstadoInformeMensual, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { diasHabilesEntre, type CalendarioLaboral } from "@/lib/dias-habiles";
import { estadoTerminoPaso, describirResponsablePaso } from "@/lib/flujos";
import { promedioDiasHabiles, tiemposPorPaso, type TiempoPaso } from "@/lib/flujos-indicadores";
import { etiquetaCargoClave, rolGeconDeClave } from "@/lib/flujos-roles-gecon";
import { construirWhereExpedienteContractual } from "@/lib/contratacion";
import { fechaArchivoColombia } from "@/lib/fecha";
import { esServidorDesignado } from "@/lib/gecon-solicitud";
import { expedientesSinEnlaceSecop, type FaltaEnlace } from "@/lib/gecon-secop-enlace";
import { calcularPeriodosInforme, etiquetaRangoPeriodo, type PeriodoInforme } from "@/lib/periodos-informe";
import { QUIEN_TIENE_EL_INFORME } from "@/lib/gecon-informe-mes";
import {
  dependenciasDeJefe,
  dependenciasDeUnidad,
  esPersonalContratacion,
  tieneRolContratacion,
  veContratosDeSuDependencia,
  veContratosDeSuUnidad,
  veTodosLosContratos,
  type PermisosUsuario,
} from "@/lib/permisos";

export const CAUSAL_CD_CPS = "SERVICIOS_PROFESIONALES_APOYO" as const;
const PATRON_RECHAZO = /^rechaz/i;

export type Semaforo = "VERDE" | "AMBAR" | "ROJO" | "GRIS";

export const ETIQUETA_SEMAFORO: Record<Semaforo, string> = {
  ROJO: "Vencido",
  AMBAR: "Vence hoy o el siguiente día hábil",
  VERDE: "En término",
  GRIS: "Sin término",
};

/** Verde en término, ámbar si vence hoy o el siguiente día hábil, rojo vencido, gris sin término. */
export function semaforoDe(termino: { vencido: boolean; diasHabiles: number } | null): Semaforo {
  if (!termino) return "GRIS";
  if (termino.vencido) return "ROJO";
  return termino.diasHabiles <= 1 ? "AMBAR" : "VERDE";
}

/** Quienes ven todo el seguimiento, con la carga por responsable. */
export function veTodoElSeguimiento(p: PermisosUsuario): boolean {
  return p.esAdmin || veTodosLosContratos(p) || esServidorDesignado(p) || tieneRolContratacion(p, "CONSULTA");
}

/** La pestaña: para quien gestiona, supervisa o pide contratos; no para Presupuesto, Talento Humano ni el contratista. */
export function puedeVerSeguimientoCdCps(p: PermisosUsuario): boolean {
  return veTodoElSeguimiento(p) || esPersonalContratacion(p) || veContratosDeSuDependencia(p) || veContratosDeSuUnidad(p);
}

export type ResponsableCarga = { clave: string; nombre: string; esRol: boolean };

export type FilaSeguimiento = {
  id: string;
  href: string;
  etiqueta: string;
  objeto: string;
  dependenciaId: string;
  dependencia: string;
  asignados: { id: string; nombre: string }[];
  paso: string | null;
  responsable: string;
  responsables: ResponsableCarga[];
  desde: Date | null;
  diasEnPaso: number | null;
  limite: Date | null;
  semaforo: Semaforo;
};

export type FiltrosSeguimiento = { dependencia?: string; asignado?: string; paso?: string; semaforo?: string };

export function filtrarFilas(filas: FilaSeguimiento[], f: FiltrosSeguimiento): FilaSeguimiento[] {
  return filas.filter(
    (x) =>
      (!f.dependencia || x.dependenciaId === f.dependencia) &&
      (!f.asignado || x.asignados.some((a) => a.id === f.asignado)) &&
      (!f.paso || (x.paso ?? "") === f.paso) &&
      (!f.semaforo || x.semaforo === f.semaforo)
  );
}

const RANGO_SEMAFORO: Record<Semaforo, number> = { ROJO: 0, AMBAR: 1, VERDE: 2, GRIS: 3 };

/** Los vencidos primero (los más atrasados arriba), luego por vencer, en término y sin término; a igualdad, el más antiguo en su paso. */
export function ordenarFilas(filas: FilaSeguimiento[]): FilaSeguimiento[] {
  return [...filas].sort(
    (a, b) =>
      RANGO_SEMAFORO[a.semaforo] - RANGO_SEMAFORO[b.semaforo] ||
      (a.limite?.getTime() ?? Infinity) - (b.limite?.getTime() ?? Infinity) ||
      (a.desde?.getTime() ?? Infinity) - (b.desde?.getTime() ?? Infinity)
  );
}

export type CargaResponsable = { clave: string; nombre: string; esRol: boolean; pasos: number; vencidos: number; porVencer: number };

/** Cuántos pasos tiene cada persona o rol, y cuántos vencidos. Los más cargados de vencidos primero. */
export function cargaPorResponsable(filas: FilaSeguimiento[]): CargaResponsable[] {
  const mapa = new Map<string, CargaResponsable>();
  for (const f of filas) {
    if (!f.paso) continue;
    for (const r of f.responsables) {
      const c = mapa.get(r.clave) ?? { ...r, pasos: 0, vencidos: 0, porVencer: 0 };
      c.pasos++;
      if (f.semaforo === "ROJO") c.vencidos++;
      if (f.semaforo === "AMBAR") c.porVencer++;
      mapa.set(r.clave, c);
    }
  }
  return [...mapa.values()].sort((a, b) => b.vencidos - a.vencidos || b.pasos - a.pasos || a.nombre.localeCompare(b.nombre, "es"));
}

/** 1.º del mes en curso, a medianoche de Colombia. */
export function inicioMesColombia(ahora = new Date()): Date {
  return new Date(`${fechaArchivoColombia(ahora).slice(0, 7)}-01T00:00:00-05:00`);
}

type PasoActual = { nombre: string; tipo: string; asignacion: string; cargoClave: string | null; slaDiasHabiles: number | null };

/** Responsables del paso para la carga: las personas, o el rol de GECON cuando el paso es de un rol. */
export function responsablesParaCarga(
  paso: Pick<PasoActual, "asignacion" | "cargoClave">,
  datos: {
    asignadoA: { id: string; nombre: string } | null;
    anterior: { id: string; nombre: string } | null;
    asignados: { id: string; nombre: string }[];
    supervisores: { id: string; nombre: string }[];
  }
): ResponsableCarga[] {
  const personas = (l: { id: string; nombre: string }[]) => l.map((p) => ({ clave: p.id, nombre: p.nombre, esRol: false }));
  switch (paso.asignacion) {
    case "MANUAL":
      return personas(datos.asignadoA ? [datos.asignadoA] : []);
    case "RESPONSABLE_PASO_ANTERIOR":
      return personas(datos.anterior ? [datos.anterior] : []);
    case "PERSONAL_ASIGNADO":
      return personas(datos.asignados);
    case "SUPERVISOR":
      return personas(datos.supervisores);
    case "CARGO":
      return paso.cargoClave
        ? [{ clave: `rol:${paso.cargoClave}`, nombre: rolGeconDeClave(paso.cargoClave) ? etiquetaCargoClave(paso.cargoClave) : `Cargo: ${paso.cargoClave}`, esRol: true }]
        : [];
    default:
      return [];
  }
}

const SELECT_EXPEDIENTE = {
  id: true,
  numero: true,
  numeroContrato: true,
  codigoProceso: true,
  objeto: true,
  createdAt: true,
  etapaActual: true,
  cerrado: true,
  dependenciaSolicitanteId: true,
  dependenciaSolicitante: { select: { nombre: true } },
  asignados: { orderBy: { asignadoEn: "asc" }, select: { usuario: { select: { id: true, nombre: true } } } },
  supervisores: { select: { usuario: { select: { id: true, nombre: true } } } },
  solicitud: { select: { createdAt: true, aceptadaEn: true } },
  etapas: { where: { etapa: "PRECONTRACTUAL" }, select: { completadaEn: true } },
  instanciasFlujo: {
    orderBy: { iniciadoEn: "desc" },
    select: {
      id: true,
      flujoId: true,
      estado: true,
      iniciadoEn: true,
      pasoActualDesde: true,
      asignadoA: { select: { id: true, nombre: true } },
      iniciadoPor: { select: { id: true, nombre: true } },
      pasoActual: { select: { nombre: true, tipo: true, asignacion: true, cargoClave: true, slaDiasHabiles: true } },
      ejecuciones: {
        orderBy: { completadoEn: "asc" },
        select: { pasoId: true, completadoEn: true, resultado: true, responsable: { select: { id: true, nombre: true } } },
      },
    },
  },
} satisfies Prisma.ExpedienteContractualSelect;

type ExpedienteSeguimiento = Prisma.ExpedienteContractualGetPayload<{ select: typeof SELECT_EXPEDIENTE }>;
type InstanciaSeguimiento = ExpedienteSeguimiento["instanciasFlujo"][number];

/** El flujo terminó en «Rechazar…» (PAA o CDP): el contrato no sigue. */
export function fueRechazado(i: { ejecuciones: { resultado: string | null }[] } | undefined): boolean {
  const ultima = i?.ejecuciones.at(-1);
  return Boolean(ultima?.resultado && PATRON_RECHAZO.test(ultima.resultado));
}

function filaDe(e: ExpedienteSeguimiento, cal: CalendarioLaboral, ahora: Date): FilaSeguimiento {
  const i = e.instanciasFlujo.find((x) => x.estado === "EN_CURSO" && x.pasoActual && x.pasoActual.tipo !== "FIN");
  const asignados = e.asignados.map((a) => a.usuario);
  const supervisores = e.supervisores.map((s) => s.usuario);
  const base = {
    id: e.id,
    href: `/contratacion/expedientes/${e.id}`,
    etiqueta: e.numeroContrato ?? e.codigoProceso ?? e.numero,
    objeto: e.objeto,
    dependenciaId: e.dependenciaSolicitanteId,
    dependencia: e.dependenciaSolicitante.nombre,
    asignados,
  };
  if (!i?.pasoActual) {
    return { ...base, paso: null, responsable: "—", responsables: [], desde: null, diasEnPaso: null, limite: null, semaforo: "GRIS" };
  }
  const paso = i.pasoActual;
  const anterior = i.ejecuciones.at(-1)?.responsable ?? i.iniciadoPor ?? null;
  const termino = estadoTerminoPaso(i.pasoActualDesde, paso.slaDiasHabiles, cal, ahora);
  const responsable =
    paso.asignacion === "RESPONSABLE_PASO_ANTERIOR"
      ? (anterior?.nombre ?? "Responsable del paso anterior")
      : describirResponsablePaso(
          { asignacion: paso.asignacion as Parameters<typeof describirResponsablePaso>[0]["asignacion"], cargoClave: paso.cargoClave },
          { asignadoA: i.asignadoA, asignados, supervisores },
          "GECON"
        );
  return {
    ...base,
    paso: paso.nombre,
    responsable,
    responsables: responsablesParaCarga(paso, { asignadoA: i.asignadoA, anterior, asignados, supervisores }),
    desde: i.pasoActualDesde,
    diasEnPaso: i.pasoActualDesde ? diasHabilesEntre(i.pasoActualDesde, ahora, cal) : null,
    limite: termino?.limite ?? null,
    semaforo: semaforoDe(termino),
  };
}

function alcanceSolicitudes(p: PermisosUsuario): Prisma.SolicitudContratoWhereInput | null {
  if (veTodoElSeguimiento(p)) return { expediente: { eliminado: false } };
  const deps = new Set<string>([
    ...(veContratosDeSuUnidad(p) ? dependenciasDeUnidad(p) : []),
    ...(veContratosDeSuDependencia(p) ? dependenciasDeJefe(p) : []),
  ]);
  return deps.size ? { expediente: { eliminado: false, dependenciaSolicitanteId: { in: [...deps] } } } : null;
}

export type TiemposFlujo = {
  flujo: string;
  pasos: { id: string; nombre: string; slaDiasHabiles: number | null; tiempo: TiempoPaso | null }[];
};

export async function seguimientoCdCps(permisos: PermisosUsuario, cal: CalendarioLaboral, ahora = new Date()) {
  const visibles = construirWhereExpedienteContractual({}, permisos);
  const cdCps: Prisma.ExpedienteContractualWhereInput = { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: CAUSAL_CD_CPS };
  const alcance = alcanceSolicitudes(permisos);
  const [expedientes, solicitudes, sinEnlace] = await Promise.all([
    db.expedienteContractual.findMany({ where: { AND: [visibles, cdCps] }, orderBy: { createdAt: "desc" }, take: 1000, select: SELECT_EXPEDIENTE }),
    alcance ? db.solicitudContrato.groupBy({ by: ["estado"], where: alcance, _count: { _all: true } }) : null,
    expedientesSinEnlaceSecop({ AND: [visibles, cdCps] }),
  ]);

  const inicioMes = inicioMesColombia(ahora);
  const legalizacion = (e: ExpedienteSeguimiento) => e.etapas[0]?.completadaEn ?? null;
  const rechazados = expedientes.filter((e) => fueRechazado(e.instanciasFlujo[0]));
  const idsRechazados = new Set(rechazados.map((e) => e.id));
  const legalizados = expedientes.filter((e) => legalizacion(e));

  const filas = ordenarFilas(
    expedientes.filter((e) => e.etapaActual === "PRECONTRACTUAL" && !e.cerrado && !idsRechazados.has(e.id)).map((e) => filaDe(e, cal, ahora))
  );

  const conteoSolicitudes = solicitudes
    ? Object.fromEntries(solicitudes.map((s) => [s.estado, s._count._all]))
    : null;

  // Tiempos por paso del flujo CD-CPS más usado entre los expedientes visibles (el vigente, en la práctica).
  const instancias = expedientes.flatMap((e) => e.instanciasFlujo);
  const usoPorFlujo = new Map<string, number>();
  for (const i of instancias) usoPorFlujo.set(i.flujoId, (usoPorFlujo.get(i.flujoId) ?? 0) + 1);
  const flujoId = [...usoPorFlujo].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  let tiempos: TiemposFlujo | null = null;
  if (flujoId) {
    const flujo = await db.flujoTrabajo.findUnique({
      where: { id: flujoId },
      select: { nombre: true, pasos: { orderBy: { orden: "asc" }, select: { id: true, nombre: true, tipo: true, slaDiasHabiles: true } } },
    });
    if (flujo) {
      const delFlujo: InstanciaSeguimiento[] = instancias.filter((i) => i.flujoId === flujoId);
      const t = tiemposPorPaso(delFlujo, new Map(flujo.pasos.map((p) => [p.id, p.slaDiasHabiles])), cal);
      tiempos = {
        flujo: flujo.nombre,
        pasos: flujo.pasos.filter((p) => p.tipo !== "FIN").map((p) => ({ id: p.id, nombre: p.nombre, slaDiasHabiles: p.slaDiasHabiles, tiempo: t.get(p.id) ?? null })),
      };
    }
  }

  return {
    filas,
    indicadores: {
      solicitudes: conteoSolicitudes
        ? { borrador: conteoSolicitudes.BORRADOR ?? 0, radicadas: conteoSolicitudes.RADICADA ?? 0, devueltas: conteoSolicitudes.DEVUELTA ?? 0 }
        : null,
      enCurso: filas.length,
      vencidos: filas.filter((f) => f.semaforo === "ROJO").length,
      porVencer: filas.filter((f) => f.semaforo === "AMBAR").length,
      legalizadosMes: legalizados.filter((e) => legalizacion(e)! >= inicioMes).length,
      rechazados: rechazados.length,
      rechazadosMes: rechazados.filter((e) => (e.instanciasFlujo[0]?.ejecuciones.at(-1)?.completadoEn ?? new Date(0)) >= inicioMes).length,
      duracionDesdeAceptacion: promedioDiasHabiles(
        legalizados.map((e) => ({ inicio: e.solicitud?.aceptadaEn ?? e.createdAt, fin: legalizacion(e)! })),
        cal
      ),
      duracionDesdeSolicitud: promedioDiasHabiles(
        legalizados.filter((e) => e.solicitud).map((e) => ({ inicio: e.solicitud!.createdAt, fin: legalizacion(e)! })),
        cal
      ),
      legalizados: legalizados.length,
      sinEnlaceSecop: sinEnlace.length,
    },
    carga: veTodoElSeguimiento(permisos) ? cargaPorResponsable(filas) : null,
    tiempos,
  };
}

export type SeguimientoCdCps = Awaited<ReturnType<typeof seguimientoCdCps>>;

// ───────────────────────── Pago mensual (etapa contractual) ─────────────────────────

export type InformeParaSeguimiento = {
  periodo: string;
  estado: EstadoInformeMensual;
  enviadoEn: Date | null;
  revisadoEn: Date | null;
  devueltoEn: Date | null;
  /** SECOP II lo marca pagado (PR C2). */
  pagoConfirmadoEn?: Date | null;
};

/** El mes que le toca a un contrato: el más antiguo ya empezado cuyo pago no está aprobado ni pagado en SECOP II. null: al día. */
export function mesPendiente(
  periodos: readonly PeriodoInforme[],
  informes: readonly InformeParaSeguimiento[],
  hoy: Date
): { numero: number; periodo: PeriodoInforme; estado: EstadoInformeMensual; desde: Date | null } | null {
  for (const [i, p] of periodos.entries()) {
    if (p.desde.getTime() > hoy.getTime()) break;
    const inf = informes.find((x) => x.periodo === p.clave);
    const estado = inf?.estado ?? "PENDIENTE";
    if (estado === "APROBADO" || inf?.pagoConfirmadoEn) continue;
    const desde =
      estado === "ENVIADO" ? (inf?.enviadoEn ?? null) : estado === "REVISADO" ? (inf?.revisadoEn ?? null) : estado === "PENDIENTE" ? null : (inf?.devueltoEn ?? null);
    return { numero: i + 1, periodo: p, estado, desde };
  }
  return null;
}

export type FilaPagoMensual = {
  id: string;
  href: string;
  etiqueta: string;
  objeto: string;
  contratista: string;
  supervisores: string;
  /** Mes pendiente; null si está al día. */
  mes: { numero: number; rango: string; clave: string; estado: EstadoInformeMensual; loTiene: string; desde: Date | null; desdePeriodo: Date } | null;
  aprobados: number;
  /** Meses que SECOP II marca pagados. */
  pagados: number;
  meses: number;
};

const RANGO_ESTADO: Record<EstadoInformeMensual, number> = { RECHAZADO: 0, DEVUELTO: 1, ENVIADO: 2, REVISADO: 3, PENDIENTE: 4, APROBADO: 5 };

/** Los atrasados primero (el mes pendiente más antiguo arriba); los que están al día, al final. */
export function ordenarPagoMensual(filas: FilaPagoMensual[]): FilaPagoMensual[] {
  return [...filas].sort(
    (a, b) =>
      (a.mes?.desdePeriodo.getTime() ?? Infinity) - (b.mes?.desdePeriodo.getTime() ?? Infinity) ||
      (a.mes ? RANGO_ESTADO[a.mes.estado] : 9) - (b.mes ? RANGO_ESTADO[b.mes.estado] : 9) ||
      a.etiqueta.localeCompare(b.etiqueta, "es")
  );
}

/** Contratos CD-CPS en ejecución que la persona ve, con el mes que les toca en el pago mensual. */
export async function pagoMensualCdCps(permisos: PermisosUsuario, ahora = new Date()) {
  const visibles = construirWhereExpedienteContractual({}, permisos);
  const expedientes = await db.expedienteContractual.findMany({
    where: { AND: [visibles, { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: CAUSAL_CD_CPS, etapaActual: "CONTRACTUAL", cerrado: false }] },
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: {
      id: true,
      numero: true,
      numeroContrato: true,
      codigoProceso: true,
      objeto: true,
      fechaInicio: true,
      fechaFinEstimada: true,
      contratista: { select: { nombreORazonSocial: true } },
      supervisores: { select: { usuario: { select: { nombre: true } } } },
      informesMensuales: { select: { periodo: true, estado: true, enviadoEn: true, revisadoEn: true, devueltoEn: true, pagoConfirmadoEn: true } },
    },
  });
  const hoy = new Date(`${fechaArchivoColombia(ahora)}T00:00:00Z`);
  const filas = expedientes.map((e): FilaPagoMensual => {
    const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
    const m = mesPendiente(periodos, e.informesMensuales, hoy);
    return {
      id: e.id,
      href: m ? `/contratacion/expedientes/${e.id}/informes/${m.periodo.clave}` : `/contratacion/expedientes/${e.id}`,
      etiqueta: e.numeroContrato ?? e.codigoProceso ?? e.numero,
      objeto: e.objeto,
      contratista: e.contratista?.nombreORazonSocial ?? "—",
      supervisores: e.supervisores.map((s) => s.usuario.nombre).join(", ") || "Sin supervisor",
      mes: m
        ? {
            numero: m.numero,
            rango: etiquetaRangoPeriodo(m.periodo),
            clave: m.periodo.clave,
            estado: m.estado,
            loTiene: QUIEN_TIENE_EL_INFORME[m.estado],
            desde: m.desde,
            desdePeriodo: m.periodo.desde,
          }
        : null,
      aprobados: e.informesMensuales.filter((x) => x.estado === "APROBADO").length,
      pagados: e.informesMensuales.filter((x) => x.pagoConfirmadoEn).length,
      meses: periodos.length,
    };
  });
  const conteo = (estados: EstadoInformeMensual[]) => filas.filter((f) => f.mes && estados.includes(f.mes.estado)).length;
  return {
    filas: ordenarPagoMensual(filas),
    indicadores: {
      contratos: filas.length,
      conElContratista: conteo(["PENDIENTE", "DEVUELTO", "RECHAZADO"]),
      conElSupervisor: conteo(["ENVIADO"]),
      porAprobar: conteo(["REVISADO"]),
      alDia: filas.filter((f) => !f.mes).length,
    },
  };
}

export type PagoMensualCdCps = Awaited<ReturnType<typeof pagoMensualCdCps>>;

/**
 * Contratos sin enlace con SECOP II que le tocan a la persona (alerta permanente, decisión del 6-dic-2026): los suyos
 * como personal asignado y, para el Servidor designado, el Jefe, el Administrador de Contratación y el administrador,
 * todos los que ve. Consulta no los gestiona.
 */
export async function sinEnlaceSecopDe(permisos: PermisosUsuario, usuarioId: string): Promise<FaltaEnlace[]> {
  // El Servidor designado legaliza todos los contratos (act. 23 a 26): le tocan todos, como en el correo diario.
  if (esServidorDesignado(permisos)) return expedientesSinEnlaceSecop();
  const alcance: Prisma.ExpedienteContractualWhereInput = veTodosLosContratos(permisos)
    ? construirWhereExpedienteContractual({}, permisos)
    : { asignados: { some: { usuarioId } } };
  return expedientesSinEnlaceSecop(alcance);
}
