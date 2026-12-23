import crypto from "crypto";
import { createReadStream, createWriteStream } from "fs";
import fs from "fs/promises";
import path from "path";
import { pipeline } from "stream/promises";
import { createGzip } from "zlib";
import { db } from "@/lib/db";
import { almacenLocal } from "@/lib/almacen";

/**
 * Copias de seguridad propias del SGDEA (MoReq 6.15, 6.16 y 6.38 para el módulo).
 *
 * Cada copia es una carpeta <SGDEA_RESPALDO_DIR>/AAAAMMDD-HHMMSS/ con:
 *   datos/<Tabla>.ndjson.gz   una fila JSON por línea, solo de las tablas del SGDEA
 *   documentos/<ruta>         los documentos del SGDEA en el NAS (Correspondencia/ y SGDEA/)
 *   manifiesto.json           fecha, tablas y filas, documentos, tamaños y la huella SHA-256 de cada archivo
 * Es incremental: los documentos que no cambiaron desde la copia anterior se enlazan (no ocupan espacio de nuevo).
 * Solo respalda el SGDEA: el respaldo general de la plataforma (base completa y servidor) es otro proceso.
 */

export const PROCESO_RESPALDO_SGDEA = "sgdea-respaldo";

/** Tablas del SGDEA y, si comparten tabla con otros módulos, el filtro de las filas que son del SGDEA. */
export const TABLAS_SGDEA: { tabla: string; donde?: string }[] = [
  { tabla: "Dependencia" },
  { tabla: "SerieDocumental" },
  { tabla: "SubserieDocumental" },
  { tabla: "TipoDocumental" },
  { tabla: "CampoMetadato" },
  { tabla: "TerminoControlado" },
  { tabla: "PlantillaDocumento" },
  { tabla: "ConsecutivoRadicado" },
  { tabla: "Comunicacion" },
  { tabla: "ComunicacionDocumento" },
  { tabla: "Distribucion" },
  { tabla: "ActaEliminacion" },
  { tabla: "ExpedienteDocumental" },
  { tabla: "PrestamoExpediente" },
  { tabla: "DocumentoArchivo" },
  { tabla: "Firma", donde: `"comunicacionId" IS NOT NULL OR "documentoArchivoId" IS NOT NULL` },
  { tabla: "SolicitudFirma", donde: `"comunicacionId" IS NOT NULL OR "documentoArchivoId" IS NOT NULL` },
  { tabla: "AuditoriaDoc" },
  { tabla: "RequisitoMoreq" },
  { tabla: "BorradorMemorando" },
];

/** Carpetas del SGDEA dentro de <ALMACEN_LOCAL_DIR>/documentos/. */
export const CARPETAS_SGDEA = ["Correspondencia", "SGDEA"];

export function carpetaRespaldos(): string {
  return process.env.SGDEA_RESPALDO_DIR?.trim() || "/var/backups/sgdea";
}

/** Días que se guardan las copias (SGDEA_RESPALDO_RETENCION_DIAS, 10 por omisión). */
export function retencionDias(): number {
  const n = Number(process.env.SGDEA_RESPALDO_RETENCION_DIAS);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 10;
}

export const MINIMO_COPIAS = 3;

export type ProgresoCopia = {
  inicio: string;
  fase: "tablas" | "documentos" | "cierre";
  tablas: number;
  tablasTotal: number;
  documentos: number;
  documentosTotal: number;
};

/** Avance de la copia en curso (se guarda en el candado de la carpeta), o null si no hay ninguna. */
export async function progresoCopia(): Promise<ProgresoCopia | null> {
  const candado = path.join(carpetaRespaldos(), ".en-curso");
  const st = await fs.stat(candado).catch(() => null);
  if (!st || Date.now() - st.mtimeMs > 3 * 3600_000) return null;
  try {
    const p = JSON.parse(await fs.readFile(candado, "utf8")) as ProgresoCopia;
    return p && typeof p.fase === "string" ? p : null;
  } catch {
    return { inicio: st.mtime.toISOString(), fase: "tablas", tablas: 0, tablasTotal: TABLAS_SGDEA.length, documentos: 0, documentosTotal: 0 };
  }
}
const NOMBRE_COPIA = /^\d{8}-\d{6}$/;

export type ArchivoManifiesto = { ruta: string; bytes: number; sha256: string };
export type Manifiesto = {
  version: 1;
  modulo: "SGDEA";
  fecha: string;
  origen: "programado" | "manual";
  tablas: { tabla: string; filas: number }[];
  documentos: number;
  bytesDocumentos: number;
  enlazados: number;
  /** Bytes que esta copia ocupa de verdad (lo que no se enlazó a la anterior). */
  bytesNuevos?: number;
  archivos: ArchivoManifiesto[];
};

