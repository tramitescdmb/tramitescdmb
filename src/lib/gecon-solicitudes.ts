// GECON · Solicitudes de contrato de prestación de servicios: crear, cargar documentos, radicar y recibir.
// Las reglas sin base de datos están en gecon-solicitud.ts.
//
// Una solicitud vive sobre un ExpedienteContractual marcado `esSolicitud`, con un número provisional (SOL-…),
// para reutilizar el cargue, las firmas y el visor de documentos de GECON. No sale en listados ni tableros
// hasta que el Servidor designado la acepta: entonces recibe su número y su código de proceso, y se reparte.

import { randomUUID } from "crypto";
import { registrosSinDatos } from "@/lib/gecon-registros-hv-casillas";
import type { EstadoSolicitudContrato, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { anioColombia } from "@/lib/fecha";
import { dependenciaQueAprueba, oficinaDe } from "@/lib/gecon-alcance";
import {
  agregarDocumentoContrato,
  eliminarDocumentoContratoConTraza,
  generarNumeroExpedienteContractual,
  registrarEventoContratacion,
  resolverCodigoProceso,
  validarCuantiaContrato,
} from "@/lib/contratacion";
import { subserieDeModalidad } from "@/lib/trd-clasificacion";
import { asignarFirmantes } from "@/lib/solicitudes-firma";
import { avisarPasoAsignado } from "@/lib/flujos-avisos";
import { iniciarFlujoAutomaticoEnObjeto } from "@/lib/flujos";
import { avisarSolicitudAceptada, avisarSolicitudDevuelta, avisarSolicitudRadicada } from "@/lib/gecon-solicitudes-avisos";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";
import { deleteDocumento, descargarDocumento } from "@/lib/storage";
import { extraerTextoPdf } from "@/lib/texto-pdf";
import { dependenciasDeJefe, dependenciasDeUnidad, veContratosDeSuDependencia, veContratosDeSuUnidad, type PermisosUsuario } from "@/lib/permisos";
import {
  correoOferenteValido,
  documentoOferente,
  esBancoProyectos,
  faltantesDeDatos,
  leerPlazo,
  plazoDelRt,
  profesionSugerida,
  titulosDelDiploma,
  esServidorDesignado,
  esTalentoHumano,
  veTodasLasSolicitudes,
  faltantesParaRadicar,
  numeroProvisionalSolicitud,
  puedeCargarEnRanura,
  puedeCrearSolicitudContrato,
  puedeGestionarSolicitud,
  puedeQuitarDocumentoSolicitud,
  puedeRecibirSolicitud,
  esRanuraDeRevisionServidor,
  faltanParaAceptar,
  motivoDeDevolucion,
  revisionDelServidor,
  ranuraDeDocumento,
  secuenciaFirmasCoordinadorTh,
  secuenciaFirmasJefe,
  ranuraPorClave,
  requisitoCatalogoDe,
  type DocumentoDeRanura,
  type SolicitudParaPermisos,
  EVENTO_AUTORIZACION_OFERENTE,
  esOferenteDe,
  esUnidadGestoraDe,
} from "@/lib/gecon-solicitud";

const MODALIDAD = "CONTRATACION_DIRECTA" as const;
const TIPO_CONTRATO = "PRESTACION_SERVICIOS" as const;
const CAUSAL = "SERVICIOS_PROFESIONALES_APOYO" as const;
const LARGO_MAXIMO_OBJETO = 4000;
const LARGO_MAXIMO_CORTO = 200;

export type DatosSolicitud = {
  objeto: string;
  valor: number | null;
  plazo: string | null;
  aplicaBancoProyectos: boolean;
  oferenteNombre: string | null;
  oferenteDocumento: string | null;
  oferenteCorreo: string | null;
  /** Profesión según el título: la confirma la Unidad Gestora (GECON la propone al leer el PDF de educación formal). */
  oferenteProfesion: string | null;
};

function texto(valor: unknown, largo: number): string | null {
  const t = typeof valor === "string" ? valor.trim() : "";
  return t ? t.slice(0, largo) : null;
}

/** Lee y valida los datos del formulario. */
export function leerDatosSolicitud(body: Record<string, unknown>): DatosSolicitud {
  const objeto = texto(body.objeto, LARGO_MAXIMO_OBJETO);
  if (!objeto) throw new Error("Escriba el objeto del contrato.");
  const crudo = body.valor;
  let valor: number | null = null;
  if (crudo !== null && crudo !== undefined && String(crudo).trim() !== "") {
    valor = Number(String(crudo).replace(/[^\d]/g, ""));
    if (!Number.isFinite(valor) || valor <= 0) throw new Error("El valor debe ser un número positivo, sin puntos ni símbolos.");
  }
  const oferenteDocumento = texto(body.oferenteDocumento, 20);
  if (oferenteDocumento && !/^[0-9A-Za-z.-]{4,20}$/.test(oferenteDocumento)) throw new Error("El documento del oferente no es válido.");
  const oferenteCorreo = texto(body.oferenteCorreo, LARGO_MAXIMO_CORTO)?.toLowerCase() ?? null;
  if (oferenteCorreo && !correoOferenteValido(oferenteCorreo)) throw new Error("El correo del oferente no es válido.");
  const plazo = texto(body.plazo, LARGO_MAXIMO_CORTO);
  if (plazo && !leerPlazo(plazo)) throw new Error(`No se entiende el plazo «${plazo}»: escríbalo como «6 meses», «180 días» o «hasta el 31 de diciembre de 2026».`);
  return {
    objeto,
    valor,
    plazo,
    aplicaBancoProyectos: body.aplicaBancoProyectos === true,
    oferenteNombre: texto(body.oferenteNombre, LARGO_MAXIMO_CORTO),
    oferenteDocumento,
    oferenteCorreo,
    oferenteProfesion: texto(body.oferenteProfesion, 120),
  };
}

const SELECT_SOLICITUD = {
  id: true,
  expedienteId: true,
  estado: true,
  plazo: true,
  aplicaBancoProyectos: true,
  oferenteNombre: true,
  oferenteDocumento: true,
  oferenteCorreo: true,
  oferenteProfesion: true,
  oferenteProfesionLeida: true,
  creadaPorId: true,
  createdAt: true,
  radicadaEn: true,
  devueltaEn: true,
  motivoDevolucion: true,
  vecesDevuelta: true,
  aceptadaEn: true,
  oferenteAccesoHasta: true,
  creadaPor: { select: { nombre: true } },
  expediente: {
    select: {
      id: true,
      numero: true,
      codigoProceso: true,
      objeto: true,
      valor: true,
      dependenciaSolicitanteId: true,
      eliminado: true,
      dependenciaSolicitante: { select: { nombre: true } },
    },
  },
} satisfies Prisma.SolicitudContratoSelect;

export type SolicitudCompleta = Prisma.SolicitudContratoGetPayload<{ select: typeof SELECT_SOLICITUD }>;

export function paraPermisos(s: {
  expedienteId?: string;
  estado: EstadoSolicitudContrato;
  aplicaBancoProyectos: boolean;
  expediente: { dependenciaSolicitanteId: string };
}): SolicitudParaPermisos {
  return { estado: s.estado, aplicaBancoProyectos: s.aplicaBancoProyectos, dependenciaId: s.expediente.dependenciaSolicitanteId, expedienteId: s.expedienteId };
}

function datosAviso(s: SolicitudCompleta) {
  return {
    expedienteId: s.expedienteId,
    numeroSolicitud: s.expediente.numero,
    objeto: s.expediente.objeto,
    dependencia: s.expediente.dependenciaSolicitante?.nombre ?? "",
    creadaPorId: s.creadaPorId,
  };
}

/** La solicitud de un expediente (el id de la solicitud en las rutas es el del expediente). */
export async function obtenerSolicitud(expedienteId: string): Promise<SolicitudCompleta | null> {
  const s = await db.solicitudContrato.findUnique({ where: { expedienteId }, select: SELECT_SOLICITUD });
  return s && !s.expediente.eliminado ? s : null;
}

/** Documentos de la solicitud con su ranura y el estado de sus firmas. */
export async function documentosDeSolicitud(expedienteId: string) {
  const docs = await db.documentoContrato.findMany({
    where: { expedienteId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      nombre: true,
      storagePath: true,
      categoria: true,
      mimeType: true,
      tamanoBytes: true,
      createdAt: true,
      estadoValidacion: true,
      comentarioValidacion: true,
      datosSoporte: true,
      subidoPorId: true,
      subidoPor: { select: { nombre: true } },
      requisito: { select: { codigoFormato: true, nombre: true } },
      firmas: { select: { usuario: { select: { nombre: true } }, fechaHora: true } },
      solicitudesFirma: {
        where: { rol: "FIRMA" },
        orderBy: { orden: "asc" },
        select: { id: true, estado: true, calidad: true, orden: true, usuarioAsignadoId: true, usuarioAsignado: { select: { nombre: true } } },
      },
    },
  });
  return docs.map((d) => ({
    ...d,
    ranura: ranuraDeDocumento(d)?.clave ?? null,
    firmasPendientes: d.solicitudesFirma.filter((f) => f.estado === "PENDIENTE").length,
  }));
}

export type DocumentoSolicitud = Awaited<ReturnType<typeof documentosDeSolicitud>>[number];

/** Registros de educación, idiomas o experiencia sin sus datos: la Unidad Gestora los diligencia antes de radicar (23-dic-2026). */
export function faltantesDeRegistros(docs: readonly DocumentoSolicitud[]): string[] {
  const sin = registrosSinDatos(docs);
  return sin.length === 0 ? [] : [`Complete los datos de ${sin.length === 1 ? "1 registro" : `${sin.length} registros`} de la hoja de vida (educación, idiomas o experiencia).`];
}

export function paraFaltantes(docs: DocumentoSolicitud[]): DocumentoDeRanura[] {
  return docs
    .filter((d): d is DocumentoSolicitud & { ranura: string } => d.ranura !== null)
    .map((d) => ({ ranura: d.ranura, estadoValidacion: d.estadoValidacion, firmas: d.firmas.length, firmasPendientes: d.firmasPendientes }));
}

// ───────────────────────── Personas ─────────────────────────

const jefesDe = (dependenciaId: string) =>
  db.usuario.findMany({
    where: { activo: true, dependenciaId, rolesContratacion: { has: "JEFE_DEPENDENCIA" } },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true, denominacionEmpleo: true },
  });

