// GECON · Propuesta del oferente (especificación de GECON, pasos 14 a 16; E5 del plan).
//
// Publicada la invitación (paso 13), el oferente entra a GECON con la cuenta de dominio que le entrega TI y, en su
// portal (/contratacion/propuesta/<expediente>):
//   - ve la invitación, su propuesta y sus documentos, nunca los internos;
//   - carga su propuesta (A-BS-FO80, n.º 12) y la firma (paso 14);
//   - acepta, uno por uno, los documentos que la Unidad Gestora cargó a su nombre, con observación opcional (paso 15);
//   - envía: el SIC genera la constancia con fecha, hora y lista, y completa el paso del flujo.
// Después el Servidor designado asigna el abogado que verifica (15.1) y este valida la propuesta o la devuelve al
// oferente (16). Devuelta, el oferente ve las observaciones y carga una nueva versión; su aceptación se conserva.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { EtapaContratacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { agregarDocumentoContrato, registrarEventoContratacion } from "@/lib/contratacion";
import { asignarFirmantes } from "@/lib/solicitudes-firma";
import { avanzarInstancia } from "@/lib/flujos";
import { numeroFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { esPasoDeInvitacion } from "@/lib/gecon-cuenta-dominio";
import { uploadDocumentoNuevo } from "@/lib/storage";
import { formatearFechaHoraLarga } from "@/lib/fecha";
import { createHash } from "crypto";

const CAUSAL_CPS = "SERVICIOS_PROFESIONALES_APOYO";

/** N.º del A-BS-FO80 de la invitación (anexo complementario a la invitación; A-BS-FO109 o FO108). */
export const FO80_INVITACION = 11;
/** N.º del A-BS-FO80 de la propuesta del oferente (carta de presentación). */
export const FO80_PROPUESTA = 12;
/** Documentos del oferente que la Unidad Gestora carga a su nombre y que él acepta (paso 15). */
export const FO80_DEL_OFERENTE: readonly number[] = [13, 14, 15, 16, 21, 24, 25, 26, 27, 28, 31];

export const CATEGORIA_CONSTANCIA = "Constancia de aceptación del oferente (paso 15)";
export const ETIQUETA_ENVIO = "Propuesta enviada";
export const EVENTO_PROPUESTA_ENVIADA = "PROPUESTA_ENVIADA";

export type GrupoOferente = "INVITACION" | "PROPUESTA" | "SUYO";

/** Qué es un documento para el oferente: la invitación, su propuesta o uno de sus documentos. Null = no lo ve. */
export function grupoParaOferente(requisito: RequisitoOrdenableFo80 | null): GrupoOferente | null {
  if (!requisito) return null;
  const n = numeroFo80(requisito);
  if (n === FO80_INVITACION) return "INVITACION";
  if (n === FO80_PROPUESTA) return "PROPUESTA";
  return n !== null && FO80_DEL_OFERENTE.includes(n) ? "SUYO" : null;
}

function normalizar(t: string | null | undefined): string {
  return (t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/**
 * El requisito solo se muestra si dice algo distinto del nombre del documento: al cargarlo desde el checklist, el
 * documento toma el nombre del requisito y se veía repetido («RUT · RUT»).
 */
export function requisitoDistinto(d: { nombre: string; requisito: string }): string | null {
  return d.requisito && normalizar(d.requisito) !== normalizar(d.nombre) ? d.requisito : null;
}

/** «Requisito: nombre», o solo el nombre si son iguales. Para la constancia. */
export function etiquetaDocumento(d: { nombre: string; requisito: string }): string {
  const r = requisitoDistinto(d);
  return r ? `${r}: ${d.nombre}` : d.nombre;
}

/** El paso del flujo que espera la propuesta es el que tiene la opción «Propuesta enviada». */
export function esPasoDePropuesta(transiciones: readonly { etiqueta: string }[]): boolean {
  return transiciones.some((t) => normalizar(t.etiqueta) === normalizar(ETIQUETA_ENVIO));
}

export function esEtiquetaDeEnvio(etiqueta: string | null | undefined): boolean {
  return normalizar(etiqueta) === normalizar(ETIQUETA_ENVIO);
}

export const MENSAJE_ENVIO_SOLO_OFERENTE =
  "La propuesta la envía el oferente desde GECON (Mi propuesta), después de firmarla y aceptar sus documentos; así queda la constancia del paso 15.";

/** La transición que se quiere dar es «Propuesta enviada»: el personal de GECON no la da a mano. */
export async function esTransicionDeEnvio(transicionId: string): Promise<boolean> {
  if (!transicionId) return false;
  const t = await db.transicionPaso.findUnique({ where: { id: transicionId }, select: { etiqueta: true } });
  return esEtiquetaDeEnvio(t?.etiqueta);
}

export function esDevolucionAlOferente(resultado: string | null): boolean {
  return /devolver al oferente/.test(normalizar(resultado));
}

export function esPropuestaValidada(resultado: string | null): boolean {
  return /propuesta valida/.test(normalizar(resultado));
}

/** Lo que falta para enviar (pasos 14 y 15). */
export function faltantesParaEnviar(e: {
  propuesta: { firmada: boolean; createdAt?: Date } | null;
  documentos: readonly { aceptadoEn: Date | null; nombre: string }[];
  devolucion?: { fecha: Date } | null;
}): string[] {
  const faltan: string[] = [];
  // Decisión del usuario (6-dic): después de una devolución siempre se carga y firma una versión nueva.
  const devueltaSinNueva = Boolean(e.propuesta && e.devolucion && e.propuesta.createdAt && e.propuesta.createdAt <= e.devolucion.fecha);
  if (!e.propuesta) faltan.push("Cargue su propuesta (carta de presentación).");
  else if (devueltaSinNueva) faltan.push("Cargue y firme una versión nueva de su propuesta: la anterior se la devolvieron.");
  else if (!e.propuesta.firmada) faltan.push("Firme su propuesta.");
  const sinAceptar = e.documentos.filter((d) => !d.aceptadoEn);
  if (sinAceptar.length > 0) faltan.push(sinAceptar.length === 1 ? "Acepte el documento cargado a su nombre." : `Acepte los ${sinAceptar.length} documentos cargados a su nombre.`);
  return faltan;
}

// ───────────────────────── Estado del portal ─────────────────────────

const SELECT_REQUISITO = { nombre: true, codigoFormato: true, orden: true, etapa: true, causalContratacionDirecta: true } as const;

type FilaPaso = { resultado: string | null; comentario: string | null; completadoEn: Date; paso: { nombre: string } };

export type DocumentoOferente = { id: string; nombre: string; requisito: string; mimeType: string; createdAt: Date; subidoPor: string };

export type EstadoPropuesta = {
  expediente: { id: string; numero: string; codigoProceso: string | null; objeto: string; dependencia: string | null; profesional: string | null };
  oferente: { nombre: string; documento: string };
  invitacion: DocumentoOferente[];
  propuesta: (DocumentoOferente & { firmada: boolean; firmadaEn: Date | null; solicitudFirmaId: string | null }) | null;
  documentos: (DocumentoOferente & { aceptadoEn: Date | null; observacion: string | null })[];
  constancias: DocumentoOferente[];
  /** PROPUESTA: le toca al oferente; EN_REVISION: la tiene Contratación; VALIDADA: la validó el abogado. */
  momento: "PROPUESTA" | "EN_REVISION" | "VALIDADA" | "SIN_FLUJO";
  devolucion: { comentario: string; fecha: Date } | null;
  enviadaEn: Date | null;
  puedeEditar: boolean;
  faltan: string[];
};

/**
 * Estado del portal para este usuario, o null si no es el oferente del expediente, no es CD-CPS o aún no se publicó la
 * invitación.
 */
export async function estadoPropuesta(expedienteId: string, usuarioId: string): Promise<EstadoPropuesta | null> {
  const exp = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      id: true,
      numero: true,
      codigoProceso: true,
      objeto: true,
      eliminado: true,
      esSolicitud: true,
      causalContratacionDirecta: true,
      dependenciaSolicitante: { select: { nombre: true } },
      contratista: { select: { nombreORazonSocial: true, identificacion: true, usuarioId: true } },
      asignados: { orderBy: { asignadoEn: "asc" }, select: { usuario: { select: { nombre: true } } } },
      documentos: {
        where: { etapa: "PRECONTRACTUAL", estadoValidacion: { not: "RECHAZADO" } },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          nombre: true,
          mimeType: true,
          createdAt: true,
          categoria: true,
          subidoPor: { select: { nombre: true } },
          requisito: { select: SELECT_REQUISITO },
          firmas: { select: { usuarioId: true, fechaHora: true } },
          solicitudesFirma: { where: { estado: "PENDIENTE", usuarioAsignadoId: usuarioId }, select: { id: true } },
          aceptacionOferente: { select: { createdAt: true, observacion: true } },
        },
      },
      instanciasFlujo: {
        select: {
          estado: true,
          pasoActual: { select: { nombre: true, transiciones: { select: { etiqueta: true } } } },
          ejecuciones: { orderBy: { completadoEn: "desc" }, select: { resultado: true, comentario: true, completadoEn: true, paso: { select: { nombre: true } } } },
        },
      },
    },
  });
  if (!exp || exp.eliminado || exp.esSolicitud || exp.causalContratacionDirecta !== CAUSAL_CPS) return null;
  if (!exp.contratista?.usuarioId || exp.contratista.usuarioId !== usuarioId) return null;
  const ejecuciones: FilaPaso[] = exp.instanciasFlujo.flatMap((i) => i.ejecuciones).sort((a, b) => b.completadoEn.getTime() - a.completadoEn.getTime());
  if (!ejecuciones.some((e) => esPasoDeInvitacion(e.paso.nombre, e.resultado))) return null;

  const base = (d: (typeof exp.documentos)[number]): DocumentoOferente => ({
    id: d.id,
    nombre: d.nombre,
    requisito: d.requisito?.nombre ?? d.categoria ?? "",
    mimeType: d.mimeType,
    createdAt: d.createdAt,
    subidoPor: d.subidoPor?.nombre ?? "",
  });
  const grupo = (d: (typeof exp.documentos)[number]) => grupoParaOferente(d.requisito ? { ...d.requisito, causalContratacionDirecta: d.requisito.causalContratacionDirecta } : null);
  const propuestaDoc = exp.documentos.filter((d) => grupo(d) === "PROPUESTA").at(-1) ?? null;
  const firmaOferente = propuestaDoc?.firmas.find((f) => f.usuarioId === usuarioId) ?? null;

  const enCurso = exp.instanciasFlujo.find((i) => i.estado === "EN_CURSO" && i.pasoActual && esPasoDePropuesta(i.pasoActual.transiciones));
  const enviada = ejecuciones.find((e) => normalizar(e.resultado) === normalizar(ETIQUETA_ENVIO)) ?? null;
  const validada = ejecuciones.some((e) => esPropuestaValidada(e.resultado));
  const momento: EstadoPropuesta["momento"] = enCurso ? "PROPUESTA" : validada ? "VALIDADA" : enviada ? "EN_REVISION" : "SIN_FLUJO";
  const ultimaDevolucion = ejecuciones.find((e) => esDevolucionAlOferente(e.resultado));
  const devolucion =
    momento === "PROPUESTA" && ultimaDevolucion && (!enviada || ultimaDevolucion.completadoEn > enviada.completadoEn)
      ? { comentario: ultimaDevolucion.comentario ?? "", fecha: ultimaDevolucion.completadoEn }
      : null;

  const estado: EstadoPropuesta = {
    expediente: {
      id: exp.id,
      numero: exp.numero,
      codigoProceso: exp.codigoProceso,
      objeto: exp.objeto ?? "",
      dependencia: exp.dependenciaSolicitante?.nombre ?? null,
      profesional: exp.asignados.map((a) => a.usuario.nombre).join(", ") || null,
    },
    oferente: { nombre: exp.contratista.nombreORazonSocial, documento: exp.contratista.identificacion },
    invitacion: exp.documentos.filter((d) => grupo(d) === "INVITACION").map(base),
    propuesta: propuestaDoc
      ? { ...base(propuestaDoc), firmada: Boolean(firmaOferente), firmadaEn: firmaOferente?.fechaHora ?? null, solicitudFirmaId: propuestaDoc.solicitudesFirma[0]?.id ?? null }
      : null,
    documentos: exp.documentos
      .filter((d) => grupo(d) === "SUYO")
      .map((d) => ({ ...base(d), aceptadoEn: d.aceptacionOferente?.createdAt ?? null, observacion: d.aceptacionOferente?.observacion ?? null })),
    constancias: exp.documentos.filter((d) => !d.requisito && d.categoria === CATEGORIA_CONSTANCIA).map(base),
    momento,
    devolucion,
    enviadaEn: enviada?.completadoEn ?? null,
    puedeEditar: momento === "PROPUESTA",
    faltan: [],
  };
  estado.faltan = faltantesParaEnviar(estado);
  return estado;
}

