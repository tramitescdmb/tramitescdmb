import { MOTIVO_MINIMO_SIN_ENLACE, SinEnlaceSecopError } from "@/lib/gecon-secop-enlace";
import { MENSAJE_REGISTRO_SIN_DATOS } from "@/lib/gecon-registros-hv";
import { registrosSinDatos } from "@/lib/gecon-registros-hv-casillas";
import { unstable_cache } from "next/cache";
import {
  rigePorPerfil,
  tienePermiso,
  puedeAccederContratacion,
  veTodosLosContratos,
  veContratosDeSuDependencia,
  veContratosDeSuUnidad,
  veContratosPorTarea,
  dependenciasDeJefe,
  dependenciasDeUnidad,
  puedeGestionarContratistas,
  esPersonalContratacion,
  whereNoEsSuContrato,
  vistaDeSuPropioContrato,
  filtroDocumentosVisiblesContrato,
} from "@/lib/permisos";
import { db } from "@/lib/db";
import { listarDependenciasActivas } from "@/lib/dependencias";
import { asignarRolBase } from "@/lib/perfiles";
import { generarConsecutivo, formatearRadicado } from "@/lib/radicado";
import { parsePorPagina } from "@/lib/vista-lista";
import { calcularPeriodosInforme, esRequisitoPorPeriodos, nombreDocumentoPeriodo } from "@/lib/periodos-informe";
import { FALTA_PAGO_SECOP, faltantesDeLosMeses, MENSAJE_SIN_PAGOS_SECOP, mesesParaCierre } from "@/lib/gecon-cierre-cps";
import {
  camposFaltantes,
  leerDatosPersona,
  nombreCompletoPersona,
  nulo,
  regimenONulo,
  REQUERIDOS_CONTRATISTA,
  REQUERIDOS_CONTRATISTA_MINIMO_NATURAL,
  REQUERIDOS_CONTRATISTA_MINIMO_JURIDICA,
  TIPOS_IDENTIFICACION_USUARIO,
  type DatosPersona,
  separarNombreCompleto,
  mismoDocumento,
} from "@/lib/datos-persona";
import { dataUsuarioDesdePersona, personaDesdeUsuario, SELECT_PERSONA_USUARIO } from "@/lib/usuarios-persona";
import { registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { denominacionParaFirma, esCargoDePlanta } from "@/lib/denominacion-empleo";
import { cancelarFlujosDeObjeto, iniciarFlujoAutomaticoEnObjeto } from "@/lib/flujos";
import type { PermisosUsuario } from "@/lib/permisos";
import type { EtapaContratacion, ModalidadSeleccion, RolFirmante, EstadoSolicitudFirma, CalidadFirma, Prisma, TipoContratoEstatal, CausalContratacionDirecta } from "@/generated/prisma/client";
import { errorCombinacionContrato } from "@/lib/compatibilidad-modalidad";
import { errorCuantia, type TopeCuantia } from "@/lib/cuantias";
import {
  buscarContratosSecopPorReferencia,
  consultarExpedienteSecop,
  contratoDesdeFila,
  firmadoDesdeLaApertura,
  listarContratosSecopDeContratista,
  type ContratoSecop,
} from "@/lib/secop-datos";
import { CODIGO_ACTA_LIQUIDACION, requiereLiquidacion } from "@/lib/liquidacion";
import { errorCodigoProceso, formatearCodigoProceso, normalizarCodigoProceso, prefijoProceso } from "@/lib/codigo-proceso";
import { ETAPAS_ORDEN, ETIQUETA_ETAPA, ETIQUETA_MODALIDAD, ETIQUETA_ROL_CONTRATACION, etapaHabilitada, mensajeEtapaNoHabilitada } from "@/lib/contratacion-etiquetas";
import { subserieDeModalidad } from "@/lib/trd-clasificacion";
import { esCausalCps, ordenarComoFo80 } from "@/lib/gecon-orden-fo80";
import { aplicaInformeDelMes, documentoBloqueado, documentoDelMes, esActaFinalDelMes, mensajeDocumentoBloqueado, problemaActaDelUltimoMes } from "@/lib/gecon-informe-mes";
import { anioColombia, fechaArchivoColombia } from "@/lib/fecha";
import { MENSAJE_NOMBRE_FIRMADO, MENSAJE_DOCUMENTO_YA_FIRMADO, detalleFirmasAnuladas } from "@/lib/firmas-reemplazo";
import { ETIQUETA_NIVEL_ACCESO } from "@/lib/nivel-acceso";
import { whereContratoTerminado } from "@/lib/contrato-terminado";
import {
  MENSAJE_EXPEDIENTE_CERRADO,
  mensajeFirmasPendientes,
  validarFundamentoNivelAcceso,
} from "@/lib/archivo-central";
import { firmasPendientesContrato } from "@/lib/contratacion-cierre";

export * from "@/lib/contratacion-etiquetas";

export const TAG_CATALOGO_REQUISITOS = "catalogo-requisitos";

const SERIE_CONTRATO = "CTO";
const FORMATO_TERMINACION_ANTICIPADA = "A-BS-FO131";

export async function generarNumeroExpedienteContractual(anio: number = anioColombia()): Promise<string> {
  const { numero } = await generarConsecutivo(SERIE_CONTRATO, anio);
  return formatearRadicado(SERIE_CONTRATO, anio, numero);
}

export function vigenciaDeExpediente(fechaInicio: Date | null | undefined, createdAt: Date): number {
  return anioColombia(fechaInicio ?? createdAt);
}

export function validarOrdenFechasContrato(fechaSuscripcion: Date | null, fechaInicio: Date | null, fechaFin: Date | null = null): void {
  for (const [f, nombre] of [[fechaSuscripcion, "suscripción"], [fechaInicio, "inicio"], [fechaFin, "terminación"]] as const) {
    if (f && Number.isNaN(f.getTime())) throw new Error(`La fecha de ${nombre} no es válida.`);
  }
  if (fechaSuscripcion && fechaInicio && fechaSuscripcion > fechaInicio) {
    throw new Error("La fecha de suscripción no puede ser posterior a la fecha de inicio (acta de inicio).");
  }
  // Con la terminación antes del inicio no se arma ninguna cuenta mensual.
  if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
    throw new Error("La fecha de terminación no puede ser anterior a la fecha de inicio.");
  }
}

const FORMATO_SECOP = /^[A-Za-z0-9.\-/]{3,40}$/;

export function validarFormatoSecop(numeroProcesoSecop: string): void {
  if (!FORMATO_SECOP.test(numeroProcesoSecop)) {
    throw new Error(
      'El número de proceso SECOP no tiene un formato válido (entre 3 y 40 caracteres: letras, números, puntos, guiones o "/").'
    );
  }
}

export async function verificarUnicidadSecopPorVigencia(numeroProcesoSecop: string, vigencia: number, excluirId?: string): Promise<void> {
  const candidatos = await db.expedienteContractual.findMany({
    where: {
      eliminado: false,
      numeroProcesoSecop: { equals: numeroProcesoSecop, mode: "insensitive" },
      ...(excluirId ? { id: { not: excluirId } } : {}),
    },
    select: { numero: true, fechaInicio: true, createdAt: true },
  });
  const conflicto = candidatos.find((c) => vigenciaDeExpediente(c.fechaInicio, c.createdAt) === vigencia);
  if (conflicto) {
    throw new Error(
      `El número de proceso SECOP "${numeroProcesoSecop}" ya está usado por el expediente ${conflicto.numero} en la vigencia ${vigencia}.`
    );
  }
}

export function identidadFirmante(u: {
  cedulaONit?: string | null;
  tipoIdentificacionFirma?: string | null;
  correoNotificacion?: string | null;
  contratista?: { identificacion: string; contactoEmail: string | null; tipoPersona?: string | null } | null;
}): { cedulaONit: string | null; tipoIdentificacion: string | null; correoNotificacion: string | null } {
  const tipoContratista = u.contratista?.tipoPersona === "JURIDICA" ? "NIT" : u.contratista?.tipoPersona === "NATURAL" ? "CC" : null;
  return {
    cedulaONit: u.cedulaONit ?? u.contratista?.identificacion ?? null,
    tipoIdentificacion: u.cedulaONit ? (u.tipoIdentificacionFirma ?? null) : u.contratista ? tipoContratista : null,
    correoNotificacion: u.correoNotificacion ?? u.contratista?.contactoEmail ?? null,
  };
}

const CODIGO_ACTA_PAGO_PARCIAL = "A-BS-FO127";
/** Acta de inicio general y la de los CPS (Manual A-BS-MA01, cap. 7.1, pág. 113). */
export const CODIGO_ACTA_INICIO = "A-BS-FO124";
export const CODIGO_ACTA_INICIO_CPS = "A-BS-FO112";
export const NOMBRE_ACTA_INICIO_CPS = "Acta de inicio de la ejecución (prestación de servicios profesionales y de apoyo a la gestión)";

/** En CD-CPS el acta de inicio es la A-BS-FO112 y no la general A-BS-FO124: mismo requisito, con el formato de los CPS. */
export function conActaInicioCps<T extends { nombre: string; codigoFormato: string | null }>(r: T): T {
  return r.codigoFormato?.includes(CODIGO_ACTA_INICIO) ? { ...r, nombre: NOMBRE_ACTA_INICIO_CPS, codigoFormato: CODIGO_ACTA_INICIO_CPS } : r;
}

export const obtenerRequisitosDeEtapa = unstable_cache(
  async (
    modalidad: ModalidadSeleccion,
    etapa: EtapaContratacion,
    tipoContrato: TipoContratoEstatal = "PRESTACION_SERVICIOS",
    terminadoAnticipadamente = false,
    // Los requisitos marcados para una causal de contratación directa (p. ej. los del A-BS-FO80 en CD-CPS) solo se piden en ella.
    causal: CausalContratacionDirecta | null = null
  ) => {
    const requisitos = await db.requisitoDocumentoContratacion.findMany({
      where: {
        etapa,
        activo: true,
        AND: [
          { OR: [{ modalidadSeleccion: null }, { modalidadSeleccion: modalidad }] },
          { OR: [{ causalContratacionDirecta: null }, ...(causal ? [{ causalContratacionDirecta: causal }] : [])] },
        ],
        aplicaTipoContrato: { in: tipoContrato === "OBRA" ? ["TODOS", "SOLO_OBRA"] : ["TODOS", "EXCEPTO_OBRA"] },
      },
      orderBy: [{ obligatorio: "desc" }, { orden: "asc" }],
    });
    // En CD-CPS el acta de recibo y pago parcial (A-BS-FO127) se entrega cada mes (decisión del usuario, 6-dic-2026).
    // Y su acta de inicio es la A-BS-FO112 (Manual A-BS-MA01, cap. 7.1).
    const conPagoMensual = esCausalCps(causal)
      ? requisitos.map((r) => conActaInicioCps(r.codigoFormato?.includes(CODIGO_ACTA_PAGO_PARCIAL) ? { ...r, obligatorio: true } : r))
      : requisitos;
    const lista = requiereLiquidacion(tipoContrato, terminadoAnticipadamente)
      ? conPagoMensual
      : conPagoMensual
          .map((r) => (r.codigoFormato?.includes(CODIGO_ACTA_LIQUIDACION) ? { ...r, obligatorio: false } : r))
          .sort((a, b) => Number(b.obligatorio) - Number(a.obligatorio) || a.orden - b.orden);
    // En CD-CPS el checklist sigue la numeración del A-BS-FO80.
    return esCausalCps(causal) ? ordenarComoFo80(lista) : lista;
  },
  ["requisitos-de-etapa-v10"],
  { tags: [TAG_CATALOGO_REQUISITOS] }
);

export type ItemChecklist = Awaited<ReturnType<typeof obtenerRequisitosDeEtapa>>[number] & {
  documento:
    | {
        id: string;
        nombre: string;
        mimeType: string;
        estadoValidacion: string;
        requiereFirma: boolean;
        verificacionRecepcionEn: Date | null;
        verificacionRecepcionPorNombre: string | null;
        verificacionRecepcionObservaciones: string | null;
        cargadoEnSecop: boolean;
        cargadoEnSecopEn: Date | null;
        createdAt: Date;
        subidoPorNombre: string;
        firmaFechaHora: Date | null;
        firmaFormato: string | null;
        totalFirmas: number;
        solicitudesFirma: {
          id: string;
          rol: RolFirmante;
          orden: number;
          estado: EstadoSolicitudFirma;
          usuarioAsignadoId: string;
          usuarioAsignadoNombre: string;
          calidad: CalidadFirma | null;
          completadoEn: Date | null;
        }[];
      }
    | null;
};

export function cruzarChecklist(
  requisitos: Awaited<ReturnType<typeof obtenerRequisitosDeEtapa>>,
  documentos: {
    id: string;
    requisitoId: string | null;
    nombre: string;
    mimeType: string;
    estadoValidacion: string;
    requiereFirma: boolean;
    verificacionRecepcionEn: Date | null;
    verificacionRecepcionPor: { nombre: string } | null;
    verificacionRecepcionObservaciones: string | null;
    cargadoEnSecop: boolean;
    cargadoEnSecopEn: Date | null;
    createdAt: Date;
    subidoPor: { nombre: string };
    firmas: { fechaHora: Date; formato: string }[];
    solicitudesFirma: {
      id: string;
      rol: RolFirmante;
      orden: number;
      estado: EstadoSolicitudFirma;
      usuarioAsignadoId: string;
      calidad?: CalidadFirma | null;
      completadoEn: Date | null;
      usuarioAsignado: { nombre: string };
    }[];
  }[]
): ItemChecklist[] {
  return requisitos.map((r) => {
    const candidatos = documentos.filter((d) => d.requisitoId === r.id);
    const ultimo = candidatos.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0] ?? null;
    const ultimaFirma = ultimo ? [...ultimo.firmas].sort((a, b) => b.fechaHora.getTime() - a.fechaHora.getTime())[0] ?? null : null;
    return {
      ...r,
      documento: ultimo
        ? {
            id: ultimo.id,
            nombre: ultimo.nombre,
            mimeType: ultimo.mimeType,
            estadoValidacion: ultimo.estadoValidacion,
            requiereFirma: ultimo.requiereFirma,
            verificacionRecepcionEn: ultimo.verificacionRecepcionEn,
            verificacionRecepcionPorNombre: ultimo.verificacionRecepcionPor?.nombre ?? null,
            verificacionRecepcionObservaciones: ultimo.verificacionRecepcionObservaciones,
            cargadoEnSecop: ultimo.cargadoEnSecop,
            cargadoEnSecopEn: ultimo.cargadoEnSecopEn,
            createdAt: ultimo.createdAt,
            subidoPorNombre: ultimo.subidoPor.nombre,
            firmaFechaHora: ultimaFirma?.fechaHora ?? null,
            firmaFormato: ultimaFirma?.formato ?? null,
            totalFirmas: ultimo.firmas.length,
            solicitudesFirma: ultimo.solicitudesFirma.map((s) => ({
              id: s.id,
              rol: s.rol,
              orden: s.orden,
              estado: s.estado,
              usuarioAsignadoId: s.usuarioAsignadoId,
              usuarioAsignadoNombre: s.usuarioAsignado.nombre,
              calidad: s.calidad ?? null,
              completadoEn: s.completadoEn,
            })),
          }
        : null,
    };
  });
}

export function requisitosObligatoriosFaltantes(checklist: ItemChecklist[]): string[] {
  return checklist
    .filter((c) => c.obligatorio)
    .flatMap((c) => {
      if (!c.documento) return [`${c.nombre}: sin subir`];
      if (c.documento.estadoValidacion === "RECHAZADO") return [`${c.nombre}: rechazado, requiere una versión corregida`];
      if (c.documento.solicitudesFirma.some((s) => s.rol === "FIRMA" && s.estado === "PENDIENTE")) return [`${c.nombre}: firma pendiente`];
      return [];
    });
}

