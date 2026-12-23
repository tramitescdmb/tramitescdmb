import { CODIGO_ACTA_LIQUIDACION, estadoLiquidacion } from "@/lib/liquidacion";
import {
  veTodosLosContratos,
  esSoloServidorDesignado,
  veContratosPorTarea,
  rigePorPerfil,
  esPersonalContratacion,
  veContratosDeSuDependencia,
  veContratosDeSuUnidad,
  dependenciasDeJefe,
  dependenciasDeUnidad,
  tienePermiso,
  esContratistaGecon,
  whereNoEsSuContrato,
} from "@/lib/permisos";
import { resumirPendientesFirma } from "@/lib/calidad-firma";
import type { EtapaContratacion, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import type { PermisosUsuario } from "@/lib/permisos";
import { construirWhereExpedienteContractual, obtenerRequisitosDeEtapa } from "@/lib/contratacion";
import { listarBuzon } from "@/lib/solicitudes-firma";
import { CODIGOS_FORMATO_POR_PERIODOS, calcularPeriodosInforme, etiquetaRangoPeriodo, periodosPorRadicar } from "@/lib/periodos-informe";
import { fechaArchivoColombia } from "@/lib/fecha";
import { puedeCargarSegunQuien, quienCargaRequisito } from "@/lib/gecon-quien-carga";
import type { RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { cargadoresDe } from "@/lib/gecon-quien-carga-servidor";

export function hoyColombia(): Date {
  return new Date(`${fechaArchivoColombia()}T00:00:00Z`);
}

export type InformePorRadicar = {
  expedienteId: string;
  numero: string;
  objeto: string;
  numeroInforme: number;
  numeroContrato: string | null;
  codigoProceso: string | null;
  contratista: string | null;
  mes: string;
  periodoClave: string;
  rango: string;
  radicaDesde: Date;
  diasDeRetraso: number;
};

export type DocumentoPorGestionar = {
  id: string;
  nombre: string;
  createdAt: Date;
  storagePath: string;
  categoria: string | null;
  requisito: RequisitoOrdenableFo80 | null;
  subidoPor: string;
  expediente: { id: string; numero: string; numeroContrato: string | null; codigoProceso: string | null; contratista: string | null };
};

function gestionaTodo(p: PermisosUsuario): boolean {
  return veTodosLosContratos(p);
}

function supervisaPorRolOPerfil(p: PermisosUsuario): boolean {
  return rigePorPerfil(p, "GECON") ? p.supervisaExpedientes.size > 0 : p.rolesContratacion.has("SUPERVISOR_INTERVENTOR");
}

function expedientesDonde(p: PermisosUsuario, caminos: Prisma.ExpedienteContractualWhereInput[], todo: boolean): Prisma.ExpedienteContractualWhereInput | null {
  // En sus propios contratos solo actúa como contratista: no le salen para validar ni para asignar firmantes.
  const noEsSuyo = whereNoEsSuContrato(p);
  const base: Prisma.ExpedienteContractualWhereInput = { eliminado: false, cerrado: false, ...(noEsSuyo ? { AND: [noEsSuyo] } : {}) };
  if (todo) return base;
  return caminos.length ? { ...base, OR: caminos } : null;
}

function expedientesParaAsignarFirmantes(p: PermisosUsuario) {
  const caminos: Prisma.ExpedienteContractualWhereInput[] = [];
  if (esPersonalContratacion(p)) caminos.push({ id: { in: Array.from(p.asignadoExpedientes) } });
  if (supervisaPorRolOPerfil(p)) caminos.push({ id: { in: Array.from(p.supervisaExpedientes) } });
  if (veContratosDeSuDependencia(p)) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeJefe(p)] } });
  if (veContratosDeSuUnidad(p)) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeUnidad(p)] } });
  if (rigePorPerfil(p, "GECON") && !tienePermiso(p, "gecon.firmantes", "ACTUALIZAR") && !p.esAdmin) return null;
  return expedientesDonde(p, caminos, gestionaTodo(p));
}

function expedientesParaValidar(p: PermisosUsuario) {
  const caminos: Prisma.ExpedienteContractualWhereInput[] = [];
  if (esPersonalContratacion(p)) caminos.push({ id: { in: Array.from(p.asignadoExpedientes) } });
  if (veContratosDeSuDependencia(p)) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeJefe(p)] } });
  if (rigePorPerfil(p, "GECON") && !tienePermiso(p, "gecon.validacion", "ACTUALIZAR") && !p.esAdmin) return null;
  // El Servidor designado no valida en el expediente (A-BS-PR29): no le cuentan todos los documentos por validar.
  return expedientesDonde(p, caminos, gestionaTodo(p) && !esSoloServidorDesignado(p));
}

