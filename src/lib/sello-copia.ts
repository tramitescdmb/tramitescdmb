/**
 * Sello de integridad de la copia firmada. El PDF que se descarga no tiene la huella del original: al
 * servirlo se le agregan la franja lateral con el CSV y la hoja de diligencia. Para que el validador
 * reconozca esa copia, el servidor añade al final una línea de comentario PDF (los lectores la ignoran)
 * con el CSV y un HMAC de todo lo anterior. Este módulo solo lee esa línea y sirve también en el navegador;
 * se escribe y se comprueba en sello-copia-servidor.ts.
 */
export const MARCA_SELLO = "%SIC-SELLO-1";
const LARGO_MAXIMO = 200;

export type SelloLeido = { cuerpo: Uint8Array<ArrayBuffer>; csv: string; codigo: string };

export function leerSello(bytes: Uint8Array<ArrayBuffer>): SelloLeido | null {
  const cola = new TextDecoder("latin1").decode(bytes.subarray(Math.max(0, bytes.length - LARGO_MAXIMO)));
  const m = cola.match(/\n%SIC-SELLO-1 ([A-Z0-9-]+) ([A-Za-z0-9_-]{43})\n$/);
  if (!m) return null;
  return { cuerpo: bytes.subarray(0, bytes.length - m[0].length), csv: m[1]!, codigo: m[2]! };
}

/** CSV impresos en el texto de un PDF (franja lateral y diligencia), sin repetir. */
export function csvEnTexto(texto: string): string[] {
  const hallados = [...texto.matchAll(/CSV\)?:\s*([TGAC](?:-[A-Z0-9]{1,5}){4,8})(?![A-Z0-9-])/g)].map((m) => m[1]!);
  return [...new Set(hallados)];
}

/** Radicado impreso en un memorando (no lleva CSV: se verifica por su radicado). */
export function radicadoEnTexto(texto: string): string | null {
  return texto.match(/Radicado:?\s+(CDMB-[A-Z]+-\d{4}-\d+)/)?.[1] ?? null;
}

/** Datos de un archivo que se envían a validar: solo huellas, nunca el contenido. */
export type HuellasCopia = { huella: string; sello?: { huellaCuerpo: string; codigo: string } };

/** ORIGINAL: el archivo que se firmó. COPIA_OFICIAL: la copia con franja y diligencia que entrega el SIC. */
export type EstadoCopia = "ORIGINAL" | "COPIA_OFICIAL" | "NO_COINCIDE";