export async function listarCatalogoRequisitos() {
  return db.requisitoDocumentoContratacion.findMany({
    orderBy: [{ etapa: "asc" }, { modalidadSeleccion: { sort: "asc", nulls: "first" } }, { orden: "asc" }],
  });
}

export async function crearRequisitoCatalogo(datos: {
  etapa: EtapaContratacion;
  modalidadSeleccion?: ModalidadSeleccion | null;
  nombre: string;
  codigoFormato?: string | null;
  fuente?: string | null;
  obligatorio: boolean;
}) {
  if (!datos.nombre.trim()) throw new Error("El nombre del requisito es obligatorio.");
  const maximo = await db.requisitoDocumentoContratacion.aggregate({
    where: { etapa: datos.etapa, modalidadSeleccion: datos.modalidadSeleccion ?? null },
    _max: { orden: true },
  });
  return db.requisitoDocumentoContratacion.create({
    data: {
      etapa: datos.etapa,
      modalidadSeleccion: datos.modalidadSeleccion ?? null,
      orden: (maximo._max.orden ?? 0) + 1,
      nombre: datos.nombre.trim(),
      codigoFormato: datos.codigoFormato?.trim() || null,
      fuente: datos.fuente?.trim() || null,
      obligatorio: datos.obligatorio,
    },
  });
}

export async function actualizarRequisitoCatalogo(
  id: string,
  datos: Partial<{
    nombre: string;
    codigoFormato: string | null;
    fuente: string | null;
    notaOrigenExterno: string | null;
    modalidadSeleccion: ModalidadSeleccion | null;
    obligatorio: boolean;
    gestionadoEnSecop: boolean;
    activo: boolean;
    aplicaTipoContrato: "TODOS" | "SOLO_OBRA" | "EXCEPTO_OBRA";
    causalContratacionDirecta: CausalContratacionDirecta | null;
  }>
) {
  return db.requisitoDocumentoContratacion.update({
    where: { id },
    data: { ...datos, nombre: datos.nombre?.trim() },
  });
}

export async function moverRequisitoCatalogo(id: string, direccion: "arriba" | "abajo") {
  const actual = await db.requisitoDocumentoContratacion.findUnique({ where: { id } });
  if (!actual) throw new Error("El requisito no existe.");

  const vecino = await db.requisitoDocumentoContratacion.findFirst({
    where: {
      etapa: actual.etapa,
      modalidadSeleccion: actual.modalidadSeleccion,
      orden: direccion === "arriba" ? { lt: actual.orden } : { gt: actual.orden },
    },
    orderBy: { orden: direccion === "arriba" ? "desc" : "asc" },
  });
  if (!vecino) return actual;

  await db.$transaction([
    db.requisitoDocumentoContratacion.update({ where: { id: actual.id }, data: { orden: vecino.orden } }),
    db.requisitoDocumentoContratacion.update({ where: { id: vecino.id }, data: { orden: actual.orden } }),
  ]);
  return actual;
}

export async function eliminarRequisitoCatalogo(id: string) {
  const enUso = await db.documentoContrato.count({ where: { requisitoId: id } });
  if (enUso > 0) {
    throw new Error("Este requisito ya tiene documentos cargados — desactívelo en vez de eliminarlo.");
  }
  await db.requisitoDocumentoContratacion.delete({ where: { id } });
}

export async function registrarEventoContratacion(
  expedienteId: string,
  tipo: string,
  detalle: string | null,
  usuarioId: string | null
) {
  await db.eventoContratacion.create({ data: { expedienteId, tipo, detalle, usuarioId } });
}

export async function listarTopesCuantia(): Promise<TopeCuantia[]> {
  const filas = await db.topeCuantiaContratacion.findMany({ orderBy: { anio: "desc" } });
  return filas.map((f) => ({ anio: f.anio, menorCuantia: Number(f.menorCuantia), soporte: f.soporte }));
}

export async function topeCuantiaDe(anio: number): Promise<TopeCuantia | null> {
  const f = await db.topeCuantiaContratacion.findUnique({ where: { anio } });
  return f ? { anio: f.anio, menorCuantia: Number(f.menorCuantia), soporte: f.soporte } : null;
}

export async function guardarTopeCuantia(datos: { anio: number; menorCuantia: number; soporte: string | null }, usuarioId: string) {
  if (!Number.isInteger(datos.anio) || datos.anio < 2000 || datos.anio > 2100) throw new Error("Indique un año válido.");
  if (!Number.isFinite(datos.menorCuantia) || datos.menorCuantia <= 0) throw new Error("Indique el valor de la menor cuantía.");
  const data = { menorCuantia: Math.round(datos.menorCuantia), soporte: datos.soporte?.trim().slice(0, 300) || null, actualizadoPorId: usuarioId };
  await db.topeCuantiaContratacion.upsert({ where: { anio: datos.anio }, create: { anio: datos.anio, ...data }, update: data });
}

export async function validarCuantiaContrato(modalidad: string, valor: number | null, fechaSuscripcion: Date | null): Promise<void> {
  if (valor === null) return;
  if (!Number.isFinite(valor) || valor < 0) throw new Error("El valor del contrato debe ser un número positivo, sin puntos ni símbolos.");
  const error = errorCuantia(modalidad, valor, await topeCuantiaDe(anioColombia(fechaSuscripcion ?? new Date())));
  if (error) throw new Error(error);
}

export async function resolverCodigoProceso(datos: {
  solicitado?: unknown;
  modalidad: string;
  causal: string | null;
  anio: number;
  actual?: string | null;
  excluirId?: string;
}): Promise<string> {
  const prefijo = prefijoProceso(datos.modalidad, datos.causal);
  if (!prefijo) throw new Error("Indique la causal de contratación directa para asignar el código de proceso.");
  const solicitado = normalizarCodigoProceso(datos.solicitado);
  if (solicitado) {
    const error = errorCodigoProceso(solicitado, datos.modalidad, datos.causal);
    if (error) throw new Error(error);
    const repetido = await db.expedienteContractual.findFirst({
      where: { codigoProceso: solicitado, ...(datos.excluirId ? { id: { not: datos.excluirId } } : {}) },
      select: { numero: true },
    });
    if (repetido) throw new Error(`El código de proceso ${solicitado} ya está asignado al expediente ${repetido.numero}.`);
    return solicitado;
  }
  if (datos.actual && datos.actual.startsWith(`${prefijo}-`)) return datos.actual;
  for (let intento = 0; intento < 50; intento++) {
    const { numero } = await generarConsecutivo(`PROC-${prefijo}`, datos.anio);
    const codigo = formatearCodigoProceso(prefijo, numero, datos.anio);
    if (!(await db.expedienteContractual.findUnique({ where: { codigoProceso: codigo }, select: { id: true } }))) return codigo;
  }
  throw new Error("No se pudo asignar el código de proceso.");
}

export const OBJETO_POR_DEFINIR = "Por definir: se toma de SECOP II al enlazar el contrato.";

export async function crearExpedienteContractual(datos: {
  objeto: string;
  modalidadSeleccion: ModalidadSeleccion;
  tipoContrato: TipoContratoEstatal;
  causalContratacionDirecta?: CausalContratacionDirecta | null;
  codigoProceso?: string | null;
  idContratoSecop?: string | null;
  valor?: number | null;
  numeroContrato?: string | null;
  numeroProcesoSecop?: string | null;
  fechaSuscripcion?: Date | null;
  fechaInicio?: Date | null;
  fechaFinEstimada?: Date | null;
  dependenciaSolicitanteId: string;
  contratistaId?: string | null;
  supervisorUsuarioIds?: string[];
  personalAsignadoIds?: string[];
  subserieId?: string | null;
  creadoPorId: string;
}) {
  const objeto = datos.objeto.trim() || OBJETO_POR_DEFINIR;
  const causal = datos.modalidadSeleccion === "CONTRATACION_DIRECTA" ? datos.causalContratacionDirecta ?? null : null;
  const combinacion = errorCombinacionContrato(datos.modalidadSeleccion, datos.tipoContrato, causal);
  if (combinacion) throw new Error(combinacion);
  await validarCuantiaContrato(datos.modalidadSeleccion, datos.valor ?? null, datos.fechaSuscripcion ?? null);
  const automatica = datos.subserieId ? null : await subserieDeModalidad(datos.modalidadSeleccion);
  const subserieElegida = datos.subserieId ?? automatica?.subserieId ?? null;
  const subserie = subserieElegida ? await validarSubserieContrato(subserieElegida) : null;
  if (!datos.dependenciaSolicitanteId) throw new Error("Debe indicarse la dependencia solicitante.");
  validarOrdenFechasContrato(datos.fechaSuscripcion ?? null, datos.fechaInicio ?? null, datos.fechaFinEstimada ?? null);

  const numeroProcesoSecop = datos.numeroProcesoSecop?.trim() || null;
  if (numeroProcesoSecop) {
    validarFormatoSecop(numeroProcesoSecop);
    await verificarUnicidadSecopPorVigencia(numeroProcesoSecop, vigenciaDeExpediente(datos.fechaInicio ?? null, new Date()));
  }

  const codigoProceso = await resolverCodigoProceso({
    solicitado: datos.codigoProceso,
    modalidad: datos.modalidadSeleccion,
    causal,
    anio: anioColombia(datos.fechaSuscripcion ?? new Date()),
  });
  const numero = await generarNumeroExpedienteContractual();
  const expediente = await db.expedienteContractual.create({
    data: {
      numero,
      objeto,
      modalidadSeleccion: datos.modalidadSeleccion,
      tipoContrato: datos.tipoContrato,
      causalContratacionDirecta: causal,
      codigoProceso,
      idContratoSecop: datos.idContratoSecop ?? null,
      valor: datos.valor ?? null,
      numeroContrato: datos.numeroContrato?.trim() || null,
      numeroProcesoSecop,
      fechaSuscripcion: datos.fechaSuscripcion ?? null,
      fechaInicio: datos.fechaInicio ?? null,
      fechaFinEstimada: datos.fechaFinEstimada ?? null,
      dependenciaSolicitanteId: datos.dependenciaSolicitanteId,
      subserieId: subserie?.id ?? null,
      contratistaId: datos.contratistaId || null,
      creadoPorId: datos.creadoPorId,
      etapas: { create: { etapa: "PRECONTRACTUAL" } },
      supervisores: datos.supervisorUsuarioIds?.length
        ? { create: datos.supervisorUsuarioIds.map((usuarioId) => ({ usuarioId })) }
        : undefined,
      asignados: datos.personalAsignadoIds?.length
        ? { create: datos.personalAsignadoIds.map((usuarioId) => ({ usuarioId, asignadoPorId: datos.creadoPorId })) }
        : undefined,
    },
  });

  await registrarEventoContratacion(
    expediente.id,
    "CREACION",
    `Expediente contractual creado: ${expediente.numero}${subserie ? ` · TRD ${subserie.etiqueta}${automatica ? ` (${automatica.motivo})` : ""}` : " · sin clasificación TRD"}`,
    datos.creadoPorId
  );
  await iniciarFlujoAutomaticoEnObjeto("CONTRATO", expediente.id, datos.creadoPorId).catch((e) => console.error("iniciarFlujoAutomaticoEnObjeto falló:", e));
  // Paso 4: correo «Paso de flujo asignado» al responsable del primer paso (import dinámico: evita un ciclo de módulos).
  void import("@/lib/flujos-avisos").then((m) => m.avisarPasoAsignado(expediente.id, datos.creadoPorId)).catch((e) => console.error("avisarPasoAsignado falló:", e));
  return expediente;
}

async function validarSubserieContrato(subserieId: string) {
  const s = await db.subserieDocumental.findUnique({
    where: { id: subserieId },
    select: { id: true, codigo: true, nombre: true, activo: true, serie: { select: { activo: true, vigenteHasta: true } } },
  });
  if (!s || !s.activo || !s.serie.activo || s.serie.vigenteHasta) throw new Error("La subserie TRD elegida no existe o no está vigente.");
  return { id: s.id, etiqueta: `${s.codigo} — ${s.nombre}` };
}

export async function reclasificarTrdContrato(expedienteId: string, subserieId: string, motivo: string, usuarioId: string) {
  if (!motivo.trim()) throw new Error("Indique el motivo de la reclasificación.");
  const actual = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { eliminado: true, cerrado: true, subserie: { select: { codigo: true, nombre: true } } },
  });
  if (!actual || actual.eliminado) throw new Error("El expediente no existe.");
  if (actual.cerrado) throw new Error(MENSAJE_EXPEDIENTE_CERRADO);
  const nueva = await validarSubserieContrato(subserieId);
  await db.expedienteContractual.update({ where: { id: expedienteId }, data: { subserieId: nueva.id } });
  const anterior = actual.subserie ? `${actual.subserie.codigo} — ${actual.subserie.nombre}` : "sin clasificación";
  await registrarEventoContratacion(expedienteId, "RECLASIFICACION_TRD", `TRD: ${anterior} → ${nueva.etiqueta}. Motivo: ${motivo.trim()}`, usuarioId);
  return nueva;
}

export async function cambiarNivelAccesoContrato(
  expedienteId: string,
  nivelAcceso: "PUBLICA" | "CLASIFICADA" | "RESERVADA",
  fundamento: string,
  usuarioId: string
) {
  validarFundamentoNivelAcceso(nivelAcceso, fundamento);
  const actual = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { eliminado: true, cerrado: true, nivelAcceso: true },
  });
  if (!actual || actual.eliminado) throw new Error("El expediente no existe.");
  if (actual.cerrado) throw new Error(MENSAJE_EXPEDIENTE_CERRADO);
  await db.expedienteContractual.update({
    where: { id: expedienteId },
    data: { nivelAcceso, fundamentoNivelAcceso: nivelAcceso === "PUBLICA" ? null : fundamento.trim() },
  });
  await registrarEventoContratacion(
    expedienteId,
    "NIVEL_ACCESO_CAMBIADO",
    `Nivel de acceso: ${ETIQUETA_NIVEL_ACCESO[actual.nivelAcceso]} → ${ETIQUETA_NIVEL_ACCESO[nivelAcceso]}${
      nivelAcceso === "PUBLICA" ? "" : `. Fundamento: ${fundamento.trim()}`
    }`,
    usuarioId
  );
}

export async function reabrirExpedienteContractual(expedienteId: string, motivo: string, usuarioId: string) {
  if (!motivo.trim()) throw new Error("Reabrir un expediente cerrado exige indicar el motivo.");
  const expediente = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { eliminado: true, cerrado: true, etapaActual: true },
  });
  if (!expediente || expediente.eliminado) throw new Error("El expediente no existe.");
  if (!expediente.cerrado) throw new Error("Este expediente no está cerrado.");
  await db.expedienteContractual.update({ where: { id: expedienteId }, data: { cerrado: false, fechaCierre: null } });
  await db.etapaExpedienteContractual.updateMany({
    where: { expedienteId, etapa: expediente.etapaActual },
    data: { completadaEn: null, aprobadaPorId: null },
  });
  await registrarEventoContratacion(expedienteId, "EXPEDIENTE_REABIERTO", `Expediente reabierto. Motivo: ${motivo.trim()}`, usuarioId);
}

/**
 * CD-CPS (pago mensual): los documentos de un mes se cargan, reemplazan o borran mientras el informe de ese mes lo permita
 * (lo del contratista hasta enviarlo, lo del supervisor hasta revisarlo, lo de la Unidad Gestora con el informe revisado).
 */