/** Coordinadores del Grupo de Talento Humano: rol Talento Humano en GECON y denominación Coordinador de Grupo. */
export function coordinadoresTalentoHumano() {
  return db.usuario.findMany({
    where: { activo: true, denominacionEmpleo: "COORDINADOR_GRUPO", rolesContratacion: { has: "TALENTO_HUMANO" } },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true },
  });
}

/**
 * Jefes que pueden firmar el RT: rol Jefe de dependencia en la dependencia que aprueba los contratos de esta. Cuando la que
 * aprueba es otra (ADEI → SAF), también los jefes de la propia oficina, que firman antes como Revisó (`revisores`).
 */
export async function jefesQueFirmanRt(dependenciaId: string) {
  const [arbol, aprobaciones] = await Promise.all([
    db.dependencia.findMany({ select: { id: true, parentId: true, nivel: true } }),
    db.dependenciaAprobacionContrato.findMany({ select: { dependenciaId: true, apruebaId: true } }),
  ]);
  const aprueba = dependenciaQueAprueba(arbol, aprobaciones, dependenciaId);
  const oficina = oficinaDe(arbol, dependenciaId);
  const otraAprueba = aprueba !== oficina;
  const [deps, jefes, revisores] = await Promise.all([
    db.dependencia.findMany({ where: { id: { in: [aprueba, oficina] } }, select: { id: true, nombre: true } }),
    jefesDe(aprueba),
    otraAprueba ? jefesDe(oficina) : Promise.resolve([]),
  ]);
  const nombre = (id: string) => deps.find((d) => d.id === id)?.nombre ?? null;
  return { dependencia: nombre(aprueba), jefes, otraAprueba, oficina: nombre(oficina), revisores };
}

