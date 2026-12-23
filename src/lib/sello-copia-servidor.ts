import { descargar, firmar, firmaValida, listar } from "@/lib/almacen";
import { sha256 } from "@/lib/hash-archivo";
import { leerSello, MARCA_SELLO, type EstadoCopia, type HuellasCopia } from "@/lib/sello-copia";
import { documentosFirmadosPorHuella, documentoFirmadoPorCodigo, parsearCodigoVerificacion, type DocumentoFirmadoPublico, type TipoDocumentoCsv } from "@/lib/validar-firma";

/** Carpeta donde servirDerivado guarda la copia firmada de cada tipo de documento. */
const CARPETA_COPIA: Record<TipoDocumentoCsv, string> = { T: "tramites", G: "gecon", A: "sgdea-archivo", C: "sgdea" };

export function carpetaCopiaFirmada(tipo: TipoDocumentoCsv, id: string): string {
  return `${CARPETA_COPIA[tipo]}/${id}`;
}

function codigoSello(csv: string, huellaCuerpo: string): string {
  return firmar("copia-firmada", csv, huellaCuerpo);
}

export function sellarCopia(pdf: Uint8Array, csv: string): Uint8Array {
  const cuerpo = Buffer.from(pdf);
  return Buffer.concat([cuerpo, Buffer.from(`\n${MARCA_SELLO} ${csv} ${codigoSello(csv, sha256(cuerpo))}\n`, "latin1")]);
}

/** Copia generada antes de que existiera el sello: se conserva porque es lo único que permite reconocerla. */
export function esCopiaSinSello(contenido: Buffer): boolean {
  return leerSello(new Uint8Array(contenido)) === null;
}

/** Copias descargadas antes de que existiera el sello: se reconocen mientras el SIC conserve la que entregó. */
async function esCopiaGuardada(csv: string, huella: string): Promise<boolean> {
  const p = parsearCodigoVerificacion(csv);
  if (!p) return false;
  const carpeta = `derivados/${carpetaCopiaFirmada(p.tipo, p.id)}`;
  for (const nombre of await listar("documentos", carpeta)) {
    const bytes = await descargar("documentos", `${carpeta}/${nombre}`).catch(() => null);
    if (bytes && sha256(bytes) === huella) return true;
  }
  return false;
}

export async function estadoCopia(doc: { codigo: string; hashArchivo: string | null }, copia: HuellasCopia): Promise<EstadoCopia> {
  if (doc.hashArchivo?.toLowerCase() === copia.huella) return "ORIGINAL";
  if (copia.sello && firmaValida(codigoSello(doc.codigo, copia.sello.huellaCuerpo), copia.sello.codigo)) return "COPIA_OFICIAL";
  return (await esCopiaGuardada(doc.codigo, copia.huella)) ? "COPIA_OFICIAL" : "NO_COINCIDE";
}

export type DocumentoValidado = DocumentoFirmadoPublico & { copia: EstadoCopia | null };

/** Valida por CSV, por archivo o por ambos. Sin CSV, busca un original firmado con esa misma huella. */
export async function validarDocumento(csv: string, copia: HuellasCopia | null): Promise<DocumentoValidado[]> {
  const documentos = csv ? await documentoFirmadoPorCodigo(csv) : copia ? await documentosFirmadosPorHuella(copia.huella) : [];
  return Promise.all(documentos.map(async (d) => ({ ...d, copia: copia ? await estadoCopia(d, copia) : null })));
}