const SELECT_DOCUMENTO_POR_GESTIONAR = {
  id: true,
  nombre: true,
  createdAt: true,
  storagePath: true,
  categoria: true,
  requisito: { select: { nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true } },
  subidoPor: { select: { nombre: true } },
  expediente: { select: { id: true, numero: true, numeroContrato: true, codigoProceso: true, contratista: { select: { nombreORazonSocial: true } } } },
} satisfies Prisma.DocumentoContratoSelect;

function aDocumentoPorGestionar(d: Prisma.DocumentoContratoGetPayload<{ select: typeof SELECT_DOCUMENTO_POR_GESTIONAR }>): DocumentoPorGestionar {
  return {
    id: d.id,
    nombre: d.nombre,
    createdAt: d.createdAt,
    storagePath: d.storagePath,
    categoria: d.categoria,
    requisito: d.requisito,
    subidoPor: d.subidoPor.nombre,
    expediente: { ...d.expediente, contratista: d.expediente.contratista?.nombreORazonSocial ?? null },
  };
}

async function documentosPorGestionar(permisos: PermisosUsuario) {
  const asignables = expedientesParaAsignarFirmantes(permisos);
  const validables = expedientesParaValidar(permisos);
  const whereSinFirmante: Prisma.DocumentoContratoWhereInput | null = asignables && {
    requiereFirma: true,
    cargadoEnSecop: false,
    estadoValidacion: "PENDIENTE",
    firmas: { none: {} },
    solicitudesFirma: { none: { rol: "FIRMA", estado: { not: "RECHAZADA" } } },
    expediente: asignables,
  };
  const wherePorValidar: Prisma.DocumentoContratoWhereInput | null = validables && { etapa: "PRECONTRACTUAL", estadoValidacion: "PENDIENTE", requiereFirma: false, expediente: validables };
  const [sinFirmante, totalSinFirmante, porValidar, totalPorValidar] = await Promise.all([
    whereSinFirmante ? db.documentoContrato.findMany({ where: whereSinFirmante, orderBy: { createdAt: "asc" }, take: 200, select: SELECT_DOCUMENTO_POR_GESTIONAR }) : Promise.resolve([]),
    whereSinFirmante ? db.documentoContrato.count({ where: whereSinFirmante }) : Promise.resolve(0),
    wherePorValidar ? db.documentoContrato.findMany({ where: wherePorValidar, orderBy: { createdAt: "asc" }, take: 200, select: SELECT_DOCUMENTO_POR_GESTIONAR }) : Promise.resolve([]),
    wherePorValidar ? db.documentoContrato.count({ where: wherePorValidar }) : Promise.resolve(0),
  ]);
  return {
    sinFirmante: { total: totalSinFirmante, lista: sinFirmante.map(aDocumentoPorGestionar), aplica: Boolean(asignables) },
    porValidar: { total: totalPorValidar, lista: porValidar.map(aDocumentoPorGestionar), aplica: Boolean(validables) },
  };
}

export function agruparPorExpediente(docs: DocumentoPorGestionar[]) {
  const grupos = new Map<string, { expediente: DocumentoPorGestionar["expediente"]; documentos: DocumentoPorGestionar[] }>();
  for (const d of docs) {
    const g = grupos.get(d.expediente.id) ?? { expediente: d.expediente, documentos: [] };
    g.documentos.push(d);
    grupos.set(d.expediente.id, g);
  }
  return [...grupos.values()];
}

