import { execFileSync } from "node:child_process";
import { describe, expect, it, vi } from "vitest";
import bwipjs from "bwip-js/node";
import { PDFDocument, StandardFonts } from "pdf-lib";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/storage", () => ({ deleteDocumento: vi.fn(), uploadDocumentoNuevo: vi.fn(), descargarDocumento: vi.fn() }));
vi.mock("@/lib/expedientes-documentales", () => ({ agregarDocumentoArchivo: vi.fn() }));
vi.mock("@/lib/organizar-archivos", () => ({ organizarTrasRegistro: vi.fn() }));
vi.mock("@/lib/auditoria-doc", () => ({ registrarAuditoriaDoc: vi.fn() }));

import { interpretarCodigo, leerCodigosPorPagina, leerSalidaZbar, PREFIJO_HOJA, segmentar, validarCarpeta, type CodigoLeido } from "./digitalizacion";

const hoja = (numero: string): CodigoLeido => ({ tipo: "HOJA", numero });
const rotulo = (numero: string): CodigoLeido => ({ tipo: "ROTULO", numero });

describe("interpretarCodigo", () => {
  it("reconoce la hoja de digitalización", () => {
    expect(interpretarCodigo(`${PREFIJO_HOJA}ent-exp-2026-000045`)).toEqual(hoja("ENT-EXP-2026-000045"));
  });
  it("reconoce el código de barras y el QR del rótulo del radicado", () => {
    expect(interpretarCodigo("ENT-ER-2026-000123")).toEqual(rotulo("ENT-ER-2026-000123"));
    expect(interpretarCodigo("https://sic.entidad.gov.co/verificar/ENT-ER-2026-000123")).toEqual(rotulo("ENT-ER-2026-000123"));
    expect(interpretarCodigo("https://192.168.7.61/verificar/ENT-ER-2026-000123/")).toEqual(rotulo("ENT-ER-2026-000123"));
  });
  it("ignora otros códigos (validador de firmas, códigos de producto, textos)", () => {
    expect(interpretarCodigo("https://sic.entidad.gov.co/validar-firma?csv=ABC123")).toBeNull();
    expect(interpretarCodigo("7701234567890")).toBeNull();
    expect(interpretarCodigo("Hola mundo")).toBeNull();
    expect(interpretarCodigo(`${PREFIJO_HOJA}no válido`)).toBeNull();
  });
  it("lee la salida de zbarimg sin repetir códigos", () => {
    expect(leerSalidaZbar("QR-Code:https://x/verificar/ENT-ER-2026-000123\nCODE-128:ENT-ER-2026-000123\nEAN-13:7701234567890\n")).toEqual([rotulo("ENT-ER-2026-000123")]);
  });
});

describe("segmentar", () => {
  it("sin códigos: un solo documento sin número", () => {
    expect(segmentar([[], [], []])).toEqual([{ paginas: [0, 1, 2], numero: null, porHoja: false }]);
  });
  it("rótulo adherido en la primera página: todo el documento va al radicado", () => {
    expect(segmentar([[rotulo("A-ER-2026-000001")], [], []])).toEqual([{ paginas: [0, 1, 2], numero: "A-ER-2026-000001", porHoja: false }]);
  });
  it("hojas separadoras: dividen el escaneo y no se guardan", () => {
    const s = segmentar([[hoja("A-ER-2026-000001")], [], [], [hoja("A-EXP-2026-000002")], [], [hoja("A-ER-2026-000003")]]);
    expect(s).toEqual([
      { paginas: [1, 2], numero: "A-ER-2026-000001", porHoja: true },
      { paginas: [4], numero: "A-EXP-2026-000002", porHoja: true },
    ]);
  });
  it("páginas antes de la primera hoja: documento aparte (con el rótulo si lo trae)", () => {
    expect(segmentar([[], [], [hoja("A-ER-2026-000009")], []])).toEqual([
      { paginas: [0, 1], numero: null, porHoja: false },
      { paginas: [3], numero: "A-ER-2026-000009", porHoja: true },
    ]);
  });
  it("la hoja manda sobre un rótulo dentro de su tramo", () => {
    expect(segmentar([[hoja("A-EXP-2026-000002")], [rotulo("A-ER-2026-000001")]])).toEqual([{ paginas: [1], numero: "A-EXP-2026-000002", porHoja: true }]);
  });
});

describe("validarCarpeta", () => {
  it("exige nombre, ruta absoluta y responsable", () => {
    expect(validarCarpeta({ nombre: " Escáner 1 ", ruta: "/mnt/nas/escaner/", responsableId: "u1" })).toEqual({ nombre: "Escáner 1", ruta: "/mnt/nas/escaner", responsableId: "u1" });
    expect(() => validarCarpeta({ nombre: "", ruta: "/x", responsableId: "u1" })).toThrow();
    expect(() => validarCarpeta({ nombre: "a", ruta: "escaner", responsableId: "u1" })).toThrow();
    expect(() => validarCarpeta({ nombre: "a", ruta: "/mnt/../etc", responsableId: "u1" })).toThrow();
    expect(() => validarCarpeta({ nombre: "a", ruta: "/mnt/x", responsableId: "" })).toThrow();
  });
});

function hayLector() {
  try {
    execFileSync("zbarimg", ["--version"], { stdio: "ignore" });
    execFileSync("pdftoppm", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

// Solo donde el servidor tiene zbar y poppler (el CI de GitHub no los instala).
describe.skipIf(!hayLector())("leerCodigosPorPagina con el lector real", () => {
  it("lee la hoja de digitalización y el rótulo en las páginas de un PDF", async () => {
    const pdf = await PDFDocument.create();
    const fuente = await pdf.embedFont(StandardFonts.Helvetica);
    const qr = await pdf.embedPng(await bwipjs.toBuffer({ bcid: "qrcode", text: `${PREFIJO_HOJA}ENT-EXP-2026-000045`, scale: 6 }));
    const barras = await pdf.embedPng(await bwipjs.toBuffer({ bcid: "code128", text: "ENT-ER-2026-000123", scale: 3, height: 12 }));
    pdf.addPage([612, 792]).drawImage(qr, { x: 200, y: 400, width: 200, height: 200 });
    pdf.addPage([612, 792]).drawText("Pagina sin codigos", { x: 50, y: 700, size: 14, font: fuente });
    pdf.addPage([612, 792]).drawImage(barras, { x: 300, y: 680, width: 260, height: 60 });
    const codigos = await leerCodigosPorPagina(Buffer.from(await pdf.save()), "application/pdf");
    expect(codigos).toEqual([[hoja("ENT-EXP-2026-000045")], [], [rotulo("ENT-ER-2026-000123")]]);
  }, 120_000);
});