async function validarInformeDelMesAbierto(
  e: { id: string; modalidadSeleccion: ModalidadSeleccion; causalContratacionDirecta: CausalContratacionDirecta | null },
  periodoMes: string | null,
  codigo: string | null
): Promise<void> {
  if (!periodoMes || !aplicaInformeDelMes(e) || !documentoDelMes(codigo)) return;
  const informe = await db.informeMensualContrato.findUnique({ where: { expedienteId_periodo: { expedienteId: e.id, periodo: periodoMes } }, select: { estado: true } });
  const estado = informe?.estado ?? "PENDIENTE";
  if (documentoBloqueado(codigo, estado)) throw new Error(mensajeDocumentoBloqueado(codigo, estado));
}

async function validarInformeDelMesDeDocumento(documentoId: string): Promise<void> {
  const d = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: { periodoMes: true, requisito: { select: { codigoFormato: true } }, expediente: { select: { id: true, modalidadSeleccion: true, causalContratacionDirecta: true } } },
  });
  if (d) await validarInformeDelMesAbierto(d.expediente, d.periodoMes, d.requisito?.codigoFormato ?? null);
}

export async function agregarDocumentoContrato(datos: {
  expedienteId: string;
  etapa: EtapaContratacion;
  categoria?: string | null;
  requisitoId?: string | null;
  nombre: string;
  storagePath: string;
  mimeType: string;
  tamanoBytes: number;
  hashSha256?: string | null;
  subidoPorId: string;
  requiereFirma?: boolean;
  periodoMes?: string | null;
  periodoEventualId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  cualquierEtapa?: boolean;
}) {
  const expediente = await db.expedienteContractual.findUnique({
    where: { id: datos.expedienteId },
    select: { cerrado: true, eliminado: true, modalidadSeleccion: true, causalContratacionDirecta: true, fechaInicio: true, fechaFinEstimada: true, etapaActual: true },
  });
  if (!expediente || expediente.eliminado) throw new Error("El expediente no existe.");
  if (expediente.cerrado) throw new Error("Este expediente está cerrado: no se pueden agregar más documentos.");
  if (!datos.cualquierEtapa && !etapaHabilitada(expediente.etapaActual, datos.etapa)) throw new Error(mensajeEtapaNoHabilitada(datos.etapa));
  const posicion = ETAPAS_ORDEN.indexOf(datos.etapa) - ETAPAS_ORDEN.indexOf(expediente.etapaActual);
  const notaEtapa =
    posicion === 0 || datos.cualquierEtapa
      ? ""
      : ` — etapa ${posicion > 0 ? "posterior" : "anterior"} a la actual (${ETIQUETA_ETAPA[expediente.etapaActual]})`;

  let nombre = datos.nombre.trim();
  let categoria = datos.categoria?.trim() || null;
  let tipoDocumentalId: string | null = null;
  let marcaTerminacion = false;
  if (datos.requisitoId) {
    const requisito = await db.requisitoDocumentoContratacion.findUnique({ where: { id: datos.requisitoId } });
    if (!requisito || requisito.etapa !== datos.etapa || (requisito.modalidadSeleccion && requisito.modalidadSeleccion !== expediente.modalidadSeleccion)) {
      throw new Error("El requisito del catálogo indicado no corresponde a esta etapa/modalidad del expediente.");
    }
    if (!requisito.activo) throw new Error("Ese requisito del catálogo ya no está vigente. Recargue la página.");
    nombre = esCausalCps(expediente.causalContratacionDirecta) ? conActaInicioCps(requisito).nombre : requisito.nombre;
    // La marca de terminación anticipada se pone después de registrar el documento (si algo falla antes, no queda puesta).
    marcaTerminacion = Boolean(requisito.codigoFormato?.includes(FORMATO_TERMINACION_ANTICIPADA));
    categoria = null;
    tipoDocumentalId = requisito.tipoDocumentalId;

    // CD-CPS: el acta del último mes (FO126, de Postcontractual) se carga desde el informe de ese mes y queda asociada a él.
    if (esRequisitoPorPeriodos(requisito) || esActaFinalDelMes(expediente, requisito.codigoFormato, datos.periodoMes?.trim())) {
      const periodoMes = datos.periodoMes?.trim() || null;
      const periodoEventualId = datos.periodoEventualId?.trim() || null;
      if (!periodoMes && !periodoEventualId) throw new Error(`"${requisito.nombre}" se entrega por periodos: indique a qué periodo corresponde.`);
      if (periodoMes && periodoEventualId) throw new Error("Un documento corresponde a un solo periodo.");

      if (periodoMes) {
        const periodos = calcularPeriodosInforme(expediente.fechaInicio, expediente.fechaFinEstimada);
        const idx = periodos.findIndex((p) => p.clave === periodoMes);
        if (idx < 0) throw new Error("Ese periodo no existe para las fechas de este contrato.");
        nombre = nombreDocumentoPeriodo(requisito.nombre, periodos[idx]!, idx + 1);
      } else {
        const eventual = await db.periodoInformeEventual.findFirst({ where: { id: periodoEventualId!, expedienteId: datos.expedienteId }, select: { nombre: true } });
        if (!eventual) throw new Error("El espacio eventual indicado no existe en este expediente.");
        nombre = `${requisito.nombre} — ${eventual.nombre}`;
      }
      const yaTiene = await db.documentoContrato.count({
        where: { expedienteId: datos.expedienteId, requisitoId: requisito.id, ...(periodoMes ? { periodoMes } : { periodoEventualId }) },
      });
      if (yaTiene > 0) throw new Error("Este periodo ya tiene un documento cargado: edítelo o elimínelo para cargar otro.");
      const problemaActa = problemaActaDelUltimoMes(expediente, requisito.codigoFormato, periodoMes);
      if (problemaActa) throw new Error(problemaActa);
      await validarInformeDelMesAbierto({ id: datos.expedienteId, ...expediente }, periodoMes, requisito.codigoFormato);
    } else if (datos.periodoMes || datos.periodoEventualId) {
      throw new Error("Este requisito no se entrega por periodos.");
    }
  } else if (datos.periodoMes || datos.periodoEventualId) {
    throw new Error("Solo un documento del catálogo que se entrega por periodos puede asociarse a un periodo.");
  }
  if (!nombre) throw new Error("El documento debe tener un nombre.");

  const documento = await db.documentoContrato.create({
    data: {
      expedienteId: datos.expedienteId,
      etapa: datos.etapa,
      categoria,
      requisitoId: datos.requisitoId || null,
      tipoDocumentalId,
      nombre,
      storagePath: datos.storagePath,
      mimeType: datos.mimeType,
      tamanoBytes: datos.tamanoBytes,
      hashSha256: datos.hashSha256 || null,
      subidoPorId: datos.subidoPorId,
      requiereFirma: Boolean(datos.requiereFirma),
      periodoMes: datos.periodoMes?.trim() || null,
      periodoEventualId: datos.periodoEventualId?.trim() || null,
    },
  });
  if (marcaTerminacion) {
    await db.expedienteContractual.update({ where: { id: datos.expedienteId }, data: { terminadoAnticipadamente: true } });
  }

  await registrarEventoContratacion(
    datos.expedienteId,
    "DOCUMENTO_SUBIDO",
    `Se subió "${nombre}" (${ETIQUETA_ETAPA[datos.etapa]})${notaEtapa}`,
    datos.subidoPorId
  );
  await registrarAuditoriaDoc({
    entidad: "DocumentoContrato",
    entidadId: documento.id,
    accion: "CREA",
    usuarioId: datos.subidoPorId,
    ip: datos.ip ?? null,
    userAgent: datos.userAgent ?? null,
    detalle: `Se subió "${nombre}" (${ETIQUETA_ETAPA[datos.etapa]}) al expediente${notaEtapa}`,
  });
  return documento;
}

export async function editarDocumentoContratoSinTraza(
  documentoId: string,
  datos: {
    nombre?: string;
    categoria?: string | null;
    etapa?: EtapaContratacion;
    requiereFirma?: boolean;
    archivo?: { storagePath: string; mimeType: string; tamanoBytes: number; hashSha256: string | null };
  }
): Promise<{ storagePathAnterior: string | null }> {
  const nombre = datos.nombre?.trim();
  const anterior = datos.archivo
    ? await db.documentoContrato.findUnique({
        where: { id: documentoId },
        select: { storagePath: true, nombre: true, expedienteId: true, estadoValidacion: true, firmas: { select: { usuario: { select: { nombre: true } } } } },
      })
    : null;
  if (datos.archivo && !anterior) throw new Error("El documento no existe.");
  if (datos.archivo) await validarInformeDelMesDeDocumento(documentoId);
  if (anterior && anterior.firmas.length > 0 && anterior.estadoValidacion === "APROBADO") throw new Error(MENSAJE_DOCUMENTO_YA_FIRMADO);
  // El nombre entra en el hash de cada firma: con firmas vigentes (y el mismo archivo) no se cambia.
  if (nombre && !datos.archivo) {
    const actual = await db.documentoContrato.findUnique({ where: { id: documentoId }, select: { nombre: true, _count: { select: { firmas: true } } } });
    if (actual && actual.nombre !== nombre && actual._count.firmas > 0) throw new Error(MENSAJE_NOMBRE_FIRMADO);
  }

  await db.documentoContrato.update({
    where: { id: documentoId },
    data: {
      ...(nombre ? { nombre } : {}),
      ...(datos.categoria !== undefined ? { categoria: datos.categoria?.trim() || null } : {}),
      ...(datos.etapa ? { etapa: datos.etapa } : {}),
      ...(datos.requiereFirma !== undefined ? { requiereFirma: datos.requiereFirma } : {}),
      ...(datos.archivo
        ? {
            storagePath: datos.archivo.storagePath,
            mimeType: datos.archivo.mimeType,
            tamanoBytes: datos.archivo.tamanoBytes,
            hashSha256: datos.archivo.hashSha256,
            estadoValidacion: "PENDIENTE" as const,
            validadoPorId: null,
            validadoEn: null,
          }
        : {}),
    },
  });

  if (datos.archivo) {
    await db.firmaDocumentoContrato.deleteMany({ where: { documentoId } });
    await db.solicitudFirma.deleteMany({ where: { documentoContratoId: documentoId } });
    await db.avisoRechazoDocumento.deleteMany({ where: { documentoContratoId: documentoId } });
    const anuladas = anterior ? detalleFirmasAnuladas(anterior.nombre, anterior.firmas.map((f) => f.usuario.nombre), "reemplazo") : null;
    if (anterior && anuladas) await db.eventoContratacion.create({ data: { expedienteId: anterior.expedienteId, tipo: "FIRMAS_ANULADAS", detalle: anuladas } });
  }

  return { storagePathAnterior: anterior?.storagePath ?? null };
}

export async function eliminarDocumentoContratoSinTraza(documentoId: string): Promise<{ storagePath: string }> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      storagePath: true,
      nombre: true,
      expedienteId: true,
      estadoValidacion: true,
      requisito: { select: { codigoFormato: true } },
      firmas: { select: { usuario: { select: { nombre: true } } } },
    },
  });
  if (!doc) throw new Error("El documento no existe.");
  if (doc.firmas.length > 0 && doc.estadoValidacion === "APROBADO") throw new Error(MENSAJE_DOCUMENTO_YA_FIRMADO);
  await validarInformeDelMesDeDocumento(documentoId);
  await db.documentoContrato.delete({ where: { id: documentoId } });
  const anuladas = detalleFirmasAnuladas(doc.nombre, doc.firmas.map((f) => f.usuario.nombre), "borrado");
  if (anuladas) await db.eventoContratacion.create({ data: { expedienteId: doc.expedienteId, tipo: "FIRMAS_ANULADAS", detalle: anuladas } });
  // Si se borra la terminación anticipada (cargada por error), el contrato deja de exigir liquidación
  // salvo que quede otra cargada.
  if (doc.requisito?.codigoFormato?.includes(FORMATO_TERMINACION_ANTICIPADA)) {
    const quedan = await db.documentoContrato.count({
      where: { expedienteId: doc.expedienteId, requisito: { codigoFormato: { contains: FORMATO_TERMINACION_ANTICIPADA } } },
    });
    if (quedan === 0) await db.expedienteContractual.update({ where: { id: doc.expedienteId }, data: { terminadoAnticipadamente: false } });
  }
  return { storagePath: doc.storagePath };
}

export async function editarDocumentoContratoConTraza(
  documentoId: string,
  datos: Parameters<typeof editarDocumentoContratoSinTraza>[1],
  usuarioId: string,
  peticion?: { ip?: string | null; userAgent?: string | null }
): Promise<{ storagePathAnterior: string | null }> {
  const doc = await db.documentoContrato.findUnique({ where: { id: documentoId }, select: { nombre: true, expedienteId: true } });
  if (!doc) throw new Error("El documento no existe.");
  const resultado = await editarDocumentoContratoSinTraza(documentoId, datos);
  const detalle = datos.archivo ? `Reemplazó el archivo de "${doc.nombre}"` : `Editó "${doc.nombre}"`;
  await registrarEventoContratacion(doc.expedienteId, "DOCUMENTO_EDITADO", detalle, usuarioId);
  await registrarAuditoriaDoc({
    entidad: "DocumentoContrato",
    entidadId: documentoId,
    accion: "MODIFICA",
    usuarioId,
    ip: peticion?.ip ?? null,
    userAgent: peticion?.userAgent ?? null,
    detalle,
  });
  return resultado;
}

export async function eliminarDocumentoContratoConTraza(
  documentoId: string,
  usuarioId: string,
  peticion?: { ip?: string | null; userAgent?: string | null }
): Promise<{ storagePath: string }> {
  const doc = await db.documentoContrato.findUnique({ where: { id: documentoId }, select: { nombre: true, expedienteId: true } });
  if (!doc) throw new Error("El documento no existe.");
  const resultado = await eliminarDocumentoContratoSinTraza(documentoId);
  await registrarEventoContratacion(doc.expedienteId, "DOCUMENTO_ELIMINADO", `Eliminó "${doc.nombre}"`, usuarioId);
  await registrarAuditoriaDoc({
    entidad: "DocumentoContrato",
    entidadId: documentoId,
    accion: "ELIMINA",
    usuarioId,
    ip: peticion?.ip ?? null,
    userAgent: peticion?.userAgent ?? null,
    detalle: `Eliminó "${doc.nombre}"`,
  });
  return resultado;
}

const MENSAJE_DOCUMENTO_CAMBIO_VALIDACION = "El documento cambió mientras lo revisaba (otra persona lo validó o devolvió, o se cargó una versión nueva): recargue la página.";

export async function validarDocumentoContrato(
  documentoId: string,
  usuarioId: string,
  opts: { sinTraza: boolean; ip?: string | null; userAgent?: string | null }
): Promise<void> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      nombre: true,
      expedienteId: true,
      estadoValidacion: true,
      etapa: true,
      storagePath: true,
      verificacionRecepcionEn: true,
      categoria: true,
      datosSoporte: true,
      requisito: { select: { nombre: true, codigoFormato: true } },
      solicitudesFirma: { where: { rol: "FIRMA", estado: "PENDIENTE" }, select: { id: true } },
    },
  });
  if (!doc) throw new Error("El documento no existe.");
  // Los registros de educación, idiomas y experiencia se validan con sus datos (como en el SIGEP II, 23-dic-2026).
  if (registrosSinDatos([doc]).length > 0 && doc.estadoValidacion !== "RECHAZADO") throw new Error(MENSAJE_REGISTRO_SIN_DATOS);
  if (doc.etapa !== "PRECONTRACTUAL") throw new Error("Solo se validan documentos de la etapa Precontractual.");
  if (doc.estadoValidacion === "APROBADO") throw new Error("Este documento ya está validado.");
  if (doc.solicitudesFirma.length > 0) throw new Error("Este documento tiene firmas pendientes: se valida cuando terminen de firmar.");
  if (doc.estadoValidacion === "RECHAZADO") {
    throw new Error(
      "El firmante rechazó este documento: no se puede aprobar directamente. Suba una versión corregida o pida al firmante que resuelva de nuevo la solicitud."
    );
  }

  const ahora = new Date();
  // Condicional: si otra persona lo devolvió/validó o se reemplazó el archivo mientras tanto, no se pisa.
  const { count } = await db.documentoContrato.updateMany({
    where: { id: documentoId, estadoValidacion: doc.estadoValidacion, storagePath: doc.storagePath },
    data: {
      estadoValidacion: "APROBADO",
      validadoPorId: usuarioId,
      validadoEn: ahora,
      ...(!doc.verificacionRecepcionEn ? { verificacionRecepcionEn: ahora, verificacionRecepcionPorId: usuarioId } : {}),
    },
  });
  if (count === 0) throw new Error(MENSAJE_DOCUMENTO_CAMBIO_VALIDACION);

  if (opts.sinTraza) return;
  const detalle = `Validó "${doc.nombre}"`;
  await registrarEventoContratacion(doc.expedienteId, "DOCUMENTO_VALIDADO", detalle, usuarioId);
  await registrarAuditoriaDoc({
    entidad: "DocumentoContrato",
    entidadId: documentoId,
    accion: "VALIDA",
    usuarioId,
    ip: opts.ip ?? null,
    userAgent: opts.userAgent ?? null,
    detalle,
  });
}