/** Profesionales líderes (abogados) de la Oficina de Contratación, para repartir lo aceptado. */
export async function profesionalesLider() {
  return db.usuario.findMany({
    where: { activo: true, rolesContratacion: { has: "FUNCIONARIO_CONTRATACION" } },
    orderBy: { nombre: "asc" },
    select: { id: true, nombre: true },
  });
}

// ───────────────────────── Acciones ─────────────────────────

export async function crearSolicitudContrato(datos: DatosSolicitud, permisos: PermisosUsuario, usuarioId: string): Promise<string> {
  if (!puedeCrearSolicitudContrato(permisos)) {
    throw new Error(
      permisos.dependenciaId
        ? "Solo la Unidad Gestora crea solicitudes de prestación de servicios."
        : "Su ficha no tiene dependencia: pida que se la asignen en Usuarios (pestaña Firma)."
    );
  }
  await validarCuantiaContrato(MODALIDAD, datos.valor, null);
  const expediente = await db.expedienteContractual.create({
    data: {
      numero: numeroProvisionalSolicitud(anioColombia(), randomUUID()),
      objeto: datos.objeto,
      modalidadSeleccion: MODALIDAD,
      tipoContrato: TIPO_CONTRATO,
      causalContratacionDirecta: CAUSAL,
      valor: datos.valor,
      dependenciaSolicitanteId: permisos.dependenciaId!,
      creadoPorId: usuarioId,
      esSolicitud: true,
      etapas: { create: { etapa: "PRECONTRACTUAL" } },
      solicitud: {
        create: {
          plazo: datos.plazo,
          aplicaBancoProyectos: datos.aplicaBancoProyectos,
          oferenteNombre: datos.oferenteNombre,
          oferenteDocumento: datos.oferenteDocumento,
          oferenteCorreo: datos.oferenteCorreo,
          oferenteProfesion: datos.oferenteProfesion,
          creadaPorId: usuarioId,
        },
      },
    },
    select: { id: true },
  });
  await registrarEventoContratacion(expediente.id, "SOLICITUD_CREADA", "Solicitud de prestación de servicios creada por la Unidad Gestora.", usuarioId);
  return expediente.id;
}

export async function editarDatosSolicitud(expedienteId: string, datos: DatosSolicitud, permisos: PermisosUsuario, usuarioId: string) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!puedeGestionarSolicitud(permisos, paraPermisos(s))) throw new Error("No puede modificar esta solicitud.");
  if (!datos.aplicaBancoProyectos && s.aplicaBancoProyectos) {
    const docs = await documentosDeSolicitud(expedienteId);
    if (docs.some((d) => d.ranura === "banco")) throw new Error("Ya se cargó la certificación del Banco de Proyectos: quítela antes de marcar que no aplica.");
  }
  await validarCuantiaContrato(MODALIDAD, datos.valor, null);
  await db.$transaction([
    db.expedienteContractual.update({ where: { id: expedienteId }, data: { objeto: datos.objeto, valor: datos.valor } }),
    db.solicitudContrato.update({
      where: { expedienteId },
      data: {
        plazo: datos.plazo,
        aplicaBancoProyectos: datos.aplicaBancoProyectos,
        oferenteNombre: datos.oferenteNombre,
        oferenteDocumento: datos.oferenteDocumento,
        oferenteCorreo: datos.oferenteCorreo,
        oferenteProfesion: datos.oferenteProfesion,
      },
    }),
  ]);
  await registrarEventoContratacion(expedienteId, "SOLICITUD_EDITADA", "Se corrigieron los datos de la solicitud.", usuarioId);
}

/** Ranura en la que se va a cargar, si esta persona puede cargar ahí. */
export async function ranuraParaCargar(expedienteId: string, clave: string, permisos: PermisosUsuario, usuarioId?: string) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  const ranura = ranuraPorClave(clave);
  if (!ranura) throw new Error("Documento no reconocido.");
  if (!puedeCargarEnRanura(permisos, paraPermisos(s), ranura)) throw new Error("No puede cargar este documento en esta solicitud.");
  if (usuarioId) await exigirAutorizacionDelOferente(permisos, paraPermisos(s), usuarioId);
  return { solicitud: s, ranura };
}

/**
 * Si carga como oferente invitado (no como Unidad Gestora), antes debe autorizar la consulta de antecedentes y el
 * tratamiento de datos (al primer ingreso, 23-dic-2026).
 */
