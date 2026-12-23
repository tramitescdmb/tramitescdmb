import { describe, expect, it } from "vitest";
import { comparar, evaluar, LIMITES, LIMITES_2030, type AnioMedido } from "@/lib/red-monitoreo-limites";

const dato = (d: Partial<AnioMedido>): AnioMedido => ({ estacionId: "AIRE:1", parametro: "PM25", anio: 2025, n: 300, media: 12, maximo: 30, fechaMaximo: "2025-03-01", sobre: 0, sobre2030: 0, ...d });
const de = (clave: string) => LIMITES.find((l) => l.clave === clave)!;

describe("niveles máximos permisibles", () => {
  it("son los de las tablas 1 y 2 de la Resolución 2254 de 2017", () => {
    expect(LIMITES.map((l) => [l.contaminante, l.tiempo, l.valor])).toEqual([
      ["PM10", "24 horas", 75],
      ["PM10", "anual", 50],
      ["PM2.5", "24 horas", 37],
      ["PM2.5", "anual", 25],
      ["Ozono", "8 horas", 100],
      ["SO₂", "1 hora", 100],
      ["SO₂", "24 horas", 50],
      ["NO₂", "1 hora", 200],
      ["NO₂", "anual", 60],
      ["CO", "1 hora", 35000],
      ["CO", "8 horas", 5000],
    ]);
    expect(LIMITES_2030.map((l) => [l.clave, l.desde2030])).toEqual([["PM10-anual", 30], ["PM25-anual", 15], ["SO2", 20], ["NO2-anual", 40]]);
  });

  it("un día sobre el límite basta para superarlo; cumplir exige el 75 % de los días", () => {
    expect(evaluar(de("PM25"), dato({ n: 40, sobre: 1 }))).toBe("supera");
    expect(evaluar(de("PM25"), dato({ n: 273 }))).toBe("insuficiente");
    expect(evaluar(de("PM25"), dato({ n: 274 }))).toBe("cumple");
  });

  it("la media anual solo se compara con el 75 % de los días", () => {
    expect(evaluar(de("PM25-anual"), dato({ n: 100, media: 40 }))).toBe("insuficiente");
    expect(evaluar(de("PM25-anual"), dato({ media: 25 }))).toBe("cumple");
    expect(evaluar(de("PM25-anual"), dato({ media: 25.1 }))).toBe("supera");
    expect(evaluar(de("PM25-anual"), dato({ media: 16 }), true)).toBe("supera");
  });

  it("compara cada parámetro con todos sus límites", () => {
    expect(comparar([dato({ media: 16 })]).map((c) => [c.limite.clave, c.resultado, c.resultado2030])).toEqual([
      ["PM25", "cumple", null],
      ["PM25-anual", "cumple", "supera"],
    ]);
  });
});
