import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { hoyParaVigencia, whereContratoVigente } = await import("@/lib/contrato-vigente");

describe("contrato vigente en GECON", () => {
  it("hoy se toma en la fecha de Colombia (UTC-5)", () => {
    expect(hoyParaVigencia(new Date("2026-12-01T03:00:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(hoyParaVigencia(new Date("2026-12-01T06:00:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("exige no eliminado, etapa contractual, no cerrado y hoy entre inicio y fin", () => {
    const hoy = new Date("2026-11-30T00:00:00Z");
    expect(whereContratoVigente(hoy)).toEqual({
      eliminado: false,
      etapaActual: "CONTRACTUAL",
      cerrado: false,
      fechaInicio: { lte: hoy },
      fechaFinEstimada: { gte: hoy },
    });
  });
});