export async function exigirAutorizacionDelOferente(permisos: PermisosUsuario, sp: SolicitudParaPermisos, usuarioId: string) {
  if (!esOferenteDe(permisos, sp) || permisos.esAdmin || esUnidadGestoraDe(permisos, sp.dependenciaId)) return;
  const ya = await db.eventoContratacion.findFirst({ where: { expedienteId: sp.expedienteId, tipo: EVENTO_AUTORIZACION_OFERENTE, usuarioId }, select: { id: true } });
  if (!ya) throw new Error("Antes de cargar, autorice la consulta de sus antecedentes y el tratamiento de sus datos personales (recargue la página).");
}

async function requisitoDeRanura(clave: string): Promise<string | null> {
  const ranura = ranuraPorClave(clave);
  if (!ranura) return null;
  const r = requisitoCatalogoDe(ranura);
  const req = await db.requisitoDocumentoContratacion.findFirst({
    where: {
      activo: true,
      etapa: "PRECONTRACTUAL",
      AND: [
        { OR: [{ modalidadSeleccion: null }, { modalidadSeleccion: MODALIDAD }] },
        { OR: [{ causalContratacionDirecta: null }, { causalContratacionDirecta: CAUSAL }] },
      ],
      ...(r.codigoFormato ? { codigoFormato: { contains: r.codigoFormato } } : { nombre: r.nombre }),
    },
    orderBy: { orden: "asc" },
    select: { id: true },
  });
  return req?.id ?? null;
}

export async function registrarDocumentoSolicitud(
  datos: {
    expedienteId: string;
    ranura: string;
    nombre: string;
    storagePath: string;
    mimeType: string;
    tamanoBytes: number;
    hashSha256: string | null;
    firmanteId: string | null;
    /** Jefe de la oficina que firma como Revisó, cuando aprueba otra dependencia y la oficina tiene más de un jefe. */
    revisorId?: string | null;
  },
  permisos: PermisosUsuario,
  usuarioId: string,
  peticion: { ip: string | null; userAgent: string | null }
): Promise<string> {
  const { solicitud, ranura } = await ranuraParaCargar(datos.expedienteId, datos.ranura, permisos, usuarioId);

  let firmas: { usuarioId: string; calidad: "PROYECTO" | "REVISO" | "PRINCIPAL"; orden: number }[] = [];
  if (ranura.firma === "JEFE") {
    const doc = ranura.clave === "rt" ? "el RT" : "este documento";
    const { jefes, dependencia, otraAprueba, revisores } = await jefesQueFirmanRt(solicitud.expediente.dependenciaSolicitanteId);
    if (jefes.length === 0) {
      throw new Error(`No hay nadie con el rol Jefe de dependencia en ${dependencia ?? "la dependencia que aprueba"}: pida que lo asignen antes de cargar ${doc}.`);
    }
    if (!datos.firmanteId || !jefes.some((j) => j.id === datos.firmanteId)) throw new Error(`Elija el jefe que firma ${doc}.`);
    let revisorId: string | null = null;
    if (revisores.length === 1) revisorId = revisores[0]!.id;
    else if (revisores.length > 1) {
      if (!datos.revisorId || !revisores.some((j) => j.id === datos.revisorId)) throw new Error(`Elija el jefe de la oficina que revisa ${doc}.`);
      revisorId = datos.revisorId;
    }
    firmas = secuenciaFirmasJefe({ cargaId: usuarioId, firmanteId: datos.firmanteId, revisorId, otraDependenciaAprueba: otraAprueba });
  } else if (ranura.firma === "QUIEN_CARGA") {
    firmas = [{ usuarioId, calidad: "PRINCIPAL", orden: 1 }];
  } else if (ranura.firma === "COORDINADOR_TH") {
    const coordinadores = await coordinadoresTalentoHumano();
    const cargaEsCoordinador = coordinadores.some((c) => c.id === usuarioId);
    if (!cargaEsCoordinador) {
      if (coordinadores.length === 0) {
        throw new Error("No hay un Coordinador de Grupo con el perfil Talento Humano en GECON: pida que lo asignen antes de cargar la certificación.");
      }
      if (!datos.firmanteId || !coordinadores.some((c) => c.id === datos.firmanteId)) throw new Error("Elija el coordinador que firma la certificación.");
    }
    firmas = secuenciaFirmasCoordinadorTh({ cargaId: usuarioId, coordinadorId: datos.firmanteId, cargaEsCoordinador });
  }

  const requisitoId = await requisitoDeRanura(ranura.clave);
  const documento = await agregarDocumentoContrato({
    expedienteId: datos.expedienteId,
    etapa: "PRECONTRACTUAL",
    requisitoId,
    categoria: requisitoId ? null : ranura.nombre,
    nombre: datos.nombre,
    storagePath: datos.storagePath,
    mimeType: datos.mimeType,
    tamanoBytes: datos.tamanoBytes,
    hashSha256: datos.hashSha256,
    subidoPorId: usuarioId,
    requiereFirma: Boolean(ranura.firma),
    ip: peticion.ip,
    userAgent: peticion.userAgent,
  });

  if (firmas.length > 0) {
    try {
      // Una sola firma: como siempre. Varias (Proyectó, Revisó y el jefe que aprueba): en ese orden.
      const enOrden = firmas.length > 1;
      await asignarFirmantes(
        { tipo: "documentoContrato", id: documento.id },
        usuarioId,
        firmas.map((f) => (enOrden ? { usuarioId: f.usuarioId, rol: "FIRMA" as const, calidad: f.calidad, orden: f.orden } : { usuarioId: f.usuarioId, rol: "FIRMA" as const })),
        peticion.ip,
        peticion.userAgent,
        { exigidaPorElTramite: true, ordenDelTramite: enOrden }
      );
    } catch (err) {
      // Sin la firma pedida el documento no sirve para radicar: se quita para que se cargue de nuevo.
      await db.documentoContrato.delete({ where: { id: documento.id } }).catch(() => {});
      await deleteDocumento(datos.storagePath).catch(() => {});
      throw err;
    }
  }
  if (ranura.clave === "rt") await tomarPlazoDelRt(datos.expedienteId, datos.storagePath, datos.mimeType, solicitud.plazo, usuarioId);
  if (ranura.clave === "educacion_formal" && datos.mimeType === "application/pdf") await leerProfesionDelDiploma(datos.expedienteId, usuarioId);
  await organizarTrasRegistro({ tipo: "contrato", id: datos.expedienteId }).catch((e) => console.error("organizarTrasRegistro (solicitud) falló:", e));
  return documento.id;
}