export type ResumenCopia = {
  nombre: string;
  fecha: string;
  origen: string;
  filas: number;
  tablas: number;
  documentos: number;
  bytes: number;
  bytesNuevos: number | null;
};

function nombreCopia(d = new Date()): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const v = (t: string) => p.find((x) => x.type === t)!.value;
  return `${v("year")}${v("month")}${v("day")}-${v("hour")}${v("minute")}${v("second")}`;
}

async function huella(archivo: string): Promise<string> {
  const h = crypto.createHash("sha256");
  await pipeline(createReadStream(archivo), h);
  return h.digest("hex");
}

async function* recorrer(raiz: string, relativa = ""): AsyncGenerator<string> {
  let entradas;
  try {
    entradas = await fs.readdir(path.join(raiz, relativa), { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entradas) {
    const rel = relativa ? `${relativa}/${e.name}` : e.name;
    if (e.isDirectory()) yield* recorrer(raiz, rel);
    else if (e.isFile()) yield rel;
  }
}

async function exportarTabla(tabla: string, donde: string | undefined, destino: string): Promise<number> {
  const LOTE = 2000;
  const gz = createGzip();
  const salida = createWriteStream(destino, { mode: 0o600 });
  const fin = pipeline(gz, salida);
  let filas = 0;
  // Se pagina por ctid para no cargar la tabla completa en memoria.
  let desde = "(0,0)";
  for (;;) {
    const lote = await db.$queryRawUnsafe<{ fila: unknown; pos: string }[]>(
      `SELECT row_to_json(t) AS fila, t.ctid::text AS pos FROM "${tabla}" t WHERE t.ctid > $1::tid${donde ? ` AND (${donde})` : ""} ORDER BY t.ctid LIMIT ${LOTE}`,
      desde
    );
    for (const r of lote) {
      if (!gz.write(JSON.stringify(r.fila) + "\n")) await new Promise((ok) => gz.once("drain", ok));
    }
    filas += lote.length;
    if (lote.length < LOTE) break;
    desde = lote[lote.length - 1]!.pos;
  }
  gz.end();
  await fin;
  return filas;
}

async function leerManifiesto(carpeta: string): Promise<Manifiesto | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(carpeta, "manifiesto.json"), "utf8")) as Manifiesto;
  } catch {
    return null;
  }
}

export async function listarCopias(): Promise<ResumenCopia[]> {
  const base = carpetaRespaldos();
  let nombres: string[] = [];
  try {
    nombres = (await fs.readdir(base)).filter((n) => NOMBRE_COPIA.test(n)).sort().reverse();
  } catch {
    return [];
  }
  const copias: ResumenCopia[] = [];
  for (const nombre of nombres) {
    const m = await leerManifiesto(path.join(base, nombre));
    if (!m) continue;
    copias.push({
      nombre,
      fecha: m.fecha,
      origen: m.origen,
      filas: m.tablas.reduce((s, t) => s + t.filas, 0),
      tablas: m.tablas.length,
      documentos: m.documentos,
      bytes: m.archivos.reduce((s, a) => s + a.bytes, 0),
      bytesNuevos: m.bytesNuevos ?? null,
    });
  }
  return copias;
}

export type EstadoCarpeta = { carpeta: string; existe: boolean; escribible: boolean; libresMb: number | null; totalMb: number | null };

/** Espacio libre y total (MB) del disco donde está una ruta. */
export async function espacioEn(ruta: string): Promise<{ libresMb: number; totalMb: number } | null> {
  try {
    const s = await fs.statfs(ruta);
    return { libresMb: Math.round((s.bavail * s.bsize) / 1048576), totalMb: Math.round((s.blocks * s.bsize) / 1048576) };
  } catch {
    return null;
  }
}

export async function estadoCarpeta(): Promise<EstadoCarpeta> {
  const carpeta = carpetaRespaldos();
  const r: EstadoCarpeta = { carpeta, existe: false, escribible: false, libresMb: null, totalMb: null };
  try {
    await fs.access(carpeta);
    r.existe = true;
    await fs.access(carpeta, (await import("fs")).constants.W_OK);
    r.escribible = true;
    const e = await espacioEn(carpeta);
    if (e) Object.assign(r, e);
  } catch {}
  return r;
}

export type ResultadoCopia = { ok: boolean; mensaje: string; nombre?: string };

