import { describe, expect, it } from "vitest";
import { estadoIcotro, gradoIco, icomi, icomo, icosus } from "./red-monitoreo-ico";

describe("índices de contaminación (Ramírez, Restrepo y Viña, 1997)", () => {
  it("ICOMI: conductividad 150, dureza 160 y alcalinidad 30 dan 0,48, como el ejemplo publicado", () => {
    expect(icomi(150, 160, 30)).toBeCloseTo(0.48, 2);
  });

  it("ICOMI: valores límite", () => {
    expect(icomi(0, 29, 49)).toBe(0);
    expect(icomi(271, 111, 251)).toBe(1);
    expect(icomi(0, 100, 100)).toBeCloseTo((10 ** (-9.09 + 8.8) + 0.25) / 3, 6);
  });

  it("ICOMO: valores intermedios y límite", () => {
    expect(icomo(10, 1000, 80)).toBeCloseTo((0.65 + 0.24 + 0.2) / 3, 6);
    expect(icomo(1, 499, 110)).toBe(0);
    expect(icomo(31, 20_001, 0)).toBe(1);
  });

  it("ICOSUS: valores intermedios y límite", () => {
    expect(icosus(100)).toBeCloseTo(0.28, 6);
    expect(icosus(9)).toBe(0);
    expect(icosus(341)).toBe(1);
  });

  it("sin una de las variables no hay índice", () => {
    expect(icomi(100, null, 60)).toBeNull();
    expect(icomo(5, 1000, null)).toBeNull();
    expect(icosus(null)).toBeNull();
  });

  it("ubica el grado con el valor sin redondear, como los informes de la CDMB", () => {
    expect([0, 0.2, 0.204, 0.4, 0.1 + 0.2 + 0.3, 0.598, 0.604, 0.8, 1].map((v) => gradoIco(v).nombre)).toEqual(["Ninguna", "Ninguna", "Baja", "Baja", "Media", "Media", "Alta", "Alta", "Muy alta"]);
  });

  it("ICOTRO por fósforo total", () => {
    expect([0.005, 0.01, 0.02, 0.5, 1, 1.2].map((p) => estadoIcotro(p).nombre)).toEqual(["Oligotrófico", "Mesotrófico", "Mesotrófico", "Eutrófico", "Eutrófico", "Hipereutrófico"]);
  });
});
