import { describe, expect, it } from "vitest";
import { sumarDias } from "@/lib/red-monitoreo";
import { ajustar, comprobar, emparejar, esConfiable, estimar, type Par } from "@/lib/red-monitoreo-pronostico";

/** Generador fijo: las pruebas dan siempre lo mismo. */
function azar(semilla: number) {
  let s = semilla;
  const u = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}

function serie(dias: number, relacion: (modelo: number, ruido: number) => number, semilla = 7): Par[] {
  const n = azar(semilla);
  return Array.from({ length: dias }, (_, i) => {
    const modelo = Math.exp(2.5 + 0.5 * n());
    return { fecha: sumarDias("2022-09-01", i), modelo, medido: relacion(modelo, n()) };
  });
}

describe("pronóstico del aire", () => {
  it("empareja por fecha y deja fuera los ceros y los días sin modelo", () => {
    const pares = emparejar(
      [{ fecha: "2024-01-02", valor: 9 }, { fecha: "2024-01-01", valor: 8 }, { fecha: "2024-01-03", valor: 0 }, { fecha: "2024-01-04", valor: 5 }],
      [{ fecha: "2024-01-01", valor: 20 }, { fecha: "2024-01-02", valor: 21 }, { fecha: "2024-01-03", valor: 22 }],
    );
    expect(pares).toEqual([{ fecha: "2024-01-01", medido: 8, modelo: 20 }, { fecha: "2024-01-02", medido: 9, modelo: 21 }]);
  });

  it("recupera la relación entre el modelo y la estación", () => {
    const a = ajustar(serie(800, (m) => 2 * m ** 0.7));
    expect(a?.coeficientes[0]).toBeCloseTo(Math.log(2), 6);
    expect(a?.coeficientes[1]).toBeCloseTo(0.7, 6);
    expect(a?.coeficientes[2]).toBeCloseTo(0, 6);
  });

  it("no ajusta con menos de un año de días ni con un modelo constante", () => {
    expect(ajustar(serie(364, (m) => m))).toBeNull();
    expect(ajustar(serie(800, () => 10).map((p) => ({ ...p, modelo: 12 })))).toBeNull();
  });

  it("supera al promedio histórico cuando el modelo informa, y el intervalo cubre cerca del 80 %", () => {
    const c = comprobar(serie(1400, (m, r) => 2 * m ** 0.7 * Math.exp(0.15 * r)));
    expect(c!.mejora).toBeGreaterThan(0.4);
    expect(c!.cobertura).toBeGreaterThan(0.74);
    expect(c!.cobertura).toBeLessThan(0.86);
    expect(esConfiable(c)).toBe(true);
  });

  it("cada mes se comprueba solo con días anteriores", () => {
    const pares = serie(1000, (m, r) => m * Math.exp(0.1 * r));
    const corte = pares.findIndex((p) => p.fecha === "2024-10-01");
    const antes = comprobar(pares.slice(0, corte))!;
    const alterado = comprobar([...pares.slice(0, corte), ...pares.slice(corte, corte + 31).map((p) => ({ ...p, medido: p.medido * 50 }))])!;
    expect(alterado.dias).toBe(antes.dias + 31);
    for (const r of antes.residuos) expect(alterado.residuos).toContain(r);
  });

  it("no se muestra si el modelo no aporta: el promedio histórico no se supera", () => {
    const n = azar(99);
    const pares = serie(1400, () => 0).map((p) => ({ ...p, medido: (p.fecha.slice(5, 7) === "03" ? 40 : 10) * Math.exp(0.05 * n()) }));
    const c = comprobar(pares);
    expect(c!.mejora).toBeLessThan(0);
    expect(esConfiable(c)).toBe(false);
    expect(comprobar(serie(200, (m) => m))).toBeNull();
  });

  it("estima con el valor entre los extremos del intervalo", () => {
    const pares = serie(1400, (m, r) => 2 * m ** 0.7 * Math.exp(0.15 * r));
    const [e, ...resto] = estimar(ajustar(pares)!, comprobar(pares)!, [{ fecha: "2026-12-23", valor: 15 }, { fecha: "2026-12-24", valor: 0 }]);
    expect(resto).toEqual([]);
    expect(e.valor / (2 * 15 ** 0.7)).toBeCloseTo(1, 1);
    expect(e.bajo).toBeLessThan(e.valor);
    expect(e.alto).toBeGreaterThan(e.valor);
  });
});
