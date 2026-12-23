import { csvEnTexto, leerSello, radicadoEnTexto, type HuellasCopia } from "@/lib/sello-copia";

/** Se lee en el navegador: el archivo no se envía al servidor, solo sus huellas. */
export type ArchivoLeido = { nombre: string; copia: HuellasCopia; csvs: string[]; radicado: string | null };

async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const huella = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(huella), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function textoPdf(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  // pdf.js se queda con el búfer que recibe: se le entrega una copia.
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  try {
    const partes: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      partes.push(items.map((it) => ("str" in it ? it.str : "")).join(" "));
    }
    return partes.join("\n");
  } finally {
    await doc.destroy();
  }
}

export async function leerArchivoFirmado(archivo: File): Promise<ArchivoLeido> {
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const huella = await sha256Hex(bytes);
  const sello = leerSello(bytes);
  if (sello) {
    return { nombre: archivo.name, copia: { huella, sello: { huellaCuerpo: await sha256Hex(sello.cuerpo), codigo: sello.codigo } }, csvs: [sello.csv], radicado: null };
  }
  const esPdf = new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-");
  // Un PDF protegido o dañado no deja leer el texto: queda la búsqueda por huella.
  const texto = esPdf ? await textoPdf(bytes).catch(() => "") : "";
  return { nombre: archivo.name, copia: { huella }, csvs: csvEnTexto(texto), radicado: radicadoEnTexto(texto) };
}
