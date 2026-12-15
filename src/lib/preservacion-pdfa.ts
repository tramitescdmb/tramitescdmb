import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { access, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { PDFDocument } from "pdf-lib";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { deleteDocumento, descargarDocumento, uploadDocumentoNuevo } from "@/lib/storage";

/**
 * Conversión de los documentos a un formato de preservación a largo plazo (PDF/A).
 *
 * Los documentos se conservan tal como fueron cargados: el original no se modifica, de modo que mantiene su huella
 * SHA-256 y sus firmas. De cada PDF, imagen o documento de ofimática se genera, en el propio servidor y sin
 * servicios externos, una copia de preservación PDF/A que se guarda en el almacenamiento de documentos con su propia
 * huella y queda relacionada con el original. Los PDF que ya declaran ser PDF/A no se duplican.
 *
 * Herramientas del servidor: Ghostscript (genera el PDF/A) y, solo para documentos de ofimática, LibreOffice.
 */

const ejecutar = promisify(execFile);

export const PROCESO_PRESERVACION = "preservacion";
export const INTENTOS_MAXIMOS = 3;
const PLAZO_COMANDO_MS = 240_000;

export type OrigenCopia = "RADICADO" | "EXPEDIENTE";
export type EstadoCopia = "CONVERTIDO" | "YA_PDFA" | "SIN_CONVERSION" | "ERROR";
export type FormatoPreservacion = "PDFA_1B" | "PDFA_2B";

export const NOMBRE_ORIGEN: Record<OrigenCopia, string> = { RADICADO: "Radicado", EXPEDIENTE: "Expediente" };
export const NOMBRE_ESTADO: Record<EstadoCopia, string> = {
  CONVERTIDO: "Copia generada",
  YA_PDFA: "Ya era PDF/A",
  SIN_CONVERSION: "Sin conversión",
  ERROR: "Error",
};
export const FORMATOS: Record<FormatoPreservacion, { nombre: string; parte: 1 | 2 }> = {
  PDFA_1B: { nombre: "PDF/A-1b (ISO 19005-1)", parte: 1 },
  PDFA_2B: { nombre: "PDF/A-2b (ISO 19005-2)", parte: 2 },
};

export const MIME_PDF = "application/pdf";
export const MIME_IMAGEN_PRESERVACION = ["image/jpeg", "image/png"];
/** Tipo MIME → extensión que LibreOffice necesita para reconocer el documento. */
export const MIME_OFIMATICA: Record<string, string> = {
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

export type ConfiguracionPreservacionDatos = { activo: boolean; formato: FormatoPreservacion; imagenes: boolean; ofimatica: boolean; maxMb: number };

export function validarConfiguracionPreservacion(entrada: {
  activo: boolean;
  formato: string;
  imagenes: boolean;
  ofimatica: boolean;
  maxMb: string | number;
}): ConfiguracionPreservacionDatos {
  if (!(entrada.formato in FORMATOS)) throw new Error("El formato de preservación no es válido.");
  const maxMb = Number(entrada.maxMb);
  if (!Number.isInteger(maxMb) || maxMb < 1 || maxMb > 200) throw new Error("El tamaño máximo debe ser un número entero entre 1 y 200 MB.");
  return { activo: entrada.activo, formato: entrada.formato as FormatoPreservacion, imagenes: entrada.imagenes, ofimatica: entrada.ofimatica, maxMb };
}

export async function configuracionPreservacion(): Promise<ConfiguracionPreservacionDatos & { id: string; actualizadoEn: Date }> {
  const fila = await db.configuracionPreservacion.findUnique({ where: { id: "singleton" } });
  if (fila) return { ...fila, formato: (fila.formato in FORMATOS ? fila.formato : "PDFA_2B") as FormatoPreservacion };
  return { id: "singleton", activo: true, formato: "PDFA_2B", imagenes: true, ofimatica: true, maxMb: 25, actualizadoEn: new Date(0) };
}

/** Tipos MIME que la configuración vigente convierte. */
export function mimesConvertibles(config: Pick<ConfiguracionPreservacionDatos, "imagenes" | "ofimatica">): string[] {
  return [MIME_PDF, ...(config.imagenes ? MIME_IMAGEN_PRESERVACION : []), ...(config.ofimatica ? Object.keys(MIME_OFIMATICA) : [])];
}

/** Identifica un PDF que ya declara ser PDF/A en sus metadatos XMP (parte y nivel de conformidad). */
export function leerDeclaracionPdfA(bytes: Uint8Array | Buffer): { parte: number; conformidad: string } | null {
  const texto = Buffer.from(bytes).toString("latin1");
  const parte = /pdfaid:part\s*(?:=\s*["'](\d)["']|>\s*(\d)\s*<)/i.exec(texto);
  if (!parte) return null;
  const conf = /pdfaid:conformance\s*(?:=\s*["']([A-Za-z])["']|>\s*([A-Za-z])\s*<)/i.exec(texto);
  return { parte: Number(parte[1] ?? parte[2]), conformidad: (conf?.[1] ?? conf?.[2] ?? "").toUpperCase() };
}

export function etiquetaPdfA(d: { parte: number; conformidad: string }): string {
  return `PDF/A-${d.parte}${d.conformidad.toLowerCase()}`;
}

function escaparPostScript(texto: string) {
  return texto.replace(/[\\()]/g, (c) => `\\${c}`);
}

/** Programa PostScript que incorpora el perfil de color (intención de salida) que exige PDF/A. */
export function programaPdfA(perfilIcc: string): string {
  return `%!
[/_objdef {icc_PDFA} /type /stream /OBJ pdfmark
[{icc_PDFA} <</N 3>> /PUT pdfmark
[{icc_PDFA} (${escaparPostScript(perfilIcc)}) (r) file /PUT pdfmark
[/_objdef {OutputIntent_PDFA} /type /dict /OBJ pdfmark
[{OutputIntent_PDFA} <<
  /Type /OutputIntent
  /S /GTS_PDFA1
  /DestOutputProfile {icc_PDFA}
  /OutputConditionIdentifier (sRGB IEC61966-2.1)
  /Info (sRGB IEC61966-2.1)
>> /PUT pdfmark
[{Catalog} <</OutputIntents [ {OutputIntent_PDFA} ]>> /PUT pdfmark
`;
}

async function existeArchivo(ruta: string) {
  try {
    await access(ruta);
    return true;
  } catch {
    return false;
  }
}

/** Perfil sRGB que trae Ghostscript (o el indicado en PRESERVACION_PERFIL_ICC). */
export async function buscarPerfilIcc(): Promise<string | null> {
  const indicado = process.env.PRESERVACION_PERFIL_ICC?.trim();
  if (indicado && (await existeArchivo(indicado))) return indicado;
  const candidatos = ["/usr/share/color/icc/ghostscript/default_rgb.icc", "/usr/share/ghostscript/iccprofiles/default_rgb.icc"];
  try {
    for (const version of (await readdir("/usr/share/ghostscript")).sort().reverse()) candidatos.unshift(`/usr/share/ghostscript/${version}/iccprofiles/default_rgb.icc`);
  } catch {
    /* sin carpeta de Ghostscript */
  }
  for (const c of candidatos) if (await existeArchivo(c)) return c;
  return null;
}

export type HerramientasPreservacion = {
  ghostscript: { disponible: boolean; version: string | null };
  libreoffice: { disponible: boolean; version: string | null };
  perfilIcc: boolean;
  /** Se puede generar PDF/A de PDF e imágenes. */
  listo: boolean;
  motivo: string | null;
};

let cacheHerramientas: { en: number; valor: HerramientasPreservacion } | null = null;

/** Revisa que el servidor tenga Ghostscript, su perfil de color y, si lo hay, LibreOffice. */
export async function revisarHerramientasPreservacion(): Promise<HerramientasPreservacion> {
  if (cacheHerramientas && Date.now() - cacheHerramientas.en < 60_000) return cacheHerramientas.valor;
  const sondear = async (comando: string, args: string[]) => {
    try {
      const r = await ejecutar(comando, args, { timeout: 30_000 });
      return (r.stdout || r.stderr).split(/\r?\n/)[0]?.trim() || comando;
    } catch {
      return null;
    }
  };
  const [gs, lo, icc] = await Promise.all([sondear("gs", ["--version"]), sondear("soffice", ["--version"]), buscarPerfilIcc()]);
  const listo = gs !== null && icc !== null;
  const valor: HerramientasPreservacion = {
    ghostscript: { disponible: gs !== null, version: gs },
    libreoffice: { disponible: lo !== null, version: lo },
    perfilIcc: icc !== null,
    listo,
    motivo:
      gs === null
        ? "El servidor no tiene instalado el generador de PDF/A (Ghostscript)."
        : icc === null
          ? "Falta el perfil de color que exige el formato PDF/A (incluido en Ghostscript)."
          : null,
  };
  cacheHerramientas = { en: Date.now(), valor };
  return valor;
}

function opcionesComando() {
  return { timeout: PLAZO_COMANDO_MS, maxBuffer: 16 * 1024 * 1024 };
}

/** Pasa un PDF a PDF/A con Ghostscript (colores en RGB, fuentes incrustadas, metadatos XMP y perfil de color). */
export async function generarPdfA(pdf: Buffer, formato: FormatoPreservacion): Promise<Buffer> {
  const perfil = await buscarPerfilIcc();
  if (!perfil) throw new Error("Falta el perfil de color para generar PDF/A.");
  const dir = await mkdtemp(path.join(tmpdir(), "sic-pdfa-"));
  try {
    const entrada = path.join(dir, "entrada.pdf");
    const salida = path.join(dir, "salida.pdf");
    const programa = path.join(dir, "pdfa.ps");
    await writeFile(entrada, pdf);
    await writeFile(programa, programaPdfA(perfil));
    await ejecutar(
      "nice",
      [
        "-n", "15", "gs",
        `-dPDFA=${FORMATOS[formato].parte}`,
        "-dBATCH", "-dNOPAUSE", "-dQUIET", "-dNOOUTERSAVE",
        "-sColorConversionStrategy=RGB",
        "-sProcessColorModel=DeviceRGB",
        "-dPDFACompatibilityPolicy=1",
        "-sDEVICE=pdfwrite",
        `-sOutputFile=${salida}`,
        programa,
        entrada,
      ],
      opcionesComando()
    );
    return await readFile(salida);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Una imagen JPEG o PNG pasa a un PDF de una página con el tamaño real de la imagen (150 ppp). */
export async function imagenAPdf(bytes: Buffer, mimeType: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const imagen = mimeType === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const escala = 72 / 150;
  const ancho = Math.min(imagen.width * escala, 14_400);
  const alto = Math.min(imagen.height * escala, 14_400);
  const pagina = doc.addPage([ancho, alto]);
  pagina.drawImage(imagen, { x: 0, y: 0, width: ancho, height: alto });
  return Buffer.from(await doc.save());
}

/** Un documento de ofimática (Word, Excel) pasa a PDF con LibreOffice, sin interfaz gráfica. */
export async function ofimaticaAPdf(bytes: Buffer, extension: string): Promise<Buffer> {
  const dir = await mkdtemp(path.join(tmpdir(), "sic-oficina-"));
  try {
    const entrada = path.join(dir, `documento.${extension}`);
    await writeFile(entrada, bytes);
    await ejecutar(
      "nice",
      ["-n", "15", "soffice", `-env:UserInstallation=file://${path.join(dir, "perfil")}`, "--headless", "--norestore", "--convert-to", "pdf", "--outdir", dir, entrada],
      { ...opcionesComando(), env: { ...process.env, HOME: dir } }
    );
    return await readFile(path.join(dir, "documento.pdf"));
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export type ResultadoConversion =
  | { estado: "CONVERTIDO"; pdfa: Buffer; formatoOrigen: string; paginas: number | null }
  | { estado: "YA_PDFA"; formatoOrigen: string; declarado: string }
  | { estado: "SIN_CONVERSION"; formatoOrigen: string; motivo: string };

function formatoDeOrigen(mimeType: string): string {
  if (mimeType === MIME_PDF) return "PDF";
  if (mimeType === "image/jpeg") return "JPEG";
  if (mimeType === "image/png") return "PNG";
  return (MIME_OFIMATICA[mimeType] ?? mimeType).toUpperCase();
}

async function contarPaginas(pdf: Buffer): Promise<number | null> {
  try {
    return (await PDFDocument.load(pdf, { updateMetadata: false, ignoreEncryption: true })).getPageCount();
  } catch {
    return null;
  }
}

/** Convierte un documento a PDF/A. El resultado se comprueba: debe declarar el formato pedido y conservar las páginas. */
export async function convertirAPdfA(
  bytes: Buffer,
  mimeType: string,
  config: Pick<ConfiguracionPreservacionDatos, "formato" | "imagenes" | "ofimatica" | "maxMb">
): Promise<ResultadoConversion> {
  const formatoOrigen = formatoDeOrigen(mimeType);
  if (bytes.length > config.maxMb * 1024 * 1024) {
    return { estado: "SIN_CONVERSION", formatoOrigen, motivo: `El documento supera el tamaño máximo configurado (${config.maxMb} MB).` };
  }
  let pdf: Buffer;
  if (mimeType === MIME_PDF) {
    const declarado = leerDeclaracionPdfA(bytes);
    if (declarado && declarado.parte >= 1) return { estado: "YA_PDFA", formatoOrigen, declarado: etiquetaPdfA(declarado) };
    pdf = bytes;
  } else if (MIME_IMAGEN_PRESERVACION.includes(mimeType)) {
    if (!config.imagenes) return { estado: "SIN_CONVERSION", formatoOrigen, motivo: "La conversión de imágenes está desactivada." };
    pdf = await imagenAPdf(bytes, mimeType);
  } else if (MIME_OFIMATICA[mimeType]) {
    if (!config.ofimatica) return { estado: "SIN_CONVERSION", formatoOrigen, motivo: "La conversión de documentos de ofimática está desactivada." };
    pdf = await ofimaticaAPdf(bytes, MIME_OFIMATICA[mimeType]);
  } else {
    return { estado: "SIN_CONVERSION", formatoOrigen, motivo: "Este tipo de archivo no tiene conversión a PDF/A." };
  }
  const paginasOrigen = await contarPaginas(pdf);
  const pdfa = await generarPdfA(pdf, config.formato);
  const declarado = leerDeclaracionPdfA(pdfa);
  if (!declarado || declarado.parte !== FORMATOS[config.formato].parte) throw new Error("La copia generada no declara el formato de preservación pedido.");
  const paginas = await contarPaginas(pdfa);
  if (paginasOrigen !== null && paginas !== null && paginas !== paginasOrigen) throw new Error(`La copia tiene ${paginas} página(s) y el documento ${paginasOrigen}; no se conserva.`);
  return { estado: "CONVERTIDO", pdfa, formatoOrigen, paginas };
}

type Pendiente = { origen: OrigenCopia; id: string; storagePath: string; mimeType: string; nombre: string };

/** Condición SQL de «documento sin copia de preservación» para la tabla y el origen dados. */
function condicionPendiente(alias: string, origen: OrigenCopia, mimes: string[]) {
  return Prisma.sql`${Prisma.raw(alias)}."mimeType" = ANY(${mimes})
    AND NOT EXISTS (
      SELECT 1 FROM "CopiaPreservacion" c
      WHERE c.origen = ${origen} AND c."documentoId" = ${Prisma.raw(alias)}.id
        AND (c.estado <> 'ERROR' OR c.intentos >= ${INTENTOS_MAXIMOS})
    )`;
}

/** Documentos que esperan su copia de preservación, del más reciente al más antiguo. */
export async function documentosPendientesPreservacion(limite: number, mimes: string[]): Promise<Pendiente[]> {
  return db.$queryRaw<Pendiente[]>`
    SELECT origen, id, "storagePath", "mimeType", nombre FROM (
      SELECT 'RADICADO' AS origen, d.id, d."storagePath", d."mimeType", d.nombre, d."createdAt"
        FROM "ComunicacionDocumento" d WHERE ${condicionPendiente("d", "RADICADO", mimes)}
      UNION ALL
      SELECT 'EXPEDIENTE' AS origen, a.id, a."storagePath", a."mimeType", a.nombre, a."createdAt"
        FROM "DocumentoArchivo" a WHERE a."retiradoEn" IS NULL AND ${condicionPendiente("a", "EXPEDIENTE", mimes)}
    ) t
    ORDER BY "createdAt" DESC
    LIMIT ${limite}`;
}

export async function contarPendientesPreservacion(mimes: string[]): Promise<number> {
  const [fila] = await db.$queryRaw<{ n: bigint }[]>`
    SELECT
      (SELECT count(*) FROM "ComunicacionDocumento" d WHERE ${condicionPendiente("d", "RADICADO", mimes)}) +
      (SELECT count(*) FROM "DocumentoArchivo" a WHERE a."retiradoEn" IS NULL AND ${condicionPendiente("a", "EXPEDIENTE", mimes)}) AS n`;
  return Number(fila?.n ?? 0);
}

async function registrarCopia(
  origen: OrigenCopia,
  documentoId: string,
  datos: {
    estado: EstadoCopia;
    formatoOrigen?: string | null;
    formato?: string | null;
    storagePath?: string | null;
    hashSha256?: string | null;
    tamanoBytes?: number | null;
    paginas?: number | null;
    duracionMs: number;
    motivo?: string | null;
  }
) {
  const fila = {
    estado: datos.estado,
    formatoOrigen: datos.formatoOrigen ?? null,
    formato: datos.formato ?? null,
    storagePath: datos.storagePath ?? null,
    hashSha256: datos.hashSha256 ?? null,
    tamanoBytes: datos.tamanoBytes ?? null,
    paginas: datos.paginas ?? null,
    duracionMs: datos.duracionMs,
    motivo: datos.motivo ?? null,
    procesadoEn: new Date(),
  };
  await db.copiaPreservacion.upsert({
    where: { origen_documentoId: { origen, documentoId } },
    create: { origen, documentoId, intentos: 1, ...fila },
    update: { intentos: { increment: 1 }, ...fila },
  });
}

/** Texto para la pantalla: un fallo de una herramienta del servidor no muestra la línea de comandos. */
function mensajeDeError(e: unknown): string {
  const texto = e instanceof Error ? e.message : String(e);
  if (/^Command failed/i.test(texto)) return "El archivo no se pudo convertir: puede estar dañado, protegido con contraseña o tener un formato no admitido.";
  return texto.slice(0, 500);
}

/** Procesa un documento: genera su copia PDF/A, la guarda y registra el resultado. */
export async function procesarDocumentoPreservacion(
  doc: Pendiente,
  config: Pick<ConfiguracionPreservacionDatos, "formato" | "imagenes" | "ofimatica" | "maxMb">,
  herramientas: HerramientasPreservacion
): Promise<EstadoCopia> {
  const inicio = Date.now();
  let rutaCopia: string | null = null;
  try {
    if (doc.mimeType in MIME_OFIMATICA && !herramientas.libreoffice.disponible) {
      throw new Error("El servidor no tiene instalado LibreOffice, necesario para convertir documentos de ofimática.");
    }
    const bytes = await descargarDocumento(doc.storagePath);
    const r = await convertirAPdfA(bytes, doc.mimeType, config);
    if (r.estado === "YA_PDFA") {
      await registrarCopia(doc.origen, doc.id, { estado: "YA_PDFA", formatoOrigen: r.formatoOrigen, formato: r.declarado, duracionMs: Date.now() - inicio });
      return "YA_PDFA";
    }
    if (r.estado === "SIN_CONVERSION") {
      await registrarCopia(doc.origen, doc.id, { estado: "SIN_CONVERSION", formatoOrigen: r.formatoOrigen, duracionMs: Date.now() - inicio, motivo: r.motivo });
      return "SIN_CONVERSION";
    }
    rutaCopia = await uploadDocumentoNuevo(`Preservacion/${doc.origen}/${doc.id}.pdf`, r.pdfa, MIME_PDF);
    await registrarCopia(doc.origen, doc.id, {
      estado: "CONVERTIDO",
      formatoOrigen: r.formatoOrigen,
      formato: FORMATOS[config.formato].nombre.split(" ")[0],
      storagePath: rutaCopia,
      hashSha256: createHash("sha256").update(r.pdfa).digest("hex"),
      tamanoBytes: r.pdfa.length,
      paginas: r.paginas,
      duracionMs: Date.now() - inicio,
    });
    return "CONVERTIDO";
  } catch (e) {
    if (rutaCopia) await deleteDocumento(rutaCopia).catch(() => {});
    const codigo = e && typeof e === "object" && "code" in e ? (e as { code?: unknown }).code : null;
    const motivo =
      codigo === "ENOENT"
        ? "No se encontró el archivo en el almacenamiento de documentos."
        : e && typeof e === "object" && "killed" in e && (e as { killed?: boolean }).killed
          ? "La conversión superó el tiempo máximo."
          : mensajeDeError(e);
    await registrarCopia(doc.origen, doc.id, { estado: "ERROR", duracionMs: Date.now() - inicio, motivo }).catch(() => {});
    return "ERROR";
  }
}

export type ResultadoLotePreservacion = {
  ok: boolean;
  motivo?: string;
  procesados: number;
  convertidos: number;
  yaPdfa: number;
  sinConversion: number;
  errores: number;
  pendientes: number;
};

let enCurso: Promise<ResultadoLotePreservacion> | null = null;

/** Hay un lote en curso en este servidor. */
export function preservacionEnCurso() {
  return enCurso !== null;
}

/**
 * Procesa documentos pendientes hasta agotar el plazo o el límite. Un solo lote a la vez: si ya hay uno en curso,
 * devuelve ese. Registra la ejecución solo cuando procesó algo.
 */
export function procesarPendientesPreservacion(opciones: { plazoMs?: number; limite?: number; origen?: "programado" | "manual"; usuarioId?: string | null } = {}) {
  if (enCurso) return enCurso;
  enCurso = lote(opciones).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

async function lote({ plazoMs = 240_000, limite = 40, origen = "programado", usuarioId = null }: { plazoMs?: number; limite?: number; origen?: "programado" | "manual"; usuarioId?: string | null }): Promise<ResultadoLotePreservacion> {
  const vacio = { procesados: 0, convertidos: 0, yaPdfa: 0, sinConversion: 0, errores: 0, pendientes: 0 };
  const config = await configuracionPreservacion();
  if (!config.activo) return { ok: true, motivo: "La conversión a PDF/A está desactivada.", ...vacio };
  const herramientas = await revisarHerramientasPreservacion();
  if (!herramientas.listo) return { ok: false, motivo: herramientas.motivo ?? "Herramientas no disponibles.", ...vacio };

  // Sin LibreOffice no se intentan los documentos de ofimática: quedan pendientes hasta que se instale.
  const mimes = mimesConvertibles({ imagenes: config.imagenes, ofimatica: config.ofimatica && herramientas.libreoffice.disponible });
  const inicio = new Date();
  const r = { ...vacio };
  const fin = Date.now() + plazoMs;
  for (const doc of await documentosPendientesPreservacion(limite, mimes)) {
    if (Date.now() > fin) break;
    const estado = await procesarDocumentoPreservacion(doc, config, herramientas);
    r.procesados++;
    if (estado === "CONVERTIDO") r.convertidos++;
    else if (estado === "YA_PDFA") r.yaPdfa++;
    else if (estado === "SIN_CONVERSION") r.sinConversion++;
    else r.errores++;
  }
  r.pendientes = await contarPendientesPreservacion(mimes).catch(() => 0);
  if (r.procesados > 0) {
    await db.ejecucionProceso
      .create({
        data: {
          proceso: PROCESO_PRESERVACION,
          origen,
          ejecutadoPorId: usuarioId,
          inicio,
          fin: new Date(),
          ok: r.errores === 0,
          resumen: `${r.procesados} documento(s): ${r.convertidos} copia(s) generada(s), ${r.yaPdfa} ya eran PDF/A, ${r.sinConversion} sin conversión, ${r.errores} con error. Quedan ${r.pendientes} pendiente(s).`,
        },
      })
      .catch(() => {});
  }
  return { ok: true, ...r };
}

/** Lanza un lote en segundo plano (después de cargar un documento). No espera ni falla. */
export function programarPreservacion() {
  if (process.env.VITEST) return;
  setTimeout(() => {
    procesarPendientesPreservacion({ limite: 10 }).catch((e) => console.error("Conversión a PDF/A:", e));
  }, 8_000);
}
