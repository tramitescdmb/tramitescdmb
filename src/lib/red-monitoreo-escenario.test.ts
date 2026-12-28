import { describe, expect, it } from "vitest";
import { interpretarEscenario, puntosEscenario, reduccionPara, simular } from "@/lib/red-monitoreo-escenario";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";

const p = (codigo: string, corriente: string, kg: number, admite: number | null) => ({ codigo, municipio: "Girón", carga: { kg, admite, corriente } }) as unknown as PuntoPanorama;
const puntos = puntosEscenario([p("A", "Río de Oro", 100, 40), p("B", "Río de Oro", 100, 100), p("C", "Río Frío", 300, 200), p("D", "Río Frío", 50, null), { codigo: "E" } as PuntoPanorama]);

describe("escenario de reducción", () => {
  it("calcula la reducción mínima de cada punto, sin los que no tienen objetivo", () => {
    expect(puntos.map((x) => [x.codigo, x.necesita])).toEqual([["B", 0], ["C", 34], ["A", 60]]);
  });
  it("cuenta quién entra con la reducción elegida", () => {
    expect([0, 33, 34, 60, 100].map((r) => simular(puntos, r).cumplen)).toEqual([1, 1, 2, 3, 3]);
    expect(reduccionPara(simular(puntos, 0).exceden, 0.5)).toBe(34);
  });
  it("interpreta el escenario", () => {
    const t = interpretarEscenario("la jurisdicción", puntos, 40);
    expect(t.slice(0, 3)).toEqual(["Con una reducción de 40 % en cada punto cumplirían 2 de 3; hoy cumplen 1.", "Entraría en su objetivo 1 punto de Río Frío.", "Seguiría por fuera 1 punto de Río de Oro. El que más necesita es A (Río de Oro): 60 %, de 100 a 40 kg/día."]);
    expect(interpretarEscenario("Vetas", puntos.slice(0, 1), 40)).toHaveLength(1);
  });
});
