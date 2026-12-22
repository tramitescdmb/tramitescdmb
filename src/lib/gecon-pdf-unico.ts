// GECON · PDF único del expediente contractual (S14): todos los documentos en un solo PDF, en el orden del checklist,
// con portada, índice y folio, para cargarlo en SECOP II o archivarlo. Los documentos firmados van con su rótulo
// de firma. Lo que no es PDF ni imagen queda señalado en el índice y se descarga aparte.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { textoPdf } from "@/lib/caracteres-pdf";

const CARTA: [number, number] = [612, 792];
const MARGEN = 54;
const VERDE = rgb(0.012, 0.561, 0.404);
const NEGRO = rgb(0.1, 0.1, 0.1);
const GRIS = rgb(0.35, 0.35, 0.35);
const GRIS_CLARO = rgb(0.55, 0.55, 0.55);
const ALTO_LINEA = 13;

export type PiezaPdfUnico = {
  etapa: string;
  titulo: string;
  /** Nombre del archivo, quién lo cargó, firmas. */
  detalle?: string | null;
  mimeType: string;
  /** null: no se pudo leer del almacenamiento. */
  bytes: Uint8Array | Buffer | null;
};

export type DatosPdfUnico = {
  numero: string;
  codigoProceso: string | null;
  numeroContrato: string | null;
  objeto: string;
  dependencia: string | null;
  contratista: string | null;
  generado: string;
};

export type ResultadoPdfUnico = { bytes: Uint8Array; paginas: number; incluidos: number; omitidos: { indice: number; titulo: string; motivo: string }[] };

// ───────────────────────── Orden ─────────────────────────

export type DocumentoParaOrdenar = { etapa: string; requisitoId: string | null; createdAt: Date; estadoValidacion: string };

/**
 * Orden del PDF: por etapa, luego en el orden del checklist (catálogo) y al final lo que no está en el catálogo,
 * cada grupo por fecha de carga. No se incluye lo que Contratación rechazó.
 */
export function ordenarParaPdfUnico<T extends DocumentoParaOrdenar>(docs: readonly T[], etapas: readonly string[], ordenRequisitos: ReadonlyMap<string, number>): T[] {
  const fuera = Number.MAX_SAFE_INTEGER;
  return docs
    .filter((d) => d.estadoValidacion !== "RECHAZADO")
    .map((d) => ({ d, e: etapas.indexOf(d.etapa), r: d.requisitoId ? (ordenRequisitos.get(d.requisitoId) ?? fuera - 1) : fuera }))
    .sort((a, b) => a.e - b.e || a.r - b.r || a.d.createdAt.getTime() - b.d.createdAt.getTime())
    .map((x) => x.d);
}

// ───────────────────────── Armado ─────────────────────────

function recortar(texto: string, font: PDFFont, size: number, ancho: number): string {
  if (font.widthOfTextAtSize(texto, size) <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > ancho) t = t.slice(0, -1);
  return `${t.trimEnd()}...`;
}

