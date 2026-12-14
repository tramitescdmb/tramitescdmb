import { describe, expect, it } from "vitest";
import { correrDiasHabiles, esDiaHabil, sumarDiasHabiles } from "@/lib/dias-habiles";

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("excepciones del calendario", () => {
  it("un festivo declarado hábil cuenta", () => {
    // 8-dic-2026 (Inmaculada Concepción) es martes.
    expect(esDiaHabil(d("2026-12-08"))).toBe(false);
    expect(esDiaHabil(d("2026-12-08"), { diasHabiles: new Set(["2026-12-08"]) })).toBe(true);
  });
  it("un sábado declarado hábil cuenta", () => {
    expect(esDiaHabil(d("2026-12-12"), { diasHabiles: new Set(["2026-12-12"]) })).toBe(true);
  });
  it("cambiar un festivo por otro día no cambia el término", () => {
    const base = sumarDiasHabiles(d("2026-12-01"), 15);
    const cal = { diasHabiles: new Set(["2026-12-08"]), diasNoLaborables: new Set(["2026-12-18"]) };
    expect(sumarDiasHabiles(d("2026-12-01"), 15, cal)).toEqual(base);
  });
  it("correrDiasHabiles adelanta y atrasa conservando la hora", () => {
    const v = new Date("2026-12-11T15:30:00Z"); // viernes
    expect(correrDiasHabiles(v, 1)).toEqual(new Date("2026-12-14T15:30:00Z"));
    expect(correrDiasHabiles(new Date("2026-12-14T15:30:00Z"), -1)).toEqual(v);
  });
  it("el ajuste equivale a recalcular con el calendario nuevo", () => {
    const radicado = d("2026-12-01");
    const antes = sumarDiasHabiles(radicado, 15);
    const cal = { diasNoLaborables: new Set(["2026-12-10"]) };
    expect(correrDiasHabiles(antes, 1, cal)).toEqual(sumarDiasHabiles(radicado, 15, cal));
    const cal2 = { diasHabiles: new Set(["2026-12-08"]) };
    expect(correrDiasHabiles(antes, -1, cal2)).toEqual(sumarDiasHabiles(radicado, 15, cal2));
  });
});
