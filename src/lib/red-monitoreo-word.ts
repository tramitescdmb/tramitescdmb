import type { LecturaInforme } from "@/lib/red-monitoreo-partes";
import fs from "fs/promises";
import path from "path";
import { AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, LevelFormat, Packer, PageNumber, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType } from "docx";

const VERDE = "026B4D";
const VERDE_CLARO = "DCEEE6";
const GRIS = "57534E";
/** Ancho útil de una hoja carta con márgenes de 2 cm, en veinteavos de punto. */
const ANCHO = 9972;
const LOGO = "public/negocios-verdes/iconografia/logo_cdmb.png";
/** Una tabla corta no se parte entre dos páginas. */
const MAX_FILAS_JUNTAS = 12;

export type Celda = string | { texto: string; fondo?: string; color?: string; negrita?: boolean };

export const hex = (c: string) => c.replace("#", "").toUpperCase();
export const parrafo = (texto: string) => new Paragraph({ children: [new TextRun(texto)], spacing: { after: 120 }, alignment: AlignmentType.JUSTIFIED });
export const vineta = (texto: string) => new Paragraph({ children: [new TextRun(texto)], numbering: { reference: "vinetas", level: 0 }, spacing: { after: 60 } });
/** Resultado (una viñeta por hecho), significado y seguimiento. */
export const lectura = ({ resultado, significado, seguimiento }: LecturaInforme) => {
  const rotulado = (texto: string) => {
    const [rotulo, ...resto] = texto.split(". ");
    return new Paragraph({ children: [new TextRun({ text: `${rotulo}. `, bold: true }), new TextRun(resto.join(". "))], spacing: { after: 120 }, alignment: AlignmentType.JUSTIFIED });
  };
  return [new Paragraph({ children: [new TextRun({ text: "Resultado.", bold: true })], spacing: { after: 60 }, keepNext: true }), ...resultado.map(vineta), rotulado(`Significado. ${significado}`), rotulado(`Seguimiento. ${seguimiento}`)];
};
export const titulo = (texto: string, nivel: 1 | 2) => new Paragraph({ text: texto, heading: nivel === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2, keepNext: true });
export const nota = (texto: string) => new Paragraph({ children: [new TextRun({ text: texto, size: 16, color: GRIS })], spacing: { before: 60, after: 200 } });

export function tabla(anchos: number[], encabezado: string[], filas: Celda[][], { tamano = 17, izquierda = 1, margen = 70 } = {}): Table {
  const suma = anchos.reduce((s, a) => s + a, 0);
  const columnas = anchos.map((a) => Math.round((a / suma) * ANCHO));
  const linea = { style: BorderStyle.SINGLE, size: 4, color: "D6D3D1" };
  const junta = filas.length <= MAX_FILAS_JUNTAS;
  const celda = (c: Celda, i: number, cabeza: boolean, sigue: boolean) => {
    const { texto, fondo, color, negrita } = typeof c === "string" ? { texto: c, fondo: undefined, color: undefined, negrita: false } : c;
    const relleno = cabeza ? VERDE_CLARO : fondo;
    return new TableCell({
      width: { size: columnas[i], type: WidthType.DXA },
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: 40, bottom: 40, left: margen, right: margen },
      ...(relleno ? { shading: { type: ShadingType.CLEAR, color: "auto", fill: relleno } } : {}),
      children: [
        new Paragraph({
          keepNext: sigue,
          alignment: i < izquierda ? AlignmentType.LEFT : AlignmentType.CENTER,
          children: [new TextRun({ text: texto, size: tamano, bold: cabeza || negrita, color: cabeza ? "042F1F" : color })],
        }),
      ],
    });
  };
  return new Table({
    width: { size: columnas.reduce((s, a) => s + a, 0), type: WidthType.DXA },
    columnWidths: columnas,
    layout: TableLayoutType.FIXED,
    borders: { top: linea, bottom: linea, left: linea, right: linea, insideHorizontal: linea, insideVertical: linea },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: encabezado.map((t, i) => celda(t, i, true, true)) }),
      ...filas.map((f, j) => new TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, i, false, junta && j < filas.length - 1)) })),
    ],
  });
}

export function numerador(nombre: string) {
  let n = 0;
  return (texto: string) =>
    new Paragraph({
      keepNext: true,
      spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: `${nombre} ${++n}. `, bold: true, size: 18 }), new TextRun({ text: texto, size: 18 })],
    });
}

export const corta = (f: string) => f.split("-").reverse().join("/");

export const portada = (tituloInforme: string, periodo: string, fuente: string) => [
  new Paragraph({ children: [new TextRun({ text: tituloInforme, bold: true, size: 36, color: VERDE })], spacing: { after: 60 } }),
  new Paragraph({ children: [new TextRun({ text: periodo, size: 26 })], spacing: { after: 60 } }),
  new Paragraph({ children: [new TextRun({ text: fuente, color: GRIS })], spacing: { after: 280 } }),
];

export const firmas = () => [
  new Paragraph({ children: [], spacing: { before: 200 } }),
  tabla([1, 1, 1], ["Elaboró", "Revisó", "Aprobó"], [["Nombre:", "Nombre:", "Nombre:"], ["Cargo:", "Cargo:", "Cargo:"], ["Fecha:", "Fecha:", "Fecha:"]], { izquierda: 3 }),
];

/** El informe en hoja carta, con el encabezado de la CDMB y el nombre del informe en el pie. */
export async function documentoWord(nombre: string, cuerpo: (Paragraph | Table)[]): Promise<Buffer> {
  const logo = await fs.readFile(path.join(process.cwd(), LOGO)).catch(() => null);
  const documento = new Document({
    title: nombre,
    creator: "CDMB",
    styles: {
      default: {
        document: { run: { font: "Arial", size: 20 } },
        heading1: { run: { font: "Arial", size: 26, bold: true, color: VERDE }, paragraph: { spacing: { before: 320, after: 120 } } },
        heading2: { run: { font: "Arial", size: 22, bold: true, color: "1C1917" }, paragraph: { spacing: { before: 240, after: 100 } } },
      },
    },
    numbering: { config: [{ reference: "vinetas", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 240 } } } }] }] },
    sections: [
      {
        properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1500, bottom: 1134, left: 1134, right: 1134, header: 500, footer: 500 } } },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: VERDE, space: 4 } },
                children: [
                  ...(logo ? [new ImageRun({ type: "png", data: logo, transformation: { width: 40, height: 41 }, altText: { name: "CDMB", description: "Logo de la CDMB", title: "CDMB" } })] : []),
                  new TextRun({ text: `   Corporación Autónoma Regional para la Defensa de la Meseta de Bucaramanga`, size: 16, color: GRIS }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ size: 16, color: GRIS, children: [`${nombre}. Página `, PageNumber.CURRENT, " de ", PageNumber.TOTAL_PAGES] })],
              }),
            ],
          }),
        },
        children: cuerpo,
      },
    ],
  });
  return Packer.toBuffer(documento);
}
