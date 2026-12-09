// GECON · Fase contractual del CD-CPS, PR B: el informe de cada mes, con el modelo «GECON prepara y firma; SECOP II radica
// y paga» (decisión del usuario del 7-dic-2026).
//
// En GECON el contratista carga su informe de cumplimiento (A-BS-FO132, que firma él) y la planilla de seguridad social con
// su verificación, registra el número y la fecha de pago, y lo envía. GECON pide entonces la firma del supervisor en el
// FO132. El supervisor verifica la planilla, firma el FO132, carga y firma su informe (A-BS-FO116) y el control de procesos
// (E-GE-FO02), y marca el informe revisado o lo devuelve con motivo. La Unidad Gestora carga el documento equivalente (lo
// firma el contratista) y, con el informe revisado, el acta de recibo y pago parcial (A-BS-FO127: supervisor, contratista y,
// al final, el Subdirector, que con su firma aprueba el pago). Las evidencias van solo en SECOP II, donde el contratista
// radica la cuenta y el supervisor la aprueba. El Subdirector, los PDF para SECOP II y el cierre con el API llegan en el PR C.

import type { EstadoInformeMensual, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hoyColombia } from "@/lib/contratacion-panel";
import { obtenerRequisitosDeEtapa, registrarEventoContratacion } from "@/lib/contratacion";
import { calcularPeriodosInforme, etiquetaRangoPeriodo, type PeriodoInforme } from "@/lib/periodos-informe";
import {
  aplicaInformeDelMes,
  contratistaPuedeEditar,
  documentoBloqueado,
  documentoDelMes,
  DOCUMENTOS_DEL_MES,
  estadosDesde,
  estadoTras,
  ETIQUETA_ESTADO_INFORME,
  firmantesDelDocumento,
  faltantesParaAccion,
  periodoIniciado,
  problemaPlanilla,
  siguienteEstado,
  CODIGO_FO132,
  type AccionInforme,
  type QuienFirma,
  type RolInforme,
} from "@/lib/gecon-informe-mes";
import { esUnidadGestoraDe } from "@/lib/gecon-solicitud";
import { jefesQueFirmanRt } from "@/lib/gecon-solicitudes";
import { asignarFirmantes } from "@/lib/solicitudes-firma";
import { permisosEnExpediente, type PermisosUsuario } from "@/lib/permisos";
import { avisarInformeDelMes } from "@/lib/gecon-informe-mes-avisos";

export class ErrorInforme extends Error {
  constructor(
    mensaje: string,
    readonly estado: number = 400
  ) {
    super(mensaje);
  }
}

const MOTIVO_MINIMO = 10;
const CODIGOS = DOCUMENTOS_DEL_MES.map((d) => d.codigo);

const SELECT_EXPEDIENTE = {
  id: true,
  numero: true,
  codigoProceso: true,
  objeto: true,
  modalidadSeleccion: true,
  causalContratacionDirecta: true,
  tipoContrato: true,
  terminadoAnticipadamente: true,
  etapaActual: true,
  cerrado: true,
  eliminado: true,
  fechaInicio: true,
  fechaFinEstimada: true,
  dependenciaSolicitanteId: true,
  contratistaId: true,
  contratista: { select: { nombreORazonSocial: true, usuarioId: true } },
  supervisores: { select: { usuarioId: true, usuario: { select: { nombre: true } } } },
} satisfies Prisma.ExpedienteContractualSelect;

type ExpedienteInforme = Prisma.ExpedienteContractualGetPayload<{ select: typeof SELECT_EXPEDIENTE }>;

const SELECT_DOCUMENTO = {
  id: true,
  nombre: true,
  mimeType: true,
  requiereFirma: true,
  createdAt: true,
  subidoPor: { select: { nombre: true } },
  requisito: { select: { codigoFormato: true } },
  firmas: { select: { usuarioId: true, fechaHora: true, usuario: { select: { nombre: true } } } },
  solicitudesFirma: {
    where: { rol: "FIRMA" as const, estado: { not: "RECHAZADA" as const } },
    select: { id: true, estado: true, usuarioAsignadoId: true, usuarioAsignado: { select: { nombre: true } } },
  },
} satisfies Prisma.DocumentoContratoSelect;

