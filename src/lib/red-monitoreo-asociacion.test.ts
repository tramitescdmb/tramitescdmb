import { describe, expect, it } from "vitest";
import { aportesIca7, asociaciones, concentracion, efectoEnso, gumbel, temporadas } from "./red-monitoreo-asociacion";
import { claveMes, ensoDeRespaldo, fasesEnso, leerOni } from "./red-monitoreo-oni";

const fechas = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
/** Ruido repetible, sin relación entre semillas. */
const ruido = (n: number, semilla: number) => {
  let s = semilla;
  return Array.from({ length: n }, () => (s = (s * 48271) % 2147483647) / 2147483647);
};

describe("índice ONI", () => {
  it("declara la fase con cinco trimestres seguidos y no con cuatro", () => {
    const serie = (n: number) => fasesEnso(new Map(Array.from({ length: 12 }, (_, i) => [claveMes(2020, i), i < n ? 0.8 : 0])));
    expect(serie(5).get(claveMes(2020, 0))!.fase).toBe("nino");
    expect(serie(4).get(claveMes(2020, 0))!.fase).toBe("neutro");
  });

  it("reconoce los episodios históricos", () => {
    const enso = ensoDeRespaldo();
    expect(enso.get(claveMes(1997, 11))!.fase).toBe("nino");
    expect(enso.get(claveMes(2010, 10))!.fase).toBe("nina");
    expect(enso.get(claveMes(2013, 5))!.fase).toBe("neutro");
  });

  it("ubica cada trimestre de la NOAA en su mes central", () => {
    const oni = leerOni(" SEAS  YR   TOTAL   ANOM\n  DJF 2024   28.24   1.79\n  JFM 2024   28.18   1.49\n");
    expect(oni.get(claveMes(2024, 0))).toBe(1.79);
    expect(oni.get(claveMes(2024, 1))).toBe(1.49);
  });
});

describe("asociaciones entre parámetros", () => {
  const n = 300;
  const x = ruido(n, 7);
  const par = (parametro: string, y: number[], estacionId = "1") => ({ estacionId, parametro, fechas: fechas(n), x, y });

  it("distingue la relación directa, la inversa y la ausente", () => {
    const [e, otro] = [ruido(n, 99), ruido(n, 12345)];
    const r = asociaciones([par("A", x.map((v, i) => v + 0.3 * e[i])), par("B", x.map((v, i) => -v + 0.3 * e[i])), par("C", otro)], true);
    const de = (k: string) => r.find((a) => a.parametro === k)!;
    expect(de("A").rho).toBeGreaterThan(0.8);
    expect(de("B").rho).toBeLessThan(-0.8);
    expect([de("A").clara, de("B").clara, de("C").clara]).toEqual([true, true, false]);
  });

  it("no asocia dos series que solo comparten la temporada", () => {
    const escalon = (semilla: number) => ruido(n, semilla).map((v, i) => v + 10 * Number(fechas(n)[i].slice(5, 7)));
    const pares = [{ ...par("A", escalon(5)), x: escalon(77) }];
    expect(Math.abs(asociaciones(pares, true)[0].rho)).toBeLessThan(0.2);
    expect(asociaciones(pares, false)[0].rho).toBeGreaterThan(0.9);
  });

  it("omite los pares con pocos datos", () => {
    expect(asociaciones([{ estacionId: "1", parametro: "A", fechas: fechas(5), x: [1, 2, 3, 4, 5], y: [1, 2, 3, 4, 5] }], false)).toEqual([]);
  });
});

describe("El Niño y La Niña", () => {
  it("mide la anomalía de cada fase", () => {
    const enso = ensoDeRespaldo();
    const tabla = new Map(Array.from({ length: 20 }, (_, i) => [2005 + i, Array.from({ length: 12 }, (_, mes) => ({ nino: 80, neutro: 100, nina: 130 })[enso.get(claveMes(2005 + i, mes))!.fase])]));
    const e = efectoEnso([tabla], enso)!;
    const cambio = (f: string) => e.fases.find((x) => x.fase === f)!.cambio;
    expect(cambio("nino")).toBeLessThan(cambio("neutro"));
    expect(cambio("nina")).toBeGreaterThan(cambio("neutro"));
    expect(e.eventos.nino).toBeGreaterThanOrEqual(4);
    expect(e.prueba!.p).toBeLessThan(0.01);
    expect(e.rho).toBeLessThan(-0.6);
  });

  it("con pocos episodios no afirma una diferencia, aunque tenga muchos meses", () => {
    const enso = ensoDeRespaldo();
    const tabla = new Map(Array.from({ length: 6 }, (_, i) => [2015 + i, Array.from({ length: 12 }, (_, mes) => ({ nino: 80, neutro: 100, nina: 130 })[enso.get(claveMes(2015 + i, mes))!.fase])]));
    expect(efectoEnso([tabla], enso)!.prueba).toBeNull();
  });

  it("sin las dos fases no hay comparación", () => {
    expect(efectoEnso([new Map([[2013, Array(12).fill(5)]])], ensoDeRespaldo())).toBeNull();
  });
});

describe("lluvia", () => {
  it("Gumbel: ajuste por momentos", () => {
    const r = gumbel([50, 60, 70, 80, 90, 55, 65, 75, 85, 100])!;
    // s = 16,02; alfa = 12,49; u = 65,79
    expect(r.diez).toBeCloseTo(93.9, 0);
    expect(r.veinticinco).toBeCloseTo(105.7, 0);
    expect(r.periodo).toBeCloseTo(16, 0);
    // Un máximo de 16 años en 10 años de datos es lo usual, no un evento excepcional.
    expect(r.azar).toBeCloseTo(0.47, 1);
    expect(gumbel([1, 2, 3])).toBeNull();
  });

  it("concentración de Oliver y temporadas", () => {
    expect(concentracion(Array(12).fill(10))).toBeCloseTo(8.33, 2);
    expect(concentracion([120, ...Array(11).fill(0)])).toBe(100);
    expect(temporadas([20, 40, 80, 150, 160, 80, 60, 70, 110, 170, 140, 50])).toEqual([4, 9]);
  });
});

describe("pérdida del ICA7", () => {
  it("lo que resta cada variable suma la distancia al valor óptimo", () => {
    const a = aportesIca7([{ saturacion: 40, sst: 300, dqo: 90, conductividad: 200, nitrogeno: 17, fosforo: 1, ph: 7, coliformes: 1e6 }])!;
    expect(a.variables.reduce((s, v) => s + v.perdida, 0)).toBeCloseTo(1 - a.ica7, 10);
    expect(a.variables.reduce((s, v) => s + v.parte, 0)).toBeCloseTo(1, 10);
    expect(a.variables.reduce((s, v) => s + v.limitante, 0)).toBe(1);
    expect(a.variables.at(-1)!.perdida).toBeCloseTo(0, 5);
    expect(aportesIca7([])).toBeNull();
  });
});