/** El plazo de la solicitud es el del RT («Condiciones del contrato» → «Plazo»): se toma al cargar el RT en PDF. */
async function tomarPlazoDelRt(expedienteId: string, storagePath: string, mimeType: string, plazoActual: string | null, usuarioId: string) {
  if (mimeType !== "application/pdf") return;
  try {
    const plazo = plazoDelRt(await extraerTextoPdf(await descargarDocumento(storagePath)));
    if (!plazo || plazo === plazoActual) return;
    await db.solicitudContrato.update({ where: { expedienteId }, data: { plazo } });
    await registrarEventoContratacion(
      expedienteId,
      "SOLICITUD_EDITADA",
      `Plazo tomado del RT: «${plazo}».${leerPlazo(plazo) ? "" : " No se entiende como plazo: corríjalo en los datos de la solicitud."}`,
      usuarioId
    );
  } catch (e) {
    console.error("No se pudo leer el plazo del RT:", e);
  }
}

/**
 * La profesión del oferente sale del PDF de educación formal (decisión del usuario, 13-dic-2026): GECON la propone y la
 * Unidad Gestora la confirma en los datos de la solicitud. Sin OCR: un diploma escaneado no trae texto y se escribe a mano.
 */
/**
 * Lee los títulos de TODOS los PDF de educación formal de la solicitud (el oferente puede enviar un diploma por
 * archivo: 03A_EDUCACION_FORMAL_1.pdf, _2…) y propone la profesión con todos ellos, para que un diploma de posgrado
 * cargado después no reemplace la profesión leída del pregrado.
 */
async function leerProfesionDelDiploma(expedienteId: string, usuarioId: string) {
  try {
    const docs = await db.documentoContrato.findMany({
      where: { expedienteId, mimeType: "application/pdf" },
      orderBy: { createdAt: "asc" },
      select: { storagePath: true, categoria: true, requisito: { select: { codigoFormato: true, nombre: true } } },
    });
    const titulos: string[] = [];
    for (const d of docs.filter((x) => ranuraDeDocumento(x)?.clave === "educacion_formal")) {
      const texto = await descargarDocumento(d.storagePath)
        .then((b) => extraerTextoPdf(b))
        .catch(() => null);
      for (const t of titulosDelDiploma(texto)) if (!titulos.includes(t)) titulos.push(t);
    }
    const sugerida = profesionSugerida(titulos);
    if (!sugerida) {
      await registrarEventoContratacion(
        expedienteId,
        "SOLICITUD_EDITADA",
        "GECON no encontró el título en el PDF de educación formal (si es escaneado no trae texto): escriba la profesión del oferente en los datos de la solicitud.",
        usuarioId
      );
      return;
    }
    await db.solicitudContrato.update({ where: { expedienteId }, data: { oferenteProfesionLeida: sugerida } });
    await registrarEventoContratacion(
      expedienteId,
      "SOLICITUD_EDITADA",
      `Títulos leídos de los PDF de educación formal: ${titulos.map((t) => `«${t}»`).join(", ")}. Profesión propuesta: «${sugerida}»; la Unidad Gestora la confirma en los datos de la solicitud.`,
      usuarioId
    );
  } catch (e) {
    console.error("No se pudo leer la profesión del diploma:", e);
  }
}

export async function quitarDocumentoSolicitud(
  expedienteId: string,
  documentoId: string,
  permisos: PermisosUsuario,
  usuarioId: string,
  peticion: { ip: string | null; userAgent: string | null }
) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  const doc = await db.documentoContrato.findFirst({
    where: { id: documentoId, expedienteId },
    select: { subidoPorId: true, _count: { select: { firmas: true } } },
  });
  if (!doc) throw new Error("El documento no existe.");
  if (!puedeQuitarDocumentoSolicitud(permisos, usuarioId, paraPermisos(s), { subidoPorId: doc.subidoPorId, firmas: doc._count.firmas })) {
    throw new Error("Solo quien lo cargó lo puede quitar, mientras no tenga firmas y la solicitud no esté radicada.");
  }
  const { storagePath } = await eliminarDocumentoContratoConTraza(documentoId, usuarioId, peticion);
  await deleteDocumento(storagePath).catch(() => {});
}

