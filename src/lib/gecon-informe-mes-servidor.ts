// GECON · Fase contractual del CD-CPS, PR B: el informe de cada mes, con el modelo «GECON prepara y firma; SECOP II radica
// y paga» (decisión del usuario del 7-dic-2026).
//
// En GECON el contratista carga su informe de cumplimiento (A-BS-FO132, que firma él) y la planilla de seguridad social con
// su verificación, registra el número y la fecha de pago, y lo envía. GECON pide entonces la firma del supervisor en el
// FO132. El supervisor verifica la planilla, firma el FO132, carga y firma su informe (A-BS-FO116) y el control de procesos
// (E-GE-FO02), y marca el informe revisado o lo devuelve con motivo. La Unidad Gestora carga el documento equivalente (lo
// firma el contratista) y, con el informe revisado, el acta de recibo y pago parcial (A-BS-FO127: supervisor, contratista y,
// al final, el Subdirector, que con su firma aprueba el pago). El contratista radica la cuenta en SECOP II y el supervisor
// la aprueba allá.
//
// Evidencias (decisión del 28-dic-2026, cambia la del 7-dic): el contratista las carga en GECON por obligación (o marca la
// obligación «sin actividad»), GECON le arma el ZIP para SECOP II y quedan guardadas en la Corporación
// (gecon-obligaciones-servidor.ts).
//
// PR C: el Subdirector aprueba el pago con su firma del acta (GECON lo marca aprobado en cuanto el acta y el documento
// equivalente quedan con todas sus firmas) o lo rechaza con motivo, y vuelve al contratista. Con eso GECON arma los dos
// PDF para SECOP II (ruta …/informes/[periodo]/secop). PR C2: el pago de cada mes en SECOP II se anota solo al
// sincronizar con SECOP II (gecon-informe-mes-pagos.ts); el informe lo muestra y deja consultarlo al momento.
//
// Último mes (decisión del 9-dic-2026): el acta es la de recibo definitivo y pago final (A-BS-FO126), en lugar del FO127.
// Es el requisito de Postcontractual: se carga desde el informe del último mes y Postcontractual ya no la vuelve a pedir.