/** El oferente ve en su portal y descarga la invitación, su propuesta, sus documentos y sus constancias. */
export async function puedeVerDocumentoComoOferente(usuarioId: string, documentoId: string): Promise<boolean> {
  const doc = await db.documentoContrato.findUnique({
    where: { id: documentoId },
    select: { expedienteId: true, categoria: true, requisito: { select: SELECT_REQUISITO } },
  });
  if (!doc) return false;
  const visible = grupoParaOferente(doc.requisito) !== null || (!doc.requisito && doc.categoria === CATEGORIA_CONSTANCIA);
  if (!visible) return false;
  return (await estadoPropuesta(doc.expedienteId, usuarioId)) !== null;
}

/** Expedientes CD-CPS en que este usuario es el oferente invitado y le toca presentar o corregir su propuesta. */
export async function invitacionesPendientes(usuarioId: string): Promise<{ id: string; codigoProceso: string | null; objeto: string }[]> {
  const candidatos = await db.expedienteContractual.findMany({
    where: {
      eliminado: false,
      causalContratacionDirecta: CAUSAL_CPS,
      etapaActual: "PRECONTRACTUAL",
      contratista: { usuarioId },
      instanciasFlujo: { some: { estado: "EN_CURSO" } },
    },
    select: { id: true },
    take: 20,
  });
  const res: { id: string; codigoProceso: string | null; objeto: string }[] = [];
  for (const c of candidatos) {
    const e = await estadoPropuesta(c.id, usuarioId);
    if (e?.momento === "PROPUESTA") res.push({ id: e.expediente.id, codigoProceso: e.expediente.codigoProceso, objeto: e.expediente.objeto });
  }
  return res;
}

