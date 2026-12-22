import katex from "katex";
import { describe, expect, it } from "vitest";
import { TECNICAS } from "./red-monitoreo-tecnicas";
import { lecturaCalendario } from "./red-monitoreo-lecturas";

describe("fórmulas de la minería de datos", () => {
  it.each(Object.entries(TECNICAS))("%s se puede dibujar", (_, t) => {
    expect(t.formulas.length).toBeGreaterThan(0);
    for (const f of t.formulas) expect(katex.renderToString(f, { output: "mathml", displayMode: true, throwOnError: true, strict: "error" })).toContain("<math");
  });

  it("el ejemplo del ICA usa el tramo de la norma y llega al índice calculado", () => {
    const { ejemplo } = lecturaCalendario([{ fecha: "2026-10-31", valor: 13.6 }], "PM25");
    expect(ejemplo?.formula).toBe(String.raw`ICA_{aire} = \frac{100 - 51}{37 - 13}\,(14 - 13) + 51 \approx 53`);
    expect(ejemplo?.texto).toContain("Aceptable");
    expect(() => katex.renderToString(ejemplo!.formula, { throwOnError: true })).not.toThrow();
  });

  it("sin tramo no hay ejemplo", () => {
    expect(lecturaCalendario([{ fecha: "2026-10-31", valor: 900 }], "PM25").ejemplo).toBeUndefined();
  });
});