import type { EstadoInformeMensual, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { hoyColombia } from "@/lib/contratacion-panel";
import { obtenerRequisitosDeEtapa, registrarEventoContratacion, sincronizarExpedienteSecop } from "@/lib/contratacion";
import { calcularPeriodosInforme, etiquetaRangoPeriodo, type PeriodoInforme } from "@/lib/periodos-informe";
import {
  aplicaInformeDelMes,
  codigoActaDelMes,
  codigosDelPaquete,
  contratistaPuedeEditar,
  documentoBloqueado,
  documentoDelMes,
  documentosDelMes,
  CODIGOS_DEL_INFORME,
  DOCUMENTOS_DEL_MES,
  estadosDesde,
  estadoTras,
  ETIQUETA_ESTADO_INFORME,
  firmantesDelDocumento,
  faltantesParaAccion,
  faltantesParaPaquete,
  numeroCuenta,
  periodoIniciado,
  problemaPlanilla,
  siguienteEstado,
  CODIGO_DOCUMENTO_EQUIVALENTE,
  CODIGO_FO126,
  CODIGO_FO127,
  CODIGO_FO133,
  CODIGOS_POSTCONTRACTUAL_DEL_MES,
  CODIGO_FO132,
  type AccionInforme,
  type PaqueteSecop,
  type QuienFirma,
  type RolInforme,
} from "@/lib/gecon-informe-mes";
import { esUnidadGestoraDe } from "@/lib/gecon-solicitud";
import { jefesQueFirmanRt } from "@/lib/gecon-solicitudes";
import { asignarFirmantes } from "@/lib/solicitudes-firma";
import { permisosEnExpediente, puedeEditarSinTrazaDocumentoContrato, puedeMarcarCuentaPagada, type PermisosUsuario } from "@/lib/permisos";
import { avisarInformeDelMes } from "@/lib/gecon-informe-mes-avisos";
import { faltantesEvidencias } from "@/lib/gecon-obligaciones";

export class ErrorInforme extends Error {
  constructor(
    mensaje: string,
    readonly estado: number = 400
  ) {
    super(mensaje);
  }
}

const MOTIVO_MINIMO = 10;
export const LARGO_MINIMO_REFERENCIA_PAGO = 3;
/** Inicio de la referencia del pago cuando Tesorería marca pagada una cuenta a mano (contrato sin enlace con SECOP II). */
export const PREFIJO_PAGO_TESORERIA = "Marcada pagada en GECON por Tesorería";
const CODIGOS = [...CODIGOS_DEL_INFORME];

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
  idContratoSecop: true,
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

/**
 * Quién es esta persona en el informe: contratista y supervisor por el expediente; Unidad Gestora por su dependencia;
 * Subdirector, el jefe que aprueba los contratos de la dependencia (subdirectorDelContrato).
 */
export function rolesEnInforme(permisos: PermisosUsuario, e: ExpedienteInforme, usuarioId: string, subdirectorId: string | null = null): RolesEnInforme {
  const contratista = Boolean(e.contratista?.usuarioId) && e.contratista!.usuarioId === usuarioId;
  return {
    CONTRATISTA: contratista,
    SUPERVISOR: e.supervisores.some((s) => s.usuarioId === usuarioId),
    // En su propio contrato solo actúa como contratista (conflicto de interés).
    UNIDAD_GESTORA: esUnidadGestoraDe(permisosEnExpediente(permisos, e), e.dependenciaSolicitanteId),
    SUBDIRECTOR: !contratista && Boolean(subdirectorId) && subdirectorId === usuarioId,
  };
}

async function cargarExpediente(expedienteId: string): Promise<ExpedienteInforme> {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: SELECT_EXPEDIENTE });
  if (!e || e.eliminado) throw new ErrorInforme("El expediente no existe.", 404);
  if (!aplicaInformeDelMes(e)) throw new ErrorInforme("El informe del mes es, por ahora, solo de los contratos de prestación de servicios (CD-CPS).", 409);
  return e;
}

function periodoDe(e: ExpedienteInforme, clave: string): { periodo: PeriodoInforme; numero: number; ultimoMes: boolean } {
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const i = periodos.findIndex((p) => p.clave === clave);
  if (i < 0) throw new ErrorInforme("Ese mes no está dentro de las fechas del contrato.", 404);
  return { periodo: periodos[i]!, numero: i + 1, ultimoMes: i === periodos.length - 1 };
}

/**
 * Los requisitos del catálogo para los documentos del mes de este contrato (nombre, id y etapa para cargarlos). El acta del
 * último mes (FO126) es un requisito de Postcontractual.
 */
async function requisitosDelMes(e: ExpedienteInforme, ultimoMes: boolean) {
  const tipo = e.tipoContrato ?? "PRESTACION_SERVICIOS";
  const [contractual, postcontractual] = await Promise.all([
    obtenerRequisitosDeEtapa(e.modalidadSeleccion, "CONTRACTUAL", tipo, e.terminadoAnticipadamente, e.causalContratacionDirecta),
    ultimoMes ? obtenerRequisitosDeEtapa(e.modalidadSeleccion, "POSTCONTRACTUAL", tipo, e.terminadoAnticipadamente, e.causalContratacionDirecta) : Promise.resolve([]),
  ]);
  return documentosDelMes(ultimoMes).map((d) => ({
    ...d,
    requisito: (CODIGOS_POSTCONTRACTUAL_DEL_MES.includes(d.codigo) ? postcontractual : contractual).find((r) => r.codigoFormato === d.codigo) ?? null,
  }));
}

const firmaron = (d: DocumentoDelMes) => d.firmas.map((f) => f.usuarioId);

