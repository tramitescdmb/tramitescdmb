import { execFile } from "node:child_process";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { descargarDocumento } from "@/lib/storage";
import { extraerTextoPdf, recortarTextoPdf } from "@/lib/texto-pdf";

/**
 * Reconocimiento óptico de caracteres (OCR) de los documentos digitalizados del SGDEA.
 *
 * Los PDF que nacen digitales ya traen texto y se indexan al cargarlos (texto-pdf.ts). Los PDF escaneados y las
 * imágenes no: este proceso los pasa por Tesseract en el propio servidor (sin servicios externos), página por
 * página, y guarda el texto en contenidoTexto para que la búsqueda los encuentre. El archivo original no se
 * modifica, así conserva su huella SHA-256 y sus firmas.
 *
 * Herramientas del servidor: tesseract (con el idioma configurado) y pdftoppm (poppler-utils) para pasar las
 * páginas del PDF a imagen.
 */

const ejecutar = promisify(execFile);

export const PROCESO_OCR = "ocr";
export const MIME_PDF = "application/pdf";
export const MIME_IMAGEN_OCR = ["image/jpeg", "image/png", "image/tiff"];
export const MIME_OCR = [MIME_PDF, ...MIME_IMAGEN_OCR];
export const INTENTOS_MAXIMOS = 3;
/** Mínimo de letras o números para considerar que el documento tiene texto (descarta ruido del escáner). */
export const MINIMO_CARACTERES_UTILES = 20;
const RESOLUCION_DPI = 300;
const PLAZO_COMANDO_MS = 180_000;

export type OrigenOcr = "RADICADO" | "EXPEDIENTE";
export type EstadoOcr = "CON_TEXTO" | "SIN_TEXTO" | "ERROR";

export const NOMBRE_ORIGEN: Record<OrigenOcr, string> = { RADICADO: "Radicado", EXPEDIENTE: "Expediente" };
export const NOMBRE_ESTADO: Record<EstadoOcr, string> = { CON_TEXTO: "Con texto", SIN_TEXTO: "Sin texto legible", ERROR: "Error" };

/** Texto limpio y recortado si trae contenido legible; null si es vacío o solo ruido. */
export function textoUtil(texto: string | null | undefined): string | null {
  if (!texto) return null;
  const limpio = recortarTextoPdf(texto);
  const utiles = limpio.replace(/[^\p{L}\p{N}]/gu, "").length;
  return utiles >= MINIMO_CARACTERES_UTILES ? limpio : null;
}

/** Idiomas de Tesseract («spa», «spa+eng»). */
export function normalizarIdiomas(valor: string): string {
  const v = valor.trim().toLowerCase().replace(/\s+/g, "").replace(/,/g, "+");
  if (!/^[a-z_]{3,20}(\+[a-z_]{3,20}){0,4}$/.test(v)) throw new Error("Idiomas no válidos: use códigos de tres letras separados por «+» (por ejemplo, spa o spa+eng).");
  return v;
}

export function validarConfiguracionOcr(entrada: { activo: boolean; idiomas: string; maxPaginas: string | number }) {
  const maxPaginas = Number(entrada.maxPaginas);
  if (!Number.isInteger(maxPaginas) || maxPaginas < 1 || maxPaginas > 500) throw new Error("El máximo de páginas debe ser un número entre 1 y 500.");
  return { activo: entrada.activo, idiomas: normalizarIdiomas(entrada.idiomas), maxPaginas };
}

/** Idiomas instalados según «tesseract --list-langs» (la primera línea es un encabezado). */
export function leerListaIdiomas(salida: string): string[] {
  return salida
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^list of available languages/i.test(l))
    .sort();
}

export function idiomasFaltantes(idiomas: string, instalados: string[]): string[] {
  return idiomas.split("+").filter((i) => !instalados.includes(i));
}

export type MotorOcr = { disponible: boolean; version: string | null; idiomas: string[]; conversorPdf: boolean; motivo: string | null };