// ───────────────────────── Acciones del oferente ─────────────────────────

async function estadoEditable(expedienteId: string, usuarioId: string): Promise<EstadoPropuesta> {
  const e = await estadoPropuesta(expedienteId, usuarioId);
  if (!e) throw new Error("No tiene una invitación a presentar propuesta en este proceso.");
  if (!e.puedeEditar) throw new Error(e.momento === "SIN_FLUJO" ? "La Oficina de Contratación todavía no habilita la presentación de la propuesta." : "Su propuesta ya se envió: la está revisando la Oficina de Contratación.");
  return e;
}

/** Comprueba que el oferente puede cargar su propuesta ahora (antes de pedir la subida del archivo). */
export async function verificarPuedeCargarPropuesta(expedienteId: string, usuarioId: string): Promise<void> {
  await estadoEditable(expedienteId, usuarioId);
}

async function requisitoPropuestaId(): Promise<string> {
  const candidatos = await db.requisitoDocumentoContratacion.findMany({
    where: { activo: true, etapa: "PRECONTRACTUAL", causalContratacionDirecta: CAUSAL_CPS },
    select: { id: true, ...SELECT_REQUISITO },
  });
  const r = candidatos.find((c) => grupoParaOferente(c) === "PROPUESTA");
  if (!r) throw new Error("El catálogo no tiene la propuesta del oferente (A-BS-FO80, n.º 12): pida que lo revisen en GECON → Catálogo.");
  return r.id;
}