/** Todo lo de un mes: el informe, sus documentos y lo que falta (sin mirar quién lo consulta). */
async function datosDelMes(e: ExpedienteInforme, clave: string) {
  const expedienteId = e.id;
  const { periodo, numero, ultimoMes } = periodoDe(e, clave);
  const codigoActa = codigoActaDelMes(ultimoMes);
  const codigosDelMes = documentosDelMes(ultimoMes).map((d) => d.codigo);
  const [informe, documentos, requisitos, eventos, subdirector, espejo, obligaciones, evidencias] = await Promise.all([
    db.informeMensualContrato.findUnique({ where: { expedienteId_periodo: { expedienteId, periodo: clave } } }),
    db.documentoContrato.findMany({
      where: { expedienteId, periodoMes: clave, requisito: { codigoFormato: { in: codigosDelMes } } },
      orderBy: { createdAt: "asc" },
      select: SELECT_DOCUMENTO,
    }),
    requisitosDelMes(e, ultimoMes),
    db.eventoContratacion.findMany({
      where: { expedienteId, tipo: { startsWith: "INFORME_MES_" }, detalle: { contains: `[${clave}]` } },
      orderBy: { createdAt: "desc" },
      select: { id: true, tipo: true, detalle: true, createdAt: true, usuario: { select: { nombre: true } } },
    }),
    subdirectorDe(e),
    db.secopContratoEspejo.findUnique({ where: { expedienteId }, select: { sincronizadoEn: true } }),
    db.obligacionContrato.findMany({ where: { expedienteId }, orderBy: { orden: "asc" }, select: { id: true, orden: true, texto: true } }),
    db.evidenciaInformeMes.findMany({
      where: { expedienteId, periodo: clave },
      orderBy: { createdAt: "asc" },
      select: { id: true, obligacionId: true, storagePath: true, nombre: true, tamano: true, sinActividad: true, nota: true, createdAt: true },
    }),
  ]);
  const estado: EstadoInformeMensual = informe?.estado ?? "PENDIENTE";
  const hoy = hoyColombia();
  const docs = documentos.map((d) => ({ codigo: d.requisito?.codigoFormato ?? null, firmantesQueFirmaron: firmaron(d) }));
  const nombres = Object.fromEntries(requisitos.map((r) => [r.codigo, r.requisito?.nombre ?? r.codigo]));
  const supervisoresIds = e.supervisores.map((s) => s.usuarioId);
  const planillaOk = !problemaPlanilla({ numero: informe?.planillaNumero, fechaPago: informe?.planillaFechaPago }, periodo, hoy);
  const contratistaUsuarioId = e.contratista?.usuarioId;
  const paquete = (p: PaqueteSecop) => faltantesParaPaquete(p, estado, docs, { contratistaUsuarioId, supervisoresIds, nombres, ultimoMes });
  return {
    expediente: e,
    periodo,
    numero,
    /** Último mes del contrato: el acta es la de recibo definitivo y pago final (FO126). */
    ultimoMes,
    codigoActa,
    nombreActa: nombres[codigoActa] ?? codigoActa,
    numeroCuenta: numeroCuenta(numero),
    estado,
    informe,
    subdirector,
    /** SECOP II: si el contrato está enlazado y cuándo se consultó por última vez (cada noche o con «Consultar»). */
    secop: { enlazado: Boolean(e.idContratoSecop), consultadoEn: espejo?.sincronizadoEn ?? null },
    casillas: requisitos.map((r) => ({
      ...r,
      documento: documentos.find((d) => d.requisito?.codigoFormato === r.codigo) ?? null,
      bloqueado: documentoBloqueado(r.codigo, estado),
    })),
    faltanParaEnviar: [...faltantesParaAccion("ENVIAR", docs, { planillaOk, contratistaUsuarioId, nombres }), ...faltantesEvidencias(obligaciones, evidencias)],
    /** Obligaciones del contrato y evidencias de este mes (por obligación). */
    obligaciones,
    evidencias,
    faltanParaRevisar: faltantesParaAccion("REVISAR", docs, { planillaOk: true, planillaVerificada: true, supervisoresIds, nombres, ultimoMes }),
    faltanParaAprobar: faltantesParaAccion("APROBAR", docs, { planillaOk: true, contratistaUsuarioId, supervisoresIds, subdirectorId: subdirector?.id, nombres, codigoActa, ultimoMes }),
    paquetes: { CUENTA: paquete("CUENTA"), APROBACION: paquete("APROBACION") } satisfies Record<PaqueteSecop, string[]>,
    codigosPaquete: { CUENTA: codigosDelPaquete("CUENTA", ultimoMes), APROBACION: codigosDelPaquete("APROBACION", ultimoMes) } satisfies Record<PaqueteSecop, readonly string[]>,
    planillaOk,
    periodoIniciado: periodoIniciado(periodo, hoy),
    abierto: !e.cerrado && e.etapaActual === "CONTRACTUAL",
    eventos,
  };
}