/** Revisa que el servidor tenga Tesseract y el conversor de PDF a imagen. */
export async function revisarMotorOcr(): Promise<MotorOcr> {
  let version: string | null = null;
  let idiomas: string[] = [];
  try {
    const v = await ejecutar("tesseract", ["--version"], { timeout: 15_000 });
    version = (v.stdout || v.stderr).split(/\r?\n/)[0]?.trim() || "tesseract";
    const l = await ejecutar("tesseract", ["--list-langs"], { timeout: 15_000 });
    idiomas = leerListaIdiomas(`${l.stdout}\n${l.stderr}`);
  } catch {
    return { disponible: false, version: null, idiomas: [], conversorPdf: false, motivo: "El servidor no tiene instalado el motor de reconocimiento de texto (Tesseract)." };
  }
  let conversorPdf = true;
  try {
    await ejecutar("pdftoppm", ["-v"], { timeout: 15_000 });
  } catch (e) {
    // pdftoppm -v escribe en la salida de error; solo falta si el comando no existe.
    conversorPdf = !(e && typeof e === "object" && "code" in e && (e as { code?: unknown }).code === "ENOENT");
  }
  return {
    disponible: true,
    version,
    idiomas,
    conversorPdf,
    motivo: conversorPdf ? null : "Falta el conversor de PDF a imagen (pdftoppm): solo se pueden reconocer imágenes.",
  };
}

function opcionesComando() {
  // Un núcleo y baja prioridad: el reconocimiento no compite con la atención de los usuarios.
  return { timeout: PLAZO_COMANDO_MS, maxBuffer: 32 * 1024 * 1024, env: { ...process.env, OMP_THREAD_LIMIT: "1" } };
}

async function tesseract(archivo: string, idiomas: string): Promise<string> {
  const { stdout } = await ejecutar("nice", ["-n", "15", "tesseract", archivo, "stdout", "-l", idiomas], opcionesComando());
  return stdout;
}