/**
 * Quita la validación de un documento de Precontractual aprobado por error (pedido del usuario, 23-dic-2026): vuelve a
 * «Pendiente de revisión» para validarlo o devolverlo otra vez. Solo mientras el expediente sigue en Precontractual y si
 * el documento no tiene firmas; queda el motivo en el historial y en la auditoría.
 */
export async function quitarValidacionDocumentoContrato(
  documentoId: string,
  usuarioId: string,
  motivo: string,
  opts: { ip?: string | null; userAgent?: string | null } = {}
): Promise<void> {
  const texto = motivo.trim().slice(0, 1000);
  if (texto.length < 5) throw new Error("Escriba por qué se quita la validación.");
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: {
      nombre: true,
      expedienteId: true,
      estadoValidacion: true,
      etapa: true,
      storagePath: true,
      expediente: { select: { etapaActual: true, cerrado: true } },
      _count: { select: { firmas: true } },
    },
  });
  if (!doc) throw new Error("El documento no existe.");
  if (doc.etapa !== "PRECONTRACTUAL") throw new Error("Solo se quita la validación de documentos de la etapa Precontractual.");
  if (doc.expediente.cerrado || doc.expediente.etapaActual !== "PRECONTRACTUAL") {
    throw new Error("La etapa Precontractual ya se aprobó: su validación ya no se cambia.");
  }
  if (doc.estadoValidacion !== "APROBADO") throw new Error("Este documento no está validado.");
  if (doc._count.firmas > 0) throw new Error(MENSAJE_DOCUMENTO_YA_FIRMADO);

  const { count } = await db.documentoContrato.updateMany({
    where: { id: documentoId, estadoValidacion: "APROBADO", storagePath: doc.storagePath },
    data: { estadoValidacion: "PENDIENTE", validadoPorId: null, validadoEn: null },
  });
  if (count === 0) throw new Error(MENSAJE_DOCUMENTO_CAMBIO_VALIDACION);
  const detalle = `Quitó la validación de "${doc.nombre}": ${texto}`;
  await registrarEventoContratacion(doc.expedienteId, "DOCUMENTO_VALIDACION_QUITADA", detalle, usuarioId);
  await registrarAuditoriaDoc({
    entidad: "DocumentoContrato",
    entidadId: documentoId,
    accion: "MODIFICA",
    usuarioId,
    ip: opts.ip ?? null,
    userAgent: opts.userAgent ?? null,
    detalle,
  });
}

/**
 * Devuelve un documento de Precontractual (p. ej. la hoja de vida) con observaciones: queda rechazado,
 * quien lo subió recibe el aviso y debe cargar una versión corregida, que es la que cuenta en la lista.
 */
export async function devolverDocumentoContrato(
  documentoId: string,
  usuarioId: string,
  observaciones: string,
  opts: { ip?: string | null; userAgent?: string | null } = {}
): Promise<void> {
  const texto = observaciones.trim();
  if (!texto) throw new Error("Escriba qué debe corregirse.");
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: { nombre: true, expedienteId: true, estadoValidacion: true, etapa: true, subidoPorId: true, storagePath: true },
  });
  if (!doc) throw new Error("El documento no existe.");
  if (doc.etapa !== "PRECONTRACTUAL") throw new Error("Solo se validan (o devuelven) documentos de la etapa Precontractual.");
  if (doc.estadoValidacion === "APROBADO") throw new Error("Este documento ya está validado.");
  if (doc.estadoValidacion === "RECHAZADO") throw new Error("Este documento ya fue devuelto: espere la versión corregida.");

  const ahora = new Date();
  const { count } = await db.documentoContrato.updateMany({
    where: { id: documentoId, estadoValidacion: doc.estadoValidacion, storagePath: doc.storagePath },
    data: {
      estadoValidacion: "RECHAZADO",
      validadoPorId: usuarioId,
      validadoEn: ahora,
      verificacionRecepcionEn: ahora,
      verificacionRecepcionPorId: usuarioId,
      verificacionRecepcionObservaciones: texto,
    },
  });
  if (count === 0) throw new Error(MENSAJE_DOCUMENTO_CAMBIO_VALIDACION);
  await db.avisoRechazoDocumento.create({
    data: { expedienteId: doc.expedienteId, documentoContratoId: documentoId, mensaje: texto, rechazadoPorId: usuarioId, subidoPorId: doc.subidoPorId },
  });
  const detalle = `Devolvió "${doc.nombre}" para corrección: ${texto}`;
  await registrarEventoContratacion(doc.expedienteId, "DOCUMENTO_RECHAZADO", detalle, usuarioId);
  await registrarAuditoriaDoc({
    entidad: "DocumentoContrato",
    entidadId: documentoId,
    accion: "DEVUELVE",
    usuarioId,
    ip: opts.ip ?? null,
    userAgent: opts.userAgent ?? null,
    detalle,
  });
}

export class FaltanRequisitosError extends Error {
  constructor(public readonly faltantes: string[]) {
    super(`Hay ${faltantes.length} pendiente(s) para cerrar esta etapa: ${faltantes.join("; ")}`);
    this.name = "FaltanRequisitosError";
  }
}

export async function aprobarEtapaContratacion(
  expedienteId: string,
  usuarioId: string,
  comentario?: string | null,
  etapaEsperada?: string,
  opciones: { motivoSinEnlaceSecop?: string | null } = {}
) {
  const expediente = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { etapaActual: true, cerrado: true, eliminado: true, modalidadSeleccion: true, causalContratacionDirecta: true, tipoContrato: true, terminadoAnticipadamente: true, contratistaId: true, subserieId: true },
  });
  if (!expediente || expediente.eliminado) throw new Error("El expediente no existe.");
  if (expediente.cerrado) throw new Error("Este expediente ya está cerrado.");
  // La página pudo quedar desactualizada (otra pestaña u otra persona ya aprobó): no cerrar una etapa que no se veía.
  if (etapaEsperada && etapaEsperada !== expediente.etapaActual) {
    throw new Error(`El expediente ya está en ${ETIQUETA_ETAPA[expediente.etapaActual]}: recargue la página antes de aprobar.`);
  }

  let motivoSinEnlace: string | null = null;
  if (expediente.etapaActual === "PRECONTRACTUAL") {
    if (!expediente.contratistaId) {
      throw new Error(
        "No se puede pasar a la etapa Contractual sin conocer al contratista (persona natural o jurídica). Vincúlelo primero desde el expediente."
      );
    }
    if (!(await intentarVincularContratistaConUsuario(expediente.contratistaId))) {
      throw new Error(
        "El contratista todavía no corresponde a un usuario completo del sistema (debe crearlo o completar sus datos en Usuarios, con el mismo número de documento). Inténtelo de nuevo una vez exista — no hace falta repetir ningún otro paso."
      );
    }
    // Decisión del usuario (6-dic-2026): Precontractual se cierra con el contrato enlazado con SECOP II. Último intento
    // de enlazarlo aquí; si aún no aparece en los datos abiertos, solo se cierra con el motivo (Jefe o administrador).
    if (!(await tieneEnlaceSecop(expedienteId))) {
      await sincronizarExpedienteSecop(expedienteId, usuarioId).catch(() => null);
      if (!(await tieneEnlaceSecop(expedienteId))) {
        const motivo = opciones.motivoSinEnlaceSecop?.trim() ?? "";
        if (motivo.length < MOTIVO_MINIMO_SIN_ENLACE) throw new SinEnlaceSecopError();
        motivoSinEnlace = motivo;
      }
    }
  }
  // CD-CPS (decisión D5 del usuario, 9-dic-2026): Contractual se cierra con todos los meses aprobados por el Subdirector y
  // pagados en SECOP II. Los documentos mensuales ya los exige el informe de cada mes: no se revisan uno por uno.
  const pagoMensual = expediente.etapaActual === "CONTRACTUAL" && aplicaInformeDelMes(expediente);
  let faltanMeses: string[] = [];
  let enlazadoSecop = true;
  if (pagoMensual) {
    enlazadoSecop = await tieneEnlaceSecop(expedienteId);
    faltanMeses = faltantesDeLosMeses(await mesesParaCierre(expedienteId), enlazadoSecop);
    // Último intento de ver los pagos: consulta SECOP II al momento.
    if (enlazadoSecop && faltanMeses.some((f) => f.endsWith(FALTA_PAGO_SECOP))) {
      await sincronizarExpedienteSecop(expedienteId, usuarioId).catch(() => null);
      faltanMeses = faltantesDeLosMeses(await mesesParaCierre(expedienteId), enlazadoSecop);
    }
  }
  if (ETAPAS_ORDEN.indexOf(expediente.etapaActual) === ETAPAS_ORDEN.length - 1) {
    if (!expediente.subserieId) throw new Error("Asigne la clasificación TRD (pestaña Administración) antes de cerrar el expediente.");
    const pendientes = await firmasPendientesContrato(expedienteId);
    if (pendientes > 0) throw new Error(mensajeFirmasPendientes(pendientes));
    // CD-CPS: las garantías no impiden el cierre (D4 corregida por el usuario, 10-dic-2026); la ficha avisa si SECOP II
    // muestra una póliza vigente (ver polizasVigentes).
  }

  const documentosEtapa = await db.documentoContrato.findMany({
    where: { expedienteId, etapa: expediente.etapaActual },
    select: {
      id: true,
      requisitoId: true,
      nombre: true,
      mimeType: true,
      estadoValidacion: true,
      requiereFirma: true,
      verificacionRecepcionEn: true,
      verificacionRecepcionPor: { select: { nombre: true } },
      verificacionRecepcionObservaciones: true,
      cargadoEnSecop: true,
      cargadoEnSecopEn: true,
      createdAt: true,
      subidoPor: { select: { nombre: true } },
      firmas: { select: { fechaHora: true, formato: true } },
      solicitudesFirma: {
        select: { id: true, rol: true, orden: true, estado: true, usuarioAsignadoId: true, completadoEn: true, usuarioAsignado: { select: { nombre: true } } },
      },
    },
  });
  {
    const requisitos = (
      await obtenerRequisitosDeEtapa(
        expediente.modalidadSeleccion,
        expediente.etapaActual,
        expediente.tipoContrato,
        expediente.terminadoAnticipadamente,
        expediente.causalContratacionDirecta
      )
    ).filter((r) => !(pagoMensual && esRequisitoPorPeriodos(r)));
    const faltantes = [...faltanMeses, ...requisitosObligatoriosFaltantes(cruzarChecklist(requisitos, documentosEtapa))];
    if (faltantes.length > 0) throw new FaltanRequisitosError(faltantes);
  }
  // Sin enlace con SECOP II no se ven los pagos: el Jefe de Contratación pasa a Postcontractual con un motivo (D5).
  let motivoSinPagos: string | null = null;
  if (pagoMensual && !enlazadoSecop) {
    const motivo = opciones.motivoSinEnlaceSecop?.trim() ?? "";
    if (motivo.length < MOTIVO_MINIMO_SIN_ENLACE) throw new SinEnlaceSecopError(MENSAJE_SIN_PAGOS_SECOP);
    motivoSinPagos = motivo;
  }

  const idsParaAprobar = documentosEtapa
    .filter((d) => d.estadoValidacion === "PENDIENTE" && !d.solicitudesFirma.some((s) => s.rol === "FIRMA" && s.estado === "PENDIENTE"))
    .map((d) => d.id);
  if (idsParaAprobar.length > 0) {
    await db.documentoContrato.updateMany({
      where: { id: { in: idsParaAprobar } },
      data: { estadoValidacion: "APROBADO", validadoPorId: usuarioId, validadoEn: new Date() },
    });
  }

  const idx = ETAPAS_ORDEN.indexOf(expediente.etapaActual);
  await db.etapaExpedienteContractual.upsert({
    where: { expedienteId_etapa: { expedienteId, etapa: expediente.etapaActual } },
    update: { completadaEn: new Date(), aprobadaPorId: usuarioId, comentario: comentario?.trim() || null },
    create: {
      expedienteId,
      etapa: expediente.etapaActual,
      completadaEn: new Date(),
      aprobadaPorId: usuarioId,
      comentario: comentario?.trim() || null,
    },
  });

  if (idx === ETAPAS_ORDEN.length - 1) {
    await db.expedienteContractual.update({ where: { id: expedienteId }, data: { cerrado: true, fechaCierre: new Date() } });
    await cancelarFlujosDeObjeto("CONTRATO", expedienteId, usuarioId, "se cerró el expediente contractual al terminar la etapa postcontractual.").catch((e) => console.error("cancelarFlujosDeObjeto falló:", e));
    await db.eventoContratacion.create({
      data: {
        expedienteId,
        tipo: "EXPEDIENTE_CERRADO",
        detalle: "Se cerró el expediente contractual (fin de Postcontractual) y quedó en el Archivo de GECON.",
        usuarioId,
      },
    });
    return;
  }

  const siguiente = ETAPAS_ORDEN[idx + 1]!;
  await db.expedienteContractual.update({ where: { id: expedienteId }, data: { etapaActual: siguiente } });
  await db.etapaExpedienteContractual.upsert({
    where: { expedienteId_etapa: { expedienteId, etapa: siguiente } },
    update: {},
    create: { expedienteId, etapa: siguiente },
  });
  await registrarEventoContratacion(
    expedienteId,
    "ETAPA_APROBADA",
    `Se aprobó el paso de ${ETIQUETA_ETAPA[expediente.etapaActual]} a ${ETIQUETA_ETAPA[siguiente]}.`,
    usuarioId
  );
  if (motivoSinPagos) {
    await registrarEventoContratacion(
      expedienteId,
      "ETAPA_SIN_PAGOS_SECOP",
      `Se cerró Contractual sin verificar en SECOP II los pagos de los meses (el contrato no está enlazado). Motivo: ${motivoSinPagos}.`,
      usuarioId
    );
  }
  if (motivoSinEnlace) {
    await registrarEventoContratacion(
      expedienteId,
      "ETAPA_SIN_ENLACE_SECOP",
      `Se cerró Precontractual sin el enlace con SECOP II. Motivo: ${motivoSinEnlace}. La alerta sigue cada día hasta que GECON tenga el número del contrato en SECOP II.`,
      usuarioId
    );
  }
}

async function tieneEnlaceSecop(expedienteId: string): Promise<boolean> {
  const e = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: { idContratoSecop: true } });
  return Boolean(e?.idContratoSecop);
}