type DatosDelMes = Awaited<ReturnType<typeof datosDelMes>>;

/** Todo lo de un mes y quién es la persona en él. */
export async function informeDelMes(expedienteId: string, clave: string, permisos: PermisosUsuario, usuarioId: string) {
  const e = await cargarExpediente(expedienteId);
  const d = await datosDelMes(e, clave);
  return { ...d, roles: rolesEnInforme(permisos, e, usuarioId, d.subdirector?.id ?? null) };
}

export type InformeDelMes = Awaited<ReturnType<typeof informeDelMes>>;

/** Estado de cada mes del contrato, para la ficha del expediente. */
export async function resumenInformesDelMes(expedienteId: string) {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: SELECT_EXPEDIENTE });
  if (!e || e.eliminado || !aplicaInformeDelMes(e)) return null;
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const [informes, documentos] = await Promise.all([
    db.informeMensualContrato.findMany({ where: { expedienteId }, select: { periodo: true, estado: true, motivoDevolucion: true, pagoConfirmadoEn: true, pagoReferencia: true } }),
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
      pagadoEnSecop: Boolean(inf?.pagoConfirmadoEn) && !inf?.pagoReferencia?.startsWith(PREFIJO_PAGO_TESORERIA),
      /** Tesorería la marcó pagada (contrato sin enlace con SECOP II). */
      pagadoPorTesoreria: Boolean(inf?.pagoConfirmadoEn) && Boolean(inf?.pagoReferencia?.startsWith(PREFIJO_PAGO_TESORERIA)),
      documentos: documentos.find((d) => d.periodoMes === p.clave)?._count._all ?? 0,
      totalDocumentos: DOCUMENTOS_DEL_MES.length,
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
    `Revisó el informe del ${etiquetaMes(i.numero, i.periodo)} y verificó la planilla n.º ${i.informe?.planillaNumero ?? "—"}. Sigue la Unidad Gestora: ${i.ultimoMes ? "acta de recibo definitivo y pago final" : "acta de pago parcial"} y documento equivalente.`,
    usuarioId
  );
  // Si el acta ya estaba cargada (el Subdirector rechazó el pago en una vuelta anterior), GECON vuelve a pedir las firmas
  // que falten. Si hay que corregirla, la Unidad Gestora la reemplaza y las firmas se piden de nuevo.
  const acta = i.casillas.find((c) => c.codigo === i.codigoActa)?.documento;
  if (acta) await pedirFirmasDelMes(acta.id, usuarioId);
  avisarInformeDelMes("INFORME_MES_REVISADO", expedienteId, clave, usuarioId);
}

/** Aprueba el pago: el acta tiene las tres firmas y el documento equivalente la del contratista. */
async function aprobar(d: DatosDelMes, actorId: string, conLaFirma: boolean) {
  await cambiarEstado(d.expediente.id, d.periodo.clave, "APROBAR", { aprobadoEn: new Date() });
  await registrarEventoContratacion(
    d.expediente.id,
    "INFORME_MES_APROBADO",
    `${conLaFirma ? `Con la firma del Subdirector en «${d.nombreActa}» quedó aprobado` : "Aprobó"} el ${d.ultimoMes ? "último pago" : "pago"} del ${etiquetaMes(d.numero, d.periodo)}. ` +
      `Sigue SECOP II: el contratista radica la cuenta de cobro n.º ${d.numeroCuenta} con el PDF «Cuenta de cobro» de GECON y las evidencias, y la entidad la aprueba con el PDF «Aprobación del pago».`,
    actorId
  );
  avisarInformeDelMes("INFORME_MES_APROBADO", d.expediente.id, d.periodo.clave, actorId);
  // Tesorería se entera en el momento (no espera a SECOP II): la cuenta entra a su bandeja «Cuentas por pagar».
  avisarInformeDelMes("INFORME_MES_POR_PAGAR", d.expediente.id, d.periodo.clave, actorId);
}

