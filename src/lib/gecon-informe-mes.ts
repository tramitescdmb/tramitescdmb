// GECON · Fase contractual del CD-CPS (decisiones del usuario del 6-dic-2026): estados del informe de cada mes.
//
// El contratista envía el informe del mes; el supervisor lo revisa (lo aprueba o lo devuelve con motivo); la Unidad
// Gestora carga el acta de pago parcial (A-BS-FO127) y el documento equivalente; el Subdirector aprueba o rechaza el
// pago. Una devolución o un rechazo vuelve al contratista, que corrige y envía otra vez. El Subdirector llega en el PR C.

import type { CausalContratacionDirecta, EstadoInformeMensual, ModalidadSeleccion } from "@/generated/prisma/client";
import { esCausalCps } from "@/lib/gecon-orden-fo80";

/** Por ahora el informe del mes es solo de los contratos de prestación de servicios (CD-CPS), decisión del 6-dic-2026. */
export function aplicaInformeDelMes(e: { modalidadSeleccion: ModalidadSeleccion; causalContratacionDirecta: CausalContratacionDirecta | null }): boolean {
  return e.modalidadSeleccion === "CONTRATACION_DIRECTA" && esCausalCps(e.causalContratacionDirecta);
}

export type AccionInforme = "ENVIAR" | "DEVOLVER" | "REVISAR" | "APROBAR" | "RECHAZAR";

export const ETIQUETA_ESTADO_INFORME: Record<EstadoInformeMensual, string> = {
  PENDIENTE: "Pendiente",
  ENVIADO: "Enviado al supervisor",
  DEVUELTO: "Devuelto por el supervisor",
  REVISADO: "Revisado por el supervisor",
  APROBADO: "Pago aprobado",
  RECHAZADO: "Pago rechazado por el Subdirector",
};

/** Colores del estado en las pantallas. */
export const CLASE_ESTADO_INFORME: Record<EstadoInformeMensual, string> = {
  PENDIENTE: "bg-stone-100 text-stone-700",
  ENVIADO: "bg-sky-50 text-sky-800",
  DEVUELTO: "bg-red-50 text-red-800",
  REVISADO: "bg-emerald-50 text-emerald-800",
  APROBADO: "bg-emerald-100 text-emerald-900",
  RECHAZADO: "bg-red-50 text-red-800",
};

/** Quién hace cada acción: el contratista envía, el supervisor devuelve o revisa, el Subdirector aprueba o rechaza. */
export const QUIEN_HACE: Record<AccionInforme, "Contratista" | "Supervisor" | "Subdirector"> = {
  ENVIAR: "Contratista",
  DEVOLVER: "Supervisor",
  REVISAR: "Supervisor",
  APROBAR: "Subdirector",
  RECHAZAR: "Subdirector",
};

const DESDE: Record<AccionInforme, readonly EstadoInformeMensual[]> = {
  ENVIAR: ["PENDIENTE", "DEVUELTO", "RECHAZADO"],
  DEVOLVER: ["ENVIADO"],
  REVISAR: ["ENVIADO"],
  APROBAR: ["REVISADO"],
  RECHAZAR: ["REVISADO"],
};

const HACIA: Record<AccionInforme, EstadoInformeMensual> = {
  ENVIAR: "ENVIADO",
  DEVOLVER: "DEVUELTO",
  REVISAR: "REVISADO",
  APROBAR: "APROBADO",
  RECHAZAR: "RECHAZADO",
};

/** Estados desde los que se puede hacer la acción. */
export function estadosDesde(accion: AccionInforme): readonly EstadoInformeMensual[] {
  return DESDE[accion];
}

/** Estado al que lleva la acción. */
export function estadoTras(accion: AccionInforme): EstadoInformeMensual {
  return HACIA[accion];
}

/** Estado al que lleva la acción, o null si no se puede desde el estado actual. */
export function siguienteEstado(actual: EstadoInformeMensual, accion: AccionInforme): EstadoInformeMensual | null {
  return DESDE[accion].includes(actual) ? HACIA[accion] : null;
}

/** Devolver y rechazar exigen motivo: el contratista lo ve y corrige. */
export function requiereMotivo(accion: AccionInforme): boolean {
  return accion === "DEVOLVER" || accion === "RECHAZAR";
}

/** El contratista puede cargar y cambiar sus documentos mientras el informe no esté en manos de otro. */
export function contratistaPuedeEditar(estado: EstadoInformeMensual): boolean {
  return estado === "PENDIENTE" || estado === "DEVUELTO" || estado === "RECHAZADO";
}

