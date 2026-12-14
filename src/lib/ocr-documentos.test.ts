import { execFileSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ descargarDocumento: vi.fn() }));

import { idiomasFaltantes, leerListaIdiomas, normalizarIdiomas, reconocerTexto, textoUtil, validarConfiguracionOcr } from "./ocr-documentos";

describe("textoUtil", () => {
  it("descarta texto vacío o con solo ruido del escáner", () => {
    expect(textoUtil(null)).toBeNull();
    expect(textoUtil("   \n\n ")).toBeNull();
    expect(textoUtil("| ~ . , ; - _ ' i l")).toBeNull();
  });
  it("conserva el texto legible, limpio de espacios repetidos", () => {
    expect(textoUtil("Asunto:   solicitud de\n\nconcesión de aguas")).toBe("Asunto: solicitud de concesión de aguas");
  });
});

describe("configuración", () => {
  it("normaliza los idiomas", () => {
    expect(normalizarIdiomas(" SPA ")).toBe("spa");
    expect(normalizarIdiomas("spa, eng")).toBe("spa+eng");
    expect(() => normalizarIdiomas("es")).toThrow();
    expect(() => normalizarIdiomas("spa; rm -rf /")).toThrow();
  });
  it("valida el máximo de páginas", () => {
    expect(validarConfiguracionOcr({ activo: true, idiomas: "spa", maxPaginas: "30" })).toEqual({ activo: true, idiomas: "spa", maxPaginas: 30 });
    expect(() => validarConfiguracionOcr({ activo: true, idiomas: "spa", maxPaginas: 0 })).toThrow();
    expect(() => validarConfiguracionOcr({ activo: true, idiomas: "spa", maxPaginas: "2.5" })).toThrow();
  });
  it("lee los idiomas instalados y detecta los que faltan", () => {
    const instalados = leerListaIdiomas('List of available languages in "/usr/share/tesseract-ocr/5/tessdata/" (3):\neng\nosd\nspa\n');
    expect(instalados).toEqual(["eng", "osd", "spa"]);
    expect(idiomasFaltantes("spa+eng", instalados)).toEqual([]);
    expect(idiomasFaltantes("spa+fra", instalados)).toEqual(["fra"]);
  });
});

function hayMotor() {
  try {
    execFileSync("tesseract", ["--version"], { stdio: "ignore" });
    execFileSync("pdftoppm", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// Solo donde el servidor tiene Tesseract y poppler (el CI de GitHub no los instala).
describe.skipIf(!hayMotor())("reconocerTexto con el motor real", () => {
  it("reconoce el texto de las páginas de un PDF y respeta el máximo de páginas", async () => {
    const pdf = await PDFDocument.create();
    const fuente = await pdf.embedFont(StandardFonts.Helvetica);
    for (const linea of ["Solicitud de concesion de aguas superficiales", "Segunda pagina del expediente 1234"]) {
      const pagina = pdf.addPage([612, 792]);
      pagina.drawText(linea, { x: 50, y: 700, size: 18, font: fuente });
    }
    const bytes = Buffer.from(await pdf.save());
    const todo = await reconocerTexto(bytes, "application/pdf", { idiomas: "spa", maxPaginas: 10 });
    expect(todo.paginas).toBe(2);
    expect(todo.texto).toMatch(/concesion de aguas/i);
    expect(todo.texto).toMatch(/expediente 1234/i);
    const una = await reconocerTexto(bytes, "application/pdf", { idiomas: "spa", maxPaginas: 1 });
    expect(una.paginas).toBe(1);
    expect(una.texto).not.toMatch(/1234/);
  }, 120_000);
});