function envolver(texto: string, font: PDFFont, size: number, ancho: number): string[] {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (font.widthOfTextAtSize(prueba, size) > ancho && actual) {
      lineas.push(actual);
      actual = palabra;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

function paginaAviso(pdf: PDFDocument, font: PDFFont, negrita: PDFFont, titulo: string, lineas: string[]) {
  const p = pdf.addPage(CARTA);
  let y = CARTA[1] - MARGEN - 10;
  p.drawText(recortar(titulo, negrita, 12, CARTA[0] - MARGEN * 2), { x: MARGEN, y, size: 12, font: negrita, color: NEGRO });
  y -= 22;
  for (const l of lineas) {
    for (const parte of envolver(l, font, 10, CARTA[0] - MARGEN * 2)) {
      p.drawText(parte, { x: MARGEN, y, size: 10, font, color: GRIS });
      y -= 14;
    }
  }
}

function pie(p: PDFPage, font: PDFFont, texto: string) {
  const { width } = p.getSize();
  const ancho = font.widthOfTextAtSize(texto, 7);
  // Fondo blanco detrás del folio, para que se lea sobre documentos escaneados.
  p.drawRectangle({ x: width - ancho - 30, y: 8, width: ancho + 12, height: 12, color: rgb(1, 1, 1), opacity: 0.85 });
  p.drawText(texto, { x: width - ancho - 24, y: 11, size: 7, font, color: GRIS_CLARO });
}

/**
 * Une los documentos en un PDF con portada, índice y folio en cada página. Sin portada (`portada: false`), solo los
 * documentos con su folio: así van los PDF del informe del mes a SECOP II.
 */
export async function generarPdfUnico(
  datosOriginales: DatosPdfUnico,
  piezasOriginales: readonly PiezaPdfUnico[],
  opciones: { portada?: boolean; titulo?: string } = {}
): Promise<ResultadoPdfUnico> {
  const datos = { ...datosOriginales };
  for (const k of Object.keys(datos) as (keyof DatosPdfUnico)[]) if (typeof datos[k] === "string") (datos as Record<string, unknown>)[k] = textoPdf(datos[k] as string);
  const piezas = piezasOriginales.map((p) => ({ ...p, titulo: textoPdf(p.titulo), detalle: textoPdf(p.detalle), etapa: textoPdf(p.etapa) }));

  const pdf = await PDFDocument.create();
  pdf.setTitle(textoPdf(opciones.titulo ?? `${datos.numero} - Expediente contractual`));
  pdf.setCreator("SIC CDMB - GECON");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);

  // 1. El cuerpo: cada documento en orden. Se anota en qué página empieza.
  const inicio: number[] = [];
  const omitidos: ResultadoPdfUnico["omitidos"] = [];
  for (const [indice, p] of piezas.entries()) {
    inicio.push(pdf.getPageCount());
    if (!p.bytes) {
      omitidos.push({ indice, titulo: p.titulo, motivo: "no se pudo leer del almacenamiento" });
      paginaAviso(pdf, font, negrita, p.titulo, ["No se pudo leer este documento del almacenamiento del SIC.", p.detalle ?? ""]);
      continue;
    }
    if (p.mimeType === "application/pdf") {
      try {
        const origen = await PDFDocument.load(p.bytes, { ignoreEncryption: true });
        for (const pagina of await pdf.copyPages(origen, origen.getPageIndices())) pdf.addPage(pagina);
        if (origen.getPageCount() === 0) throw new Error("PDF sin páginas");
      } catch {
        omitidos.push({ indice, titulo: p.titulo, motivo: "PDF protegido o dañado" });
        paginaAviso(pdf, font, negrita, p.titulo, ["No se pudo incluir: el PDF está protegido o dañado. Descárguelo aparte desde el expediente.", p.detalle ?? ""]);
      }
      continue;
    }
    if (p.mimeType === "image/png" || p.mimeType === "image/jpeg") {
      try {
        const img = p.mimeType === "image/png" ? await pdf.embedPng(p.bytes) : await pdf.embedJpg(p.bytes);
        const pg = pdf.addPage(CARTA);
        const esc = Math.min((CARTA[0] - MARGEN * 2) / img.width, (CARTA[1] - MARGEN * 2) / img.height, 1);
        pg.drawImage(img, { x: (CARTA[0] - img.width * esc) / 2, y: (CARTA[1] - img.height * esc) / 2, width: img.width * esc, height: img.height * esc });
      } catch {
        omitidos.push({ indice, titulo: p.titulo, motivo: "imagen dañada" });
        paginaAviso(pdf, font, negrita, p.titulo, ["No se pudo incluir la imagen. Descárguela aparte desde el expediente.", p.detalle ?? ""]);
      }
      continue;
    }
    omitidos.push({ indice, titulo: p.titulo, motivo: `no es PDF ni imagen (${p.mimeType})` });
    paginaAviso(pdf, font, negrita, p.titulo, [`Este documento no es PDF ni imagen (${p.mimeType}): no se puede unir. Descárguelo aparte desde el expediente.`, p.detalle ?? ""]);
  }
  const cuerpo = pdf.getPageCount();
  if (opciones.portada === false) {
    pdf.getPages().forEach((p, i) => pie(p, font, `${datos.numero} · folio ${i + 1} de ${cuerpo}`));
    return { bytes: await pdf.save(), paginas: cuerpo, incluidos: piezas.length - omitidos.length, omitidos };
  }

  // 2. Portada e índice, al principio. Se arma la lista de renglones, se pagina y luego se dibuja.
  const anchoUtil = CARTA[0] - MARGEN * 2;
  type Renglon = { alto: number; dibujar: (p: PDFPage, y: number, paginasIndice: number) => void };
  const renglones: Renglon[] = [];
  const agregar = (alto: number, dibujar: Renglon["dibujar"]) => renglones.push({ alto, dibujar });

  agregar(22, (p, y) => p.drawText("EXPEDIENTE CONTRACTUAL · PDF ÚNICO", { x: MARGEN, y, size: 9, font: negrita, color: VERDE }));
  agregar(24, (p, y) => p.drawText(datos.numero, { x: MARGEN, y, size: 18, font: negrita, color: NEGRO }));
  const ids = [datos.codigoProceso && `Proceso ${datos.codigoProceso}`, datos.numeroContrato && `Contrato ${datos.numeroContrato}`].filter(Boolean).join("  ·  ");
  if (ids) agregar(16, (p, y) => p.drawText(ids, { x: MARGEN, y, size: 10, font, color: GRIS }));
  for (const l of envolver(datos.objeto, font, 10, anchoUtil).slice(0, 8)) agregar(ALTO_LINEA, (p, y) => p.drawText(l, { x: MARGEN, y, size: 10, font, color: NEGRO }));
  const meta = [datos.dependencia && `Dependencia: ${datos.dependencia}`, datos.contratista && `Contratista: ${datos.contratista}`, datos.generado].filter(Boolean).join("  ·  ");
  for (const l of envolver(meta, font, 8, anchoUtil)) agregar(11, (p, y) => p.drawText(l, { x: MARGEN, y: y - 4, size: 8, font, color: GRIS_CLARO }));
  agregar(26, (p, y) => p.drawText("Índice", { x: MARGEN, y: y - 8, size: 11, font: negrita, color: NEGRO }));

  const conAviso = new Set(omitidos.map((o) => o.indice));
  let etapaActual = "";
  piezas.forEach((pieza, i) => {
    if (pieza.etapa !== etapaActual) {
      etapaActual = pieza.etapa;
      const etapa = etapaActual.toUpperCase();
      agregar(ALTO_LINEA + 4, (p, y) => p.drawText(etapa, { x: MARGEN, y: y - 3, size: 8, font: negrita, color: VERDE }));
    }
    const titulo = `${i + 1}. ${pieza.titulo}${conAviso.has(i) ? " (ver aviso)" : ""}`;
    agregar(ALTO_LINEA, (p, y, paginasIndice) => {
      const pagina = String(paginasIndice + inicio[i]! + 1);
      const anchoNum = font.widthOfTextAtSize(pagina, 9);
      p.drawText(recortar(titulo, font, 9, anchoUtil - anchoNum - 12), { x: MARGEN, y, size: 9, font, color: NEGRO });
      p.drawText(pagina, { x: CARTA[0] - MARGEN - anchoNum, y, size: 9, font, color: GRIS });
    });
  });

  // Paginación del índice: en qué página y a qué altura va cada renglón.
  const ubicacion: { pagina: number; y: number }[] = [];
  let pagina = 0;
  let y = CARTA[1] - MARGEN;
  for (const r of renglones) {
    if (y - r.alto < MARGEN) {
      pagina++;
      y = CARTA[1] - MARGEN;
    }
    ubicacion.push({ pagina, y });
    y -= r.alto;
  }
  const paginasIndice = pagina + 1;
  const total = cuerpo + paginasIndice;
  const indice = Array.from({ length: paginasIndice }, (_, i) => pdf.insertPage(i, CARTA));
  renglones.forEach((r, i) => r.dibujar(indice[ubicacion[i]!.pagina]!, ubicacion[i]!.y, paginasIndice));

  // 3. Folio en todas las páginas.
  pdf.getPages().forEach((p, i) => pie(p, font, `${datos.numero} · folio ${i + 1} de ${total}`));

  return { bytes: await pdf.save(), paginas: total, incluidos: piezas.length - omitidos.length, omitidos };
}