export type DocumentoDelMes = Prisma.DocumentoContratoGetPayload<{ select: typeof SELECT_DOCUMENTO }>;

export type RolesEnInforme = Record<RolInforme, boolean>;

/** Quién es esta persona en el informe: contratista y supervisor por el expediente; Unidad Gestora por su dependencia. */
export function rolesEnInforme(permisos: PermisosUsuario, e: ExpedienteInforme, usuarioId: string): RolesEnInforme {
  return {
    CONTRATISTA: Boolean(e.contratista?.usuarioId) && e.contratista!.usuarioId === usuarioId,
    SUPERVISOR: e.supervisores.some((s) => s.usuarioId === usuarioId),
    // En su propio contrato solo actúa como contratista (conflicto de interés).
    UNIDAD_GESTORA: esUnidadGestoraDe(permisosEnExpediente(permisos, e), e.dependenciaSolicitanteId),
  };
}

async function cargarExpediente(expedienteId: string): Promise<ExpedienteInforme> {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: SELECT_EXPEDIENTE });
  if (!e || e.eliminado) throw new ErrorInforme("El expediente no existe.", 404);
  if (!aplicaInformeDelMes(e)) throw new ErrorInforme("El informe del mes es, por ahora, solo de los contratos de prestación de servicios (CD-CPS).", 409);
  return e;
}

function periodoDe(e: ExpedienteInforme, clave: string): { periodo: PeriodoInforme; numero: number } {
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const i = periodos.findIndex((p) => p.clave === clave);
  if (i < 0) throw new ErrorInforme("Ese mes no está dentro de las fechas del contrato.", 404);
  return { periodo: periodos[i]!, numero: i + 1 };
}

/** Los requisitos del catálogo para los documentos del mes de este contrato (nombre e id para cargarlos). */
async function requisitosDelMes(e: ExpedienteInforme) {
  const todos = await obtenerRequisitosDeEtapa(e.modalidadSeleccion, "CONTRACTUAL", e.tipoContrato ?? "PRESTACION_SERVICIOS", e.terminadoAnticipadamente, e.causalContratacionDirecta);
  return DOCUMENTOS_DEL_MES.map((d) => ({ ...d, requisito: todos.find((r) => r.codigoFormato === d.codigo) ?? null }));
}

const firmaron = (d: DocumentoDelMes) => d.firmas.map((f) => f.usuarioId);

/** Todo lo de un mes: el informe, sus documentos, lo que falta y quién es la persona en él. */
export async function informeDelMes(expedienteId: string, clave: string, permisos: PermisosUsuario, usuarioId: string) {
  const e = await cargarExpediente(expedienteId);
  const { periodo, numero } = periodoDe(e, clave);
  const [informe, documentos, requisitos, eventos] = await Promise.all([
    db.informeMensualContrato.findUnique({ where: { expedienteId_periodo: { expedienteId, periodo: clave } } }),
    db.documentoContrato.findMany({
      where: { expedienteId, periodoMes: clave, requisito: { codigoFormato: { in: CODIGOS } } },
      orderBy: { createdAt: "asc" },
      select: SELECT_DOCUMENTO,
    }),
    requisitosDelMes(e),
    db.eventoContratacion.findMany({
      where: { expedienteId, tipo: { startsWith: "INFORME_MES_" }, detalle: { contains: `[${clave}]` } },
      orderBy: { createdAt: "desc" },
      select: { id: true, tipo: true, detalle: true, createdAt: true, usuario: { select: { nombre: true } } },
    }),
  ]);
  const estado: EstadoInformeMensual = informe?.estado ?? "PENDIENTE";
  const hoy = hoyColombia();
  const docs = documentos.map((d) => ({ codigo: d.requisito?.codigoFormato ?? null, firmantesQueFirmaron: firmaron(d) }));
  const nombres = Object.fromEntries(requisitos.map((r) => [r.codigo, r.requisito?.nombre ?? r.codigo]));
  const supervisoresIds = e.supervisores.map((s) => s.usuarioId);
  const planillaOk = !problemaPlanilla({ numero: informe?.planillaNumero, fechaPago: informe?.planillaFechaPago }, periodo, hoy);
  return {
    expediente: e,
    periodo,
    numero,
    estado,
    informe,
    roles: rolesEnInforme(permisos, e, usuarioId),
    casillas: requisitos.map((r) => ({
      ...r,
      documento: documentos.find((d) => d.requisito?.codigoFormato === r.codigo) ?? null,
      bloqueado: documentoBloqueado(r.codigo, estado),
    })),
    faltanParaEnviar: faltantesParaAccion("ENVIAR", docs, { planillaOk, contratistaUsuarioId: e.contratista?.usuarioId, nombres }),
    faltanParaRevisar: faltantesParaAccion("REVISAR", docs, { planillaOk: true, planillaVerificada: true, supervisoresIds, nombres }),
    planillaOk,
    periodoIniciado: periodoIniciado(periodo, hoy),
    abierto: !e.cerrado && e.etapaActual === "CONTRACTUAL",
    eventos,
  };
}