/** Reconoce el texto de un PDF escaneado o de una imagen. No modifica el archivo original. */
export async function reconocerTexto(
  bytes: Buffer,
  mimeType: string,
  opciones: { idiomas: string; maxPaginas: number }
): Promise<{ texto: string; paginas: number }> {
  const dir = await mkdtemp(path.join(tmpdir(), "sic-ocr-"));
  try {
    if (mimeType === MIME_PDF) {
      const entrada = path.join(dir, "documento.pdf");
      await writeFile(entrada, bytes);
      await ejecutar(
        "nice",
        ["-n", "15", "pdftoppm", "-r", String(RESOLUCION_DPI), "-gray", "-png", "-f", "1", "-l", String(opciones.maxPaginas), entrada, path.join(dir, "pagina")],
        opcionesComando()
      );
      const paginas = (await readdir(dir)).filter((f) => /^pagina-\d+\.png$/.test(f)).sort();
      const textos: string[] = [];
      for (const p of paginas) textos.push(await tesseract(path.join(dir, p), opciones.idiomas));
      return { texto: textos.join("\n"), paginas: paginas.length };
    }
    const extension = mimeType === "image/png" ? "png" : mimeType === "image/tiff" ? "tif" : "jpg";
    const entrada = path.join(dir, `imagen.${extension}`);
    await writeFile(entrada, bytes);
    return { texto: await tesseract(entrada, opciones.idiomas), paginas: 1 };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function configuracionOcr() {
  return (
    (await db.configuracionOcr.findUnique({ where: { id: "singleton" } })) ?? {
      id: "singleton",
      activo: true,
      idiomas: "spa",
      maxPaginas: 50,
      actualizadoEn: new Date(0),
    }
  );
}

type Pendiente = { origen: OrigenOcr; id: string; storagePath: string; mimeType: string };

/** Condición SQL de «documento que aún necesita reconocimiento» para la tabla y el origen dados. */
function condicionPendiente(alias: string, origen: OrigenOcr) {
  return Prisma.sql`${Prisma.raw(alias)}."contenidoTexto" IS NULL
    AND ${Prisma.raw(alias)}."mimeType" = ANY(${MIME_OCR})
    AND NOT EXISTS (
      SELECT 1 FROM "ReconocimientoTexto" r
      WHERE r.origen = ${origen} AND r."documentoId" = ${Prisma.raw(alias)}.id
        AND (r.estado <> 'ERROR' OR r.intentos >= ${INTENTOS_MAXIMOS})
    )`;
}

/** Documentos sin texto que esperan reconocimiento, del más reciente al más antiguo. */
export async function documentosPendientesOcr(limite: number): Promise<Pendiente[]> {
  return db.$queryRaw<Pendiente[]>`
    SELECT origen, id, "storagePath", "mimeType" FROM (
      SELECT 'RADICADO' AS origen, d.id, d."storagePath", d."mimeType", d."createdAt"
        FROM "ComunicacionDocumento" d WHERE ${condicionPendiente("d", "RADICADO")}
      UNION ALL
      SELECT 'EXPEDIENTE' AS origen, a.id, a."storagePath", a."mimeType", a."createdAt"
        FROM "DocumentoArchivo" a WHERE a."retiradoEn" IS NULL AND ${condicionPendiente("a", "EXPEDIENTE")}
    ) t
    ORDER BY "createdAt" DESC
    LIMIT ${limite}`;
}

export async function contarPendientesOcr(): Promise<number> {
  const [fila] = await db.$queryRaw<{ n: bigint }[]>`
    SELECT
      (SELECT count(*) FROM "ComunicacionDocumento" d WHERE ${condicionPendiente("d", "RADICADO")}) +
      (SELECT count(*) FROM "DocumentoArchivo" a WHERE a."retiradoEn" IS NULL AND ${condicionPendiente("a", "EXPEDIENTE")}) AS n`;
  return Number(fila?.n ?? 0);
}

async function guardarTexto(origen: OrigenOcr, id: string, texto: string) {
  if (origen === "RADICADO") await db.comunicacionDocumento.update({ where: { id }, data: { contenidoTexto: texto } });
  else await db.documentoArchivo.update({ where: { id }, data: { contenidoTexto: texto } });
}

async function registrarResultado(
  origen: OrigenOcr,
  documentoId: string,
  datos: { estado: EstadoOcr; metodo?: "DIGITAL" | "OCR" | null; paginas?: number | null; caracteres?: number | null; duracionMs: number; motivo?: string | null }
) {
  const fila = {
    estado: datos.estado,
    metodo: datos.metodo ?? null,
    paginas: datos.paginas ?? null,
    caracteres: datos.caracteres ?? null,
    duracionMs: datos.duracionMs,
    motivo: datos.motivo ?? null,
    procesadoEn: new Date(),
  };
  await db.reconocimientoTexto.upsert({
    where: { origen_documentoId: { origen, documentoId } },
    create: { origen, documentoId, intentos: 1, ...fila },
    update: { intentos: { increment: 1 }, ...fila },
  });
}

/** Procesa un documento: primero el texto digital del PDF y, si no trae, el reconocimiento óptico. */
export async function procesarDocumentoOcr(doc: Pendiente, opciones: { idiomas: string; maxPaginas: number; conversorPdf: boolean }): Promise<EstadoOcr> {
  const inicio = Date.now();
  try {
    const bytes = await descargarDocumento(doc.storagePath);
    if (doc.mimeType === MIME_PDF) {
      const digital = textoUtil(await extraerTextoPdf(bytes));
      if (digital) {
        await guardarTexto(doc.origen, doc.id, digital);
        await registrarResultado(doc.origen, doc.id, { estado: "CON_TEXTO", metodo: "DIGITAL", caracteres: digital.length, duracionMs: Date.now() - inicio });
        return "CON_TEXTO";
      }
      if (!opciones.conversorPdf) throw new Error("Falta el conversor de PDF a imagen en el servidor.");
    }
    const r = await reconocerTexto(bytes, doc.mimeType, opciones);
    const texto = textoUtil(r.texto);
    if (texto) await guardarTexto(doc.origen, doc.id, texto);
    const estado: EstadoOcr = texto ? "CON_TEXTO" : "SIN_TEXTO";
    await registrarResultado(doc.origen, doc.id, {
      estado,
      metodo: "OCR",
      paginas: r.paginas,
      caracteres: texto?.length ?? 0,
      duracionMs: Date.now() - inicio,
      motivo: texto ? null : "No se reconoció texto legible (imagen sin texto, en blanco o de baja calidad).",
    });
    return estado;
  } catch (e) {
    const codigo = e && typeof e === "object" && "code" in e ? (e as { code?: unknown }).code : null;
    const motivo =
      codigo === "ENOENT"
        ? "No se encontró el archivo en el almacenamiento de documentos."
        : (e && typeof e === "object" && "killed" in e && (e as { killed?: boolean }).killed)
          ? "El reconocimiento superó el tiempo máximo por página."
          : (e instanceof Error ? e.message : String(e)).slice(0, 500);
    await registrarResultado(doc.origen, doc.id, { estado: "ERROR", duracionMs: Date.now() - inicio, motivo }).catch(() => {});
    return "ERROR";
  }
}

export type ResultadoLoteOcr = {
  ok: boolean;
  motivo?: string;
  procesados: number;
  conTexto: number;
  sinTexto: number;
  errores: number;
  pendientes: number;
};

let enCurso: Promise<ResultadoLoteOcr> | null = null;

/** Hay un lote en curso en este servidor. */
export function ocrEnCurso() {
  return enCurso !== null;
}

/**
 * Procesa documentos pendientes hasta agotar el plazo o el límite. Un solo lote a la vez: si ya hay uno en curso,
 * devuelve ese. Registra la ejecución solo cuando procesó algo o falló.
 */
export function procesarPendientesOcr(opciones: { plazoMs?: number; limite?: number; origen?: "programado" | "manual"; usuarioId?: string | null } = {}) {
  if (enCurso) return enCurso;
  enCurso = lote(opciones).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

async function lote({ plazoMs = 240_000, limite = 60, origen = "programado", usuarioId = null }: { plazoMs?: number; limite?: number; origen?: "programado" | "manual"; usuarioId?: string | null }): Promise<ResultadoLoteOcr> {
  const vacio = { procesados: 0, conTexto: 0, sinTexto: 0, errores: 0, pendientes: 0 };
  const config = await configuracionOcr();
  if (!config.activo) return { ok: true, motivo: "El reconocimiento de texto está desactivado.", ...vacio };
  const motor = await revisarMotorOcr();
  if (!motor.disponible) return { ok: false, motivo: motor.motivo ?? "Motor no disponible.", ...vacio };
  const faltan = idiomasFaltantes(config.idiomas, motor.idiomas);
  if (faltan.length) return { ok: false, motivo: `El servidor no tiene instalado el idioma: ${faltan.join(", ")}.`, ...vacio };

  const inicio = new Date();
  const r = { ...vacio };
  const fin = Date.now() + plazoMs;
  const documentos = await documentosPendientesOcr(limite);
  for (const doc of documentos) {
    if (Date.now() > fin) break;
    const estado = await procesarDocumentoOcr(doc, { idiomas: config.idiomas, maxPaginas: config.maxPaginas, conversorPdf: motor.conversorPdf });
    r.procesados++;
    if (estado === "CON_TEXTO") r.conTexto++;
    else if (estado === "SIN_TEXTO") r.sinTexto++;
    else r.errores++;
  }
  r.pendientes = await contarPendientesOcr().catch(() => 0);
  if (r.procesados > 0) {
    await db.ejecucionProceso
      .create({
        data: {
          proceso: PROCESO_OCR,
          origen,
          ejecutadoPorId: usuarioId,
          inicio,
          fin: new Date(),
          ok: r.errores === 0,
          resumen: `${r.procesados} documento(s): ${r.conTexto} con texto, ${r.sinTexto} sin texto legible, ${r.errores} con error. Quedan ${r.pendientes} pendiente(s).`,
        },
      })
      .catch(() => {});
  }
  return { ok: true, ...r };
}

/** Lanza un lote en segundo plano (después de cargar un documento escaneado). No espera ni falla. */
export function programarOcr() {
  if (process.env.VITEST) return;
  setTimeout(() => {
    procesarPendientesOcr({ limite: 10 }).catch((e) => console.error("Reconocimiento de texto:", e));
  }, 2_000);
}