export async function radicarSolicitud(expedienteId: string, permisos: PermisosUsuario, usuarioId: string) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!puedeGestionarSolicitud(permisos, paraPermisos(s))) throw new Error("Solo la Unidad Gestora radica, mientras la solicitud está en preparación o devuelta.");
  const docs = await documentosDeSolicitud(expedienteId);
  const faltan = [...faltantesDeDatos(s), ...faltantesParaRadicar(s, paraFaltantes(docs)), ...faltantesDeRegistros(docs)];
  if (faltan.length > 0) throw new Error(`Todavía no se puede radicar. ${faltan.join(" ")}`);
  const { count } = await db.solicitudContrato.updateMany({
    where: { expedienteId, estado: { in: ["BORRADOR", "DEVUELTA"] } },
    data: { estado: "RADICADA", radicadaEn: new Date() },
  });
  if (count === 0) throw new Error("La solicitud cambió de estado mientras tanto. Recargue la página.");
  await registrarEventoContratacion(
    expedienteId,
    "SOLICITUD_RADICADA",
    s.vecesDevuelta > 0 ? "Radicada de nuevo en la Oficina de Contratación, tras la devolución." : "Radicada en la Oficina de Contratación.",
    usuarioId
  );
  avisarSolicitudRadicada({ ...datosAviso(s), vecesDevuelta: s.vecesDevuelta }, usuarioId);
}

export async function devolverSolicitud(expedienteId: string, motivo: string, permisos: PermisosUsuario, usuarioId: string) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!puedeRecibirSolicitud(permisos, paraPermisos(s))) throw new Error("Solo el Servidor designado de la Oficina de Contratación devuelve solicitudes radicadas.");
  // Paso 8: la devolución lleva las observaciones de lo que marcó «No cumple», más el comentario general.
  const razon = motivoDeDevolucion(revisionDelServidor(await documentosDeSolicitud(expedienteId)), motivo);
  if (!razon) throw new Error("Marque «No cumple» en el documento que debe corregirse, con su observación, o escriba el motivo de la devolución.");
  const { count } = await db.solicitudContrato.updateMany({
    where: { expedienteId, estado: "RADICADA" },
    data: { estado: "DEVUELTA", devueltaEn: new Date(), motivoDevolucion: razon, vecesDevuelta: { increment: 1 } },
  });
  if (count === 0) throw new Error("La solicitud cambió de estado mientras tanto. Recargue la página.");
  await registrarEventoContratacion(expedienteId, "SOLICITUD_DEVUELTA", `Devuelta a la Unidad Gestora: ${razon}`, usuarioId);
  avisarSolicitudDevuelta({ ...datosAviso(s), vecesDevuelta: s.vecesDevuelta + 1, motivo: razon }, usuarioId);
}

/**
 * Paso 8 (A-BS-PR29, act. 5): el Servidor designado marca «Cumple» o «No cumple» (con su observación) en la última
 * versión del RT, del A-BS-FO86, de la certificación de Talento Humano o de la hoja de vida SIGEP II. Queda en la
 * validación del documento, que sigue al expediente cuando se acepta.
 */
export async function revisarDocumentoSolicitud(
  expedienteId: string,
  documentoId: string,
  cumple: boolean,
  observacion: string,
  permisos: PermisosUsuario,
  usuarioId: string
) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!puedeRecibirSolicitud(permisos, paraPermisos(s))) throw new Error("Solo el Servidor designado verifica los documentos de una solicitud radicada.");
  const docs = await documentosDeSolicitud(expedienteId);
  const item = revisionDelServidor(docs).find((r) => r.documentoId === documentoId);
  const doc = docs.find((d) => d.id === documentoId);
  if (!item || !doc || !esRanuraDeRevisionServidor(doc.ranura)) {
    throw new Error("Aquí se verifica la última versión del RT, de la solicitud de personal idóneo, de la certificación de Talento Humano y de la hoja de vida SIGEP II.");
  }
  const obs = observacion.trim().slice(0, 1000);
  if (!cumple && obs.length < 5) throw new Error("Escriba qué debe corregir la Unidad Gestora.");
  await db.documentoContrato.update({
    where: { id: documentoId },
    data: { estadoValidacion: cumple ? "APROBADO" : "RECHAZADO", validadoPorId: usuarioId, validadoEn: new Date(), comentarioValidacion: obs || null },
  });
  await registrarEventoContratacion(
    expedienteId,
    "SOLICITUD_DOCUMENTO_REVISADO",
    `Paso 8 · ${item.nombre}: ${cumple ? "cumple" : "no cumple"}${obs ? ` (${obs})` : ""}.`,
    usuarioId
  );
}

/**
 * El oferente de la solicitud queda como contratista del expediente. Si no está registrado se crea con lo mínimo
 * (documento y nombre); el proceso nocturno lo vincula con su cuenta cuando el documento coincide. No cambia un
 * contratista que ya tenga el expediente.
 */
async function vincularOferente(
  tx: Prisma.TransactionClient,
  expedienteId: string,
  nombre: string | null,
  documento: string | null,
  correo: string | null = null,
  profesion: string | null = null
): Promise<string | null> {
  const doc = documentoOferente(documento);
  const nombreLimpio = nombre?.trim() ?? "";
  if (!doc || !nombreLimpio) return null;
  const actual = await tx.expedienteContractual.findUnique({ where: { id: expedienteId }, select: { contratistaId: true } });
  if (actual?.contratistaId) return null;
  const existente = await tx.contratista.findFirst({
    where: { identificacion: { in: [...new Set([doc, (documento ?? "").trim()])] } },
    select: { id: true, nombreORazonSocial: true, identificacion: true },
  });
  const profesionLimpia = profesion?.trim() || null;
  const contratista =
    existente ??
    (await tx.contratista.create({
      data: {
        identificacion: doc,
        nombreORazonSocial: nombreLimpio,
        tipoPersona: /^\d{9}-\d$/.test(doc) ? "JURIDICA" : "NATURAL",
        contactoEmail: correo,
        profesion: profesionLimpia,
      },
      select: { id: true, nombreORazonSocial: true, identificacion: true },
    }));
  // La profesión confirmada en la solicitud queda en el contratista (la más reciente reemplaza a la anterior).
  if (existente && profesionLimpia) await tx.contratista.update({ where: { id: existente.id }, data: { profesion: profesionLimpia } });
  await tx.expedienteContractual.update({ where: { id: expedienteId }, data: { contratistaId: contratista.id } });
  return `${contratista.nombreORazonSocial} (${contratista.identificacion})${existente ? "" : ", registrado con los datos de la solicitud"}`;
}

