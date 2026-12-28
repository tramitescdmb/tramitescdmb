import { describe, expect, it } from "vitest";
import { aniosComparables, avanceCorrientes, avancePunto, contarPeriodos, interpretarAvance, puntosDeAvance, type PuntoAvance } from "@/lib/red-monitoreo-avance";

const p = (codigo: string, corriente: string, antes: Record<string, [number, number]>, ahora: Record<string, [number, number]>): PuntoAvance => ({ id: codigo, codigo, nombre: codigo, municipio: "Girón", lat: 7, lon: -73, corriente, periodos: { 2021: antes, actual: ahora } });
const puntos = [
  p("RO-01", "Río de Oro", { DBO5: [0, 4], OD: [1, 4] }, { DBO5: [3, 4], OD: [2, 4], PH: [0, 9] }),
  p("RF-01", "Río Frío", { DBO5: [6, 6] }, { DBO5: [3, 6] }),
  p("SA-01", "Río Suratá", { DBO5: [1, 1] }, { DBO5: [0, 1] }),
  p("RT-02", "Río Tona", { DBO5: [5, 5] }, { OD: [5, 5] }),
];

describe("avance entre años", () => {
  it("compara solo los parámetros medidos en las dos fechas", () => {
    expect(avancePunto(puntos[0], "2021")).toMatchObject({ antes: [1, 8], ahora: [5, 8], sentido: "mejora", cambio: 50 });
    expect(avancePunto(puntos[3], "2021")).toBeNull();
    expect(aniosComparables({ puntos, anios: ["2019", "2021"], actual: "2025" })).toEqual(["2021"]);
  });

  it("ordena de la que más desmejoró a la que más mejoró, y no concluye con pocos resultados", () => {
    expect(avanceCorrientes(puntos, "2021").map((c) => [c.corriente, c.sentido])).toEqual([["Río Frío", "desmejora"], ["Río de Oro", "mejora"], ["Río Suratá", "poco"]]);
    expect(puntosDeAvance(puntos, "2021").map((x) => x.valor)).toEqual(["12 % a 62 %", "100 % a 50 %", "100 % a 0 %"]);
  });

  it("interpreta con cifras y deja dicho lo que no se puede concluir", () => {
    const t = interpretarAvance("la jurisdicción", puntos, "2021", "2025");
    expect(t[0]).toBe("En la jurisdicción el cumplimiento de los objetivos de calidad pasó de 53 % en 2021 a 53 % en 2025, con 3 puntos muestreados en las dos fechas.");
    expect(t[1]).toContain("Río de Oro: de 12 % a 62 %");
    expect(t[2]).toContain("Conviene revisar primero esa corriente");
    expect(t[3]).toBe("Río Suratá: faltan resultados para concluir.");
  });

  it("una muestra puede contar en el año y en el periodo, y los «menor que» sin conclusión no cuentan", () => {
    expect(contarPeriodos("RO-06", [{ parametro: "DBO5", valor: 2, menorQue: false, periodos: ["2025", "actual"] }, { parametro: "DBO5", valor: 5, menorQue: true, periodos: ["actual"] }])).toEqual({ 2025: { DBO5: [1, 1] }, actual: { DBO5: [1, 1] } });
  });
});
