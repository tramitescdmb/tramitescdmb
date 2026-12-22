import katex from "katex";
import { describe, expect, it } from "vitest";
import { TECNICAS } from "./red-monitoreo-tecnicas";
import { parametroDe } from "./red-monitoreo";
import type { Mineria } from "./red-monitoreo-analisis";
import { tendencia, tendenciaRegional } from "./red-monitoreo-estadistica";
import { lecturaAnual, lecturaAtipicos, lecturaCalendario } from "./red-monitoreo-lecturas";

describe("fórmulas de la minería de datos", () => {
  it.each(Object.entries(TECNICAS))("%s se puede dibujar", (_, t) => {
    expect(t.formulas.length).toBeGreaterThan(0);
    for (const { latex, explica } of t.formulas) {
      expect(explica.length).toBeGreaterThan(40);
      expect(katex.renderToString(latex, { output: "mathml", displayMode: true, throwOnError: true, strict: "error" })).toContain("<math");
    }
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

describe("lecturas de la minería de datos", () => {
  const p = parametroDe("AIRE", "PM25")!;
  const contexto = { p, unidad: "µg/m³", continua: true, nombre: (id: string) => `Estación ${id}` };
  const serie = (valores: number[]) => valores.map((valor, i) => ({ anio: 2020 + i, valor, n: 365 }));
  const vacia: Mineria = {
    dias: 0, desde: null, hasta: null, anios: [], tendencia: null, meses: [], mes: null, pMes: null, semana: null, pSemana: null, atipicos: [], totalAtipicos: 0,
    masLejano: null, desviaciones: [], calendario: [], excedencias: null, lluvia: null, proporcion: [], categorias: [], ultimaMuestra: null, conjunto: null,
  };
  const conjunto = { estaciones: 2, porAnio: new Map<number, number>(), sobreAnual: { anio: 2025, sobre: 1, total: 2 }, lluvia: null, masExcedencias: null };
  const dibujar = (f?: string) => katex.renderToString(f!, { output: "mathml", displayMode: true, throwOnError: true, strict: "error" });

  it("una estación: cifras de la gráfica y cálculo de la prueba", () => {
    const anios = serie([30, 28, 26, 24, 22, 20]);
    const l = lecturaAnual({ ...vacia, anios, tendencia: tendencia(anios) }, contexto);
    expect(l.algoritmo).toContain("Mann-Kendall");
    expect(l.grafica).toContain("El año más alto es 2020 (30 µg/m³) y el más bajo, 2025 (20 µg/m³)");
    expect(l.grafica).toContain("(−33 %)");
    expect(l.ejemplo!.texto).toContain("15 comparaciones entre años: S = -15");
    expect(l.ejemplo!.formula).toContain("-2{,}63");
    expect(dibujar(l.ejemplo!.formula)).toContain("<math");
  });

  it("todas las estaciones: avisa cuando las barras van en sentido contrario a la tendencia", () => {
    // Las dos bajan, pero la más alta entra después y el promedio de la red sube.
    const [a, b] = [serie([20, 19, 18, 17, 16, 15]), serie([42, 41, 40, 39, 38]).map((x) => ({ ...x, anio: x.anio + 1 }))];
    const anios = [20, 30.5, 29.5, 28.5, 27.5, 26.5].map((valor, i) => ({ anio: 2020 + i, valor, n: i ? 2 : 1 }));
    const l = lecturaAnual({ ...vacia, anios, tendencia: tendenciaRegional([a, b]), conjunto }, contexto);
    expect(l.algoritmo).toContain("regional de Kendall");
    expect(l.resultado).toContain("Disminución de 1 µg/m³ por año");
    expect(l.resultado).toContain("1 de 2 estaciones");
    expect(l.interpretacion).toContain("grupo distinto de estaciones");
    expect(dibujar(l.ejemplo!.formula)).toContain("<math");
  });

  it("nombra la estación del registro más alejado solo cuando hay varias", () => {
    const masLejano = { fecha: "2026-01-05", estacionId: "7", valor: 90, veces: 3, z: 13.5, mediana: 30, mad: 3 };
    const m = { ...vacia, dias: 100, atipicos: [masLejano], totalAtipicos: 1, masLejano };
    expect(lecturaAtipicos(m, contexto).ejemplo!.texto).not.toContain("Estación 7");
    const l = lecturaAtipicos({ ...m, conjunto }, contexto);
    expect(l.ejemplo!.texto).toContain("Estación 7");
    expect(dibujar(l.ejemplo!.formula)).toContain("<math");
  });
});
