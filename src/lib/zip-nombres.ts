/** Ayudas para nombrar archivos dentro de un ZIP de descarga (archivos de GECON y de Memorandos). */

/** Nombre seguro para una entrada del ZIP. */
export function nombreEnZip(nombre: string): string {
  const limpio = nombre.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_").replace(/\s+/g, " ").trim();
  return limpio.slice(0, 150) || "documento";
}

const EXTENSION_POR_MIME: Record<string, string> = {
  "application/pdf": ".pdf",
  "application/zip": ".zip",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "application/msword": ".doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
  "application/vnd.ms-excel": ".xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
};

/**
 * Nombre del archivo dentro del ZIP, con su extensión. Los documentos del catálogo se llaman como su requisito
 * («Requerimiento técnico»), sin extensión: se la toma del archivo guardado (o del tipo) para que se abra al descomprimir.
 * `n` > 1 agrega « (n)» antes de la extensión, para no repetir nombres.
 */
export function archivoEnZip(d: { nombre: string; storagePath: string; mimeType?: string | null }, n = 1): string {
  const ext = (/(\.[A-Za-z0-9]{1,5})$/.exec(d.storagePath)?.[1] ?? EXTENSION_POR_MIME[d.mimeType ?? ""] ?? "").toLowerCase();
  const nombre = d.nombre.trim();
  const base = ext && nombre.toLowerCase().endsWith(ext) ? nombre.slice(0, -ext.length) : nombre;
  const sufijo = `${n > 1 ? ` (${n})` : ""}${ext}`;
  return `${nombreEnZip(base).slice(0, 150 - sufijo.length).trim() || "documento"}${sufijo}`;
}