export type InformeDelMes = Awaited<ReturnType<typeof informeDelMes>>;

/** Estado de cada mes del contrato, para la ficha del expediente. */
export async function resumenInformesDelMes(expedienteId: string) {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: SELECT_EXPEDIENTE });
  if (!e || e.eliminado || !aplicaInformeDelMes(e)) return null;
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const [informes, documentos] = await Promise.all([
    db.informeMensualContrato.findMany({ where: { expedienteId }, select: { periodo: true, estado: true, motivoDevolucion: true } }),
    db.documentoContrato.groupBy({ by: ["periodoMes"], where: { expedienteId, periodoMes: { not: null }, requisito: { codigoFormato: { in: CODIGOS } } }, _count: { _all: true } }),
  ]);
  const hoy = hoyColombia();
  return periodos.map((p, i) => {
    const inf = informes.find((x) => x.periodo === p.clave);
    return {
      clave: p.clave,
      numero: i + 1,
      rango: etiquetaRangoPeriodo(p),
      estado: (inf?.estado ?? "PENDIENTE") as EstadoInformeMensual,
      motivoDevolucion: inf?.motivoDevolucion ?? null,
      documentos: documentos.find((d) => d.periodoMes === p.clave)?._count._all ?? 0,
      totalDocumentos: CODIGOS.length,
      iniciado: periodoIniciado(p, hoy),
    };
  });
}

// ───────────────────────── Acciones ─────────────────────────

function etiquetaMes(numero: number, periodo: PeriodoInforme): string {
  return `mes ${numero} (${etiquetaRangoPeriodo(periodo)}) [${periodo.clave}]`;
}

function exigirAbierto(e: ExpedienteInforme) {
  if (e.cerrado) throw new ErrorInforme("El expediente está cerrado.", 409);
  if (e.etapaActual !== "CONTRACTUAL") throw new ErrorInforme("El informe del mes se tramita en la etapa Contractual.", 409);
}

function exigirRol(roles: RolesEnInforme, rol: RolInforme, mensaje: string) {
  if (!roles[rol]) throw new ErrorInforme(mensaje, 403);
}

/** Cambia el estado solo si sigue en uno de los permitidos (dos personas a la vez no lo cambian dos veces). */
async function cambiarEstado(expedienteId: string, periodo: string, accion: AccionInforme, data: Prisma.InformeMensualContratoUpdateManyMutationInput) {
  await db.informeMensualContrato.upsert({ where: { expedienteId_periodo: { expedienteId, periodo } }, create: { expedienteId, periodo }, update: {} });
  const r = await db.informeMensualContrato.updateMany({
    where: { expedienteId, periodo, estado: { in: [...estadosDesde(accion)] } },
    data: { ...data, estado: estadoTras(accion) },
  });
  if (r.count === 0) throw new ErrorInforme("El informe de este mes cambió mientras lo veía: recargue la página.", 409);
}

