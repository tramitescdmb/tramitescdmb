import { describe, expect, it } from "vitest";
import { ica7, PESOS_ICA7, subindicesIca7 } from "./red-monitoreo-ica7";

const LIMPIA = { saturacion: 100, sst: 4, dqo: 10, conductividad: 50, nitrogeno: 1.7, fosforo: 0.1, ph: 7.5, coliformes: 20 };

describe("ICA7 del IDEAM", () => {
  it("los pesos suman 1", () => {
    expect(Object.values(PESOS_ICA7).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });

  it("calcula los subíndices de la hoja metodológica", () => {
    const s = subindicesIca7({ saturacion: 120, sst: 100, dqo: 30, conductividad: 100, nitrogeno: 8, fosforo: 1, ph: 6, coliformes: 1000 });
    expect(s.oxigeno).toBeCloseTo(0.8, 4);
    expect(s.sst).toBeCloseTo(0.72, 4);
    expect(s.dqo).toBe(0.51);
    expect(s.conductividad).toBeCloseTo(0.737, 3);
    expect(s.nitrogenoFosforo).toBe(0.35);
    expect(s.ph).toBeCloseTo(0.5954, 3);
    expect(s.coliformes).toBeCloseTo(0.382, 3);
  });

  it("ordena un agua limpia por encima de una contaminada", () => {
    const sucia = { saturacion: 5, sst: 400, dqo: 200, conductividad: 900, nitrogeno: 30, fosforo: 8, ph: 9.5, coliformes: 1e6 };
    expect(ica7(LIMPIA)!).toBeGreaterThan(0.9);
    expect(ica7(sucia)!).toBeLessThan(0.25);
  });

  it("no calcula el índice si falta una variable", () => {
    expect(ica7({ ...LIMPIA, conductividad: null })).toBeNull();
  });
});
