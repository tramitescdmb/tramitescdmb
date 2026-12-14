import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { access, constants, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { PDFDocument } from "pdf-lib";
import { db } from "@/lib/db";
import { registrarAuditoriaDoc } from "@/lib/auditoria-doc";
import { agregarDocumentoArchivo } from "@/lib/expedientes-documentales";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";
import { programarOcr } from "@/lib/ocr-documentos";
import { deleteDocumento, uploadDocumentoNuevo } from "@/lib/storage";
import { CARPETA_SUBIDAS, nombreArchivo } from "@/lib/carpetas-almacen";

/**
 * Digitalización desde escáneres de red. Los multifuncionales (Ricoh, Kyocera, Canon, HP, Xerox, Konica…) traen la
 * función «escanear a carpeta» (SMB o FTP): se apunta a una carpeta del almacenamiento de documentos y el SGDEA la
 * revisa cada 10 minutos (y con «Revisar carpetas ahora»).
 *
 * Cada archivo (PDF, JPG, PNG o TIFF) se guarda en el almacenamiento, se leen los códigos de barras y QR de sus
 * páginas y se asigna:
 * - Rótulo del radicado (código de barras o QR de verificación) adherido al documento: va al radicado.
 * - Hoja de digitalización (QR «SGDEA-DIGITALIZAR:<número>»): separa documentos dentro del mismo escaneo; las
 *   páginas que siguen a cada hoja van al radicado o expediente indicado y la hoja no se guarda.
 * - Sin código, o con un número que no existe: queda en la bandeja de digitalización para asignarlo a mano.
 * Después el reconocimiento de texto (OCR) lo indexa. El archivo de la carpeta del escáner se borra cuando ya
 * quedó guardado; si falla, se mueve a la subcarpeta «con-error».
 */

const ejecutar = promisify(execFile);

export const PREFIJO_HOJA = "SGDEA-DIGITALIZAR:";
export const EXTENSIONES_ESCANER: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".tif": "image/tiff",
  ".tiff": "image/tiff",
};
/** Un archivo se toma cuando lleva este tiempo sin cambiar (el escáner pudo no haber terminado de escribirlo). */
export const ESPERA_ARCHIVO_MS = 60_000;
export const CARPETA_ERROR = "con-error";
const MAX_PAGINAS_LECTURA = 300;
const MAX_ARCHIVOS_POR_REVISION = 50;
const RESOLUCION_CODIGOS_DPI = 200;

export type CodigoLeido = { tipo: "HOJA" | "ROTULO"; numero: string };

/** Número de radicado o expediente («ENT-ER-2026-000123»): letras y números separados por guiones. */
function pareceNumero(texto: string): boolean {
  return /^[A-Z0-9]{1,12}(-[A-Z0-9]{1,12}){2,5}$/.test(texto);
}

export function normalizarNumero(texto: string): string {
  return texto.trim().toUpperCase().replace(/\s+/g, "");
}