/** Paso 14: registra la propuesta (o una nueva versión) y le pide al oferente que la firme. */
export async function registrarPropuesta(
  datos: { expedienteId: string; nombre: string; storagePath: string; mimeType: string; tamanoBytes: number; hashSha256: string | null },
  usuarioId: string,
  peticion: { ip: string | null; userAgent: string | null }
): Promise<{ documentoId: string; solicitudFirmaId: string | null }> {
  if (datos.mimeType !== "application/pdf") throw new Error("La propuesta debe ser un PDF, para poder firmarla en el SIC.");
  const e = await estadoEditable(datos.expedienteId, usuarioId);
  const documento = await agregarDocumentoContrato({
    expedienteId: datos.expedienteId,
    etapa: "PRECONTRACTUAL" as EtapaContratacion,
    requisitoId: await requisitoPropuestaId(),
    nombre: datos.nombre,
    storagePath: datos.storagePath,
    mimeType: datos.mimeType,
    tamanoBytes: datos.tamanoBytes,
    hashSha256: datos.hashSha256,
    subidoPorId: usuarioId,
    requiereFirma: true,
    ip: peticion.ip,
    userAgent: peticion.userAgent,
  });
  await asignarFirmantes({ tipo: "documentoContrato", id: documento.id }, usuarioId, [{ usuarioId, rol: "FIRMA" }], peticion.ip, peticion.userAgent, {
    exigidaPorElTramite: true,
  });
  await registrarEventoContratacion(
    datos.expedienteId,
    "PROPUESTA_CARGADA",
    `${e.oferente.nombre} cargó ${e.propuesta ? "una nueva versión de su propuesta" : "su propuesta"} («${datos.nombre}»).`,
    usuarioId
  );
  const pendiente = await db.solicitudFirma.findFirst({
    where: { documentoContratoId: documento.id, usuarioAsignadoId: usuarioId, estado: "PENDIENTE" },
    select: { id: true },
  });
  return { documentoId: documento.id, solicitudFirmaId: pendiente?.id ?? null };
}