/**
 * Acepta lo radicado: el expediente recibe su número y su código de proceso, entra a los listados y queda repartido
 * al profesional líder; el oferente queda como contratista. Desde aquí sigue el trámite normal de GECON.
 */
export async function aceptarSolicitud(expedienteId: string, profesionalLiderId: string, permisos: PermisosUsuario, usuarioId: string) {
  const s = await obtenerSolicitud(expedienteId);
  if (!s) throw new Error("La solicitud no existe.");
  if (!puedeRecibirSolicitud(permisos, paraPermisos(s))) throw new Error("Solo el Servidor designado de la Oficina de Contratación acepta solicitudes radicadas.");
  // Paso 8: antes de repartir, el RT, el A-BS-FO86, la certificación de Talento Humano y la hoja de vida SIGEP deben cumplir.
  const faltanRevision = faltanParaAceptar(revisionDelServidor(await documentosDeSolicitud(expedienteId)));
  if (faltanRevision.length > 0) throw new Error(`Antes de aceptar, verifique y marque «Cumple» en: ${faltanRevision.join("; ")}.`);
  const lider = await db.usuario.findFirst({
    where: { id: profesionalLiderId, activo: true, rolesContratacion: { has: "FUNCIONARIO_CONTRATACION" } },
    select: { id: true, nombre: true },
  });
  if (!lider) throw new Error("Elija el profesional líder (abogado) al que se reparte.");

  const anio = anioColombia();
  const [numero, codigoProceso, automatica] = await Promise.all([
    generarNumeroExpedienteContractual(anio),
    resolverCodigoProceso({ modalidad: MODALIDAD, causal: CAUSAL, anio }),
    subserieDeModalidad(MODALIDAD),
  ]);
  await db.$transaction(async (tx) => {
    const { count } = await tx.solicitudContrato.updateMany({ where: { expedienteId, estado: "RADICADA" }, data: { estado: "ACEPTADA", aceptadaEn: new Date() } });
    if (count === 0) throw new Error("La solicitud cambió de estado mientras tanto. Recargue la página.");
    await tx.expedienteContractual.update({
      where: { id: expedienteId },
      data: {
        numero,
        codigoProceso,
        esSolicitud: false,
        subserieId: automatica?.subserieId ?? undefined,
        asignados: {
          connectOrCreate: {
            where: { expedienteId_usuarioId: { expedienteId, usuarioId: lider.id } },
            create: { usuarioId: lider.id, asignadoPorId: usuarioId },
          },
        },
      },
    });
    const contratista = await vincularOferente(tx, expedienteId, s.oferenteNombre, s.oferenteDocumento, s.oferenteCorreo, s.oferenteProfesion);
    await tx.eventoContratacion.create({
      data: {
        expedienteId,
        tipo: "SOLICITUD_ACEPTADA",
        detalle: `Aceptada por la Oficina de Contratación: expediente ${numero}, proceso ${codigoProceso}. Repartida a ${lider.nombre} (profesional líder).${contratista ? ` Contratista: ${contratista}.` : ""}`,
        usuarioId,
      },
    });
  });
  await organizarTrasRegistro({ tipo: "contrato", id: expedienteId }).catch((e) => console.error("organizarTrasRegistro (aceptar solicitud) falló:", e));
  await iniciarFlujoAutomaticoEnObjeto("CONTRATO", expedienteId, usuarioId).catch((e) => console.error("iniciarFlujoAutomaticoEnObjeto falló:", e));
  avisarPasoAsignado(expedienteId, usuarioId);
  avisarSolicitudAceptada({ ...datosAviso(s), numero, codigoProceso, profesionalId: lider.id, profesional: lider.nombre }, usuarioId);
  return { numero, codigoProceso };
}

// ───────────────────────── Bandejas ─────────────────────────

const SELECT_FILA = {
  expedienteId: true,
  estado: true,
  aplicaBancoProyectos: true,
  oferenteNombre: true,
  createdAt: true,
  radicadaEn: true,
  devueltaEn: true,
  creadaPor: { select: { nombre: true } },
  expediente: {
    select: {
      numero: true,
      codigoProceso: true,
      objeto: true,
      dependenciaSolicitante: { select: { nombre: true } },
      documentos: { select: { categoria: true, requisito: { select: { codigoFormato: true, nombre: true } } } },
    },
  },
} satisfies Prisma.SolicitudContratoSelect;

export type FilaSolicitud = Prisma.SolicitudContratoGetPayload<{ select: typeof SELECT_FILA }>;

const TOPE_FILAS = 200;
const EN_PREPARACION: EstadoSolicitudContrato[] = ["BORRADOR", "DEVUELTA"];

function tieneRanura(f: FilaSolicitud, clave: string): boolean {
  return f.expediente.documentos.some((d) => ranuraDeDocumento(d)?.clave === clave);
}

async function filas(where: Prisma.SolicitudContratoWhereInput): Promise<FilaSolicitud[]> {
  return db.solicitudContrato.findMany({
    where: { AND: [where, { expediente: { eliminado: false } }] },
    orderBy: { createdAt: "desc" },
    take: TOPE_FILAS,
    select: SELECT_FILA,
  });
}