export async function obtenerTrabajoPendienteContratacion(userId: string, permisos: PermisosUsuario, verSinContratista: boolean) {
  const where = construirWhereExpedienteContractual({}, permisos);
  const hoy = hoyColombia();

  const gestiona = permisos.esAdmin || !esContratistaGecon(permisos);
  const noEsSuyo = whereNoEsSuContrato(permisos);
  const [buzon, enEjecucion, sinContratista, terminados, porGestionar] = await Promise.all([
    listarBuzon(userId, "documentoContrato"),
    db.expedienteContractual.findMany({
      where: { AND: [where, { etapaActual: "CONTRACTUAL", cerrado: false, fechaInicio: { not: null }, fechaFinEstimada: { not: null } }] },
      take: 500,
      select: {
        id: true,
        numero: true,
        numeroContrato: true,
        codigoProceso: true,
        contratista: { select: { nombreORazonSocial: true } },
        objeto: true,
        fechaInicio: true,
        fechaFinEstimada: true,
        documentos: {
          where: { periodoMes: { not: null }, requisito: { codigoFormato: { in: CODIGOS_FORMATO_POR_PERIODOS } } },
          select: { periodoMes: true },
        },
      },
    }),
    verSinContratista
      ? db.expedienteContractual.count({ where: { AND: [where, { contratistaId: null, cerrado: false }] } })
      : Promise.resolve(0),
    gestiona
      ? db.expedienteContractual.findMany({
          // Por liquidar: abiertos con el plazo vencido, sin contar los que siguen en la etapa precontractual.
          where: { AND: [where, { cerrado: false, etapaActual: { not: "PRECONTRACTUAL" }, fechaFinEstimada: { lt: hoy } }, ...(noEsSuyo ? [noEsSuyo] : [])] },
          take: 300,
          select: {
            id: true,
            numero: true,
            numeroContrato: true,
            codigoProceso: true,
            tipoContrato: true,
            terminadoAnticipadamente: true,
            fechaFinEstimada: true,
            documentos: { where: { requisito: { codigoFormato: { contains: CODIGO_ACTA_LIQUIDACION } } }, select: { id: true }, take: 1 },
          },
        })
      : Promise.resolve([]),
    documentosPorGestionar(permisos),
  ]);

  const liquidaciones = terminados
    .map((e) => ({
      expediente: e,
      estado: estadoLiquidacion({
        terminacion: e.fechaFinEstimada,
        tipoContrato: e.tipoContrato,
        terminadoAnticipadamente: e.terminadoAnticipadamente,
        liquidado: e.documentos.length > 0,
        hoy,
      }),
    }))
    .filter((l) => ["mutuo-acuerdo", "unilateral", "residual", "sin-competencia"].includes(l.estado.fase))
    .sort((a, b) => a.estado.dias - b.estado.dias);

  const firmas = buzon.filter((s) => s.rol === "FIRMA" || s.rol === "VISTO_BUENO");

  const informes: InformePorRadicar[] = [];
  for (const e of enEjecucion) {
    const claves = new Set(e.documentos.map((d) => d.periodoMes!));
    for (const p of periodosPorRadicar(calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada), claves, hoy)) {
      informes.push({
        expedienteId: e.id,
        numero: e.numero,
        objeto: e.objeto,
        numeroInforme: p.numero,
        numeroContrato: e.numeroContrato,
        codigoProceso: e.codigoProceso,
        contratista: e.contratista?.nombreORazonSocial ?? null,
        mes: p.periodo.desde.toLocaleDateString("es-CO", { month: "long", timeZone: "UTC" }),
        periodoClave: p.periodo.clave,
        rango: etiquetaRangoPeriodo(p.periodo),
        radicaDesde: p.periodo.radicaDesde,
        diasDeRetraso: p.diasDeRetraso,
      });
    }
  }
  informes.sort((a, b) => b.diasDeRetraso - a.diasDeRetraso);

  return {
    firmas: {
      total: firmas.length,
      listos: firmas.filter((s) => s.puedeActuar).length,
      resumen: resumirPendientesFirma(firmas),
      lista: firmas.slice(0, 50),
    },
    informes: { total: informes.length, lista: informes.slice(0, 200) },
    liquidaciones,
    sinContratista,
    sinFirmante: porGestionar.sinFirmante,
    porValidar: porGestionar.porValidar,
  };
}

export async function obtenerResumenSistemaContratacion() {
  const [expedientes, contratistas, documentosPorValidar, usuariosConRol, eventos] = await Promise.all([
    db.expedienteContractual.count({ where: { esSolicitud: false } }),
    db.contratista.count(),
    db.documentoContrato.count({ where: { estadoValidacion: "PENDIENTE", expediente: { esSolicitud: false } } }),
    db.usuario.count({ where: { activo: true, rolesContratacion: { isEmpty: false } } }),
    db.eventoContratacion.findMany({
      orderBy: { createdAt: "desc" },
      take: 12,
      include: { expediente: { select: { id: true, numero: true } }, usuario: { select: { nombre: true } } },
    }),
  ]);
  return { expedientes, contratistas, documentosPorValidar, usuariosConRol, eventos };
}

export type RequisitosPorCargar = {
  expediente: { id: string; numero: string; numeroContrato: string | null; codigoProceso: string | null };
  contratista: string | null;
  etapa: EtapaContratacion;
  requisitos: { id: string; nombre: string; rechazado: boolean }[];
};