/** Paso 15: el oferente acepta uno de los documentos cargados a su nombre, con observación opcional. */
export async function aceptarDocumento(expedienteId: string, documentoId: string, observacion: string | null, usuarioId: string): Promise<void> {
  const e = await estadoEditable(expedienteId, usuarioId);
  const doc = e.documentos.find((d) => d.id === documentoId);
  if (!doc) throw new Error("Ese documento no está entre los cargados a su nombre.");
  const nota = observacion?.trim().slice(0, 1000) || null;
  await db.aceptacionDocumentoOferente.upsert({
    where: { documentoId },
    create: { expedienteId, documentoId, usuarioId, observacion: nota },
    update: { observacion: nota },
  });
  // S15 (decisión del usuario, 6-dic): una observación nueva avisa a quien cargó el documento, en su buzón de rechazos.
  if (nota && nota !== doc.observacion) await avisarObservacionDelOferente(expedienteId, documentoId, nota, usuarioId, e.oferente.nombre);
}

export const EVENTO_OBSERVACION_OFERENTE = "OBSERVACION_OFERENTE";

export function mensajeObservacionOferente(nota: string): string {
  return `Observación del oferente al aceptar el documento (paso 15): ${nota}`;
}

async function avisarObservacionDelOferente(expedienteId: string, documentoId: string, nota: string, usuarioId: string, oferente: string) {
  const d = await db.documentoContrato.findUnique({ where: { id: documentoId }, select: { nombre: true, subidoPorId: true } });
  if (!d) return;
  await db.avisoRechazoDocumento.create({
    data: { expedienteId, documentoContratoId: documentoId, mensaje: mensajeObservacionOferente(nota), rechazadoPorId: usuarioId, subidoPorId: d.subidoPorId },
  });
  await registrarEventoContratacion(expedienteId, EVENTO_OBSERVACION_OFERENTE, `${oferente} dejó una observación sobre «${d.nombre}»: ${nota}`, usuarioId);
}

