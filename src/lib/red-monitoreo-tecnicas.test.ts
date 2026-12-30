import katex from "katex";
import { describe, expect, it } from "vitest";
import { TECNICAS } from "./red-monitoreo-tecnicas";
import { parametroDe } from "./red-monitoreo";
import type { Mineria } from "./red-monitoreo-analisis";
import { tendencia, tendenciaRegional } from "./red-monitoreo-estadistica";
import { ensoDeRespaldo } from "./red-monitoreo-oni";
import { lecturaAnual, lecturaAtipicos, type Lectura } from "./red-monitoreo-lecturas";

describe("fórmulas de la minería de datos", () => {
  it.each(Object.entries(TECNICAS))("%s se puede dibujar", (_, t) => {
    expect(t.formulas.length).toBeGreaterThan(0);
    for (const { latex, explica } of t.formulas) {
      expect(explica.length).toBeGreaterThan(40);
      expect(katex.renderToString(latex, { output: "mathml", displayMode: true, throwOnError: true, strict: "error" })).toContain("<math");
    }
  });

});

describe("lecturas de la minería de datos", () => {
  const p = parametroDe("AIRE", "PM25")!;
  const contexto = { p, unidad: "µg/m³", continua: true, nombre: (id: string) => `Estación ${id}` };
  const serie = (valores: number[]) => valores.map((valor, i) => ({ anio: 2020 + i, valor, n: 365 }));
  const vacia: Mineria = {
    dias: 0, desde: null, hasta: null, anios: [], tendencia: null, meses: [], mes: null, pMes: null, semana: null, pSemana: null, atipicos: [], totalAtipicos: 0,
    masLejano: null, desviaciones: [], calendario: [], excedencias: null, lluvia: null, proporcion: [], categorias: [], ultimaMuestra: null,
    aportes: null, aportesAnio: [], asociaciones: [], enso: ensoDeRespaldo(), efectoEnso: null, retorno: null, diasAtipicos: { total: 0, simultaneos: 0, porMes: [] }, conjunto: null,
  };
  it("con menos de cinco años no presenta un cambio y avisa el año parcial", () => {
    const anios = [11.6, 12, 11.5, 11.9].map((valor, i) => ({ anio: 2023 + i, valor, n: 300 }));
    const l = lecturaAnual({ ...vacia, anios, hasta: "2026-10-31" }, contexto);
    expect(l.interpretacion).toContain("Con menos de 5 no se puede afirmar que haya una tendencia");
    expect(l.interpretacion).not.toContain("%");
    expect(l.resultado).toContain("El año 2026 es parcial: tiene datos hasta el 31 de octubre de 2026.");
  });

  const conjunto = { estaciones: 2, porAnio: new Map<number, number>(), sobreAnual: { anio: 2025, sobre: 1, total: 2 }, lluvia: null, masExcedencias: null };
  const indicador = (l: Lectura, nombre: string) => l.indicadores.find((i) => i.nombre.startsWith(nombre))!;

  it("una estación: cifras de la gráfica y qué significa cada indicador", () => {
    const anios = serie([30, 28, 26, 24, 22, 20]);
    const l = lecturaAnual({ ...vacia, anios, tendencia: tendencia(anios) }, contexto);
    expect(l.algoritmo).toContain("Mann-Kendall");
    expect(l.grafica).toContain("El año más alto es 2020 (30 µg/m³) y el más bajo, 2025 (20 µg/m³)");
    expect(l.grafica).toContain("(−33 %)");
    expect(indicador(l, "S de Kendall")).toMatchObject({ valor: "−15", mide: expect.stringContaining("de −15 a +15"), lectura: "Predominan las disminuciones por 15 comparaciones." });
    expect(indicador(l, "Tau").valor).toBe("−1,00");
    expect(indicador(l, "Z")).toMatchObject({ valor: "−2,63", lectura: "Queda fuera del intervalo: hay tendencia a la disminución." });
    expect(indicador(l, "Pendiente de Sen").lectura).toBe("Equivale a −8 % del valor medio por año. El intervalo no contiene el cero: la dirección del cambio está definida.");
  });

  it("todas las estaciones: avisa cuando las barras van en sentido contrario a la tendencia", () => {
    // Las dos bajan, pero la más alta entra después y el promedio de la red sube.
    const [a, b] = [serie([20, 19, 18, 17, 16, 15]), serie([42, 41, 40, 39, 38]).map((x) => ({ ...x, anio: x.anio + 1 }))];
    const anios = [20, 30.5, 29.5, 28.5, 27.5, 26.5].map((valor, i) => ({ anio: 2020 + i, valor, n: i ? 2 : 1 }));
    const l = lecturaAnual({ ...vacia, anios, tendencia: tendenciaRegional([a, b]), conjunto }, contexto);
    expect(l.algoritmo).toContain("regional de Kendall");
    expect(l.interpretacion).toContain("El promedio anual de PM2.5 disminuyó de forma sostenida entre 2020 y 2025 en el conjunto de estaciones: 1 µg/m³ por año");
    expect(l.resultado).toContain("1 de 2 estaciones");
    expect(l.interpretacion).toContain("grupo distinto de estaciones");
  });

  it("nombra la estación del registro más alejado solo cuando hay varias", () => {
    const masLejano = { fecha: "2026-01-05", estacionId: "7", valor: 90, veces: 3, z: 13.5, mediana: 30, mad: 3 };
    const m = { ...vacia, dias: 100, atipicos: [masLejano], totalAtipicos: 1, masLejano };
    expect(indicador(lecturaAtipicos(m, contexto), "z modificado").mide).not.toContain("Estación 7");
    const l = lecturaAtipicos({ ...m, conjunto }, contexto);
    expect(indicador(l, "z modificado").mide).toContain("Estación 7");
  });
});
