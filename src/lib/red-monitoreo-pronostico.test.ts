import { describe, expect, it } from "vitest";
import { sumarDias } from "@/lib/red-monitoreo";
import { ajustar, comprobar, emparejar, esConfiable, estimar, type Par } from "@/lib/red-monitoreo-pronostico";

/** Generador fijo: las pruebas dan siempre lo mismo. */
function azar(semilla: number) {
  let s = semilla;
  const u = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}

/** `x` son los logaritmos de los incendios cercanos y lejanos. */
function serie(dias: number, medido: (x: number[], ruido: number, fecha: string) => number, semilla = 7): Par[] {
  const n = azar(semilla);
  return Array.from({ length: dias }, (_, i) => {
    const x = [2 + n(), 5 + n()];
    const fecha = sumarDias("2022-09-01", i);
    return { fecha, x, medido: medido(x, n(), fecha) };
  });
}
const conHumo = ([cerca, lejos]: number[], ruido: number) => Math.exp(1 + 0.2 * cerca + 0.3 * lejos + 0.15 * ruido);

describe("pronóstico del aire con incendios", () => {
  it("empareja por fecha y deja fuera los ceros medidos y los días sin archivo de incendios", () => {
    const incendios = (f: string) => (f === "2024-01-04" ? null : [0, 9]);
    expect(emparejar([{ fecha: "2024-01-02", valor: 9 }, { fecha: "2024-01-01", valor: 8 }, { fecha: "2024-01-03", valor: 0 }, { fecha: "2024-01-04", valor: 5 }], incendios)).toEqual([
      { fecha: "2024-01-01", medido: 8, x: [0, Math.log(10)] },
      { fecha: "2024-01-02", medido: 9, x: [0, Math.log(10)] },
    ]);
  });

  it("recupera el peso de cada distancia y no inventa temporada", () => {
    const a = ajustar(serie(800, (x) => conHumo(x, 0)))!.coeficientes;
    [1, 0, 0, 0.2, 0.3].forEach((v, i) => expect(a[i]).toBeCloseTo(v, 6));
  });

  it("no ajusta con menos de un año de días ni con incendios constantes", () => {
    expect(ajustar(serie(364, (x) => conHumo(x, 0)))).toBeNull();
    expect(ajustar(serie(800, () => 10).map((p) => ({ ...p, x: [1, 1] })))).toBeNull();
  });

  it("supera al ciclo anual cuando los incendios informan, y el intervalo cubre cerca del 80 %", () => {
    const c = comprobar(serie(1400, conHumo))!;
    expect(c.mejora).toBeGreaterThan(0.4);
    expect(c.cobertura).toBeGreaterThan(0.74);
    expect(c.cobertura).toBeLessThan(0.86);
    expect(c.porDia).toHaveLength(c.dias);
    expect(esConfiable(c)).toBe(true);
  });

  it("cada mes se comprueba solo con días anteriores", () => {
    const pares = serie(1000, conHumo);
    const corte = pares.findIndex((p) => p.fecha === "2024-10-01");
    const antes = comprobar(pares.slice(0, corte))!;
    const alterado = comprobar([...pares.slice(0, corte), ...pares.slice(corte, corte + 31).map((p) => ({ ...p, medido: p.medido * 50 }))])!;
    expect(alterado.porDia.slice(0, antes.dias)).toEqual(antes.porDia);
    expect(alterado.dias).toBe(antes.dias + 31);
  });

  it("no se publica si los incendios no aportan, aunque la temporada se repita bien", () => {
    const c = comprobar(serie(1400, (_, r, f) => (20 + 10 * Math.sin((2 * Math.PI * Date.parse(f)) / 86_400_000 / 365.25)) * Math.exp(0.1 * r)));
    expect(c!.mejora).toBeLessThan(0.02);
    expect(esConfiable(c)).toBe(false);
    expect(comprobar(serie(200, conHumo))).toBeNull();
  });

  it("estima con el valor entre los extremos del intervalo", () => {
    const pares = serie(1400, conHumo);
    const [a, c] = [ajustar(pares)!, comprobar(pares)!];
    const e = estimar(a, c, "2026-12-23", [9, 99]);
    expect(e.valor / Math.exp(1 + 0.2 * Math.log(10) + 0.3 * Math.log(100))).toBeCloseTo(1, 1);
    expect(e.bajo).toBeLessThan(e.valor);
    expect(e.alto).toBeGreaterThan(e.valor);
    expect(e.riesgo).toBeNull();
    expect(estimar(a, c, "2026-12-23", [9, 99], e.valor).riesgo).toBeCloseTo(0.5, 2);
  });
});