/** Envía la propuesta y la aceptación (pasos 14 y 15): constancia, historial y paso del flujo completado. */
export async function enviarPropuesta(
  expedienteId: string,
  usuarioId: string,
  peticion: { ip: string | null; userAgent: string | null }
): Promise<{ constanciaId: string }> {
  const e = await estadoEditable(expedienteId, usuarioId);
  if (e.faltan.length > 0) throw new Error(`Todavía no puede enviar. ${e.faltan.join(" ")}`);
  const instancia = await db.instanciaFlujo.findFirst({
    where: { expedienteContractualId: expedienteId, estado: "EN_CURSO" },
    select: { id: true, pasoActual: { select: { transiciones: { select: { id: true, etiqueta: true } } } } },
  });
  const transicion = instancia?.pasoActual?.transiciones.find((t) => normalizar(t.etiqueta) === normalizar(ETIQUETA_ENVIO));
  if (!instancia || !transicion) throw new Error("La Oficina de Contratación todavía no habilita la presentación de la propuesta.");

  const ahora = new Date();
  const bytes = await constanciaPdf(e, ahora);
  const nombre = `Constancia de aceptación ${e.expediente.codigoProceso ?? e.expediente.numero}.pdf`;
  const ruta = await uploadDocumentoNuevo(`_subidas/${expedienteId}/${nombre.replace(/[^\w.-]+/g, "-")}`, Buffer.from(bytes), "application/pdf");
  const constancia = await agregarDocumentoContrato({
    expedienteId,
    etapa: "PRECONTRACTUAL" as EtapaContratacion,
    categoria: CATEGORIA_CONSTANCIA,
    nombre,
    storagePath: ruta,
    mimeType: "application/pdf",
    tamanoBytes: bytes.length,
    hashSha256: createHash("sha256").update(bytes).digest("hex"),
    subidoPorId: usuarioId,
    requiereFirma: false,
    ip: peticion.ip,
    userAgent: peticion.userAgent,
  });
  const observaciones = e.documentos.filter((d) => d.observacion).length;
  await registrarEventoContratacion(
    expedienteId,
    EVENTO_PROPUESTA_ENVIADA,
    `${e.oferente.nombre} envió su propuesta firmada${e.devolucion ? " corregida" : ""} y aceptó ${e.documentos.length} documento(s) cargados a su nombre${
      observaciones ? `, con ${observaciones} observación(es)` : ""
    }. Constancia: «${nombre}».`,
    usuarioId
  );
  // El SIC completa el paso por el oferente: queda a su nombre en el historial del flujo.
  await avanzarInstancia(instancia.id, transicion.id, { usuarioId, dependenciaId: null, cargos: new Set(), esAdministrador: true }, "Enviada por el oferente desde GECON.", peticion.ip);
  return { constanciaId: constancia.id };
}

// ───────────────────────── Constancia (PDF) ─────────────────────────

/** Deja solo caracteres que la fuente estándar del PDF puede escribir. */
function seguro(texto: string): string {
  return texto
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/→/g, "->")
    .replace(/[^\x20-\x7E -ÿ]/g, "?");
}