/** N.º de planilla como lo pide SECOP II: 6 dígitos o más. */
export function esNumeroPlanilla(valor: string | null | undefined): boolean {
  return /^\d{6,}$/.test((valor ?? "").trim());
}

// ───────────────────────── Documentos del mes (PR B) ─────────────────────────

export type RolInforme = "CONTRATISTA" | "SUPERVISOR" | "UNIDAD_GESTORA";
export type QuienFirma = "CONTRATISTA" | "SUPERVISOR" | "SUBDIRECTOR";

export const CODIGO_FO132 = "A-BS-FO132";
export const CODIGO_FO116 = "A-BS-FO116";
export const CODIGO_FO127 = "A-BS-FO127";
export const CODIGO_PLANILLA = "PILA";
export const CODIGO_DOCUMENTO_EQUIVALENTE = "DOC-EQUIVALENTE";

const EDITA_CONTRATISTA: readonly EstadoInformeMensual[] = ["PENDIENTE", "DEVUELTO", "RECHAZADO"];
const EDITA_SUPERVISOR: readonly EstadoInformeMensual[] = ["PENDIENTE", "ENVIADO", "DEVUELTO", "RECHAZADO"];

/**
 * Documentos del informe del mes en GECON (modelo «GECON prepara y firma; SECOP II radica y paga», decisión del usuario
 * del 7-dic-2026), en el orden de la pantalla. Las evidencias van solo en SECOP II. `firma`: las que GECON pide al cargar,
 * en ese turno; `firmaAlEnviar`: las que pide cuando el contratista envía el informe; `editableEn`: en qué estados del
 * informe se carga, reemplaza o borra.
 */
export const DOCUMENTOS_DEL_MES: readonly {
  codigo: string;
  rol: RolInforme;
  firma: readonly QuienFirma[];
  firmaAlEnviar?: readonly QuienFirma[];
  editableEn: readonly EstadoInformeMensual[];
}[] = [
  { codigo: CODIGO_FO132, rol: "CONTRATISTA", firma: ["CONTRATISTA"], firmaAlEnviar: ["SUPERVISOR"], editableEn: EDITA_CONTRATISTA },
  { codigo: CODIGO_PLANILLA, rol: "CONTRATISTA", firma: [], editableEn: EDITA_CONTRATISTA },
  { codigo: CODIGO_FO116, rol: "SUPERVISOR", firma: ["SUPERVISOR"], editableEn: EDITA_SUPERVISOR },
  { codigo: "E-GE-FO02", rol: "SUPERVISOR", firma: [], editableEn: EDITA_SUPERVISOR },
  // El número del documento equivalente va en la cuenta de cobro: la Unidad Gestora lo carga antes de que se apruebe el pago.
  { codigo: CODIGO_DOCUMENTO_EQUIVALENTE, rol: "UNIDAD_GESTORA", firma: ["CONTRATISTA"], editableEn: ["PENDIENTE", "ENVIADO", "DEVUELTO", "REVISADO", "RECHAZADO"] },
  { codigo: CODIGO_FO127, rol: "UNIDAD_GESTORA", firma: ["SUPERVISOR", "CONTRATISTA", "SUBDIRECTOR"], editableEn: ["REVISADO"] },
];

export const ETIQUETA_ROL_INFORME: Record<RolInforme, string> = {
  CONTRATISTA: "Contratista",
  SUPERVISOR: "Supervisor",
  UNIDAD_GESTORA: "Unidad Gestora",
};

export function documentoDelMes(codigo: string | null | undefined) {
  return DOCUMENTOS_DEL_MES.find((d) => d.codigo === codigo) ?? null;
}

export function codigosDelRol(rol: RolInforme): string[] {
  return DOCUMENTOS_DEL_MES.filter((d) => d.rol === rol).map((d) => d.codigo);
}

/** Quiénes firman un documento del mes, en su turno (incluye las firmas que se piden al enviar). */
export function firmantesDelDocumento(codigo: string | null | undefined): QuienFirma[] {
  const d = documentoDelMes(codigo);
  return d ? [...d.firma, ...(d.firmaAlEnviar ?? [])] : [];
}

/**
 * Si un documento del mes ya no se carga, reemplaza ni borra con el informe en este estado: lo del contratista, hasta que
 * lo envía; lo del supervisor, hasta que lo revisa; el documento equivalente, hasta que se aprueba el pago; el acta de pago
 * parcial, solo con el informe revisado. Una devolución o un rechazo vuelve a abrir lo del contratista.
 */
export function documentoBloqueado(codigo: string | null | undefined, estado: EstadoInformeMensual): boolean {
  const doc = documentoDelMes(codigo);
  return doc ? !doc.editableEn.includes(estado) : false;
}