/** Hace una copia. Un candado en la carpeta impide que corran dos a la vez. */
export async function hacerCopiaSgdea(origen: "programado" | "manual"): Promise<ResultadoCopia> {
  const base = carpetaRespaldos();
  const estado = await estadoCarpeta();
  if (!estado.escribible) return { ok: false, mensaje: `La carpeta de copias ${base} no existe o la plataforma no puede escribir en ella.` };
  const raizNas = almacenLocal();
  if (!raizNas) return { ok: false, mensaje: "El almacenamiento de documentos no está configurado." };

  const candado = path.join(base, ".en-curso");
  const progreso: ProgresoCopia = { inicio: new Date().toISOString(), fase: "tablas", tablas: 0, tablasTotal: TABLAS_SGDEA.length, documentos: 0, documentosTotal: 0 };
  try {
    const h = await fs.open(candado, "wx");
    await h.writeFile(JSON.stringify(progreso));
    await h.close();
  } catch {
    const st = await fs.stat(candado).catch(() => null);
    if (st && Date.now() - st.mtimeMs < 3 * 3600_000) return { ok: false, mensaje: "Ya hay una copia del SGDEA en curso. Espere a que termine." };
    await fs.writeFile(candado, JSON.stringify(progreso));
  }
  // El avance se escribe en el candado como máximo una vez por segundo; la pantalla lo consulta en vivo.
  let ultimoAviso = 0;
  const avisar = async (forzar = false) => {
    if (!forzar && Date.now() - ultimoAviso < 1000) return;
    ultimoAviso = Date.now();
    await fs.writeFile(candado, JSON.stringify(progreso)).catch(() => {});
  };

  const nombre = nombreCopia();
  const temporal = path.join(base, `.tmp-${nombre}`);
  const destino = path.join(base, nombre);
  try {
    const anteriores = (await fs.readdir(base)).filter((n) => NOMBRE_COPIA.test(n)).sort();
    const previa = anteriores.length ? path.join(base, anteriores[anteriores.length - 1]!) : null;
    const huellasPrevias = new Map<string, ArchivoManifiesto>();
    if (previa) for (const a of (await leerManifiesto(previa))?.archivos ?? []) huellasPrevias.set(a.ruta, a);

    await fs.mkdir(path.join(temporal, "datos"), { recursive: true, mode: 0o700 });
    const archivos: ArchivoManifiesto[] = [];
    const tablas: Manifiesto["tablas"] = [];
    for (const t of TABLAS_SGDEA) {
      const rel = `datos/${t.tabla}.ndjson.gz`;
      const filas = await exportarTabla(t.tabla, t.donde, path.join(temporal, rel));
      tablas.push({ tabla: t.tabla, filas });
      const abs = path.join(temporal, rel);
      archivos.push({ ruta: rel, bytes: (await fs.stat(abs)).size, sha256: await huella(abs) });
      progreso.tablas++;
      await avisar();
    }

    let documentos = 0;
    let bytesDocumentos = 0;
    let enlazados = 0;
    let bytesNuevos = archivos.reduce((s, a) => s + a.bytes, 0);
    const raizDocs = path.join(raizNas, "documentos");
    const pendientes: string[] = [];
    for (const carpeta of CARPETAS_SGDEA) for await (const rel of recorrer(raizDocs, carpeta)) pendientes.push(rel);
    progreso.fase = "documentos";
    progreso.documentosTotal = pendientes.length;
    await avisar(true);
    {
      for (const rel of pendientes) {
        const origenAbs = path.join(raizDocs, rel);
        const ruta = `documentos/${rel}`;
        const destinoAbs = path.join(temporal, ruta);
        await fs.mkdir(path.dirname(destinoAbs), { recursive: true, mode: 0o700 });
        const st = await fs.stat(origenAbs);
        const sha = await huella(origenAbs);
        const antes = huellasPrevias.get(ruta);
        let enlazado = false;
        if (previa && antes && antes.sha256 === sha && antes.bytes === st.size) {
          enlazado = await fs.link(path.join(previa, ruta), destinoAbs).then(() => true, () => false);
        }
        if (!enlazado) {
          await fs.copyFile(origenAbs, destinoAbs);
          await fs.chmod(destinoAbs, 0o600);
          bytesNuevos += st.size;
        } else enlazados++;
        archivos.push({ ruta, bytes: st.size, sha256: sha });
        documentos++;
        bytesDocumentos += st.size;
        progreso.documentos = documentos;
        await avisar();
      }
    }
    progreso.fase = "cierre";
    await avisar(true);

    const manifiesto: Manifiesto = { version: 1, modulo: "SGDEA", fecha: new Date().toISOString(), origen, tablas, documentos, bytesDocumentos, enlazados, bytesNuevos, archivos };
    await fs.writeFile(path.join(temporal, "manifiesto.json"), JSON.stringify(manifiesto, null, 1), { mode: 0o600 });
    await fs.rename(temporal, destino);
    // La copia ya quedó completa: si una vencida no se puede borrar, se informa, pero la copia no cuenta como fallida.
    const sinBorrar = await aplicarRetencion(base).catch((err) => [err instanceof Error ? err.message : String(err)]);
    const filas = tablas.reduce((s, t) => s + t.filas, 0);
    return {
      ok: true,
      nombre,
      mensaje: `Copia ${nombre}: ${tablas.length} tablas (${filas} filas) y ${documentos} documentos (${(bytesDocumentos / 1048576).toFixed(1)} MB; ${enlazados} sin cambios desde la copia anterior).${sinBorrar.length ? ` No se pudieron borrar ${sinBorrar.length} copia(s) vencida(s), revise los permisos de su carpeta: ${sinBorrar.join(", ")}.` : ""}`,
    };
  } catch (err) {
    await fs.rm(temporal, { recursive: true, force: true }).catch(() => {});
    return { ok: false, mensaje: `No se pudo hacer la copia del SGDEA: ${err instanceof Error ? err.message : String(err)}` };
  } finally {
    await fs.rm(candado, { force: true }).catch(() => {});
  }
}