/** El contratista registra el número y la fecha de pago de la planilla de seguridad social del mes. */
export async function guardarPlanilla(
  expedienteId: string,
  clave: string,
  datos: { numero: string; fechaPago: string },
  permisos: PermisosUsuario,
  usuarioId: string
) {
  const e = await cargarExpediente(expedienteId);
  exigirAbierto(e);
  exigirRol(rolesEnInforme(permisos, e, usuarioId), "CONTRATISTA", "Solo el contratista registra la planilla de su informe.");
  const { periodo, numero } = periodoDe(e, clave);
  const fechaPago = /^\d{4}-\d{2}-\d{2}$/.test(datos.fechaPago) ? new Date(`${datos.fechaPago}T00:00:00Z`) : null;
  const numeroPlanilla = datos.numero.trim();
  const problema = problemaPlanilla({ numero: numeroPlanilla, fechaPago }, periodo, hoyColombia());
  if (problema) throw new ErrorInforme(problema);
  const actual = await db.informeMensualContrato.findUnique({ where: { expedienteId_periodo: { expedienteId, periodo: clave } }, select: { estado: true } });
  if (actual && !contratistaPuedeEditar(actual.estado)) {
    throw new ErrorInforme(`El informe de este mes está «${ETIQUETA_ESTADO_INFORME[actual.estado]}»: la planilla ya no se cambia.`, 409);
  }
  const r = await db.informeMensualContrato.upsert({
    where: { expedienteId_periodo: { expedienteId, periodo: clave } },
    create: { expedienteId, periodo: clave, planillaNumero: numeroPlanilla, planillaFechaPago: fechaPago },
    update: { planillaNumero: numeroPlanilla, planillaFechaPago: fechaPago, planillaVerificadaEn: null, planillaVerificadaCon: null },
    select: { estado: true },
  });
  if (!contratistaPuedeEditar(r.estado)) throw new ErrorInforme("El informe de este mes cambió mientras lo veía: recargue la página.", 409);
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_PLANILLA",
    `Registró la planilla de seguridad social del ${etiquetaMes(numero, periodo)}: n.º ${numeroPlanilla}, pagada el ${datos.fechaPago}.`,
    usuarioId
  );
}

/** El contratista envía el informe del mes al supervisor. */
export async function enviarInforme(expedienteId: string, clave: string, permisos: PermisosUsuario, usuarioId: string) {
  const i = await informeDelMes(expedienteId, clave, permisos, usuarioId);
  exigirAbierto(i.expediente);
  exigirRol(i.roles, "CONTRATISTA", "Solo el contratista envía su informe del mes.");
  if (!siguienteEstado(i.estado, "ENVIAR")) throw new ErrorInforme(`El informe de este mes ya está «${ETIQUETA_ESTADO_INFORME[i.estado]}».`, 409);
  if (!i.periodoIniciado) throw new ErrorInforme("Este mes todavía no ha empezado: el informe se envía desde el primer día del periodo.", 409);
  if (i.expediente.supervisores.length === 0) throw new ErrorInforme("El contrato no tiene supervisor asignado: pida a Contratación que lo asigne.", 409);
  if (i.faltanParaEnviar.length > 0) throw new ErrorInforme(`Falta: ${i.faltanParaEnviar.join("; ")}.`, 409);
  await cambiarEstado(expedienteId, clave, "ENVIAR", { enviadoEn: new Date(), planillaVerificadaEn: null, planillaVerificadaCon: null });
  const reenvio = i.estado === "DEVUELTO" || i.estado === "RECHAZADO";
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_ENVIADO",
    `${reenvio ? "Envió de nuevo" : "Envió"} el informe del ${etiquetaMes(i.numero, i.periodo)} al supervisor.`,
    usuarioId
  );
  // El supervisor firma el FO132 al revisarlo: su firma se pide ahora, cuando el contratista ya firmó.
  const fo132 = i.casillas.find((c) => c.codigo === CODIGO_FO132)?.documento;
  const alEnviar = documentoDelMes(CODIGO_FO132)?.firmaAlEnviar ?? [];
  if (fo132 && alEnviar.length > 0) await pedirFirmasDelMes(fo132.id, usuarioId, null, null, alEnviar);
  avisarInformeDelMes("INFORME_MES_ENVIADO", expedienteId, clave, usuarioId);
}

