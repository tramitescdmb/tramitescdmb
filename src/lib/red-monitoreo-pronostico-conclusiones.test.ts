import { describe, expect, it } from "vitest";
import { parametroDe, sumarDias } from "@/lib/red-monitoreo";
import type { Comprobacion } from "@/lib/red-monitoreo-pronostico";
import type { EstacionPronostico } from "@/lib/red-monitoreo-pronostico-datos";
import { conclusionConfiabilidad, conclusionDiaria, conclusionError, conclusionEstacion, conclusionRed, razones } from "@/lib/red-monitoreo-pronostico-conclusiones";

const p = parametroDe("AIRE", "PM25")!;
const HOY = "2026-12-22";
const comprobada = (error: number, mejora: number, meses = 12): Comprobacion => ({ dias: 400, meses, error, errorCiclo: 4, mejora, sesgo: -0.5, cobertura: 0.75, nivel: 0.8, residuos: [], porMes: [], porDia: [] });
const estacion = (nombre: string, valores: number[], comprobaciones: Comprobacion[], habitual: EstacionPronostico["habitual"] = null): EstacionPronostico => ({
  estacion: { id: nombre, red: "AIRE", codigo: nombre, nombre } as EstacionPronostico["estacion"],
  comprobaciones,
  estimados: valores.map((valor, k) => ({ fecha: sumarDias(HOY, k), valor, bajo: valor - 4, alto: valor + 6, riesgo: valor > 37 ? 0.6 : 0.001 })),
  habitual,
});

describe("conclusiones del pronóstico del aire", () => {
  const hoyNorte = () => estacion("Norte", [15.9, 14.8], [comprobada(2.6, 0.3), comprobada(3.3, 0.15)], { mediana: 12.4, incendios: 0.41 });

  it("un cambio menor que el error no se presenta como tendencia", () => {
    const c = conclusionEstacion(hoyNorte(), p, HOY);
    expect(c.sintesis).toBe("Categoría estimada: Aceptable los 2 días, sin superar la norma.");
    expect(c.apoyo).toBe("La estimación de hoy es 28 % superior a la de un día usual de diciembre (12,4 µg/m³).");
  });

  it("señala el cambio definido y la superación del límite, y nombra la estación", () => {
    const alta = estacion("Norte", [20, 30], [comprobada(2, 0.3), comprobada(3, 0.2)]);
    expect(conclusionEstacion(alta, p, HOY).apoyo).toBe("La concentración estimada aumenta hacia el 23 de diciembre.");
    const sobre = estacion("Sur", [30, 40], [comprobada(2, 0.3), comprobada(3, 0.2)]);
    expect(conclusionEstacion(sobre, p, HOY)).toMatchObject({ tono: "alerta", sintesis: "Superaría el nivel máximo permisible el 23 de diciembre." });
    expect(conclusionRed([alta, sobre], p)).toMatchObject({ tono: "alerta", sintesis: "Del 22 al 23 de diciembre de 2026, la estimación central del PM2.5 supera el nivel máximo permisible de 37 µg/m³ en Sur." });
    expect(conclusionRed([alta], p).sintesis).toBe("Del 22 al 23 de diciembre de 2026, la estimación central del PM2.5 está por debajo del nivel máximo permisible de 37 µg/m³ en Norte.");
  });

  it("explica la conclusión con los incendios, lo usual del mes y la norma", () => {
    const xs = razones([hoyNorte()], p, HOY, [300, 335], 210);
    expect(xs.map((x) => x.cifra)).toEqual(["635 en cinco días", "28 % más que lo usual", "15,9 de 37 µg/m³"]);
    expect(xs[0].texto).toContain("equivale a 3,0 veces ese valor");
  });

  it("dice cuánto se equivoca y si eso cambia la conclusión", () => {
    const c = conclusionConfiabilidad([hoyNorte()], [], p)!;
    expect(c.sintesis).toBe("En promedio, lo estimado se aparta de lo medido 2,6 µg/m³ el mismo día y 3,3 a un día.");
    expect(c.apoyo).toBe("El valor más alto estimado es inferior en 21,1 µg/m³ al nivel máximo permisible.");
    expect(c.significado).toBe("Por lo anterior, el error del modelo no cambia la conclusión sobre la norma.");
  });

  it("lee el contraste diario con las cifras de la gráfica", () => {
    const dias = Array.from({ length: 100 }, (_, i) => ({ fecha: sumarDias("2025-01-01", i), medido: 10 + (i % 10), estimado: 10 + (i % 10) * 0.5 }));
    const d = conclusionDiaria(dias, p)!;
    expect(d.sintesis).toBe("El modelo reproduce la variación diaria (ρ = 1,00).");
    expect(d.apoyo).toContain("En los 10 días de mayor concentración estima 24 % menos de lo medido");
    expect(conclusionDiaria(dias.slice(0, 20), p)).toBeNull();
  });

  it("dice qué pronósticos no se publican y por qué", () => {
    const e = [estacion("Norte", [15], [comprobada(2.6, 0.31), comprobada(3, 0.098)]), estacion("Sur", [15], [comprobada(2.6, 0.26), comprobada(3, 0.2, 4)])];
    const c = conclusionError(e, p)!;
    expect(c.sintesis).toBe("Incluir los puntos de calor reduce el error 26 a 31 % el mismo día.");
    expect(c.apoyo).toContain("Se publican 2 de 4 pronósticos.");
    expect(c.apoyo).toContain("Norte a un día, con una reducción de 9,8 % y Sur a un día, con 4 meses comprobados");
    expect(conclusionError([estacion("Norte", [], [comprobada(4, 0.02)])], p)!.sintesis).toContain("no se publica");
  });
});