/**
 * El Subdirector aprueba el pago con el botón. Es el respaldo: normalmente queda aprobado solo cuando él firma el acta
 * (trasFirmarDocumentoDelMes).
 */
export async function aprobarInforme(expedienteId: string, clave: string, permisos: PermisosUsuario, usuarioId: string) {
  const i = await informeDelMes(expedienteId, clave, permisos, usuarioId);
  exigirAbierto(i.expediente);
  exigirRol(i.roles, "SUBDIRECTOR", "Solo el Subdirector del contrato aprueba el pago.");
  if (!siguienteEstado(i.estado, "APROBAR")) throw new ErrorInforme(`El informe de este mes está «${ETIQUETA_ESTADO_INFORME[i.estado]}»: solo se aprueba el pago de uno revisado.`, 409);
  if (i.faltanParaAprobar.length > 0) throw new ErrorInforme(`Falta: ${i.faltanParaAprobar.join("; ")}.`, 409);
  await aprobar(i, usuarioId, false);
}

/** El Subdirector rechaza el pago, con motivo: el informe vuelve al contratista. */
export async function rechazarInforme(expedienteId: string, clave: string, motivo: string, permisos: PermisosUsuario, usuarioId: string) {
  const i = await informeDelMes(expedienteId, clave, permisos, usuarioId);
  exigirAbierto(i.expediente);
  exigirRol(i.roles, "SUBDIRECTOR", "Solo el Subdirector del contrato rechaza el pago.");
  const texto = motivo.trim();
  if (texto.length < MOTIVO_MINIMO) throw new ErrorInforme(`Escriba el motivo del rechazo (al menos ${MOTIVO_MINIMO} caracteres): el contratista y el supervisor lo ven para corregir.`);
  if (!siguienteEstado(i.estado, "RECHAZAR")) throw new ErrorInforme(`El informe de este mes está «${ETIQUETA_ESTADO_INFORME[i.estado]}»: solo se rechaza el pago de uno revisado.`, 409);
  await cambiarEstado(expedienteId, clave, "RECHAZAR", { devueltoEn: new Date(), motivoDevolucion: texto, vecesDevuelto: { increment: 1 } });
  // Se retiran las firmas pendientes del acta (las ya hechas quedan): cuando el supervisor vuelva a revisar el informe,
  // GECON las pide otra vez, o la Unidad Gestora reemplaza el acta. Una firma en curso (hace menos de 2 minutos) se respeta.
  const acta = i.casillas.find((c) => c.codigo === i.codigoActa)?.documento;
  const retiradas = acta
    ? (
        await db.solicitudFirma.deleteMany({
          where: { documentoContratoId: acta.id, estado: "PENDIENTE", OR: [{ completadoEn: null }, { completadoEn: { lt: new Date(Date.now() - 2 * 60_000) } }] },
        })
      ).count
    : 0;
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_RECHAZADO",
    `Rechazó el pago del ${etiquetaMes(i.numero, i.periodo)}; vuelve al contratista. Motivo: ${texto}` +
      (retiradas > 0 ? ` Se retiraron ${retiradas === 1 ? "la firma pendiente" : `${retiradas} firmas pendientes`} de «${i.nombreActa}».` : ""),
    usuarioId
  );
  avisarInformeDelMes("INFORME_MES_RECHAZADO", expedienteId, clave, usuarioId);
}

/**
 * Consulta SECOP II al momento (lo mismo que hace GECON cada noche): trae las facturas del contrato y anota en cada mes la
 * cuenta radicada y el pago. Para quien participa en el informe; el contrato debe estar enlazado con SECOP II.
 */
