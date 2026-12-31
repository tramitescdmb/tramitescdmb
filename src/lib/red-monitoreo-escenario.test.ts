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
    expect(t.resultado).toBe("Según la última muestra, 1 de 3 puntos está dentro de su carga máxima; con una reducción del 40 % en cada punto, serían 2. Con esa reducción pasarían a cumplir: C (Río Frío).");
    expect(t.significado).toBe("Por lo anterior, un punto seguiría por encima de su carga máxima. A (Río de Oro) requiere la mayor reducción: el 60 %, de 100 a 40 kg de DBO5 al día.");
    expect(t.seguimiento).toContain("iniciando por Río de Oro");
    expect(interpretarEscenario("Vetas", puntos.slice(0, 1), 40).significado).toBe("Por lo anterior, no se requiere reducir la carga de materia orgánica.");
  });
});
