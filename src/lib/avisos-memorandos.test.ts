import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { activosConMemorandos, CLAVES_MATRIZ, MARCA_MATRIZ_MEMORANDOS } from "@/lib/avisos-correo";
import { areaDeFirma } from "@/lib/solicitudes-firma";

describe("Memorandos separado del SGDEA en los avisos", () => {
  it("las firmas de un memorando son del área Memorandos; las demás comunicaciones, del SGDEA", () => {
    expect(areaDeFirma("comunicacion", "INTERNA")).toBe("MEMORANDOS");
    expect(areaDeFirma("comunicacion", "ENVIADA")).toBe("SGDEA");
    expect(areaDeFirma("documentoArchivo")).toBe("SGDEA");
    expect(areaDeFirma("documentoExpediente")).toBe("TRAMITES");
    expect(areaDeFirma("documentoContrato")).toBe("GECON");
  });

  it("la matriz tiene columna propia de Memorandos y el SGDEA ya no tiene la alerta de memorandos", () => {
    expect(CLAVES_MATRIZ).toContain("MEMORANDOS.FIRMA_SOLICITADA");
    expect(CLAVES_MATRIZ).toContain("MEMORANDOS.MEMORANDO_POR_VENCER");
    expect(CLAVES_MATRIZ).not.toContain("SGDEA.MEMORANDO_POR_VENCER");
    expect(CLAVES_MATRIZ).not.toContain("MEMORANDOS.FLUJO_POR_VENCER");
  });

  it("mientras la columna de Memorandos no se haya guardado, hereda lo encendido en el SGDEA", () => {
    const activos = activosConMemorandos(["SGDEA.FIRMA_SOLICITADA", "SGDEA.MEMORANDO_POR_VENCER"]);
    expect(activos.has("SGDEA.FIRMA_SOLICITADA")).toBe(true);
    expect(activos.has("MEMORANDOS.FIRMA_SOLICITADA")).toBe(true);
    expect(activos.has("MEMORANDOS.MEMORANDO_POR_VENCER")).toBe(true);
    expect(activos.has("MEMORANDOS.FIRMA_RECHAZADA")).toBe(false);
  });

  it("una vez guardada (con la marca), respeta lo que decidió el administrador aunque la deje vacía", () => {
    const activos = activosConMemorandos(["SGDEA.FIRMA_SOLICITADA", MARCA_MATRIZ_MEMORANDOS]);
    expect(activos.has("MEMORANDOS.FIRMA_SOLICITADA")).toBe(false);
    expect([...activos]).toEqual(["SGDEA.FIRMA_SOLICITADA"]);
  });
});
