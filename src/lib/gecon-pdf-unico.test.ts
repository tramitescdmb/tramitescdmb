import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { generarPdfUnico, ordenarParaPdfUnico } from "@/lib/gecon-pdf-unico";

async function pdfDe(paginas: number, texto: string): Promise<Uint8Array> {
  const d = await PDFDocument.create();
  const f = await d.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < paginas; i++) d.addPage([612, 792]).drawText(`${texto} ${i + 1}`, { x: 50, y: 700, size: 12, font: f });
  return d.save();
}

// PNG de 1×1 píxel.
const PNG = Uint8Array.from(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));

const DATOS = {
  numero: "CDMB-CTO-2026-000001",
  codigoProceso: "CD-CPS-0001-2026",
  numeroContrato: null,
  objeto: "Apoyo profesional en la evaluación de trámites ambientales → con caracteres raros ✓",
  dependencia: "Subdirección de Evaluación y Control Ambiental - SEYCA",
  contratista: null,
  generado: "Generado en el SIC",
};

describe("PDF único del expediente contractual", () => {
  it("ordena por etapa, luego por el checklist y al final lo que no está en el catálogo; sin lo rechazado", () => {
    const f = (dia: number) => new Date(2026, 11, dia);
    const docs = [
      { id: "extra", etapa: "PRECONTRACTUAL", requisitoId: null, createdAt: f(1), estadoValidacion: "PENDIENTE" },
      { id: "contractual", etapa: "CONTRACTUAL", requisitoId: "r1", createdAt: f(1), estadoValidacion: "APROBADO" },
      { id: "rt", etapa: "PRECONTRACTUAL", requisitoId: "r2", createdAt: f(3), estadoValidacion: "APROBADO" },
      { id: "cdp", etapa: "PRECONTRACTUAL", requisitoId: "r3", createdAt: f(2), estadoValidacion: "APROBADO" },
      { id: "rechazado", etapa: "PRECONTRACTUAL", requisitoId: "r2", createdAt: f(4), estadoValidacion: "RECHAZADO" },
      { id: "rt2", etapa: "PRECONTRACTUAL", requisitoId: "r2", createdAt: f(5), estadoValidacion: "PENDIENTE" },
    ];
    const orden = new Map([["r2", 0], ["r3", 1], ["r1", 2]]);
    expect(ordenarParaPdfUnico(docs, ["PRECONTRACTUAL", "CONTRACTUAL", "POSTCONTRACTUAL"], orden).map((d) => d.id)).toEqual(["rt", "rt2", "cdp", "extra", "contractual"]);
  });

  it("une PDF e imágenes, deja aviso de lo que no se puede unir, con índice y folio", async () => {
    const r = await generarPdfUnico(DATOS, [
      { etapa: "Precontractual", titulo: "Requerimiento técnico", detalle: "rt.pdf", mimeType: "application/pdf", bytes: await pdfDe(2, "RT") },
      { etapa: "Precontractual", titulo: "Documento de identidad", mimeType: "image/png", bytes: PNG },
      { etapa: "Precontractual", titulo: "Hoja de vida en Word", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: new Uint8Array([1, 2, 3]) },
      { etapa: "Precontractual", titulo: "PDF dañado", mimeType: "application/pdf", bytes: new Uint8Array([37, 80, 68, 70, 0]) },
      { etapa: "Contractual", titulo: "Acta de inicio", mimeType: "application/pdf", bytes: await pdfDe(1, "Acta") },
      { etapa: "Contractual", titulo: "Perdido", mimeType: "application/pdf", bytes: null },
    ]);
    const leido = await PDFDocument.load(r.bytes);
    // 1 de índice + 2 del RT + 1 imagen + 1 aviso Word + 1 aviso dañado + 1 acta + 1 aviso perdido.
    expect(leido.getPageCount()).toBe(8);
    expect(r.paginas).toBe(8);
    expect(r.incluidos).toBe(3);
    expect(r.omitidos.map((o) => o.titulo)).toEqual(["Hoja de vida en Word", "PDF dañado", "Perdido"]);
    expect(leido.getTitle()).toBe("CDMB-CTO-2026-000001 - Expediente contractual");
  });

  it("el índice pasa a más páginas cuando hay muchos documentos", async () => {
    const uno = await pdfDe(1, "Doc");
    const piezas = Array.from({ length: 120 }, (_, i) => ({ etapa: "Precontractual", titulo: `Documento ${i + 1}`, mimeType: "application/pdf", bytes: uno }));
    const r = await generarPdfUnico(DATOS, piezas);
    expect(r.paginas).toBeGreaterThan(121);
    expect(r.paginas - 120).toBeGreaterThanOrEqual(3);
  });

  it("sin portada (PDF del informe del mes para SECOP II): solo los documentos, con folio y el título dado", async () => {
    const r = await generarPdfUnico(
      DATOS,
      [
        { etapa: "Contractual", titulo: "Documento equivalente", mimeType: "application/pdf", bytes: await pdfDe(1, "DSE") },
        { etapa: "Contractual", titulo: "Informe de cumplimiento", mimeType: "application/pdf", bytes: await pdfDe(2, "FO132") },
        { etapa: "Contractual", titulo: "Planilla", mimeType: "image/png", bytes: PNG },
      ],
      { portada: false, titulo: "Cuenta de cobro 002 - CD-CPS-0001-2026" }
    );
    const leido = await PDFDocument.load(r.bytes);
    expect(leido.getPageCount()).toBe(4);
    expect([r.paginas, r.incluidos, r.omitidos.length]).toEqual([4, 3, 0]);
    expect(leido.getTitle()).toBe("Cuenta de cobro 002 - CD-CPS-0001-2026");
  });
});