export async function consultarSecopDelMes(expedienteId: string, clave: string, permisos: PermisosUsuario, usuarioId: string) {
  const i = await informeDelMes(expedienteId, clave, permisos, usuarioId);
  if (!Object.values(i.roles).some(Boolean)) throw new ErrorInforme("Solo quienes participan en el informe lo consultan aquí; Contratación sincroniza desde la ficha del expediente.", 403);
  if (!i.secop.enlazado) throw new ErrorInforme("El contrato aún no está enlazado con SECOP II: lo enlaza Contratación en la ficha del expediente.", 409);
  try {
    await sincronizarExpedienteSecop(expedienteId, usuarioId);
  } catch (err) {
    throw new ErrorInforme(err instanceof Error ? err.message : "SECOP II no respondió. Intente de nuevo en unos minutos.", 502);
  }
}

/**
 * Tesorería marca pagada la cuenta de un mes de un contrato sin enlace con SECOP II (decisión del usuario del 11-dic-2026):
 * sin el enlace, GECON no ve el pago y la cuenta se quedaba para siempre en «Cuentas por pagar». Exige el comprobante o la
 * referencia del pago, queda en el historial del mes con el nombre de quien lo hizo y avisa al contratista y al supervisor.
 * Con el contrato enlazado no se puede: el pago lo confirma SECOP II.
 */
export async function marcarPagadaPorTesoreria(expedienteId: string, clave: string, referencia: string, permisos: PermisosUsuario, usuarioId: string) {
  if (!puedeMarcarCuentaPagada(permisos)) throw new ErrorInforme("Solo Tesorería marca pagada una cuenta.", 403);
  const texto = referencia.trim().replace(/\s+/g, " ").slice(0, 300);
  if (texto.length < LARGO_MINIMO_REFERENCIA_PAGO) throw new ErrorInforme("Escriba el comprobante de egreso o la referencia del pago.");
  const e = await cargarExpediente(expedienteId);
  if (e.idContratoSecop) throw new ErrorInforme("El contrato está enlazado con SECOP II: el pago lo confirma SECOP II, no se marca a mano.", 409);
  const { periodo, numero } = periodoDe(e, clave);
  const usuario = await db.usuario.findUnique({ where: { id: usuarioId }, select: { nombre: true } });
  const r = await db.informeMensualContrato.updateMany({
    where: { expedienteId, periodo: clave, estado: "APROBADO", pagoConfirmadoEn: null },
    data: { pagoConfirmadoEn: new Date(), pagoReferencia: `${PREFIJO_PAGO_TESORERIA} (${usuario?.nombre ?? "Tesorería"}): ${texto}` },
  });
  if (r.count === 0) throw new ErrorInforme("Esa cuenta no está aprobada por pagar o ya figura pagada: recargue la página.", 409);
  await registrarEventoContratacion(
    expedienteId,
    "INFORME_MES_PAGADO",
    `Tesorería marcó pagada la cuenta de cobro n.º ${numeroCuenta(numero)} del ${etiquetaMes(numero, periodo)} (contrato sin enlace con SECOP II). Referencia del pago: ${texto}.`,
    usuarioId
  );
  avisarInformeDelMes("INFORME_MES_PAGADO", expedienteId, clave, usuarioId);
}

/**
 * Después de cada firma de un documento del mes: si con ella el informe revisado queda completo (el acta con las tres
 * firmas y el documento equivalente con la del contratista), el pago queda aprobado a nombre del Subdirector. No falla la
 * firma si algo sale mal: el Subdirector tiene el botón de respaldo.
 */
