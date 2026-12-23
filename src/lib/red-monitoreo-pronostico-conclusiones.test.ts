import { describe, expect, it } from "vitest";
import { parametroDe, sumarDias } from "@/lib/red-monitoreo";
import type { Comprobacion } from "@/lib/red-monitoreo-pronostico";
import type { EstacionPronostico } from "@/lib/red-monitoreo-pronostico-datos";
import { conclusionDiaria, conclusionError, conclusionEstacion, conclusionMensual, conclusionRed } from "@/lib/red-monitoreo-pronostico-conclusiones";

const p = parametroDe("AIRE", "PM25")!;
const HOY = "2026-12-22";
const comprobada = (error: number, mejora: number, meses = 12): Comprobacion => ({ dias: 400, meses, error, errorCiclo: 4, mejora, sesgo: -0.5, cobertura: 0.75, residuos: [], porMes: [], porDia: [] });
const estacion = (nombre: string, valores: number[], comprobaciones: Comprobacion[], habitual: EstacionPronostico["habitual"] = null): EstacionPronostico => ({
  estacion: { id: nombre, red: "AIRE", codigo: nombre, nombre } as EstacionPronostico["estacion"],
  comprobaciones,
  estimados: valores.map((valor, k) => ({ fecha: sumarDias(HOY, k), valor, bajo: valor - 4, alto: valor + 6, riesgo: valor > 37 ? 0.6 : 0.001 })),
  habitual,
});

describe("conclusiones del pronóstico del aire", () => {
  it("un cambio menor que el error no se presenta como tendencia", () => {
    const c = conclusionEstacion(estacion("Norte", [15.9, 14.8], [comprobada(2.6, 0.3), comprobada(3.3, 0.15)], { mediana: 12.4, incendios: 0.41 }), p, HOY);
    expect(c.sintesis).toBe("Categoría Aceptable en los 2 días, sin cambio definido.");
    expect(c.apoyo).toBe("La concentración de hoy queda 28 % por encima de la mediana de diciembre (12,4 µg/m³).");
    expect(c.cifras.map((x) => x.valor)).toEqual(["+41 %", "−1,1 µg/m³ (error ±3,3)", "menor del 1 %"]);
  });

  it("señala el ascenso definido y la superación del límite, y nombra la estación", () => {
    const alta = estacion("Norte", [20, 30], [comprobada(2, 0.3), comprobada(3, 0.2)]);
    expect(conclusionEstacion(alta, p, HOY).sintesis).toBe("Categoría Aceptable en los 2 días, con ascenso de la concentración.");
    const sobre = estacion("Sur", [30, 40], [comprobada(2, 0.3), comprobada(3, 0.2)]);
    expect(conclusionEstacion(sobre, p, HOY)).toMatchObject({ tono: "alerta", sintesis: "Superación estimada del nivel de 37 µg/m³ el 23 de diciembre." });
    expect(conclusionRed([alta, sobre], p)).toMatchObject({ tono: "alerta", sintesis: "Se estima superación del nivel de 37 µg/m³ en Sur." });
    expect(conclusionRed([alta], p).sintesis).toBe("Categoría Aceptable en Norte, sin superar el nivel de 37 µg/m³.");
  });

  it("lee el contraste diario y mensual con las cifras de la gráfica", () => {
    const dias = Array.from({ length: 100 }, (_, i) => ({ fecha: sumarDias("2025-01-01", i), medido: 10 + (i % 10), estimado: 10 + (i % 10) * 0.5 }));
    const d = conclusionDiaria(dias, p)!;
    expect(d.sintesis).toBe("El modelo reproduce la variación diaria (ρ = 1,00).");
    expect(d.apoyo).toContain("En los 10 días de mayor concentración estima 24 % menos de lo medido");
    expect(conclusionDiaria(dias.slice(0, 20), p)).toBeNull();
    const meses = Array.from({ length: 12 }, (_, i) => ({ mes: `2025-${String(i + 1).padStart(2, "0")}`, medido: i === 2 ? 28 : 10, estimado: i === 2 ? 20 : 10 }));
    expect(conclusionMensual(meses, p)!.sintesis).toBe("El modelo subestima los meses de mayor concentración en 17 %.");
    expect(conclusionMensual(meses, p)!.apoyo).toContain("La mayor diferencia fue en marzo de 2025: 28 medido y 20 estimado.");
  });

  it("dice qué pronósticos no se publican y por qué", () => {
    const e = [estacion("Norte", [15], [comprobada(2.6, 0.31), comprobada(3, 0.098)]), estacion("Sur", [15], [comprobada(2.6, 0.26), comprobada(3, 0.2, 4)])];
    const c = conclusionError(e, p)!;
    expect(c.sintesis).toBe("Incluir los incendios reduce el error 26 a 31 % el mismo día.");
    expect(c.apoyo).toContain("Se publican 2 de 4 pronósticos.");
    expect(c.apoyo).toContain("Norte a un día, con una reducción de 9,8 % y Sur a un día, con 4 meses comprobados");
    expect(conclusionError([estacion("Norte", [], [comprobada(4, 0.02)])], p)!.sintesis).toContain("no se publica");
  });
});