export async function retrocederEtapaContratacion(expedienteId: string, usuarioId: string, motivo: string, etapaEsperada?: string) {
  if (!motivo.trim()) throw new Error("Indique el motivo para retroceder de etapa.");
  const expediente = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: { etapaActual: true, cerrado: true, eliminado: true },
  });
  if (!expediente || expediente.eliminado) throw new Error("El expediente no existe.");
  if (expediente.cerrado) throw new Error(MENSAJE_EXPEDIENTE_CERRADO);

  if (etapaEsperada && etapaEsperada !== expediente.etapaActual) {
    throw new Error(`El expediente ya está en ${ETIQUETA_ETAPA[expediente.etapaActual]}: recargue la página antes de retroceder.`);
  }
  const idxEfectivo = ETAPAS_ORDEN.indexOf(expediente.etapaActual);
  if (idxEfectivo === 0) throw new Error("El expediente ya está en la primera etapa (Precontractual).");

  const anterior = ETAPAS_ORDEN[idxEfectivo - 1]!;
  // Condicional: dos solicitudes simultáneas no retroceden dos etapas.
  const { count } = await db.expedienteContractual.updateMany({
    where: { id: expedienteId, etapaActual: expediente.etapaActual, cerrado: false },
    data: { etapaActual: anterior },
  });
  if (count === 0) throw new Error("Otra persona cambió la etapa de este expediente al mismo tiempo: recargue la página.");
  await db.etapaExpedienteContractual.upsert({
    where: { expedienteId_etapa: { expedienteId, etapa: anterior } },
    update: { completadaEn: null, aprobadaPorId: null },
    create: { expedienteId, etapa: anterior },
  });
  await registrarEventoContratacion(
    expedienteId,
    "ETAPA_RETROCEDIDA",
    `Se retrocedió de ${ETIQUETA_ETAPA[expediente.etapaActual]} a ${ETIQUETA_ETAPA[anterior]}: ${motivo.trim()}`,
    usuarioId
  );
}

export async function eliminarExpedienteContractualCompleto(expedienteId: string, usuarioId: string, motivo: string): Promise<void> {
  const expediente = await db.expedienteContractual.findUnique({ where: { id: expedienteId }, select: { eliminado: true, cerrado: true, numero: true, esSolicitud: true } });
  if (!expediente) throw new Error("El expediente no existe.");
  if (expediente.eliminado) throw new Error("Este expediente ya fue eliminado.");
  if (expediente.cerrado) throw new Error(MENSAJE_EXPEDIENTE_CERRADO);
  await db.expedienteContractual.update({
    where: { id: expedienteId },
    data: { eliminado: true, eliminadoEn: new Date(), eliminadoPorId: usuarioId, motivoEliminacion: motivo },
  });
  // Las firmas y vistos buenos pendientes salen de los buzones: ya no hay expediente que firmar.
  await db.solicitudFirma.updateMany({
    where: { estado: "PENDIENTE", rol: { not: "LECTURA" }, documentoContrato: { expedienteId } },
    data: { estado: "RECHAZADA", completadoEn: new Date(), comentario: `Expediente eliminado: ${motivo}` },
  });
  const que = expediente.esSolicitud ? "la solicitud" : "el expediente";
  await registrarEventoContratacion(expedienteId, "EXPEDIENTE_ELIMINADO", `Se eliminó ${que} ${expediente.numero}. Motivo: ${motivo}`, usuarioId);
  await cancelarFlujosDeObjeto("CONTRATO", expedienteId, usuarioId, `se eliminó ${que} (${motivo}).`).catch((e) => console.error("cancelarFlujosDeObjeto falló:", e));
}

export const SELECT_USUARIO_CONTRATISTA = {
  id: true,
  activo: true,
  rol: true,
  email: true,
  cuentaTemporal: true,
  directorioActivo: true,
  rolesContratacion: true,
  denominacionEmpleo: true,
  ...SELECT_PERSONA_USUARIO,
} as const;

type UsuarioContratista = Prisma.UsuarioGetPayload<{ select: typeof SELECT_USUARIO_CONTRATISTA }>;

export function faltantesContratista(u: UsuarioContratista): string[] {
  return camposFaltantes(personaDesdeUsuario(u, false), REQUERIDOS_CONTRATISTA);
}

export function motivoNoPuedeSerContratista(
  u: Pick<UsuarioContratista, "activo" | "rol" | "rolesContratacion"> & { denominacionEmpleo?: string | null },
): string | null {
  if (!u.activo) return "la cuenta está inactiva";
  if (u.rol === "ADMIN") return "es administrador de la plataforma";
  // Un funcionario de planta no es contratista: así el ingreso o el cruce por documento no le vuelve a
  // poner el rol Contratista después de que se le asignó un cargo de planta en su ficha.
  if (esCargoDePlanta(u.denominacionEmpleo)) return `tiene el cargo de planta ${denominacionParaFirma(u.denominacionEmpleo, null) ?? u.denominacionEmpleo} en su ficha`;
  const otro = u.rolesContratacion.find((r) => r !== "CONTRATISTA");
  if (otro) return `tiene el rol ${ETIQUETA_ROL_CONTRATACION[otro] ?? otro} en GECON`;
  return null;
}

function datosContratistaDesdeUsuario(u: UsuarioContratista) {
  const p = personaDesdeUsuario(u, false);
  const esJuridica = p.tipoPersona === "JURIDICA";
  return {
    identificacion: p.identificacion.trim(),
    tipoPersona: p.tipoPersona,
    nombres: esJuridica ? null : nulo(p.nombres),
    apellidos: esJuridica ? null : nulo(p.apellidos),
    nombreORazonSocial: nombreCompletoPersona(p) || u.nombre,
    regimenTributario: regimenONulo(p.regimenTributario),
    granContribuyente: p.granContribuyente,
    contactoEmail: nulo(p.email),
    contactoCelular: nulo(p.celular),
    contactoTelefono: nulo(p.telefono),
    direccion: nulo(p.direccion),
    departamento: nulo(p.departamento),
    ciudad: nulo(p.ciudad),
  };
}

export async function asegurarContratistaDeUsuario(usuarioId: string): Promise<{ id: string; nombre: string }> {
  const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: SELECT_USUARIO_CONTRATISTA });
  if (!u) throw new Error("El usuario elegido no existe.");
  const motivo = motivoNoPuedeSerContratista(u);
  if (motivo) throw new Error(`${u.nombre} no puede ser contratista: ${motivo}.`);
  const faltan = faltantesContratista(u);
  if (faltan.length > 0) throw new Error(`Faltan datos de ${u.nombre} para iniciar el contrato: ${faltan.join(", ")}.`);

  const datos = datosContratistaDesdeUsuario(u);
  const [porUsuario, porIdentificacion] = await Promise.all([
    db.contratista.findUnique({ where: { usuarioId }, select: { id: true } }),
    db.contratista.findUnique({ where: { identificacion: datos.identificacion }, select: { id: true, usuarioId: true } }),
  ]);
  if (porIdentificacion && porIdentificacion.id !== porUsuario?.id && (porIdentificacion.usuarioId || porUsuario)) {
    throw new Error(`El documento ${datos.identificacion} ya corresponde a otro contratista registrado.`);
  }

  let id: string;
  if (porUsuario) {
    await db.contratista.update({ where: { id: porUsuario.id }, data: datos });
    id = porUsuario.id;
  } else if (porIdentificacion) {
    await db.contratista.update({ where: { id: porIdentificacion.id }, data: { ...datos, usuarioId } });
    id = porIdentificacion.id;
  } else {
    id = (await db.contratista.create({ data: { ...datos, usuarioId }, select: { id: true } })).id;
  }
  if (!u.rolesContratacion.includes("CONTRATISTA")) {
    await db.usuario.update({ where: { id: usuarioId }, data: { rolesContratacion: ["CONTRATISTA"], modulosAcceso: { push: "GECON" } } });
  }
  await asignarRolBase(usuarioId, "GECON:CONTRATISTA");
  return { id, nombre: datos.nombreORazonSocial };
}

export async function sincronizarContratistaDeUsuario(usuarioId: string): Promise<void> {
  const [contratista, u] = await Promise.all([
    db.contratista.findUnique({ where: { usuarioId }, select: { id: true } }),
    db.usuario.findUnique({ where: { id: usuarioId }, select: SELECT_USUARIO_CONTRATISTA }),
  ]);
  if (!u) return;
  if (!contratista) {
    if (!u.cedulaONit) return;
    const pendiente = await db.contratista.findFirst({ where: { usuarioId: null, identificacion: u.cedulaONit.trim() }, select: { id: true } });
    if (pendiente) await intentarVincularContratistaConUsuario(pendiente.id);
    return;
  }
  const { identificacion, ...resto } = datosContratistaDesdeUsuario(u);
  const ocupada = identificacion
    ? await db.contratista.findFirst({ where: { identificacion, id: { not: contratista.id } }, select: { id: true } })
    : null;
  const usuarioRed = u.directorioActivo && !u.cuentaTemporal ? u.email : undefined;
  await db.contratista.update({
    where: { id: contratista.id },
    data: { ...(identificacion && !ocupada ? { ...resto, identificacion } : resto), ...(usuarioRed ? { usuarioRed } : {}) },
  });
}

export async function buscarUsuariosParaContrato(consulta: string, limite = 10) {
  const q = consulta.trim();
  if (q.length < 2) return [];
  const palabras = q.split(/\s+/).filter(Boolean).slice(0, 4);
  const usuarios = await db.usuario.findMany({
    where: {
      activo: true,
      rol: { not: "ADMIN" },
      NOT: { rolesContratacion: { hasSome: ["ADMINISTRADOR_CONTRATACION", "JEFE_CONTRATACION", "FUNCIONARIO_CONTRATACION", "JEFE_DEPENDENCIA", "SUPERVISOR_INTERVENTOR"] } },
      AND: palabras.map((p) => ({
        OR: [
          { cedulaONit: { contains: p, mode: "insensitive" as const } },
          { nombres: { contains: p, mode: "insensitive" as const } },
          { apellidos: { contains: p, mode: "insensitive" as const } },
          { razonSocial: { contains: p, mode: "insensitive" as const } },
          { nombre: { contains: p, mode: "insensitive" as const } },
        ],
      })),
    },
    orderBy: { nombre: "asc" },
    take: limite,
    select: { ...SELECT_USUARIO_CONTRATISTA, dependencia: { select: { nombre: true } }, contratista: { select: { id: true } } },
  });
  return usuarios.map((u) => ({
    usuarioId: u.id,
    contratistaId: u.contratista?.id ?? null,
    nombre: u.nombre,
    tipoPersona: u.tipoPersona,
    identificacion: u.cedulaONit ?? "",
    ciudad: u.ciudad ?? "",
    dependencia: u.dependencia?.nombre ?? null,
    faltantes: faltantesContratista(u),
    persona: personaDesdeUsuario(u),
  }));
}

export type UsuarioParaContrato = Awaited<ReturnType<typeof buscarUsuariosParaContrato>>[number];

export async function buscarPerfilesSinUsuario(consulta: string, limite = 5) {
  const palabras = consulta.trim().split(/\s+/).filter(Boolean).slice(0, 4);
  if (consulta.trim().length < 2) return [];
  const perfiles = await db.contratista.findMany({
    where: {
      usuarioId: null,
      AND: palabras.map((p) => ({
        OR: [{ identificacion: { contains: p, mode: "insensitive" as const } }, { nombreORazonSocial: { contains: p, mode: "insensitive" as const } }],
      })),
    },
    take: limite,
    select: { id: true, nombreORazonSocial: true, identificacion: true, tipoPersona: true, usuarioRed: true },
  });
  return perfiles.map((p) => ({ contratistaId: p.id, nombre: p.nombreORazonSocial, identificacion: p.identificacion, tipoPersona: p.tipoPersona, usuarioRed: p.usuarioRed }));
}

// --- Contratista "perfil mínimo" en la etapa precontractual --------------------------------
//
// Antes de que exista un Usuario real para el futuro contratista (lo normal en precontractual:
// la persona natural o jurídica con la que se va a contratar puede no tener ninguna cuenta en el
// sistema todavía), se permite registrar un Contratista con solo los datos mínimos, sin crear un
// Usuario. Más adelante, al pasar a la etapa Contractual, se intenta enlazar ese Contratista con
// un Usuario real por documento/NIT (ver intentarVincularContratistaConUsuario) — si no se logra,
// el paso de etapa queda bloqueado pero es reintentable sin perder nada de lo ya diligenciado.

