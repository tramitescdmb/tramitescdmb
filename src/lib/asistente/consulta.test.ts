import { describe, expect, it } from "vitest";
import { detectarConsulta, enmascararDocumento } from "@/lib/asistente/consulta";

describe("detectarConsulta", () => {
  it("reconoce cédulas y NIT con puntos o guiones", () => {
    expect(detectarConsulta("1.098.765.432")).toMatchObject({ termino: "1098765432", dato: true, modulos: null });
    expect(detectarConsulta("trámites del NIT 890.210.581-8")).toMatchObject({ termino: "890210581", dato: true, modulos: ["TRAMITES", "SOLICITANTES"] });
  });
  it("reconoce números de expediente y de proceso", () => {
    expect(detectarConsulta("dónde está el expediente ca-0001-2026")).toMatchObject({ termino: "CA-0001-2026", dato: true });
    expect(detectarConsulta("CD-CPS-0012-2026")).toMatchObject({ termino: "CD-CPS-0012-2026", dato: true });
  });
  it("saca el nombre de un pedido en lenguaje natural", () => {
    expect(detectarConsulta("busca los contratos de María Gómez")).toMatchObject({ termino: "María Gómez", modulos: ["GECON", "CONTRATISTAS"], explicita: true, dato: false });
    expect(detectarConsulta("muéstrame los memorandos sobre vacaciones")).toMatchObject({ termino: "vacaciones", modulos: ["MEMORANDOS"], explicita: true });
    expect(detectarConsulta("qué trámites tiene Pedro Pérez")).toMatchObject({ termino: "Pedro Pérez", explicita: true });
  });
  it("saca el nombre de una estación de monitoreo", () => {
    expect(detectarConsulta("busca la estación Gaitán")).toMatchObject({ termino: "Gaitán", modulos: ["RED_MONITOREO"], explicita: true });
  });
  it("una pregunta de cómo hacer algo no es explícita", () => {
    expect(detectarConsulta("cómo busco un expediente")?.explicita ?? false).toBe(false);
  });
  it("sin término no hay búsqueda", () => {
    expect(detectarConsulta("busca un contrato")).toBeNull();
    expect(detectarConsulta("  ")).toBeNull();
  });
});

describe("enmascararDocumento", () => {
  it("deja solo los últimos 4 dígitos", () => {
    expect(enmascararDocumento("1098765432")).toBe("••••••5432");
    expect(enmascararDocumento("NIT 890.210.581-8")).toBe("NIT ••••••5818");
  });
});
