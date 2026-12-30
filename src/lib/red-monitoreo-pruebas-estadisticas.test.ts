import { describe, expect, it } from "vitest";
import { efectoLluvia, mannWhitney, mesAltoPorAnio } from "@/lib/red-monitoreo-estadistica";
import { comprobar, COBERTURA, type Par } from "@/lib/red-monitoreo-pronostico";

const anio = (alto: number) => ({ valores: Array.from({ length: 12 }, (_, i) => (i === alto ? 30 : 10 + i)) });

describe("ciclo anual por año", () => {
  it("dice que se repite solo si el mes queda entre los tres más altos en tres de cada cuatro años", () => {
    expect(mesAltoPorAnio([anio(2), anio(2), anio(2)], 2)).toEqual({ veces: 3, de: 3, repite: true });
    expect(mesAltoPorAnio([anio(2), anio(5), anio(6)], 2)).toEqual({ veces: 1, de: 3, repite: false });
    expect(mesAltoPorAnio([anio(2), anio(2)], 2).repite).toBe(false);
  });
});

describe("contraste con lluvia en días seguidos", () => {
  it("da una probabilidad mayor cuando un día se parece al anterior", () => {
    let s = 7;
    const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
    let [nivel, llueve] = [20, false];
    const dias = Array.from({ length: 600 }, (_, i) => {
      const fecha = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
      if (azar() < 0.15) llueve = !llueve;
      nivel = 0.9 * nivel + 0.1 * (20 + (azar() - 0.5) * 60);
      return { fecha, valor: nivel - (llueve ? 0.5 : 0), mm: llueve ? 5 : 0 };
    });
    const corregido = efectoLluvia(dias, dias.map((d) => ({ fecha: d.fecha, valor: d.mm })))!;
    const libre = mannWhitney(dias.filter((d) => d.mm >= 1).map((d) => d.valor), dias.filter((d) => d.mm < 1).map((d) => d.valor));
    expect(Math.abs(corregido.z)).toBeLessThan(Math.abs(libre.z));
    expect(corregido.p).toBeGreaterThan(libre.p);
  });
});

describe("amplitud del intervalo del pronóstico", () => {
  it("se ensancha hasta cubrir la parte exigida de los días comprobados", () => {
    let s = 11;
    const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const pares: Par[] = Array.from({ length: 900 }, (_, i) => ({
      fecha: new Date(Date.UTC(2023, 0, 1 + i)).toISOString().slice(0, 10),
      // La dispersión crece con el tiempo: el intervalo del 80 % se queda corto.
      medido: Math.exp(3 + (azar() - 0.5) * (0.4 + i / 1500)),
      x: [azar(), azar()],
    }));
    const c = comprobar(pares)!;
    expect(c.nivel).toBeGreaterThan(COBERTURA);
    expect(c.cobertura).toBeGreaterThanOrEqual(COBERTURA);
  });
});
