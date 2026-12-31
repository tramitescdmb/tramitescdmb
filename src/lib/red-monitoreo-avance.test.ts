import { describe, expect, it } from "vitest";
import { aniosComparables, avanceCorrientes, avancePunto, contarPeriodos, fisher, interpretarAvance, puntosDeAvance, type PuntoAvance } from "@/lib/red-monitoreo-avance";

const p = (codigo: string, corriente: string, antes: Record<string, [number, number]>, ahora: Record<string, [number, number]>): PuntoAvance => ({ id: codigo, codigo, nombre: codigo, municipio: "Girón", lat: 7, lon: -73, corriente, periodos: { 2021: antes, actual: ahora } });
const puntos = [
  p("RO-01", "Río de Oro", { DBO5: [0, 8], OD: [2, 8] }, { DBO5: [6, 8], OD: [4, 8], PH: [0, 9] }),
  p("RF-01", "Río Frío", { DBO5: [12, 12] }, { DBO5: [6, 12] }),
  p("SA-01", "Río Suratá", { DBO5: [1, 1] }, { DBO5: [0, 1] }),
  p("RT-02", "Río Tona", { DBO5: [5, 5] }, { OD: [5, 5] }),
];

describe("avance entre años", () => {
  it("compara solo los parámetros medidos en las dos fechas", () => {
    expect(avancePunto(puntos[0], "2021")).toMatchObject({ antes: [2, 16], ahora: [10, 16], sentido: "mejora", cambio: 50 });
    expect(avancePunto(puntos[3], "2021")).toBeNull();
    // Uno de ocho a cinco de ocho: la misma diferencia, con la mitad de los resultados, no se distingue del azar.
    expect(avancePunto(p("X", "Y", { DBO5: [1, 8] }, { DBO5: [5, 8] }), "2021")!.sentido).toBe("igual");
    expect(aniosComparables({ puntos, anios: ["2019", "2021"], actual: "2025" })).toEqual(["2021"]);
  });

  it("prueba exacta de Fisher con valores conocidos", () => {
    expect(fisher([1, 10], [11, 14])).toBeCloseTo(0.002759, 5);
    expect(fisher([3, 4], [1, 4])).toBeCloseTo(0.4857, 3);
    expect(fisher([5, 5], [5, 5])).toBe(1);
  });

  it("ordena de la que más desmejoró a la que más mejoró, y no concluye con pocos resultados", () => {
    expect(avanceCorrientes(puntos, "2021").map((c) => [c.corriente, c.sentido])).toEqual([["Río Frío", "desmejora"], ["Río de Oro", "mejora"], ["Río Suratá", "poco"]]);
    expect(puntosDeAvance(puntos, "2021").map((x) => x.valor)).toEqual(["12 % a 62 %", "100 % a 50 %", "100 % a 0 %"]);
  });

  it("interpreta con cifras y deja dicho lo que no se puede concluir", () => {
    const t = interpretarAvance("la jurisdicción", puntos, "2021", "2025");
    expect(t.resultado).toContain("Se comparan 3 puntos muestreados en 2021 y en 2025.");
    expect(t.resultado).toContain("La mayor mejora es la de Río de Oro");
    expect(t.resultado).toContain("La mayor desmejora es la de Río Frío");
    expect(t.significado).toBe("Por lo anterior, Río Frío es la corriente que requiere atención. En Río Suratá los resultados son insuficientes para concluir.");
    expect(t.seguimiento).toMatch(/^En consecuencia, /);
  });

  it("una muestra puede contar en el año y en el periodo, y los «menor que» sin conclusión no cuentan", () => {
    expect(contarPeriodos("RO-06", [{ parametro: "DBO5", valor: 2, menorQue: false, periodos: ["2025", "actual"] }, { parametro: "DBO5", valor: 5, menorQue: true, periodos: ["actual"] }])).toEqual({ 2025: { DBO5: [1, 1] }, actual: { DBO5: [1, 1] } });
  });
});
