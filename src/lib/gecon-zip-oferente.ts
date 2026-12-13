/**
 * Lectura del ZIP que el oferente de un CPS envía a la Unidad Gestora. Corre en el navegador (nada se sube al
 * leerlo): deja solo los PDF, sin carpetas ni archivos ocultos, y propone la casilla de cada uno por su nombre fijo
 * (gecon-archivos-oferente.ts). Cada archivo se carga después, uno a uno, cuando la Unidad Gestora lo confirma.
 */

import { archivoOferentePorNombre } from "@/lib/gecon-archivos-oferente";
import { sha256Hex } from "@/lib/uploads-client";

/** Topes para no colgar el navegador con un ZIP enorme o malicioso. */
export const ZIP_MAXIMO_BYTES = 100 * 1024 * 1024;
export const PDF_MAXIMO_BYTES = 40 * 1024 * 1024;
export const MAXIMO_ARCHIVOS = 60;

/** Casilla del oferente en la que el usuario puede cargar, con cuántos archivos tiene ya. */
export type CasillaZip = { clave: string; nombre: string; archivos: number };

export type ArchivoDelZip = {
  id: string;
  /** Nombre del archivo dentro del ZIP, sin carpetas. */
  nombre: string;
  archivo: File;
  huella: string | null;
  /** Casilla elegida ("" si falta elegirla). */
  ranura: string;
  /** Casilla que propone el nombre del archivo, si es una de las que el usuario puede cargar. */
  sugerida: string | null;
  /** Nombre de otro archivo del mismo ZIP con idéntico contenido. */
  repetidoDe: string | null;
};

export type Ignorado = { nombre: string; motivo: string };

/** Tamaño legible: "850 KB", "1,4 MB". */
export function megas(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-CO")} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-CO", { maximumFractionDigits: 1 })} MB`;
}

function nombreBase(ruta: string): string {
  return ruta.slice(ruta.lastIndexOf("/") + 1);
}

/** Un PDF empieza con "%PDF-" (se admite basura antes, dentro del primer kilobyte, como los lectores). */
export async function esPdf(blob: Blob): Promise<boolean> {
  const inicio = new Uint8Array(await blob.slice(0, 1024).arrayBuffer());
  for (let i = 0; i + 4 < inicio.length; i++) {
    if (inicio[i] === 0x25 && inicio[i + 1] === 0x50 && inicio[i + 2] === 0x44 && inicio[i + 3] === 0x46 && inicio[i + 4] === 0x2d) return true;
  }
  return false;
}

function esBasuraDelSistema(ruta: string, nombre: string): boolean {
  return !nombre || ruta.startsWith("__MACOSX/") || nombre.startsWith(".") || nombre.startsWith("~$") || /^(thumbs\.db|desktop\.ini)$/i.test(nombre);
}

/**
 * Abre el ZIP y devuelve sus PDF ordenados por nombre, con la casilla propuesta (solo entre `casillas`, las que el
 * usuario puede cargar), y la lista de lo que no se puede cargar con el motivo. Un archivo repetido no trae casilla
 * propuesta, para que la Unidad Gestora decida.
 */
export async function leerZipOferente(zip: Blob, casillas: readonly string[]): Promise<{ archivos: ArchivoDelZip[]; ignorados: Ignorado[] }> {
  const { default: JSZip } = await import("jszip");
  const abierto = await JSZip.loadAsync(zip);
  const claves = new Set(casillas);
  const archivos: ArchivoDelZip[] = [];
  const ignorados: Ignorado[] = [];
  const huellas = new Map<string, string>();
  for (const e of Object.values(abierto.files)) {
    if (e.dir) continue;
    const nombre = nombreBase(e.name);
    if (esBasuraDelSistema(e.name, nombre)) continue;
    if (archivos.length >= MAXIMO_ARCHIVOS) {
      ignorados.push({ nombre, motivo: `el ZIP trae más de ${MAXIMO_ARCHIVOS} archivos` });
      continue;
    }
    // Tamaño declarado en el ZIP (propiedad interna de JSZip): evita descomprimir una "bomba".
    const declarado = (e as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
    if (declarado > PDF_MAXIMO_BYTES) {
      ignorados.push({ nombre, motivo: `pesa ${megas(declarado)}` });
      continue;
    }
    const blob = await e.async("blob");
    if (blob.size > PDF_MAXIMO_BYTES) {
      ignorados.push({ nombre, motivo: `pesa ${megas(blob.size)}` });
      continue;
    }
    if (!(await esPdf(blob))) {
      ignorados.push({ nombre, motivo: "no es un PDF" });
      continue;
    }
    const archivo = new File([blob], /\.pdf$/i.test(nombre) ? nombre : `${nombre}.pdf`, { type: "application/pdf" });
    const huella = await sha256Hex(archivo);
    const propuesta = archivoOferentePorNombre(nombre)?.ranura ?? null;
    const sugerida = propuesta && claves.has(propuesta) ? propuesta : null;
    const repetidoDe = huella ? (huellas.get(huella) ?? null) : null;
    if (huella && !repetidoDe) huellas.set(huella, nombre);
    archivos.push({ id: `${archivos.length}-${e.name}`, nombre, archivo, huella, sugerida, ranura: repetidoDe ? "" : (sugerida ?? ""), repetidoDe });
  }
  archivos.sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { numeric: true }));
  return { archivos, ignorados };
}