/** Borra las copias vencidas y devuelve las que no se pudieron borrar. */
export async function aplicarRetencion(base: string): Promise<string[]> {
  const sinBorrar: string[] = [];
  const copias = (await fs.readdir(base)).filter((n) => NOMBRE_COPIA.test(n)).sort().reverse();
  const limite = Date.now() - retencionDias() * 86_400_000;
  for (const n of copias.slice(MINIMO_COPIAS)) {
    const st = await fs.stat(path.join(base, n)).catch(() => null);
    if (!st || st.mtimeMs >= limite) continue;
    await fs.rm(path.join(base, n), { recursive: true, force: true }).catch(() => sinBorrar.push(n));
  }
  return sinBorrar;
}

export type ResultadoVerificacion = { ok: boolean; revisados: number; danados: string[]; faltantes: string[] };

/** Recalcula la huella de cada archivo de una copia y la compara con su manifiesto. */
export async function verificarCopia(nombre: string): Promise<ResultadoVerificacion> {
  if (!NOMBRE_COPIA.test(nombre)) throw new Error("Copia no válida.");
  const carpeta = path.join(carpetaRespaldos(), nombre);
  const m = await leerManifiesto(carpeta);
  if (!m) throw new Error("La copia no tiene manifiesto.");
  const danados: string[] = [];
  const faltantes: string[] = [];
  for (const a of m.archivos) {
    const abs = path.join(carpeta, a.ruta);
    const sha = await huella(abs).catch(() => null);
    if (sha === null) faltantes.push(a.ruta);
    else if (sha !== a.sha256) danados.push(a.ruta);
  }
  return { ok: danados.length === 0 && faltantes.length === 0, revisados: m.archivos.length, danados, faltantes };
}

export type ResultadoReposicion = { revisados: number; repuestos: string[]; distintos: string[] };

/**
 * Recuperación de documentos: compara los documentos del SGDEA en el NAS con una copia y repone los que
 * faltan. Los que existen con contenido distinto solo se informan (nunca se sobrescribe un archivo del NAS).
 */
export async function reponerDocumentos(nombre: string, aplicar: boolean): Promise<ResultadoReposicion> {
  if (!NOMBRE_COPIA.test(nombre)) throw new Error("Copia no válida.");
  const raizNas = almacenLocal();
  if (!raizNas) throw new Error("El almacenamiento de documentos no está configurado.");
  const carpeta = path.join(carpetaRespaldos(), nombre);
  const m = await leerManifiesto(carpeta);
  if (!m) throw new Error("La copia no tiene manifiesto.");
  const repuestos: string[] = [];
  const distintos: string[] = [];
  const docs = m.archivos.filter((a) => a.ruta.startsWith("documentos/"));
  for (const a of docs) {
    const enNas = path.join(raizNas, a.ruta);
    const sha = await huella(enNas).catch(() => null);
    if (sha === null) {
      if (aplicar) {
        await fs.mkdir(path.dirname(enNas), { recursive: true });
        await fs.copyFile(path.join(carpeta, a.ruta), enNas, (await import("fs")).constants.COPYFILE_EXCL);
      }
      repuestos.push(a.ruta.slice("documentos/".length));
    } else if (sha !== a.sha256) {
      distintos.push(a.ruta.slice("documentos/".length));
    }
  }
  return { revisados: docs.length, repuestos, distintos };
}

export async function ultimaEjecucionSgdea() {
  return db.ejecucionProceso.findMany({ where: { proceso: PROCESO_RESPALDO_SGDEA }, orderBy: { inicio: "desc" }, take: 15 });
}