export function mensajeDocumentoBloqueado(codigo: string | null | undefined, estado: EstadoInformeMensual): string {
  const doc = documentoDelMes(codigo);
  if (doc?.rol === "CONTRATISTA") {
    return `El informe de este mes está «${ETIQUETA_ESTADO_INFORME[estado]}»: los documentos del contratista ya no se cambian. Si hay que corregir algo, el supervisor lo devuelve.`;
  }
  if (doc?.rol === "SUPERVISOR") return "El supervisor ya revisó el informe de este mes: sus documentos ya no se cambian.";
  if (estado === "APROBADO") return "El pago de este mes ya se aprobó: sus documentos ya no se cambian.";
  return "El acta de recibo y pago parcial se carga cuando el supervisor haya revisado el informe del mes.";
}

const MS_DIA = 24 * 60 * 60 * 1000;

/** El informe de un mes se envía desde que empieza el periodo (no se informa un mes que no ha empezado). */
export function periodoIniciado(periodo: { desde: Date }, hoy: Date): boolean {
  return periodo.desde.getTime() <= hoy.getTime();
}

/**
 * N.º y fecha de pago de la planilla de seguridad social (como los pide SECOP II). La fecha no puede ser futura ni de más
 * de 60 días antes del inicio del periodo (los independientes pagan mes vencido).
 */
export function problemaPlanilla(datos: { numero: string | null | undefined; fechaPago: Date | null | undefined }, periodo: { desde: Date }, hoy: Date): string | null {
  if (!esNumeroPlanilla(datos.numero)) return "El número de la planilla tiene solo dígitos (6 o más), como aparece en el comprobante de pago.";
  if (!datos.fechaPago || Number.isNaN(datos.fechaPago.getTime())) return "Indique la fecha de pago de la planilla.";
  if (datos.fechaPago.getTime() > hoy.getTime()) return "La fecha de pago de la planilla no puede ser futura.";
  if (datos.fechaPago.getTime() < periodo.desde.getTime() - 60 * MS_DIA) return "La fecha de pago es muy anterior al periodo: revise que la planilla corresponda a este mes.";
  return null;
}

export type DocumentoParaFaltantes = { codigo: string | null; firmantesQueFirmaron: readonly string[] };

/**
 * Lo que falta para la acción. Para enviar: el FO132 firmado por el contratista, la planilla cargada y su número y fecha de
 * pago. Para revisar: el FO132 y el FO116 firmados por el supervisor, el control de procesos y la planilla verificada.
 */
export function faltantesParaAccion(
  accion: "ENVIAR" | "REVISAR",
  docs: readonly DocumentoParaFaltantes[],
  extra: { planillaOk: boolean; planillaVerificada?: boolean; contratistaUsuarioId?: string | null; supervisoresIds?: readonly string[]; nombres: Record<string, string> }
): string[] {
  const faltan: string[] = [];
  const nombre = (codigo: string) => extra.nombres[codigo] ?? codigo;
  const doc = (codigo: string) => docs.find((x) => x.codigo === codigo);
  const firmoContratista = (codigo: string) => Boolean(extra.contratistaUsuarioId && doc(codigo)?.firmantesQueFirmaron.includes(extra.contratistaUsuarioId));
  const firmoSupervisor = (codigo: string) => (extra.supervisoresIds ?? []).some((s) => doc(codigo)?.firmantesQueFirmaron.includes(s));
  if (accion === "ENVIAR") {
    if (!doc(CODIGO_FO132)) faltan.push(nombre(CODIGO_FO132));
    else if (!firmoContratista(CODIGO_FO132)) faltan.push(`la firma del contratista en «${nombre(CODIGO_FO132)}»`);
    if (!doc(CODIGO_PLANILLA)) faltan.push(nombre(CODIGO_PLANILLA));
    if (!extra.planillaOk) faltan.push("el número y la fecha de pago de la planilla");
    return faltan;
  }
  if (!firmoSupervisor(CODIGO_FO132)) faltan.push(`la firma del supervisor en «${nombre(CODIGO_FO132)}»`);
  if (!doc(CODIGO_FO116)) faltan.push(nombre(CODIGO_FO116));
  else if (!firmoSupervisor(CODIGO_FO116)) faltan.push(`la firma del supervisor en «${nombre(CODIGO_FO116)}»`);
  if (!doc("E-GE-FO02")) faltan.push(nombre("E-GE-FO02"));
  if (!extra.planillaVerificada) faltan.push("confirmar que verificó la planilla");
  return faltan;
}