export type Bandejas = {
  unidad: FilaSolicitud[] | null;
  jefe: FilaSolicitud[] | null;
  talentoHumano: FilaSolicitud[] | null;
  banco: FilaSolicitud[] | null;
  radicadas: FilaSolicitud[] | null;
  /** Servidor designado: las que devolvió, mientras la Unidad Gestora las corrige (solo consulta). */
  devueltas: FilaSolicitud[] | null;
  /** Jefe o Administrador de contratación: todas las que siguen en trámite, para consultarlas o eliminarlas. */
  todas: FilaSolicitud[] | null;
};

/** Lo que cada rol tiene en «Prestación de servicios». null = la persona no tiene ese rol. */
export async function bandejasSolicitudes(permisos: PermisosUsuario): Promise<Bandejas> {
  const unidad = permisos.esAdmin ? null : veContratosDeSuUnidad(permisos) ? [...dependenciasDeUnidad(permisos)] : null;
  const jefe = permisos.esAdmin ? null : veContratosDeSuDependencia(permisos) ? [...dependenciasDeJefe(permisos)] : null;
  const servidor = esServidorDesignado(permisos);
  // El administrador ya las ve todas en «unidad».
  const todas = !permisos.esAdmin && veTodasLasSolicitudes(permisos);
  const [deUnidad, deJefe, paraTh, paraBanco, radicadas, devueltas, enTramite] = await Promise.all([
    permisos.esAdmin
      ? filas({ estado: { not: "ACEPTADA" } })
      : unidad
        ? filas({ expediente: { dependenciaSolicitanteId: { in: unidad } } })
        : null,
    jefe ? filas({ estado: { not: "ACEPTADA" }, expediente: { dependenciaSolicitanteId: { in: jefe } } }) : null,
    esTalentoHumano(permisos) ? filas({ estado: { in: EN_PREPARACION } }) : null,
    esBancoProyectos(permisos) ? filas({ estado: { in: EN_PREPARACION }, aplicaBancoProyectos: true }) : null,
    servidor ? filas({ estado: "RADICADA" }) : null,
    servidor ? filas({ estado: "DEVUELTA" }) : null,
    todas ? filas({ estado: { not: "ACEPTADA" } }) : null,
  ]);
  return {
    unidad: deUnidad,
    jefe: deJefe,
    talentoHumano: paraTh?.filter((f) => !tieneRanura(f, "cert_personal")) ?? null,
    banco: paraBanco?.filter((f) => !tieneRanura(f, "banco")) ?? null,
    radicadas,
    devueltas,
    todas: enTramite,
  };
}

/** Cuántas cosas esperan a esta persona: para la insignia del menú. */
export async function contarPendientesSolicitudes(permisos: PermisosUsuario): Promise<number> {
  const th = esTalentoHumano(permisos);
  const banco = esBancoProyectos(permisos);
  const servidor = esServidorDesignado(permisos);
  const unidad = !permisos.esAdmin && veContratosDeSuUnidad(permisos) ? [...dependenciasDeUnidad(permisos)] : null;
  if (!th && !banco && !servidor && !unidad) return 0;
  const [paraTh, paraBanco, radicadas, devueltas] = await Promise.all([
    th ? filas({ estado: { in: EN_PREPARACION } }).then((l) => l.filter((f) => !tieneRanura(f, "cert_personal")).length) : 0,
    banco ? filas({ estado: { in: EN_PREPARACION }, aplicaBancoProyectos: true }).then((l) => l.filter((f) => !tieneRanura(f, "banco")).length) : 0,
    servidor ? db.solicitudContrato.count({ where: { estado: "RADICADA", expediente: { eliminado: false } } }) : 0,
    // Unidad Gestora: las que está preparando (borrador) y las devueltas; las dos esperan a que complete y radique.
    unidad ? db.solicitudContrato.count({ where: { estado: { in: EN_PREPARACION }, expediente: { eliminado: false, dependenciaSolicitanteId: { in: unidad } } } }) : 0,
  ]);
  return paraTh + paraBanco + radicadas + devueltas;
}

/**
 * Solicitudes en trámite (sin aceptar) que la persona puede consultar en «Prestación de servicios»: para el Panel de GECON.
 * Mismo alcance que las bandejas: Unidad Gestora y Jefe de dependencia, las de sus dependencias; Servidor designado, las
 * radicadas y devueltas; Talento Humano y Banco de Proyectos, las que están en preparación; el administrador, todas.
 */
export async function contarSolicitudesEnTramite(permisos: PermisosUsuario): Promise<number> {
  const enTramite: Prisma.SolicitudContratoWhereInput = { estado: { not: "ACEPTADA" }, expediente: { eliminado: false } };
  if (veTodasLasSolicitudes(permisos)) return db.solicitudContrato.count({ where: enTramite });
  const caminos: Prisma.SolicitudContratoWhereInput[] = [];
  const deps = new Set<string>([
    ...(veContratosDeSuUnidad(permisos) ? dependenciasDeUnidad(permisos) : []),
    ...(veContratosDeSuDependencia(permisos) ? dependenciasDeJefe(permisos) : []),
  ]);
  if (deps.size > 0) caminos.push({ expediente: { dependenciaSolicitanteId: { in: [...deps] } } });
  if (esServidorDesignado(permisos)) caminos.push({ estado: { in: ["RADICADA", "DEVUELTA"] } });
  if (esTalentoHumano(permisos)) caminos.push({ estado: { in: EN_PREPARACION } });
  if (esBancoProyectos(permisos)) caminos.push({ estado: { in: EN_PREPARACION }, aplicaBancoProyectos: true });
  if (caminos.length === 0) return 0;
  return db.solicitudContrato.count({ where: { AND: [enTramite, { OR: caminos }] } });
}