/** El supervisor devuelve el informe al contratista, con motivo. */
export async function devolverInforme(expedienteId: string, clave: string, motivo: string, permisos: PermisosUsuario, usuarioId: string) {
  const i = await informeDelMes(expedienteId, clave, permisos, usuarioId);
  exigirAbierto(i.expediente);
  exigirRol(i.roles, "SUPERVISOR", "Solo el supervisor del contrato devuelve el informe.");
  const texto = motivo.trim();
  if (texto.length < MOTIVO_MINIMO) throw new ErrorInforme(`Escriba el motivo de la devolución (al menos ${MOTIVO_MINIMO} caracteres): el contratista lo ve para corregir.`);
  if (!siguienteEstado(i.estado, "DEVOLVER")) throw new ErrorInforme(`El informe de este mes está «${ETIQUETA_ESTADO_INFORME[i.estado]}»: solo se devuelve uno enviado.`, 409);
  await cambiarEstado(expedienteId, clave, "DEVOLVER", { devueltoEn: new Date(), motivoDevolucion: texto, vecesDevuelto: { increment: 1 } });
  await registrarEventoContratacion(expedienteId, "INFORME_MES_DEVUELTO", `Devolvió el informe del ${etiquetaMes(i.numero, i.periodo)}. Motivo: ${texto}`, usuarioId);
  avisarInformeDelMes("INFORME_MES_DEVUELTO", expedienteId, clave, usuarioId);
}

/** El supervisor marca el informe revisado: verificó la planilla y cargó y firmó lo suyo. */
export async function revisarInforme(expedienteId: string, clave: string, planillaVerificada: boolean, permisos: PermisosUsuario, usuarioId: string) {
  const i = await informeDelMes(expedienteId, clave, permisos, usuarioId);
  exigirAbierto(i.expediente);
  exigirRol(i.roles, "SUPERVISOR", "Solo el supervisor del contrato revisa el informe.");
  if (!siguienteEstado(i.estado, "REVISAR")) throw new ErrorInforme(`El informe de este mes está «${ETIQUETA_ESTADO_INFORME[i.estado]}»: solo se revisa uno enviado.`, 409);
  const faltan = i.faltanParaRevisar.filter((f) => !f.startsWith("confirmar"));
  if (!planillaVerificada) faltan.push("confirmar que verificó la planilla");
  if (faltan.length > 0) throw new ErrorInforme(`Falta: ${faltan.join("; ")}.`, 409);
  await cambiarEstado(expedienteId, clave, "REVISAR", { revisadoEn: new Date(), planillaVerificadaEn: new Date(), planillaVerificadaCon: "SUPERVISOR" });
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_REVISADO",
    `Revisó el informe del ${etiquetaMes(i.numero, i.periodo)} y verificó la planilla n.º ${i.informe?.planillaNumero ?? "—"}. Sigue la Unidad Gestora: acta de pago parcial y documento equivalente.`,
    usuarioId
  );
  avisarInformeDelMes("INFORME_MES_REVISADO", expedienteId, clave, usuarioId);
}

// ───────────────────────── Firmas que pide GECON solo ─────────────────────────

/** El Subdirector del contrato: el jefe que aprueba los contratos de la dependencia (el que firma el RT). */
export async function subdirectorDelContrato(e: { id: string; dependenciaSolicitanteId: string }): Promise<string | null> {
  const { jefes } = await jefesQueFirmanRt(e.dependenciaSolicitanteId);
  if (jefes.length === 1) return jefes[0]!.id;
  if (jefes.length === 0) return null;
  // Si hay varios, el que firmó el RT de este contrato.
  const firmo = await db.firmaDocumentoContrato.findFirst({
    where: { usuarioId: { in: jefes.map((j) => j.id) }, documento: { expedienteId: e.id, requisito: { codigoFormato: { contains: "A-BS-FO85" } } } },
    select: { usuarioId: true },
  });
  return firmo?.usuarioId ?? null;
}

/**
 * Al cargar (o reemplazar) un documento del mes que lleva firmas, GECON pide solo las que exige el trámite. Si alguien no
 * está definido (p. ej. el Subdirector), queda en el historial para pedirla a mano. Nunca impide la carga.
 */