export async function trasFirmarDocumentoDelMes(documentoId: string): Promise<void> {
  const doc = await db.documentoContrato.findUnique({ where: { id: documentoId }, select: { periodoMes: true, expedienteId: true, requisito: { select: { codigoFormato: true } } } });
  const codigo = doc?.requisito?.codigoFormato;
  if (!doc?.periodoMes || (codigo !== CODIGO_FO127 && codigo !== CODIGO_FO126 && codigo !== CODIGO_FO133 && codigo !== CODIGO_DOCUMENTO_EQUIVALENTE)) return;
  const e = await db.expedienteContractual.findUnique({ where: { id: doc.expedienteId }, select: SELECT_EXPEDIENTE });
  if (!e || e.eliminado || e.cerrado || e.etapaActual !== "CONTRACTUAL" || !aplicaInformeDelMes(e)) return;
  try {
    const d = await datosDelMes(e, doc.periodoMes);
    if (d.estado !== "REVISADO" || d.faltanParaAprobar.length > 0 || !d.subdirector) return;
    await aprobar(d, d.subdirector.id, true);
  } catch (err) {
    // Otro lo aprobó a la vez, o el mes ya no está en las fechas del contrato.
    if (!(err instanceof ErrorInforme)) throw err;
  }
}

// ───────────────────────── Firmas que pide GECON solo ─────────────────────────

/** El Subdirector del contrato, con su nombre: el jefe que aprueba los contratos de la dependencia (el que firma el RT). */
export async function subdirectorDe(e: { id: string; dependenciaSolicitanteId: string }): Promise<{ id: string; nombre: string } | null> {
  const { jefes } = await jefesQueFirmanRt(e.dependenciaSolicitanteId);
  if (jefes.length === 1) return { id: jefes[0]!.id, nombre: jefes[0]!.nombre };
  if (jefes.length === 0) return null;
  // Si hay varios, el que firmó el RT de este contrato.
  const firmo = await db.firmaDocumentoContrato.findFirst({
    where: { usuarioId: { in: jefes.map((j) => j.id) }, documento: { expedienteId: e.id, requisito: { codigoFormato: { contains: "A-BS-FO85" } } } },
    select: { usuarioId: true },
  });
  const jefe = jefes.find((j) => j.id === firmo?.usuarioId);
  return jefe ? { id: jefe.id, nombre: jefe.nombre } : null;
}

/** El id del Subdirector del contrato (ver subdirectorDe). */
export async function subdirectorDelContrato(e: { id: string; dependenciaSolicitanteId: string }): Promise<string | null> {
  return (await subdirectorDe(e))?.id ?? null;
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
  // Turno de firma del trámite (no la jerarquía): el del acta del mes (FO127, o FO126 en el último) es supervisor,
  // contratista y, al final, el Subdirector.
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

/** Quién carga cada documento del mes, para el mensaje. */
const QUIEN_CARGA: Record<RolInforme, string> = {
  CONTRATISTA: "el contratista",
  SUPERVISOR: "el supervisor del contrato",
  UNIDAD_GESTORA: "la Unidad Gestora de la dependencia",
  SUBDIRECTOR: "el Subdirector",
};

/**
 * CD-CPS: cada documento del informe del mes lo carga quien tiene su rol en el informe, como en la pantalla del informe
 * (el contratista, su informe de cumplimiento y la planilla; el supervisor, su informe y el control de procesos; la Unidad
 * Gestora, el documento equivalente y el acta). Sin esto, desde la ficha del expediente el contratista podía cargar el
 * informe de supervisión o el acta de pago y GECON pedía solo sus firmas. El administrador de GECON (edición sin traza)
 * puede corregir. Devuelve el motivo, o null si la persona puede cargarlo.
 */
export async function problemaRolDocumentoDelMes(
  expedienteId: string,
  codigo: string | null | undefined,
  periodoMes: string | null | undefined,
  permisos: PermisosUsuario,
  usuarioId: string
): Promise<string | null> {
  const def = documentoDelMes(codigo);
  if (!periodoMes || !def) return null;
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: SELECT_EXPEDIENTE });
  if (!e || !aplicaInformeDelMes(e)) return null;
  if (rolesEnInforme(permisos, e, usuarioId)[def.rol]) return null;
  if (puedeEditarSinTrazaDocumentoContrato(permisosEnExpediente(permisos, e), e)) return null;
  return `Este documento del informe del mes lo carga ${QUIEN_CARGA[def.rol]}, desde «Abrir el informe» del mes.`;
}