/**
 * Lo que le toca cargar a la persona: en los expedientes que tiene asignados o supervisa, y además en los de su Unidad
 * Gestora y en los que tiene una tarea (Talento Humano, Banco, Presupuesto). En el CD-CPS precontractual solo cuenta lo
 * que carga según su papel (gecon-quien-carga.ts): al Profesional líder no le salen el RP ni la designación del
 * supervisor, y a la Unidad Gestora solo lo suyo (22-dic-2026).
 */
export async function requisitosPorCargarPropios(permisos: PermisosUsuario): Promise<RequisitosPorCargar[]> {
  const directos = new Set([...permisos.asignadoExpedientes, ...permisos.supervisaExpedientes]);
  const porTarea = veContratosPorTarea(permisos) ? [...(permisos.geconTareas ?? [])] : [];
  const unidad = veContratosDeSuUnidad(permisos) ? [...dependenciasDeUnidad(permisos)] : [];
  if (directos.size === 0 && porTarea.length === 0 && unidad.length === 0) return [];
  const caminos: Prisma.ExpedienteContractualWhereInput[] = [{ id: { in: [...directos, ...porTarea] } }];
  if (unidad.length > 0) caminos.push({ dependenciaSolicitanteId: { in: unidad } });
  const expedientes = await db.expedienteContractual.findMany({
    where: { OR: caminos, eliminado: false, cerrado: false, esSolicitud: false, AND: [whereNoEsSuContrato(permisos) ?? {}] },
    take: 200,
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      numero: true,
      numeroContrato: true,
      codigoProceso: true,
      modalidadSeleccion: true,
      causalContratacionDirecta: true,
      etapaActual: true,
      tipoContrato: true,
      terminadoAnticipadamente: true,
      dependenciaSolicitanteId: true,
      contratistaId: true,
      solicitud: { select: { id: true } },
      contratista: { select: { nombreORazonSocial: true } },
      documentos: { where: { requisitoId: { not: null } }, select: { requisitoId: true, etapa: true, estadoValidacion: true, createdAt: true } },
    },
  });
  const resultado: RequisitosPorCargar[] = [];
  for (const e of expedientes) {
    const requisitos = await obtenerRequisitosDeEtapa(e.modalidadSeleccion, e.etapaActual, e.tipoContrato, e.terminadoAnticipadamente, e.causalContratacionDirecta);
    const suyos = cargadoresDe(permisos, e);
    const directo = directos.has(e.id);
    const leToca = (r: (typeof requisitos)[number]) => {
      const quien = quienCargaRequisito(r, e, Boolean(e.solicitud));
      // Sin regla de quién carga: como antes, solo en lo que tiene asignado o supervisa.
      return quien === null ? directo : puedeCargarSegunQuien(quien, suyos);
    };
    const faltan = requisitos
      .filter((r) => r.obligatorio && !(r.codigoFormato && CODIGOS_FORMATO_POR_PERIODOS.includes(r.codigoFormato)))
      .filter(leToca)
      .flatMap((r) => {
        const ultimo = e.documentos
          .filter((d) => d.requisitoId === r.id && d.etapa === e.etapaActual)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        if (ultimo && ultimo.estadoValidacion !== "RECHAZADO") return [];
        return [{ id: r.id, nombre: r.nombre, rechazado: Boolean(ultimo) }];
      });
    if (faltan.length > 0) {
      resultado.push({
        expediente: { id: e.id, numero: e.numero, numeroContrato: e.numeroContrato, codigoProceso: e.codigoProceso },
        contratista: e.contratista?.nombreORazonSocial ?? null,
        etapa: e.etapaActual,
        requisitos: faltan,
      });
    }
  }
  return resultado;
}

export async function contarInformesPorRadicarPropios(permisos: PermisosUsuario): Promise<number> {
  const propios = [
    ...(permisos.contratistaId ? [{ contratistaId: permisos.contratistaId }] : []),
    ...(permisos.supervisaExpedientes.size ? [{ id: { in: [...permisos.supervisaExpedientes] } }] : []),
  ];
  if (propios.length === 0) return 0;
  const hoy = hoyColombia();
  const contratos = await db.expedienteContractual.findMany({
    where: { OR: propios, eliminado: false, etapaActual: "CONTRACTUAL", cerrado: false, fechaInicio: { not: null }, fechaFinEstimada: { not: null } },
    take: 200,
    select: {
      fechaInicio: true,
      fechaFinEstimada: true,
      documentos: { where: { periodoMes: { not: null }, requisito: { codigoFormato: { in: CODIGOS_FORMATO_POR_PERIODOS } } }, select: { periodoMes: true } },
    },
  });
  return contratos.reduce(
    (n, e) => n + periodosPorRadicar(calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada), new Set(e.documentos.map((d) => d.periodoMes!)), hoy).length,
    0
  );
}