function envolver(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of seguro(texto).split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (font.widthOfTextAtSize(prueba, size) > ancho && actual) {
      lineas.push(actual);
      actual = palabra;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export async function constanciaPdf(e: EstadoPropuesta, fecha: Date): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Constancia de aceptación del oferente");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const margen = 56;
  const ancho = 612 - margen * 2;
  let pagina: PDFPage = pdf.addPage([612, 792]);
  let y = 792 - margen;
  const escribir = (texto: string, opciones: { f?: PDFFont; size?: number; gris?: boolean; antes?: number } = {}) => {
    const f = opciones.f ?? font;
    const size = opciones.size ?? 10;
    y -= opciones.antes ?? 0;
    for (const linea of envolver(texto, f, size, ancho)) {
      if (y < margen + size) {
        pagina = pdf.addPage([612, 792]);
        y = 792 - margen;
      }
      pagina.drawText(linea, { x: margen, y, size, font: f, color: opciones.gris ? rgb(0.35, 0.35, 0.35) : rgb(0.1, 0.1, 0.1) });
      y -= size + 4;
    }
  };
  escribir("CORPORACIÓN AUTÓNOMA REGIONAL PARA LA DEFENSA DE LA MESETA DE BUCARAMANGA - CDMB", { f: negrita, size: 9, gris: true });
  escribir("Constancia de aceptación de documentos y envío de la propuesta", { f: negrita, size: 14, antes: 10 });
  escribir("Especificación de GECON, pasos 14 y 15 - Contratación directa de prestación de servicios (CD-CPS)", { size: 9, gris: true });
  escribir(`Proceso: ${e.expediente.codigoProceso ?? "-"} · Expediente: ${e.expediente.numero}`, { antes: 10 });
  if (e.expediente.objeto) escribir(`Objeto: ${e.expediente.objeto}`);
  escribir(`Oferente: ${e.oferente.nombre} · Documento: ${e.oferente.documento}`);
  escribir(`Fecha y hora del envío: ${formatearFechaHoraLarga(fecha)} (hora de Colombia)`, { f: negrita });
  escribir("Propuesta", { f: negrita, size: 11, antes: 12 });
  if (e.propuesta) {
    escribir(`${e.propuesta.nombre} · cargada el ${formatearFechaHoraLarga(e.propuesta.createdAt)}${e.propuesta.firmadaEn ? ` · firmada el ${formatearFechaHoraLarga(e.propuesta.firmadaEn)}` : ""}`);
  }
  escribir(`Documentos cargados a su nombre que el oferente aceptó (${e.documentos.length})`, { f: negrita, size: 11, antes: 12 });
  if (e.documentos.length === 0) escribir("No hay documentos cargados a su nombre.", { gris: true });
  e.documentos.forEach((d, i) => {
    escribir(`${i + 1}. ${etiquetaDocumento(d)}`, { antes: 2 });
    escribir(`Cargado por ${d.subidoPor || "-"} el ${formatearFechaHoraLarga(d.createdAt)} · aceptado el ${d.aceptadoEn ? formatearFechaHoraLarga(d.aceptadoEn) : "-"}`, { size: 9, gris: true });
    if (d.observacion) escribir(`Observación del oferente: ${d.observacion}`, { size: 9 });
  });
  escribir(
    "El oferente declara que revisó los documentos listados, cargados a su nombre por la dependencia que requiere el servicio, y los acepta. La Oficina de Contratación verifica la propuesta (paso 16).",
    { size: 9, gris: true, antes: 14 }
  );
  return pdf.save();
}

// ───────────────────────── Paso 15.1 ─────────────────────────

/** El paso en que el abogado verifica la propuesta (16): lo asigna a mano el Servidor designado (15.1). */
export function esPasoVerificarPropuesta(nombre: string | null | undefined): boolean {
  return /^verificar.*propuesta/.test(normalizar(nombre));
}

/**
 * Paso 15.1: el abogado que el Servidor designado elige para verificar la propuesta atiende los pasos 16 a 19, así
 * que queda como el personal asignado al expediente. La asignación anterior sale y queda en el historial.
 * Devuelve el nombre del abogado si cambió algo.
 */
export async function alAsignarAbogadoDePropuesta(expedienteId: string, actorId: string): Promise<string | null> {
  const instancia = await db.instanciaFlujo.findFirst({
    where: { expedienteContractualId: expedienteId, estado: "EN_CURSO", asignadoAId: { not: null } },
    orderBy: { pasoActualDesde: "desc" },
    select: { asignadoAId: true, pasoActual: { select: { nombre: true } } },
  });
  if (!instancia?.asignadoAId || !esPasoVerificarPropuesta(instancia.pasoActual?.nombre)) return null;
  const [abogado, actuales] = await Promise.all([
    db.usuario.findFirst({
      where: { id: instancia.asignadoAId, activo: true, rolesContratacion: { has: "FUNCIONARIO_CONTRATACION" } },
      select: { id: true, nombre: true },
    }),
    db.expedienteContractualAsignado.findMany({ where: { expedienteId }, select: { usuarioId: true, usuario: { select: { nombre: true } } } }),
  ]);
  if (!abogado) return null;
  if (actuales.length === 1 && actuales[0]!.usuarioId === abogado.id) return null;
  const salen = actuales.filter((a) => a.usuarioId !== abogado.id).map((a) => a.usuario.nombre);
  await db.$transaction([
    db.expedienteContractualAsignado.deleteMany({ where: { expedienteId, usuarioId: { not: abogado.id } } }),
    db.expedienteContractualAsignado.upsert({
      where: { expedienteId_usuarioId: { expedienteId, usuarioId: abogado.id } },
      update: {},
      create: { expedienteId, usuarioId: abogado.id, asignadoPorId: actorId },
    }),
  ]);
  await registrarEventoContratacion(
    expedienteId,
    "PERSONAL_ASIGNADO_ACTUALIZADO",
    `Abogado para verificar la propuesta (paso 15.1): ${abogado.nombre}. Atiende los pasos 16 a 19.${salen.length > 0 ? ` Deja de estar asignado: ${salen.join(", ")}.` : ""}`,
    actorId
  );
  return abogado.nombre;
}