/** Interpreta el contenido de un código de barras o QR leído en una página. */
export function interpretarCodigo(texto: string): CodigoLeido | null {
  const t = texto.trim();
  if (t.toUpperCase().startsWith(PREFIJO_HOJA)) {
    const numero = normalizarNumero(t.slice(PREFIJO_HOJA.length));
    return pareceNumero(numero) ? { tipo: "HOJA", numero } : null;
  }
  // QR del rótulo: https://<plataforma>/verificar/<radicado>
  const url = /\/verificar\/([^/?#\s]+)\/?$/.exec(t);
  if (url) {
    let numero: string;
    try {
      numero = normalizarNumero(decodeURIComponent(url[1]!));
    } catch {
      return null;
    }
    return pareceNumero(numero) ? { tipo: "ROTULO", numero } : null;
  }
  const numero = normalizarNumero(t);
  return pareceNumero(numero) ? { tipo: "ROTULO", numero } : null;
}

/** Salida de «zbarimg» («QR-Code:texto», «CODE-128:texto», una por línea). */
export function leerSalidaZbar(salida: string): CodigoLeido[] {
  const codigos: CodigoLeido[] = [];
  for (const linea of salida.split(/\r?\n/)) {
    const i = linea.indexOf(":");
    if (i < 0) continue;
    const c = interpretarCodigo(linea.slice(i + 1));
    if (c && !codigos.some((x) => x.tipo === c.tipo && x.numero === c.numero)) codigos.push(c);
  }
  return codigos;
}

export type Segmento = { paginas: number[]; numero: string | null; porHoja: boolean };

/**
 * Divide un escaneo según las hojas de digitalización. Cada hoja abre un documento nuevo con su número y no se
 * guarda. Las páginas antes de la primera hoja forman un documento sin número, salvo que alguna traiga el rótulo de
 * un radicado. Se descartan los tramos vacíos (una hoja al final, o dos hojas seguidas).
 */
export function segmentar(codigosPorPagina: CodigoLeido[][]): Segmento[] {
  const segmentos: Segmento[] = [{ paginas: [], numero: null, porHoja: false }];
  codigosPorPagina.forEach((codigos, pagina) => {
    const hoja = codigos.find((c) => c.tipo === "HOJA");
    if (hoja) {
      segmentos.push({ paginas: [], numero: hoja.numero, porHoja: true });
      return;
    }
    const actual = segmentos[segmentos.length - 1]!;
    actual.paginas.push(pagina);
    if (!actual.numero) {
      const rotulo = codigos.find((c) => c.tipo === "ROTULO");
      if (rotulo) actual.numero = rotulo.numero;
    }
  });
  return segmentos.filter((s) => s.paginas.length > 0);
}

function opcionesComando() {
  return { timeout: 180_000, maxBuffer: 8 * 1024 * 1024, env: { ...process.env, OMP_THREAD_LIMIT: "1" } };
}

async function zbar(archivo: string): Promise<CodigoLeido[]> {
  try {
    const { stdout } = await ejecutar("nice", ["-n", "15", "zbarimg", "-q", archivo], opcionesComando());
    return leerSalidaZbar(stdout);
  } catch (e) {
    // zbarimg sale con código 4 cuando la página no tiene códigos.
    if (e && typeof e === "object" && "code" in e && (e as { code?: unknown }).code === 4) return [];
    throw e;
  }
}

/** Códigos de barras y QR de cada página (o de la imagen). */
export async function leerCodigosPorPagina(bytes: Buffer, mimeType: string): Promise<CodigoLeido[][]> {
  const dir = await mkdtemp(path.join(tmpdir(), "sic-escaner-"));
  try {
    if (mimeType === "application/pdf") {
      const entrada = path.join(dir, "documento.pdf");
      await writeFile(entrada, bytes);
      await ejecutar(
        "nice",
        ["-n", "15", "pdftoppm", "-r", String(RESOLUCION_CODIGOS_DPI), "-gray", "-png", "-l", String(MAX_PAGINAS_LECTURA), entrada, path.join(dir, "pagina")],
        opcionesComando()
      );
      const paginas = (await readdir(dir)).filter((f) => /^pagina-\d+\.png$/.test(f)).sort();
      const resultado: CodigoLeido[][] = [];
      for (const p of paginas) resultado.push(await zbar(path.join(dir, p)));
      return resultado;
    }
    const entrada = path.join(dir, `imagen${mimeType === "image/png" ? ".png" : mimeType === "image/tiff" ? ".tif" : ".jpg"}`);
    await writeFile(entrada, bytes);
    return [await zbar(entrada)];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function extraerPaginas(pdf: PDFDocument, paginas: number[]): Promise<Buffer> {
  const nuevo = await PDFDocument.create();
  const copiadas = await nuevo.copyPages(pdf, paginas);
  for (const p of copiadas) nuevo.addPage(p);
  return Buffer.from(await nuevo.save());
}

function sha256(bytes: Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

export type MotorEscaner = { lectorCodigos: boolean; conversorPdf: boolean; motivo: string | null };

export async function revisarMotorEscaner(): Promise<MotorEscaner> {
  const existe = async (cmd: string, args: string[]) => {
    try {
      await ejecutar(cmd, args, { timeout: 15_000 });
      return true;
    } catch (e) {
      return !(e && typeof e === "object" && "code" in e && (e as { code?: unknown }).code === "ENOENT");
    }
  };
  const [lectorCodigos, conversorPdf] = await Promise.all([existe("zbarimg", ["--version"]), existe("pdftoppm", ["-v"])]);
  const faltan = [!lectorCodigos && "el lector de códigos de barras y QR (zbar)", !conversorPdf && "el conversor de PDF a imagen (pdftoppm)"].filter(Boolean);
  return { lectorCodigos, conversorPdf, motivo: faltan.length ? `Falta en el servidor ${faltan.join(" y ")}: los documentos llegan a la bandeja sin asignarse solos.` : null };
}

export type EstadoCarpeta = { existe: boolean; lectura: boolean; escritura: boolean; archivos: number };

/** Diagnóstico de una carpeta vigilada: que exista, se pueda leer y borrar, y cuántos archivos esperan. */
export async function revisarCarpeta(ruta: string): Promise<EstadoCarpeta> {
  try {
    const s = await stat(ruta);
    if (!s.isDirectory()) return { existe: false, lectura: false, escritura: false, archivos: 0 };
  } catch {
    return { existe: false, lectura: false, escritura: false, archivos: 0 };
  }
  const puede = (modo: number) => access(ruta, modo).then(() => true, () => false);
  const [lectura, escritura] = await Promise.all([puede(constants.R_OK | constants.X_OK), puede(constants.W_OK)]);
  let archivos = 0;
  if (lectura) {
    const entradas = await readdir(ruta, { withFileTypes: true }).catch(() => []);
    archivos = entradas.filter((e) => e.isFile() && EXTENSIONES_ESCANER[path.extname(e.name).toLowerCase()]).length;
  }
  return { existe: true, lectura, escritura, archivos };
}

export function validarCarpeta(entrada: { nombre: string; ruta: string; responsableId: string }) {
  const nombre = entrada.nombre.trim();
  const ruta = entrada.ruta.trim().replace(/\/+$/, "");
  if (!nombre) throw new Error("Escriba un nombre para la carpeta (por ejemplo, «Escáner ventanilla»).");
  if (!ruta.startsWith("/") || ruta.includes("..") || ruta.length < 2) throw new Error("La ruta debe ser absoluta en el servidor (por ejemplo, /mnt/nas/escaner/ventanilla).");
  if (!entrada.responsableId) throw new Error("Elija el responsable a cuyo nombre quedan los documentos.");
  return { nombre, ruta, responsableId: entrada.responsableId };
}

type DestinoResuelto =
  | { tipo: "RADICADO"; id: string; numero: string }
  | { tipo: "EXPEDIENTE"; id: string; numero: string }
  | { tipo: null; motivo: string };

export async function resolverDestino(numeroEntrada: string): Promise<DestinoResuelto> {
  const numero = normalizarNumero(numeroEntrada);
  if (!numero) return { tipo: null, motivo: "Escriba el número de radicado o de expediente." };
  const c = await db.comunicacion.findUnique({ where: { radicado: numero }, select: { id: true, estado: true, tipo: true } });
  if (c) {
    if (c.estado === "ANULADA") return { tipo: null, motivo: `El radicado ${numero} está anulado.` };
    if (c.tipo === "INTERNA") return { tipo: null, motivo: `${numero} es un memorando: se gestiona en su propio módulo.` };
    return { tipo: "RADICADO", id: c.id, numero };
  }
  const e = await db.expedienteDocumental.findUnique({ where: { numero }, select: { id: true, estado: true } });
  if (e) {
    if (e.estado === "CERRADO") return { tipo: null, motivo: `El expediente ${numero} está cerrado.` };
    return { tipo: "EXPEDIENTE", id: e.id, numero };
  }
  return { tipo: null, motivo: `No existe un radicado ni un expediente con el número ${numero}.` };
}

/** Asigna un documento de la bandeja a un radicado o a un expediente. */
export async function asignarDigitalizado(
  id: string,
  numero: string,
  usuarioId: string,
  opciones: { automatica?: boolean; ip?: string | null; userAgent?: string | null } = {}
): Promise<{ ok: true; tipo: "RADICADO" | "EXPEDIENTE"; numero: string } | { ok: false; motivo: string }> {
  const doc = await db.documentoDigitalizado.findUnique({ where: { id } });
  if (!doc || doc.estado !== "POR_CLASIFICAR") return { ok: false, motivo: "El documento ya no está en la bandeja." };
  const destino = await resolverDestino(numero);
  if (destino.tipo === null) return { ok: false, motivo: destino.motivo };

  // Se marca primero para que dos personas (o la revisión automática) no lo asignen dos veces.
  const tomado = await db.documentoDigitalizado.updateMany({ where: { id, estado: "POR_CLASIFICAR" }, data: { estado: "ASIGNANDO" } });
  if (tomado.count === 0) return { ok: false, motivo: "El documento ya no está en la bandeja." };
  try {
    let documentoId: string;
    if (destino.tipo === "RADICADO") {
      const creado = await db.comunicacionDocumento.create({
        data: {
          comunicacionId: destino.id,
          nombre: doc.nombre,
          descripcion: "Documento digitalizado",
          storagePath: doc.storagePath,
          mimeType: doc.mimeType,
          tamanoBytes: doc.tamanoBytes,
          hashSha256: doc.hashSha256,
          subidoPorId: usuarioId,
        },
      });
      documentoId = creado.id;
      await organizarTrasRegistro({ tipo: "comunicacion", id: destino.id });
      programarOcr();
    } else {
      const creado = await agregarDocumentoArchivo({
        expedienteDocumentalId: destino.id,
        nombre: doc.nombre,
        descripcion: "Documento digitalizado",
        storagePath: doc.storagePath,
        mimeType: doc.mimeType,
        tamanoBytes: doc.tamanoBytes,
        hashSha256: doc.hashSha256,
        subidoPorId: usuarioId,
        numeroFolios: doc.paginas ?? 1,
      });
      documentoId = creado.id;
    }
    await db.documentoDigitalizado.update({
      where: { id },
      data: {
        estado: "ASIGNADO",
        destinoTipo: destino.tipo,
        destinoId: destino.id,
        destinoNumero: destino.numero,
        documentoId,
        asignacionAutomatica: Boolean(opciones.automatica),
        asignadoPorId: usuarioId,
        asignadoEn: new Date(),
      },
    });
    await registrarAuditoriaDoc({
      entidad: destino.tipo === "RADICADO" ? "Comunicacion" : "ExpedienteDocumental",
      entidadId: destino.id,
      accion: "CLASIFICA",
      usuarioId,
      ip: opciones.ip ?? null,
      userAgent: opciones.userAgent ?? null,
      detalle: `${opciones.automatica ? "Asignación automática por código" : "Asignó desde la bandeja de digitalización"}: «${doc.nombre}» (${doc.paginas ?? 1} pág., SHA-256 ${doc.hashSha256.slice(0, 16)}…) a ${destino.numero}`,
    }).catch(() => {});
    return { ok: true, tipo: destino.tipo, numero: destino.numero };
  } catch (e) {
    await db.documentoDigitalizado.update({ where: { id }, data: { estado: "POR_CLASIFICAR" } }).catch(() => {});
    return { ok: false, motivo: e instanceof Error ? e.message : "No se pudo asignar." };
  }
}

/** Descarta un documento de la bandeja (escaneo repetido, hoja en blanco…): borra el archivo guardado. */
export async function descartarDigitalizado(id: string, usuarioId: string, motivo: string, opciones: { ip?: string | null; userAgent?: string | null } = {}) {
  const m = motivo.trim();
  if (m.length < 5) throw new Error("Escriba el motivo del descarte.");
  const doc = await db.documentoDigitalizado.findUnique({ where: { id } });
  if (!doc || doc.estado !== "POR_CLASIFICAR") throw new Error("El documento ya no está en la bandeja.");
  await deleteDocumento(doc.storagePath).catch(() => {});
  await db.documentoDigitalizado.update({ where: { id }, data: { estado: "DESCARTADO", motivoDescarte: m, asignadoPorId: usuarioId, asignadoEn: new Date() } });
  await registrarAuditoriaDoc({
    entidad: "DocumentoDigitalizado",
    entidadId: id,
    accion: "ELIMINA",
    usuarioId,
    ip: opciones.ip ?? null,
    userAgent: opciones.userAgent ?? null,
    detalle: `Descartó «${doc.nombre}» de la bandeja de digitalización (SHA-256 ${doc.hashSha256.slice(0, 16)}…): ${m}`,
  }).catch(() => {});
}

export type ResultadoRevisionCarpetas = { ok: boolean; archivos: number; documentos: number; asignados: number; enBandeja: number; repetidos: number; errores: number; mensajes: string[] };

function mesActual() {
  return new Date().toISOString().slice(0, 7);
}

/** Guarda un archivo del escáner, lo divide por hojas y asigna lo que trae código. Devuelve cuántos documentos creó. */
export async function procesarArchivoEscaneado(
  carpeta: { id: string; responsableId: string },
  archivo: { nombre: string; bytes: Buffer; mimeType: string },
  motor: MotorEscaner
): Promise<{ documentos: number; asignados: number; repetido: boolean }> {
  const hash = sha256(archivo.bytes);
  const repetido = await db.documentoDigitalizado.findFirst({ where: { hashSha256: hash, estado: { not: "DESCARTADO" } }, select: { id: true } });
  if (repetido) return { documentos: 0, asignados: 0, repetido: true };

  const puedeLeer = motor.lectorCodigos && (archivo.mimeType !== "application/pdf" || motor.conversorPdf);
  const codigos = puedeLeer ? await leerCodigosPorPagina(archivo.bytes, archivo.mimeType) : [];
  let segmentos = codigos.length ? segmentar(codigos) : [];
  const esPdf = archivo.mimeType === "application/pdf";
  const pdf = esPdf ? await PDFDocument.load(archivo.bytes, { ignoreEncryption: true }) : null;
  const totalPaginas = pdf?.getPageCount() ?? 1;
  // Páginas que no se alcanzaron a leer (documentos muy largos): siguen al último documento.
  if (segmentos.length > 0 && codigos.length < totalPaginas) {
    for (let p = codigos.length; p < totalPaginas; p++) segmentos[segmentos.length - 1]!.paginas.push(p);
  }
  // Sin códigos (o sin poder leerlos): el archivo completo va a la bandeja.
  if (segmentos.length === 0) segmentos = [{ paginas: Array.from({ length: totalPaginas }, (_, i) => i), numero: null, porHoja: false }];

  const base = archivo.nombre.replace(/\.[^.]+$/, "");
  const extension = path.extname(archivo.nombre).toLowerCase() || ".pdf";
  let asignados = 0;
  for (const [i, s] of segmentos.entries()) {
    const completo = segmentos.length === 1 && s.paginas.length === totalPaginas;
    const bytes = completo || !pdf ? archivo.bytes : await extraerPaginas(pdf, s.paginas);
    const nombre = segmentos.length > 1 ? `${base} (parte ${i + 1} de ${segmentos.length})${extension}` : archivo.nombre;
    const storagePath = await uploadDocumentoNuevo(`${CARPETA_SUBIDAS}/digitalizacion/${mesActual()}/${Date.now()}-${nombreArchivo(nombre)}`, bytes, archivo.mimeType);
    const doc = await db.documentoDigitalizado.create({
      data: {
        carpetaId: carpeta.id,
        archivoOriginal: archivo.nombre,
        nombre,
        storagePath,
        mimeType: archivo.mimeType,
        tamanoBytes: bytes.length,
        hashSha256: completo ? hash : sha256(bytes),
        paginas: s.paginas.length,
        codigoLeido: s.numero,
      },
    });
    await registrarAuditoriaDoc({
      entidad: "DocumentoDigitalizado",
      entidadId: doc.id,
      accion: "CREA",
      usuarioId: carpeta.responsableId,
      detalle: `Recibido del escáner: «${nombre}» (${s.paginas.length} pág., SHA-256 ${doc.hashSha256.slice(0, 16)}…)${s.numero ? `, código ${s.numero}` : ""}`,
    }).catch(() => {});
    if (s.numero) {
      const r = await asignarDigitalizado(doc.id, s.numero, carpeta.responsableId, { automatica: true });
      if (r.ok) asignados++;
    }
  }
  return { documentos: segmentos.length, asignados, repetido: false };
}

let enCurso: Promise<ResultadoRevisionCarpetas> | null = null;

/** Revisa todas las carpetas vigiladas activas. Una revisión a la vez. */
export function revisarCarpetasDigitalizacion(): Promise<ResultadoRevisionCarpetas> {
  if (enCurso) return enCurso;
  enCurso = revisar().finally(() => {
    enCurso = null;
  });
  return enCurso;
}

async function revisar(): Promise<ResultadoRevisionCarpetas> {
  const r: ResultadoRevisionCarpetas = { ok: true, archivos: 0, documentos: 0, asignados: 0, enBandeja: 0, repetidos: 0, errores: 0, mensajes: [] };
  const carpetas = await db.carpetaDigitalizacion.findMany({ where: { activo: true }, orderBy: { creadoEn: "asc" } });
  if (carpetas.length === 0) return r;
  const motor = await revisarMotorEscaner();
  const ahora = Date.now();
  for (const carpeta of carpetas) {
    let error: string | null = null;
    try {
      const entradas = await readdir(carpeta.ruta, { withFileTypes: true });
      const archivos = entradas.filter((e) => e.isFile() && EXTENSIONES_ESCANER[path.extname(e.name).toLowerCase()]).map((e) => e.name).sort();
      for (const nombre of archivos.slice(0, MAX_ARCHIVOS_POR_REVISION)) {
        const ruta = path.join(carpeta.ruta, nombre);
        const s = await stat(ruta).catch(() => null);
        if (!s || ahora - s.mtimeMs < ESPERA_ARCHIVO_MS) continue;
        r.archivos++;
        try {
          const bytes = await readFile(ruta);
          const p = await procesarArchivoEscaneado(carpeta, { nombre, bytes, mimeType: EXTENSIONES_ESCANER[path.extname(nombre).toLowerCase()]! }, motor);
          if (p.repetido) r.repetidos++;
          r.documentos += p.documentos;
          r.asignados += p.asignados;
          r.enBandeja += p.documentos - p.asignados;
          // Ya quedó guardado en el almacenamiento de documentos: no se deja copia en la carpeta del escáner.
          await unlink(ruta);
        } catch (e) {
          r.errores++;
          const motivo = e instanceof Error ? e.message : String(e);
          r.mensajes.push(`${carpeta.nombre} / ${nombre}: ${motivo}`);
          await mkdir(path.join(carpeta.ruta, CARPETA_ERROR), { recursive: true })
            .then(() => rename(ruta, path.join(carpeta.ruta, CARPETA_ERROR, nombre)))
            .catch(() => {});
        }
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      r.errores++;
      r.mensajes.push(`${carpeta.nombre}: ${error}`);
    }
    await db.carpetaDigitalizacion.update({ where: { id: carpeta.id }, data: { ultimaRevisionEn: new Date(), ultimoError: error } }).catch(() => {});
  }
  r.ok = r.errores === 0;
  if (r.archivos > 0 || r.errores > 0) {
    await db.ejecucionProceso
      .create({
        data: {
          proceso: PROCESO_DIGITALIZACION,
          origen: "programado",
          inicio: new Date(ahora),
          fin: new Date(),
          ok: r.ok,
          resumen: `${r.archivos} archivo(s) del escáner: ${r.documentos} documento(s), ${r.asignados} asignado(s) por código, ${r.enBandeja} en la bandeja, ${r.repetidos} repetido(s), ${r.errores} con error.${r.mensajes.length ? ` ${r.mensajes.slice(0, 3).join(" · ")}` : ""}`.slice(0, 2000),
        },
      })
      .catch(() => {});
  }
  if (r.documentos > 0) programarOcr();
  return r;
}

export const PROCESO_DIGITALIZACION = "digitalizacion";
