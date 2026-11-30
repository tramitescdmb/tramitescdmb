import { describe, expect, it } from "vitest";
import { esContratoTerminado, whereContratoTerminado } from "@/lib/contrato-terminado";

const hoy = new Date("2026-11-30T00:00:00Z");
const ayer = new Date("2026-11-29T00:00:00Z");
const manana = new Date("2026-12-01T00:00:00Z");

describe("contrato terminado", () => {
  it("cerrado o en etapa postcontractual", () => {
    expect(esContratoTerminado({ cerrado: true, etapaActual: "PRECONTRACTUAL", fechaFinEstimada: null }, hoy)).toBe(true);
    expect(esContratoTerminado({ cerrado: false, etapaActual: "POSTCONTRACTUAL", fechaFinEstimada: manana }, hoy)).toBe(true);
  });

  it("en etapa contractual solo con el plazo vencido", () => {
    expect(esContratoTerminado({ cerrado: false, etapaActual: "CONTRACTUAL", fechaFinEstimada: ayer }, hoy)).toBe(true);
    expect(esContratoTerminado({ cerrado: false, etapaActual: "CONTRACTUAL", fechaFinEstimada: hoy }, hoy)).toBe(false);
    expect(esContratoTerminado({ cerrado: false, etapaActual: "CONTRACTUAL", fechaFinEstimada: null }, hoy)).toBe(false);
  });

  it("un expediente en etapa precontractual no cuenta como terminado aunque su fecha de fin ya pasó", () => {
    expect(esContratoTerminado({ cerrado: false, etapaActual: "PRECONTRACTUAL", fechaFinEstimada: ayer }, hoy)).toBe(false);
  });

  it("la consulta de la base usa la misma regla", () => {
    expect(whereContratoTerminado(hoy)).toEqual({
      OR: [{ cerrado: true }, { etapaActual: "POSTCONTRACTUAL" }, { etapaActual: "CONTRACTUAL", fechaFinEstimada: { lt: hoy } }],
    });
  });
});