function textoRepresentante(v: unknown, max = 200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

export type RepresentanteLegalDatos = {
  nombres: string;
  apellidos: string;
  identificacion: string;
  direccion: string;
  telefono: string;
  celular: string;
};

export function leerRepresentanteLegal(body: unknown): RepresentanteLegalDatos {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  return {
    nombres: textoRepresentante(b.nombres, 120),
    apellidos: textoRepresentante(b.apellidos, 120),
    identificacion: textoRepresentante(b.identificacion, 30),
    direccion: textoRepresentante(b.direccion, 200),
    telefono: textoRepresentante(b.telefono, 30),
    celular: textoRepresentante(b.celular, 30),
  };
}

export function faltantesRepresentanteLegal(r: RepresentanteLegalDatos): string[] {
  const falta: string[] = [];
  if (!r.identificacion) falta.push("cédula del representante legal");
  if (!r.nombres || !r.apellidos) falta.push("nombres y apellidos del representante legal");
  if (!r.direccion) falta.push("dirección del representante legal");
  if (!r.celular) falta.push("celular del representante legal");
  return falta;
}

export function faltantesContratistaMinimo(p: Partial<DatosPersona>): string[] {
  const requeridos = p.tipoPersona === "JURIDICA" ? REQUERIDOS_CONTRATISTA_MINIMO_JURIDICA : REQUERIDOS_CONTRATISTA_MINIMO_NATURAL;
  return camposFaltantes(p, requeridos);
}

export class ContratistaDuplicadoError extends Error {
  constructor(
    public readonly identificacion: string,
    public readonly contratistaId: string,
    nombre: string
  ) {
    super(`Ya existe un contratista registrado con el documento ${identificacion} (${nombre}).`);
    this.name = "ContratistaDuplicadoError";
  }
}

function datosContratistaDesdePersonaMinima(persona: DatosPersona) {
  return {
    identificacion: persona.identificacion.trim(),
    tipoPersona: persona.tipoPersona,
    nombres: persona.tipoPersona === "JURIDICA" ? null : nulo(persona.nombres),
    apellidos: persona.tipoPersona === "JURIDICA" ? null : nulo(persona.apellidos),
    nombreORazonSocial: nombreCompletoPersona(persona),
    contactoEmail: nulo(persona.email),
    contactoCelular: nulo(persona.celular),
    contactoTelefono: nulo(persona.telefono),
    direccion: nulo(persona.direccion),
    departamento: nulo(persona.departamento),
    ciudad: nulo(persona.ciudad),
  };
}

export async function crearContratistaMinimo(personaBody: unknown, representanteBody: unknown, usuarioRedBody?: unknown): Promise<{ id: string; nombre: string }> {
  const usuarioRed = normalizarUsuarioRed(usuarioRedBody);
  if (usuarioRed) {
    if (await db.usuario.findFirst({ where: { email: { equals: usuarioRed, mode: "insensitive" } }, select: { id: true } })) {
      throw new Error(`El usuario de red ${usuarioRed} ya existe en la plataforma: vincúlelo en lugar de registrarlo.`);
    }
    if (await db.contratista.findFirst({ where: { usuarioRed }, select: { id: true } })) {
      throw new Error(`El usuario de red ${usuarioRed} ya está asignado a otro contratista.`);
    }
  }
  const persona = leerDatosPersona(personaBody, TIPOS_IDENTIFICACION_USUARIO);
  const faltan = faltantesContratistaMinimo(persona);
  if (faltan.length > 0) throw new Error(`Faltan datos del contratista: ${faltan.join(", ")}.`);

  const representante = persona.tipoPersona === "JURIDICA" ? leerRepresentanteLegal(representanteBody) : null;
  if (representante) {
    const faltanRep = faltantesRepresentanteLegal(representante);
    if (faltanRep.length > 0) throw new Error(`Faltan datos del representante legal: ${faltanRep.join(", ")}.`);
  }

  const datos = datosContratistaDesdePersonaMinima(persona);
  const existente = await db.contratista.findUnique({ where: { identificacion: datos.identificacion }, select: { id: true, nombreORazonSocial: true } });
  if (existente) throw new ContratistaDuplicadoError(datos.identificacion, existente.id, existente.nombreORazonSocial);

  const creado = await db.contratista.create({
    data: {
      ...datos,
      usuarioRed: usuarioRed || null,
      ...(representante
        ? {
            representanteLegal: {
              create: {
                nombres: representante.nombres,
                apellidos: representante.apellidos,
                identificacion: representante.identificacion,
                direccion: nulo(representante.direccion),
                telefono: nulo(representante.telefono),
                celular: nulo(representante.celular),
              },
            },
          }
        : {}),
    },
    select: { id: true, nombreORazonSocial: true },
  });
  return { id: creado.id, nombre: creado.nombreORazonSocial };
}

export async function editarContratistaMinimo(contratistaId: string, personaBody: unknown, representanteBody: unknown): Promise<void> {
  const actual = await db.contratista.findUnique({
    where: { id: contratistaId },
    select: { usuarioId: true, representanteLegal: { select: { id: true } } },
  });
  if (!actual) throw new Error("El contratista no existe.");
  if (actual.usuarioId) {
    throw new Error("Este contratista ya está vinculado a un usuario del sistema: sus datos se editan desde Usuarios.");
  }

  const persona = leerDatosPersona(personaBody, TIPOS_IDENTIFICACION_USUARIO);
  const faltan = faltantesContratistaMinimo(persona);
  if (faltan.length > 0) throw new Error(`Faltan datos del contratista: ${faltan.join(", ")}.`);
  const datos = datosContratistaDesdePersonaMinima(persona);

  const ocupada = await db.contratista.findFirst({ where: { identificacion: datos.identificacion, id: { not: contratistaId } }, select: { id: true } });
  if (ocupada) throw new Error(`El documento ${datos.identificacion} ya corresponde a otro contratista registrado.`);

  let representante: RepresentanteLegalDatos | null = null;
  if (persona.tipoPersona === "JURIDICA") {
    representante = leerRepresentanteLegal(representanteBody);
    const faltanRep = faltantesRepresentanteLegal(representante);
    if (faltanRep.length > 0) throw new Error(`Faltan datos del representante legal: ${faltanRep.join(", ")}.`);
  }

  await db.contratista.update({
    where: { id: contratistaId },
    data: {
      ...datos,
      ...(representante
        ? {
            representanteLegal: {
              upsert: {
                create: {
                  nombres: representante.nombres,
                  apellidos: representante.apellidos,
                  identificacion: representante.identificacion,
                  direccion: nulo(representante.direccion),
                  telefono: nulo(representante.telefono),
                  celular: nulo(representante.celular),
                },
                update: {
                  nombres: representante.nombres,
                  apellidos: representante.apellidos,
                  identificacion: representante.identificacion,
                  direccion: nulo(representante.direccion),
                  telefono: nulo(representante.telefono),
                  celular: nulo(representante.celular),
                },
              },
            },
          }
        : actual.representanteLegal
          ? { representanteLegal: { delete: true } }
          : {}),
    },
  });
}

/**
 * Al pasar de etapa PRECONTRACTUAL a CONTRACTUAL, un Contratista "perfil mínimo" (sin Usuario
 * todavía) debe quedar vinculado a un Usuario real del sistema: solo así puede firmar documentos
 * del contrato y recibir el rol CONTRATISTA. Busca por documento/NIT; si ya está vinculado, solo
 * refresca sus datos desde el Usuario (por si cambiaron). Devuelve false — sin lanzar error, para
 * que el llamador decida el mensaje — cuando todavía no hay forma de vincularlo: el paso de etapa
 * queda bloqueado pero se puede reintentar sin perder nada ya diligenciado.
 */
export async function intentarVincularContratistaConUsuario(contratistaId: string): Promise<boolean> {
  const contratista = await db.contratista.findUnique({
    where: { id: contratistaId },
    select: { usuarioId: true, identificacion: true },
  });
  if (!contratista) return false;
  if (contratista.usuarioId) {
    await sincronizarContratistaDeUsuario(contratista.usuarioId);
    return true;
  }
  if (!contratista.identificacion.trim()) return false;

  const usuario = await db.usuario.findFirst({ where: { cedulaONit: contratista.identificacion }, select: SELECT_USUARIO_CONTRATISTA });
  if (!usuario || motivoNoPuedeSerContratista(usuario) || faltantesContratista(usuario).length > 0) return false;

  try {
    await db.contratista.update({ where: { id: contratistaId }, data: { ...datosContratistaDesdeUsuario(usuario), usuarioId: usuario.id } });
  } catch {
    return false;
  }
  if (!usuario.rolesContratacion.includes("CONTRATISTA")) {
    await db.usuario.update({ where: { id: usuario.id }, data: { rolesContratacion: ["CONTRATISTA"], modulosAcceso: { push: "GECON" } } });
  }
  await asignarRolBase(usuario.id, "GECON:CONTRATISTA");
  return true;
}

export type FiltrosContratacion = {
  q?: string;
  contratista?: string;
  etapa?: string;
  modalidad?: string;
  contratistaId?: string;
  dependenciaId?: string;
  vigencia?: string;
  asignados?: string;
  page?: string;
  vista?: string;
};

const SIN_ACCESO_CONTRATOS: Prisma.ExpedienteContractualWhereInput = { id: "__sin_acceso__" };

/** Lo que ve por sus roles de GECON, sin contar sus propios contratos (null = nada). */
function alcancePorRolesContratacion(permisos: PermisosUsuario): Prisma.ExpedienteContractualWhereInput | null {
  if (rigePorPerfil(permisos, "GECON")) {
    if (!puedeAccederContratacion(permisos) || !tienePermiso(permisos, "gecon.expedientes", "LEER")) return null;
    if (veTodosLosContratos(permisos)) return {};
    const caminos: Prisma.ExpedienteContractualWhereInput[] = [
      { id: { in: Array.from(permisos.asignadoExpedientes) } },
      { id: { in: Array.from(permisos.supervisaExpedientes) } },
    ];
    if (veContratosDeSuDependencia(permisos)) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeJefe(permisos)] } });
    if (veContratosDeSuUnidad(permisos)) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeUnidad(permisos)] } });
    if (veContratosPorTarea(permisos)) caminos.push({ id: { in: [...(permisos.geconTareas ?? [])] } });
    return { OR: caminos };
  }
  const roles = permisos.rolesContratacion;
  if (roles.has("ADMINISTRADOR_CONTRATACION") || roles.has("JEFE_CONTRATACION")) return {};
  const caminos: Prisma.ExpedienteContractualWhereInput[] = [];
  if (roles.has("FUNCIONARIO_CONTRATACION")) caminos.push({ id: { in: Array.from(permisos.asignadoExpedientes) } });
  if (roles.has("JEFE_DEPENDENCIA")) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeJefe(permisos)] } });
  if (roles.has("UNIDAD_GESTORA")) caminos.push({ dependenciaSolicitanteId: { in: [...dependenciasDeUnidad(permisos)] } });
  if (veContratosPorTarea(permisos)) caminos.push({ id: { in: [...(permisos.geconTareas ?? [])] } });
  if (roles.has("SUPERVISOR_INTERVENTOR")) caminos.push({ id: { in: Array.from(permisos.supervisaExpedientes) } });
  return caminos.length ? { OR: caminos } : null;
}

/**
 * Expedientes que ve. Sus propios contratos los ve solo como contratista (sin la etapa precontractual, salvo excepción),
 * aunque otro rol suyo de GECON le diera más alcance.
 */
function restringirPorRolContratacion(permisos: PermisosUsuario): Prisma.ExpedienteContractualWhereInput {
  if (permisos.esAdmin) return {};
  const porRoles = alcancePorRolesContratacion(permisos);
  const noEsSuyo = whereNoEsSuContrato(permisos);
  if (!noEsSuyo) return porRoles ?? SIN_ACCESO_CONTRATOS;
  const propio = vistaDeSuPropioContrato(permisos);
  const caminos: Prisma.ExpedienteContractualWhereInput[] = [];
  if (porRoles) caminos.push({ AND: [porRoles, noEsSuyo] });
  if (propio.ve) {
    caminos.push({ contratistaId: permisos.contratistaId!, ...(propio.precontractual ? {} : { etapaActual: { not: "PRECONTRACTUAL" as const } }) });
  }
  if (caminos.length === 0) return SIN_ACCESO_CONTRATOS;
  return caminos.length === 1 ? caminos[0]! : { OR: caminos };
}

/**
 * Dependencias del filtro «Dependencia» de GECON (Expedientes y Archivo). Quien ve todos los contratos las ve todas; los
 * demás, solo las de su alcance (Unidad Gestora y Jefe de dependencia: la suya, sus grupos y las que aprueba) y las de los
 * expedientes que ve por otra vía (asignados, supervisados, por tarea o propios). La consulta ya se restringía; esto solo
 * evita ofrecer dependencias que no le dan resultados.
 */
export async function dependenciasDelFiltroGecon(permisos: PermisosUsuario) {
  const todas = await listarDependenciasActivas();
  if (permisos.esAdmin || veTodosLosContratos(permisos)) return todas;
  const ids = new Set<string>();
  if (veContratosDeSuDependencia(permisos)) for (const d of dependenciasDeJefe(permisos)) ids.add(d);
  if (veContratosDeSuUnidad(permisos)) for (const d of dependenciasDeUnidad(permisos)) ids.add(d);
  const vistas = await db.expedienteContractual.findMany({
    where: { AND: [{ eliminado: false, esSolicitud: false }, restringirPorRolContratacion(permisos)] },
    distinct: ["dependenciaSolicitanteId"],
    select: { dependenciaSolicitanteId: true },
  });
  for (const v of vistas) ids.add(v.dependenciaSolicitanteId);
  return todas.filter((d) => ids.has(d.id));
}

export function usaSelectorDeVigencia(permisos: PermisosUsuario): boolean {
  return permisos.esAdmin || veTodosLosContratos(permisos) || puedeGestionarContratistas(permisos) || esPersonalContratacion(permisos);
}

export function vigenciaPorDefecto(permisos: PermisosUsuario, vigencia: string | undefined): string | undefined {
  if (vigencia === "todas") return undefined;
  if (vigencia) return vigencia;
  return usaSelectorDeVigencia(permisos) ? String(anioColombia()) : undefined;
}

export async function aniosDeExpedientes(where: Prisma.ExpedienteContractualWhereInput) {
  const filas = await db.expedienteContractual.findMany({ where, select: { fechaSuscripcion: true, createdAt: true } });
  const conteo = new Map<number, number>([[anioColombia(), 0]]);
  for (const f of filas) {
    const anio = anioColombia(f.fechaSuscripcion ?? f.createdAt);
    conteo.set(anio, (conteo.get(anio) ?? 0) + 1);
  }
  return {
    total: filas.length,
    anios: [...conteo.entries()].map(([anio, total]) => ({ anio, total })).sort((a, b) => b.anio - a.anio),
  };
}

export function construirWhereExpedienteContractual(
  f: FiltrosContratacion,
  permisos: PermisosUsuario
): Prisma.ExpedienteContractualWhereInput {
  // Las solicitudes de prestación de servicios sin aceptar no son expedientes todavía (ver gecon-solicitudes.ts).
  const and: Prisma.ExpedienteContractualWhereInput[] = [{ eliminado: false, esSolicitud: false }, restringirPorRolContratacion(permisos)];
  if (f.etapa && (ETAPAS_ORDEN as string[]).includes(f.etapa)) and.push({ etapaActual: f.etapa as EtapaContratacion });
  if (f.etapa === "TERMINADOS") {
    const hoy = new Date(`${fechaArchivoColombia()}T00:00:00Z`);
    and.push(whereContratoTerminado(hoy));
  }
  if (f.modalidad) and.push({ modalidadSeleccion: f.modalidad as ModalidadSeleccion });
  if (f.contratista === "sin") and.push({ contratistaId: null, cerrado: false });
  if (f.dependenciaId) and.push({ dependenciaSolicitanteId: f.dependenciaId });
  if (f.vigencia && /^\d{4}$/.test(f.vigencia)) {
    const anio = Number(f.vigencia);
    const rango = { gte: new Date(Date.UTC(anio, 0, 1)), lt: new Date(Date.UTC(anio + 1, 0, 1)) };
    and.push({ OR: [{ fechaSuscripcion: rango }, { fechaSuscripcion: null, createdAt: rango }] });
  }
  if (f.contratistaId) and.push({ contratistaId: f.contratistaId });
  if (f.asignados === "mi") {
    and.push({
      OR: [
        { id: { in: Array.from(permisos.asignadoExpedientes) } },
        { id: { in: Array.from(permisos.supervisaExpedientes) } },
        ...(permisos.contratistaId ? [{ contratistaId: permisos.contratistaId }] : []),
      ],
    });
  }
  if (f.q?.trim()) {
    const q = f.q.trim();
    and.push({
      OR: [
        { numero: { contains: q, mode: "insensitive" } },
        { codigoProceso: { contains: q, mode: "insensitive" } },
        { numeroContrato: { contains: q, mode: "insensitive" } },
        { numeroProcesoSecop: { contains: q, mode: "insensitive" } },
        { objeto: { contains: q, mode: "insensitive" } },
        { contratista: { nombreORazonSocial: { contains: q, mode: "insensitive" } } },
      ],
    });
  }
  return and.length ? { AND: and } : {};
}

export async function listarExpedientesContractuales(filtro: FiltrosContratacion | undefined, permisos: PermisosUsuario) {
  const page = Math.max(1, parseInt(filtro?.page ?? "1", 10) || 1);
  const { porPagina, vista } = parsePorPagina(filtro?.vista);
  const where = construirWhereExpedienteContractual(filtro ?? {}, permisos);
  const documentosVisibles = filtroDocumentosVisiblesContrato(permisos);

  const [total, filas] = await Promise.all([
    db.expedienteContractual.count({ where }),
    db.expedienteContractual.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * porPagina,
      take: porPagina,
      include: {
        dependenciaSolicitante: { select: { nombre: true } },
        contratista: { select: { nombreORazonSocial: true, identificacion: true } },
        supervisores: { select: { usuario: { select: { nombre: true } } } },
        _count: { select: { documentos: documentosVisibles ? { where: documentosVisibles } : true } },
      },
    }),
  ]);

  return { filas, total, page, totalPaginas: Math.max(1, Math.ceil(total / porPagina)), porPagina, vista };
}

function promedioDias(pares: { desde: Date; hasta: Date }[]): number {
  if (pares.length === 0) return 0;
  const total = pares.reduce((acc, p) => acc + (p.hasta.getTime() - p.desde.getTime()) / 86_400_000, 0);
  return Math.round(total / pares.length);
}

