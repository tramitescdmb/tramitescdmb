import { execFileSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ deleteDocumento: vi.fn(), descargarDocumento: vi.fn(), uploadDocumentoNuevo: vi.fn() }));

import {
  convertirAPdfA,
  etiquetaPdfA,
  imagenAPdf,
  leerDeclaracionPdfA,
  mimesConvertibles,
  programaPdfA,
  revisarHerramientasPreservacion,
  validarConfiguracionPreservacion,
} from "./preservacion-pdfa";

const CONFIG = { formato: "PDFA_2B" as const, imagenes: true, ofimatica: true, maxMb: 25 };
// PNG de 1×1 píxel.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

async function pdfDePrueba(paginas = 2) {
  const doc = await PDFDocument.create();
  const fuente = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= paginas; i++) doc.addPage([300, 200]).drawText(`Página ${i} del acta de prueba`, { x: 20, y: 100, size: 12, font: fuente });
  return Buffer.from(await doc.save());
}

function hay(comando: string) {
  try {
    execFileSync(comando, ["--version"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

describe("declaración PDF/A", () => {
  it("lee la parte y el nivel de conformidad de los metadatos XMP", () => {
    const xmp = `<rdf:Description pdfaid:part='2' pdfaid:conformance='B'/>`;
    expect(leerDeclaracionPdfA(Buffer.from(xmp))).toEqual({ parte: 2, conformidad: "B" });
    expect(etiquetaPdfA({ parte: 1, conformidad: "B" })).toBe("PDF/A-1b");
    expect(leerDeclaracionPdfA(Buffer.from(`<pdfaid:part>3</pdfaid:part><pdfaid:conformance>u</pdfaid:conformance>`))).toEqual({ parte: 3, conformidad: "U" });
  });
  it("un PDF común no declara PDF/A", async () => {
    expect(leerDeclaracionPdfA(await pdfDePrueba(1))).toBeNull();
  });
});

describe("configuración", () => {
  it("valida formato y tamaño", () => {
    expect(validarConfiguracionPreservacion({ activo: true, formato: "PDFA_1B", imagenes: true, ofimatica: false, maxMb: "30" })).toMatchObject({ formato: "PDFA_1B", maxMb: 30, ofimatica: false });
    expect(() => validarConfiguracionPreservacion({ activo: true, formato: "OTRO", imagenes: true, ofimatica: true, maxMb: 25 })).toThrow(/formato/);
    expect(() => validarConfiguracionPreservacion({ activo: true, formato: "PDFA_2B", imagenes: true, ofimatica: true, maxMb: 0 })).toThrow(/tamaño máximo/);
  });
  it("los tipos convertibles siguen la configuración", () => {
    expect(mimesConvertibles({ imagenes: false, ofimatica: false })).toEqual(["application/pdf"]);
    expect(mimesConvertibles({ imagenes: true, ofimatica: false })).toContain("image/png");
    expect(mimesConvertibles({ imagenes: true, ofimatica: true })).toContain("application/msword");
  });
  it("el programa de color escapa la ruta del perfil", () => {
    expect(programaPdfA("/ruta/(x)/perfil.icc")).toContain("(/ruta/\\(x\\)/perfil.icc) (r) file");
  });
});

describe("conversión", () => {
  it("rechaza lo que supera el tamaño máximo y lo que no tiene conversión", async () => {
    const grande = Buffer.alloc(2 * 1024 * 1024);
    expect(await convertirAPdfA(grande, "application/pdf", { ...CONFIG, maxMb: 1 })).toMatchObject({ estado: "SIN_CONVERSION" });
    expect(await convertirAPdfA(Buffer.from("x"), "text/plain", CONFIG)).toMatchObject({ estado: "SIN_CONVERSION" });
    expect(await convertirAPdfA(PNG, "image/png", { ...CONFIG, imagenes: false })).toMatchObject({ estado: "SIN_CONVERSION" });
  });
  it("no duplica un PDF que ya declara PDF/A", async () => {
    const xmp = Buffer.from(`%PDF-1.7\n<pdfaid:part>2</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>`);
    expect(await convertirAPdfA(xmp, "application/pdf", CONFIG)).toMatchObject({ estado: "YA_PDFA", declarado: "PDF/A-2b" });
  });
  it("pasa una imagen a un PDF de una página", async () => {
    const pdf = await imagenAPdf(PNG, "image/png");
    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1);
  });

  const conGhostscript = hay("gs");
  it.skipIf(!conGhostscript)("genera PDF/A-2b y PDF/A-1b de un PDF y conserva las páginas", async () => {
    expect((await revisarHerramientasPreservacion()).listo).toBe(true);
    for (const formato of ["PDFA_2B", "PDFA_1B"] as const) {
      const r = await convertirAPdfA(await pdfDePrueba(3), "application/pdf", { ...CONFIG, formato });
      if (r.estado !== "CONVERTIDO") throw new Error(`Se esperaba una copia y fue ${r.estado}`);
      expect(r.paginas).toBe(3);
      expect(leerDeclaracionPdfA(r.pdfa)).toEqual({ parte: formato === "PDFA_2B" ? 2 : 1, conformidad: "B" });
    }
  }, 60_000);
  it.skipIf(!conGhostscript)("genera PDF/A de una imagen", async () => {
    const r = await convertirAPdfA(PNG, "image/png", CONFIG);
    expect(r.estado).toBe("CONVERTIDO");
  }, 60_000);
  it.skipIf(!conGhostscript)("un archivo dañado produce error, no una copia", async () => {
    await expect(convertirAPdfA(Buffer.from("esto no es un pdf"), "application/pdf", CONFIG)).rejects.toThrow();
  }, 60_000);
});