export async function pedirFirmasDelMes(
  documentoId: string,
  actorId: string,
  ip: string | null = null,
  userAgent: string | null = null,
  /** Quiénes; por omisión, los que firman al cargar el documento. */
  quienes?: readonly QuienFirma[]
): Promise<void> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      nombre: true,
      periodoMes: true,
      expedienteId: true,
      requisito: { select: { codigoFormato: true } },
      firmas: { select: { usuarioId: true } },
      solicitudesFirma: { where: { rol: { not: "LECTURA" }, estado: { not: "RECHAZADA" } }, select: { usuarioAsignadoId: true } },
      expediente: { select: SELECT_EXPEDIENTE },
    },
  });
  if (!doc?.periodoMes || !aplicaInformeDelMes(doc.expediente)) return;
  const codigo = doc.requisito?.codigoFormato;
  const def = documentoDelMes(codigo);
  const lista = quienes ?? def?.firma ?? [];
  if (!def || lista.length === 0) return;
  const e = doc.expediente;
  // Turno de firma del trámite (no la jerarquía): el del FO127 es supervisor, contratista y, al final, el Subdirector.
  const turnos = firmantesDelDocumento(codigo);
  const faltan: string[] = [];
  const pedidos: { usuarioId: string; orden: number }[] = [];
  for (const quien of lista) {
    const orden = turnos.indexOf(quien) + 1;
    if (quien === "CONTRATISTA") {
      if (e.contratista?.usuarioId) pedidos.push({ usuarioId: e.contratista.usuarioId, orden });
      else faltan.push("el contratista no tiene cuenta en el SIC");
    } else if (quien === "SUPERVISOR") {
      if (e.supervisores.length > 0) pedidos.push(...e.supervisores.map((s) => ({ usuarioId: s.usuarioId, orden })));
      else faltan.push("el contrato no tiene supervisor");
    } else {
      const sub = await subdirectorDelContrato(e);
      if (sub) pedidos.push({ usuarioId: sub, orden });
      else faltan.push("no se pudo saber quién es el Subdirector (revise «Dependencias que aprueban» o pídala a mano)");
    }
  }
  const yaEstan = new Set([...doc.firmas.map((f) => f.usuarioId), ...doc.solicitudesFirma.map((s) => s.usuarioAsignadoId)]);
  const vistos = new Set<string>();
  const porPedir = pedidos.filter((p) => !yaEstan.has(p.usuarioId) && !vistos.has(p.usuarioId) && vistos.add(p.usuarioId));
  try {
    if (porPedir.length > 0) {
      await asignarFirmantes(
        { tipo: "documentoContrato", id: documentoId },
        actorId,
        porPedir.map((p) => ({ usuarioId: p.usuarioId, rol: "FIRMA" as const, orden: p.orden })),
        ip,
        userAgent,
        { exigidaPorElTramite: true, ordenDelTramite: true }
      );
    }
  } catch (err) {
    faltan.push(err instanceof Error ? err.message : "error inesperado");
  }
  if (faltan.length > 0) {
    await registrarEventoContratacion(
      e.id,
      "FIRMAS_DEL_MES_INCOMPLETAS",
      `GECON no pudo pedir todas las firmas de "${doc.nombre}": ${faltan.join("; ")}. Pídalas desde el documento.`,
      actorId
    );
  }
}

// ───────────────────────── Cambiar un documento del mes ─────────────────────────

/**
 * Quien carga un documento del mes (contratista, supervisor o Unidad Gestora) lo puede reemplazar o quitar mientras el
 * informe lo permita (p. ej. el contratista corrige su FO132 tras una devolución). Aparte de los permisos generales del
 * expediente, que siguen igual.
 */
export async function puedeCambiarDocumentoDelMes(documentoId: string, permisos: PermisosUsuario, usuarioId: string): Promise<boolean> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: { periodoMes: true, requisito: { select: { codigoFormato: true } }, expediente: { select: SELECT_EXPEDIENTE } },
  });
  if (!doc?.periodoMes || !doc.expediente || doc.expediente.eliminado || !aplicaInformeDelMes(doc.expediente)) return false;
  const e = doc.expediente;
  if (e.cerrado || e.etapaActual !== "CONTRACTUAL") return false;
  const def = documentoDelMes(doc.requisito?.codigoFormato);
  if (!def || !rolesEnInforme(permisos, e, usuarioId)[def.rol]) return false;
  const informe = await db.informeMensualContrato.findUnique({ where: { expedienteId_periodo: { expedienteId: e.id, periodo: doc.periodoMes } }, select: { estado: true } });
  return !documentoBloqueado(def.codigo, informe?.estado ?? "PENDIENTE");
}