export async function obtenerPanelContratacionVista(permisos: PermisosUsuario) {
  const where = construirWhereExpedienteContractual({}, permisos);

  const [etapasCompletadas, solicitudesFirma, expedientes] = await Promise.all([
    db.etapaExpedienteContractual.findMany({
      where: { completadaEn: { not: null }, expediente: where },
      select: { etapa: true, abiertaEn: true, completadaEn: true },
    }),
    db.solicitudFirma.findMany({
      where: { documentoContratoId: { not: null }, rol: "FIRMA", documentoContrato: { expediente: where } },
      select: { estado: true, asignadoEn: true, completadoEn: true },
    }),
    db.expedienteContractual.findMany({
      where,
      select: { modalidadSeleccion: true, dependenciaSolicitante: { select: { nombre: true } } },
    }),
  ]);

  const tiempoPorEtapa = ETAPAS_ORDEN.map((etapa) => {
    const pares = etapasCompletadas
      .filter((e) => e.etapa === etapa)
      .map((e) => ({ desde: e.abiertaEn, hasta: e.completadaEn! }));
    return { label: ETIQUETA_ETAPA[etapa], value: promedioDias(pares) };
  });

  const conteoFirmas = { PENDIENTE: 0, COMPLETADA: 0, RECHAZADA: 0 } as Record<EstadoSolicitudFirma, number>;
  for (const s of solicitudesFirma) conteoFirmas[s.estado]++;
  const firmas = [
    { label: "Pendientes", value: conteoFirmas.PENDIENTE },
    { label: "Completadas", value: conteoFirmas.COMPLETADA },
    { label: "Rechazadas", value: conteoFirmas.RECHAZADA },
  ];
  const tiempoResolucionFirmas = promedioDias(
    solicitudesFirma
      .filter((s) => s.estado === "COMPLETADA" && s.completadoEn)
      .map((s) => ({ desde: s.asignadoEn, hasta: s.completadoEn! }))
  );

  const porDependenciaMap = new Map<string, number>();
  const porModalidadMap = new Map<ModalidadSeleccion, number>();
  for (const e of expedientes) {
    const nombreDep = e.dependenciaSolicitante.nombre;
    porDependenciaMap.set(nombreDep, (porDependenciaMap.get(nombreDep) ?? 0) + 1);
    porModalidadMap.set(e.modalidadSeleccion, (porModalidadMap.get(e.modalidadSeleccion) ?? 0) + 1);
  }
  const porDependencia = [...porDependenciaMap.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
  const porModalidad = [...porModalidadMap.entries()]
    .map(([modalidad, value]) => ({ label: ETIQUETA_MODALIDAD[modalidad], value }))
    .sort((a, b) => b.value - a.value);

  return {
    totalExpedientes: expedientes.length,
    tiempoPorEtapa,
    firmas,
    tiempoResolucionFirmas,
    totalFirmasCompletadas: conteoFirmas.COMPLETADA,
    porDependencia,
    porModalidad,
  };
}

export async function listarAvisosRechazoParaUsuario(usuarioId: string, veTodos: boolean) {
  const avisos = await db.avisoRechazoDocumento.findMany({
    where: { documentoContratoId: { not: null }, ...(veTodos ? {} : { subidoPorId: usuarioId }) },
    orderBy: { createdAt: "desc" },
    include: {
      documentoContrato: { select: { id: true, nombre: true, mimeType: true, firmas: { select: { id: true } }, expedienteId: true, expediente: { select: { numero: true } } } },
      rechazadoPor: { select: { nombre: true } },
      subidoPor: { select: { nombre: true } },
    },
  });
  return avisos as (typeof avisos[number] & { documentoContrato: NonNullable<(typeof avisos)[number]["documentoContrato"]> })[];
}

export function normalizarUsuarioRed(valor: unknown): string {
  return typeof valor === "string" ? valor.trim().toLowerCase().replace(/^.*\\/, "").replace(/@.*$/, "").slice(0, 60) : "";
}

export async function consultarUsuarioRedContratista(valor: string) {
  const usuarioRed = normalizarUsuarioRed(valor);
  if (!usuarioRed) return null;
  const [usuario, pendiente] = await Promise.all([
    db.usuario.findFirst({
      where: { email: { equals: usuarioRed, mode: "insensitive" } },
      select: { ...SELECT_USUARIO_CONTRATISTA, directorioActivo: true, contratista: { select: { id: true } } },
    }),
    db.contratista.findFirst({ where: { usuarioRed, usuarioId: null }, select: { id: true, nombreORazonSocial: true } }),
  ]);
  if (!usuario) return { usuarioRed, existe: false as const, pendiente };
  return {
    usuarioRed,
    existe: true as const,
    usuarioId: usuario.id,
    nombre: usuario.nombre,
    documento: usuario.cedulaONit,
    directorioActivo: usuario.directorioActivo,
    contratistaId: usuario.contratista?.id ?? null,
    motivo: motivoNoPuedeSerContratista(usuario),
    faltan: faltantesContratista(usuario),
  };
}

export async function vincularContratistaPorUsuarioRed(usuarioId: string, valor: string): Promise<void> {
  const usuarioRed = normalizarUsuarioRed(valor);
  if (!usuarioRed) return;
  const pendiente = await db.contratista.findFirst({ where: { usuarioRed, usuarioId: null } });
  if (!pendiente) return;
  await vincularPerfilConUsuario(pendiente, usuarioId);
}

export async function vincularContratistaPorDocumento(usuarioId: string, documento: string | null | undefined): Promise<{ nombre: string; identificacion: string } | null> {
  if (!documento || documento.replace(/\D/g, "").length < 5) return null;
  const pendientes = await db.contratista.findMany({ where: { usuarioId: null, tipoPersona: "NATURAL" } });
  const pendiente = pendientes.find((p) => mismoDocumento(p.identificacion, documento));
  if (!pendiente || !(await vincularPerfilConUsuario(pendiente, usuarioId))) return null;
  return { nombre: pendiente.nombreORazonSocial, identificacion: pendiente.identificacion };
}

export async function vincularPerfilConUsuario(pendiente: Prisma.ContratistaGetPayload<object>, usuarioId: string): Promise<boolean> {
  const [usuario, yaVinculado] = await Promise.all([
    db.usuario.findUnique({ where: { id: usuarioId }, select: { ...SELECT_USUARIO_CONTRATISTA, modulosAcceso: true } }),
    db.contratista.findUnique({ where: { usuarioId }, select: { id: true } }),
  ]);
  if (!usuario || yaVinculado || motivoNoPuedeSerContratista(usuario)) return false;
  const actual = personaDesdeUsuario(usuario, false);
  if (actual.identificacion.trim() && !mismoDocumento(actual.identificacion, pendiente.identificacion)) return false;

  const deContratista: Partial<DatosPersona> = {
    tipoPersona: pendiente.tipoPersona,
    tipoIdentificacion: pendiente.tipoPersona === "JURIDICA" ? "NIT" : "CC",
    identificacion: pendiente.identificacion,
    nombres: pendiente.nombres ?? "",
    apellidos: pendiente.apellidos ?? "",
    razonSocial: pendiente.tipoPersona === "JURIDICA" ? pendiente.nombreORazonSocial : "",
    email: pendiente.contactoEmail ?? "",
    celular: pendiente.contactoCelular ?? "",
    telefono: pendiente.contactoTelefono ?? "",
    direccion: pendiente.direccion ?? "",
    departamento: pendiente.departamento ?? "",
    ciudad: pendiente.ciudad ?? "",
  };
  const combinada = { ...actual };
  for (const [k, v] of Object.entries(deContratista) as [keyof DatosPersona, string][]) {
    if (typeof combinada[k] === "string" && !(combinada[k] as string).trim() && v) (combinada as Record<string, unknown>)[k] = v;
  }
  if (!actual.identificacion.trim()) {
    combinada.tipoPersona = pendiente.tipoPersona;
    combinada.tipoIdentificacion = deContratista.tipoIdentificacion!;
  }

  const modulos = [...new Set([...usuario.modulosAcceso, "GECON" as const])];
  await db.$transaction([
    db.usuario.update({
      where: { id: usuarioId },
      data: {
        ...dataUsuarioDesdePersona(combinada),
        rolesContratacion: ["CONTRATISTA"],
        modulosAcceso: modulos,
      },
    }),
    db.contratista.update({ where: { id: pendiente.id }, data: { usuarioId } }),
  ]);
  await asignarRolBase(usuarioId, "GECON:CONTRATISTA");
  return true;
}





const ETIQUETA_CAMPO_SECOP: Record<string, string> = {
  numeroContrato: "número de contrato",
  numeroProcesoSecop: "número de proceso",
  valor: "valor",
  fechaSuscripcion: "fecha de firma",
  fechaInicio: "fecha de inicio",
  fechaFinEstimada: "fecha de terminación",
  objeto: "objeto",
  modalidadSeleccion: "modalidad",
  causalContratacionDirecta: "causal",
  tipoContrato: "tipo de contrato",
  codigoProceso: "código de proceso",
  contratistaId: "contratista",
};

function jsonEstable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(jsonEstable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as Record<string, unknown>)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${jsonEstable((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}

export async function sincronizarExpedienteSecop(expedienteId: string, usuarioId: string | null, idElegido?: string) {
  const expediente = await db.expedienteContractual.findUniqueOrThrow({
    where: { id: expedienteId },
    select: {
      idContratoSecop: true,
      numeroContrato: true,
      numeroProcesoSecop: true,
      valor: true,
      fechaSuscripcion: true,
      fechaInicio: true,
      fechaFinEstimada: true,
      createdAt: true,
      objeto: true,
      modalidadSeleccion: true,
      causalContratacionDirecta: true,
      tipoContrato: true,
      codigoProceso: true,
      contratistaId: true,
      etapaActual: true,
      cerrado: true,
      contratista: { select: { identificacion: true } },
      secop: { select: { datos: true, facturas: true, garantias: true, modificaciones: true, adiciones: true, suspensiones: true } },
    },
  });
  let idContrato = expediente.idContratoSecop;
  if (idElegido) {
    if (idContrato && idContrato !== idElegido) throw new Error("El expediente ya está enlazado con otro contrato de SECOP II: desvincúlelo primero.");
    const otro = await db.expedienteContractual.findFirst({
      where: { idContratoSecop: idElegido, eliminado: false, id: { not: expedienteId } },
      select: { numero: true, codigoProceso: true },
    });
    if (otro) throw new Error(`Ese contrato ya está enlazado al expediente ${otro.codigoProceso ?? otro.numero}.`);
    idContrato = idElegido;
  }
  if (!idContrato) {
    // Primero el N.º de proceso de SECOP II (CO1.BDOS…), que es exacto; luego el N.º de contrato de GECON, que en la
    // CDMB suele ir como «referencia del contrato» en SECOP II.
    let candidatos: Awaited<ReturnType<typeof buscarContratosSecopPorReferencia>> = [];
    let criterio = "";
    for (const ref of [expediente.numeroProcesoSecop, expediente.numeroContrato]) {
      if (!ref || candidatos.length) continue;
      candidatos = await buscarContratosSecopPorReferencia(ref);
      criterio = `la referencia ${ref}`;
    }
    if (candidatos.length === 0 && expediente.contratista?.identificacion) {
      const documento = expediente.contratista.identificacion;
      const [enlazados, desvinculado, todos] = await Promise.all([
        db.expedienteContractual.findMany({ where: { idContratoSecop: { not: null }, eliminado: false, id: { not: expedienteId } }, select: { idContratoSecop: true } }),
        db.eventoContratacion.count({ where: { expedienteId, tipo: "SECOP_DESVINCULADO" } }),
        listarContratosSecopDeContratista(documento, new Date(expediente.createdAt.getTime() - 24 * 60 * 60 * 1000)),
      ]);
      if (desvinculado > 0) throw new Error("Se desvinculó de SECOP II: el contrato se elige en el expediente con «Enlazar con SECOP II».");
      const ocupados = new Set(enlazados.map((e) => e.idContratoSecop));
      candidatos = todos.filter((c) => !ocupados.has(c.idContrato) && firmadoDesdeLaApertura(c, expediente.createdAt));
      criterio = `el documento del contratista ${documento} firmado después de abrir el expediente`;
      if (candidatos.length === 0 && todos.some((c) => !ocupados.has(c.idContrato))) {
        throw new Error(`El contratista ${documento} tiene contratos en SECOP II anteriores a la apertura del expediente: elija cuál con «Enlazar con SECOP II».`);
      }
    }
    if (!criterio) throw new Error("Aún no hay con qué buscarlo en SECOP II: vincule el contratista o escriba el número de contrato o de proceso.");
    if (candidatos.length === 0) throw new Error(`Aún no aparece en SECOP II un contrato de la CDMB con ${criterio}.`);
    if (candidatos.length > 1) {
      throw new Error(
        `Hay ${candidatos.length} contratos en SECOP II con ${criterio} (${candidatos.map((c) => c.numeroContrato).join(", ")}): elija cuál con «Enlazar con SECOP II».`
      );
    }
    idContrato = candidatos[0]!.idContrato;
  }
  if (!idContrato) throw new Error("SECOP II no devolvió el identificador del contrato.");
  const secop = await consultarExpedienteSecop(idContrato);
  if (!secop) throw new Error(`El contrato ${idContrato} no aparece en SECOP II para la CDMB.`);
  const c = contratoDesdeFila(secop.datos);
  if (idElegido && !expediente.idContratoSecop) {
    const mismoNumero = [
      ...(c.numeroContrato ? [{ numeroContrato: c.numeroContrato }] : []),
      ...(c.numeroProcesoSecop ? [{ numeroProcesoSecop: c.numeroProcesoSecop }] : []),
    ];
    const otro = mismoNumero.length
      ? await db.expedienteContractual.findFirst({ where: { eliminado: false, id: { not: expedienteId }, OR: mismoNumero }, select: { numero: true, codigoProceso: true } })
      : null;
    if (otro) throw new Error(`Ese contrato ya está registrado en el expediente ${otro.codigoProceso ?? otro.numero}.`);
  }
  const fechaDb = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`) : null);


  const desdeSecop: Record<string, unknown> = {
    numeroContrato: c.numeroContrato,
    numeroProcesoSecop: c.numeroProcesoSecop,
    valor: c.valor,
    fechaSuscripcion: fechaDb(c.fechaSuscripcion),
    fechaInicio: fechaDb(c.fechaInicio),
    fechaFinEstimada: fechaDb(c.fechaFin),
    objeto: c.objeto,
    modalidadSeleccion: c.modalidad,
    causalContratacionDirecta: c.causal,
    tipoContrato: c.tipoContrato,
  };
  const actual: Record<string, unknown> = {
    numeroContrato: expediente.numeroContrato,
    numeroProcesoSecop: expediente.numeroProcesoSecop,
    valor: expediente.valor !== null ? Number(expediente.valor) : null,
    fechaSuscripcion: expediente.fechaSuscripcion,
    fechaInicio: expediente.fechaInicio,
    fechaFinEstimada: expediente.fechaFinEstimada,
    objeto: expediente.objeto,
    modalidadSeleccion: expediente.modalidadSeleccion,
    causalContratacionDirecta: expediente.causalContratacionDirecta,
    tipoContrato: expediente.tipoContrato,
  };
  const comparable = (v: unknown) => (v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null);
  const completar: Record<string, unknown> = {};
  for (const [campo, valor] of Object.entries(desdeSecop)) {
    if (valor === null || valor === undefined || valor === "") continue;
    if (comparable(actual[campo]) !== comparable(valor)) completar[campo] = valor;
  }
  // El N.º de contrato de GECON (act. 19) y el de SECOP II son campos distintos (decisión del usuario, 6-dic-2026):
  // SECOP II solo lo llena si está vacío; si no coincide con la «referencia del contrato», queda anotado.
  let referenciaDistinta: string | null = null;
  if (expediente.numeroContrato && "numeroContrato" in completar) {
    referenciaDistinta = String(completar.numeroContrato);
    delete completar.numeroContrato;
  }
  if ("modalidadSeleccion" in completar || "causalContratacionDirecta" in completar) {
    completar.codigoProceso = await resolverCodigoProceso({
      modalidad: String(completar.modalidadSeleccion ?? expediente.modalidadSeleccion),
      causal: (("causalContratacionDirecta" in completar ? completar.causalContratacionDirecta : expediente.causalContratacionDirecta) as string | null) ?? null,
      anio: anioColombia(fechaDb(c.fechaSuscripcion) ?? expediente.createdAt),
      actual: expediente.codigoProceso,
      excluirId: expedienteId,
    });
    if (completar.codigoProceso === expediente.codigoProceso) delete completar.codigoProceso;
  }
  const documento = c.contratista.documento;
  if (documento && expediente.contratista?.identificacion !== documento) {
    const usuario = await db.usuario.findFirst({ where: { cedulaONit: documento, activo: true }, select: { id: true } });
    const contratistaId = usuario ? (await asegurarContratistaDeUsuario(usuario.id)).id : await asegurarPerfilDesdeSecop(c.contratista);
    if (contratistaId && contratistaId !== expediente.contratistaId) completar.contratistaId = contratistaId;
  }

  // Expediente cerrado: solo se refresca la consulta de SECOP II; sus datos ya no cambian.
  if (expediente.cerrado) for (const k of Object.keys(completar)) delete completar[k];

  const espejo = {
    idContrato,
    datos: secop.datos as Prisma.InputJsonValue,
    facturas: secop.facturas as Prisma.InputJsonValue,
    garantias: secop.garantias as Prisma.InputJsonValue,
    modificaciones: secop.modificaciones as Prisma.InputJsonValue,
    adiciones: secop.adiciones as Prisma.InputJsonValue,
    suspensiones: secop.suspensiones as Prisma.InputJsonValue,
    sincronizadoEn: new Date(),
  };
  await db.$transaction([
    db.secopContratoEspejo.upsert({ where: { expedienteId }, create: { expedienteId, ...espejo }, update: espejo }),
    db.expedienteContractual.update({
      where: { id: expedienteId },
      data: {
        idContratoSecop: idContrato,
        supervisorSecopNombre: c.supervisor,
        supervisorSecopDocumento: c.supervisor ? c.supervisorDocumento : null,
        ...(completar as Prisma.ExpedienteContractualUncheckedUpdateInput),
      },
    }),
  ]);
  if (c.supervisor && c.supervisorDocumento) await vincularSupervisoresSecop({ id: expedienteId });
  // Informe del mes (CD-CPS): la cuenta de cada mes radicada y pagada en SECOP II. Import tardío para no cruzar módulos.
  const { registrarPagosDelMes } = await import("@/lib/gecon-informe-mes-pagos");
  await registrarPagosDelMes(expedienteId, secop.facturas).catch((err) => console.error("registrarPagosDelMes falló:", err));
  const resumen = [
    `Sincronizado con SECOP II (${idContrato})`,
    Object.keys(completar).length ? `actualizado desde SECOP II: ${Object.keys(completar).map((k) => ETIQUETA_CAMPO_SECOP[k] ?? k).join(", ")}` : null,
    referenciaDistinta ? `la referencia del contrato en SECOP II (${referenciaDistinta}) no coincide con el N.º de contrato de GECON (${expediente.numeroContrato})` : null,
  ].filter(Boolean);
  // SECOP II solo alimenta datos (fechas, valor, supervisor…); nunca cambia la etapa de GECON:
  // un contrato puede cargarse en GECON después de su inicio y las etapas se aprueban a mano.
  const anterior = expediente.secop ? jsonEstable(expediente.secop) : null;
  const cambio = anterior !== jsonEstable(secop);
  if (cambio || Object.keys(completar).length > 0 || usuarioId) {
    await registrarEventoContratacion(expedienteId, "SECOP_SINCRONIZADO", `${resumen.join(" · ")}${cambio || Object.keys(completar).length > 0 ? "" : " · sin cambios"}`, usuarioId);
  }
  return { idContrato, completados: Object.keys(completar).length, cambio: cambio || Object.keys(completar).length > 0 };
}

export async function desvincularExpedienteSecop(expedienteId: string, usuarioId: string) {
  const expediente = await db.expedienteContractual.findUniqueOrThrow({
    where: { id: expedienteId },
    select: { idContratoSecop: true, numeroContrato: true },
  });
  if (!expediente.idContratoSecop) throw new Error("El expediente no está enlazado con SECOP II.");
  await db.$transaction([
    db.secopContratoEspejo.deleteMany({ where: { expedienteId } }),
    db.expedienteContractual.update({
      where: { id: expedienteId },
      data: {
        // El N.º de contrato es de GECON (act. 19): desvincular de SECOP II no lo borra.
        idContratoSecop: null,
        numeroProcesoSecop: null,
        valor: null,
        fechaSuscripcion: null,
        fechaInicio: null,
        fechaFinEstimada: null,
        supervisorSecopNombre: null,
        supervisorSecopDocumento: null,
      },
    }),
  ]);
  await registrarEventoContratacion(
    expedienteId,
    "SECOP_DESVINCULADO",
    `Desvinculado del contrato ${expediente.numeroContrato ?? expediente.idContratoSecop} de SECOP II (${expediente.idContratoSecop}).`,
    usuarioId
  );
}

export type ContratoSecopAnotado = ContratoSecop & {
  usuario: { id: string; nombre: string; email: string; cedulaONit: string | null } | null;
  expedienteExistente: { id: string; numero: string; codigoProceso: string | null } | null;
};

export async function anotarContratosSecop(contratos: ContratoSecop[], excluirExpedienteId?: string): Promise<ContratoSecopAnotado[]> {
  const valores = (clave: "idContrato" | "numeroContrato" | "numeroProcesoSecop") => contratos.map((c) => c[clave]).filter((v): v is string => Boolean(v));
  const documentos = [...new Set(contratos.map((c) => c.contratista.documento).filter((d): d is string => Boolean(d)))];
  const [usuarios, existentes] = await Promise.all([
    documentos.length
      ? db.usuario.findMany({ where: { cedulaONit: { in: documentos }, activo: true }, select: { id: true, nombre: true, email: true, cedulaONit: true } })
      : Promise.resolve([]),
    contratos.length
      ? db.expedienteContractual.findMany({
          where: {
            eliminado: false,
            ...(excluirExpedienteId ? { id: { not: excluirExpedienteId } } : {}),
            OR: [
              { idContratoSecop: { in: valores("idContrato") } },
              { numeroContrato: { in: valores("numeroContrato") } },
              { numeroProcesoSecop: { in: valores("numeroProcesoSecop") } },
            ],
          },
          select: { id: true, numero: true, codigoProceso: true, idContratoSecop: true, numeroContrato: true, numeroProcesoSecop: true },
        })
      : Promise.resolve([]),
  ]);
  return contratos.map((c) => {
    const e = existentes.find(
      (x) =>
        (c.idContrato && x.idContratoSecop === c.idContrato) ||
        (c.numeroContrato && x.numeroContrato === c.numeroContrato) ||
        (c.numeroProcesoSecop && x.numeroProcesoSecop === c.numeroProcesoSecop)
    );
    return {
      ...c,
      usuario: usuarios.find((u) => u.cedulaONit === c.contratista.documento) ?? null,
      expedienteExistente: e ? { id: e.id, numero: e.numero, codigoProceso: e.codigoProceso } : null,
    };
  });
}

export async function sincronizarSecopTodos(): Promise<{ total: number; ok: number; cambios: number; vinculados: number; errores: string[] }> {
  const expedientes = await db.expedienteContractual.findMany({
    where: {
      eliminado: false,
      OR: [{ idContratoSecop: { not: null } }, { numeroContrato: { not: null } }, { numeroProcesoSecop: { not: null } }, { contratistaId: { not: null } }],
    },
    select: { id: true, numero: true },
  });
  let ok = 0;
  let cambios = 0;
  const errores: string[] = [];
  for (const e of expedientes) {
    try {
      const r = await sincronizarExpedienteSecop(e.id, null);
      ok++;
      if (r.cambio) cambios++;
    } catch (err) {
      errores.push(`${e.numero}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  const vinculados = (await autovincularPerfilesPorDocumento()) + (await vincularSupervisoresSecop());
  // El SIC ya no escribe en GECON al guardar la ficha ni al ingresar: GECON toma aquí los datos
  // actualizados de la ficha de cada contratista vinculado.
  const vinculadosAUsuario = await db.contratista.findMany({ where: { usuarioId: { not: null } }, select: { usuarioId: true } });
  for (const c of vinculadosAUsuario) await sincronizarContratistaDeUsuario(c.usuarioId!).catch(() => {});
  return { total: expedientes.length, ok, cambios, vinculados, errores };
}

const soloDigitos = (v: string) => v.replace(/\D/g, "");

export async function asegurarPerfilDesdeSecop(contratista: { tipoDocumento: string | null; documento: string | null; nombre: string | null }): Promise<string | null> {
  const documento = contratista.documento ? soloDigitos(contratista.documento) : "";
  if (documento.length < 5 || !contratista.nombre) return null;
  const existente = await db.contratista.findUnique({ where: { identificacion: documento }, select: { id: true } });
  if (existente) return existente.id;
  const juridica = /nit/i.test(contratista.tipoDocumento ?? "");
  const partes = juridica ? { nombres: "", apellidos: "" } : separarNombreCompleto(contratista.nombre);
  const creado = await db.contratista.create({
    data: {
      identificacion: documento,
      tipoPersona: juridica ? "JURIDICA" : "NATURAL",
      nombreORazonSocial: contratista.nombre.trim(),
      nombres: partes.nombres || null,
      apellidos: partes.apellidos || null,
    },
    select: { id: true },
  });
  return creado.id;
}

export async function vincularSupervisoresSecop(filtro: Prisma.ExpedienteContractualWhereInput = {}): Promise<number> {
  const pendientes = await db.expedienteContractual.findMany({
    where: { AND: [{ eliminado: false, supervisorSecopDocumento: { not: null } }, filtro] },
    select: { id: true, supervisorSecopDocumento: true, supervisores: { select: { usuarioId: true } } },
  });
  let vinculados = 0;
  for (const e of pendientes) {
    const usuario = await db.usuario.findFirst({
      where: { cedulaONit: e.supervisorSecopDocumento!, activo: true },
      select: { id: true, nombre: true, rolesContratacion: true, modulosAcceso: true },
    });
    if (!usuario || e.supervisores.some((s) => s.usuarioId === usuario.id)) continue;
    const faltaRol =
      !usuario.rolesContratacion.includes("CONTRATISTA") &&
      (!usuario.rolesContratacion.includes("SUPERVISOR_INTERVENTOR") || !usuario.modulosAcceso.includes("GECON"));
    await db.$transaction([
      db.expedienteContractualSupervisor.create({ data: { expedienteId: e.id, usuarioId: usuario.id } }),
      ...(faltaRol
        ? [
            db.usuario.update({
              where: { id: usuario.id },
              data: {
                rolesContratacion: [...new Set([...usuario.rolesContratacion, "SUPERVISOR_INTERVENTOR" as const])],
                modulosAcceso: [...new Set([...usuario.modulosAcceso, "GECON" as const])],
              },
            }),
          ]
        : []),
    ]);
    if (!usuario.rolesContratacion.includes("CONTRATISTA")) await asignarRolBase(usuario.id, "GECON:SUPERVISOR_INTERVENTOR");
    await registrarEventoContratacion(e.id, "SUPERVISORES_ACTUALIZADOS", `Supervisor vinculado desde SECOP II: ${usuario.nombre}`, null);
    vinculados++;
  }
  return vinculados;
}

export async function vincularSupervisionesDeUsuario(usuarioId: string): Promise<number> {
  const u = await db.usuario.findUnique({ where: { id: usuarioId }, select: { cedulaONit: true, activo: true } });
  const documento = u?.cedulaONit ? soloDigitos(u.cedulaONit) : "";
  if (!u?.activo || documento.length < 5) return 0;
  return vincularSupervisoresSecop({ supervisorSecopDocumento: documento });
}

export async function autovincularPerfilesPorDocumento(): Promise<number> {
  const pendientes = await db.contratista.findMany({ where: { usuarioId: null } });
  let vinculados = 0;
  for (const p of pendientes) {
    const usuario = await db.usuario.findFirst({ where: { cedulaONit: p.identificacion, activo: true }, select: { id: true } });
    if (usuario && (await vincularPerfilConUsuario(p, usuario.id))) vinculados++;
  }
  return vinculados;
}

export async function solicitarVinculacionContratista(usuarioId: string, documentoIngresado: string) {
  const documento = soloDigitos(documentoIngresado);
  if (documento.length < 5) throw new Error("Escriba su número de documento sin puntos ni espacios.");
  const [yaContratista, pendiente] = await Promise.all([
    db.contratista.findUnique({ where: { usuarioId }, select: { id: true } }),
    db.contratista.findFirst({ where: { identificacion: documento, usuarioId: null }, select: { id: true, nombreORazonSocial: true } }),
  ]);
  if (yaContratista) throw new Error("Su usuario ya está vinculado como contratista.");
  if (!pendiente) {
    throw new Error("No hay un contrato pendiente de vincular con ese documento. Si su contrato ya fue registrado, comuníquese con la Oficina de Contratación.");
  }
  await db.solicitudVinculacionContratista.upsert({
    where: { usuarioId_contratistaId: { usuarioId, contratistaId: pendiente.id } },
    create: { usuarioId, contratistaId: pendiente.id, documento },
    update: { documento, estado: "PENDIENTE", resueltaEn: null, resueltaPorId: null },
  });
  return { contratista: pendiente.nombreORazonSocial };
}

export async function listarSolicitudesVinculacion() {
  const solicitudes = await db.solicitudVinculacionContratista.findMany({ where: { estado: "PENDIENTE" }, orderBy: { createdAt: "asc" } });
  if (solicitudes.length === 0) return [];
  const [usuarios, contratistas] = await Promise.all([
    db.usuario.findMany({ where: { id: { in: solicitudes.map((s) => s.usuarioId) } }, select: { id: true, nombre: true, email: true, directorioActivo: true } }),
    db.contratista.findMany({ where: { id: { in: solicitudes.map((s) => s.contratistaId) } }, select: { id: true, nombreORazonSocial: true, identificacion: true } }),
  ]);
  return solicitudes.map((s) => ({
    id: s.id,
    documento: s.documento,
    creada: s.createdAt,
    usuario: usuarios.find((u) => u.id === s.usuarioId) ?? null,
    contratista: contratistas.find((c) => c.id === s.contratistaId) ?? null,
  }));
}

export async function resolverSolicitudVinculacion(id: string, aprobar: boolean, resueltaPorId: string) {
  const s = await db.solicitudVinculacionContratista.findUnique({ where: { id } });
  if (!s || s.estado !== "PENDIENTE") throw new Error("La solicitud ya no está pendiente.");
  if (aprobar) {
    const pendiente = await db.contratista.findUnique({ where: { id: s.contratistaId } });
    if (!pendiente || pendiente.usuarioId) throw new Error("El contratista ya está vinculado a otro usuario.");
    const ok = await vincularPerfilConUsuario(pendiente, s.usuarioId);
    if (!ok) throw new Error("No se pudo vincular: el usuario ya es contratista, tiene otro documento registrado o no puede ser contratista.");
  }
  await db.solicitudVinculacionContratista.update({
    where: { id },
    data: { estado: aprobar ? "APROBADA" : "RECHAZADA", resueltaEn: new Date(), resueltaPorId },
  });
}

export async function debeOfrecerVinculacion(usuarioId: string): Promise<boolean> {
  const [usuario, pendientes, solicitud] = await Promise.all([
    db.usuario.findUnique({
      where: { id: usuarioId },
      select: { rol: true, cedulaONit: true, modulosAcceso: true, rolesContratacion: true, contratista: { select: { id: true } } },
    }),
    db.contratista.count({ where: { usuarioId: null } }),
    db.solicitudVinculacionContratista.count({ where: { usuarioId, estado: "PENDIENTE" } }),
  ]);
  if (!usuario || usuario.rol === "ADMIN" || usuario.contratista || usuario.cedulaONit?.trim()) return false;
  if (usuario.modulosAcceso.length > 0 || usuario.rolesContratacion.length > 0) return false;
  return pendientes > 0 && solicitud === 0;
}
