import { describe, expect, it } from "vitest";
import { temasDe } from "@/lib/red-monitoreo-resumen-temas";
import type { FilaCaudal } from "@/lib/red-monitoreo-caudal";
import type { FilaMunicipio, PuntoPanorama } from "@/lib/red-monitoreo-panorama";

const fila = (municipio: string, x: Partial<FilaMunicipio> = {}) => ({ municipio, aire: null, agua: null, carga: null, lluvia: null, incendios: null, ...x }) as FilaMunicipio;
const punto = (codigo: string, kg: number, admite: number | null) => ({ id: codigo, codigo, municipio: "Girón", carga: { corriente: "Río de Oro", kg, admite, fecha: "2025-10-29" } }) as unknown as PuntoPanorama;
const sin = { municipios: [], zonas: [], puntos: [], avance: [], base: null, caudal: [] };

describe("situación por tema", () => {
  it("no inventa temas cuando no hay datos o todo está dentro de lo normal", () => {
    expect(temasDe({ ...sin, lugar: fila("") })).toEqual([]);
    expect(temasDe({ ...sin, lugar: fila("", { incendios: 0, lluvia: { mm: 90, normal: 100 }, aire: { ica: 73, categoria: { nombre: "Aceptable" } as never, estaciones: 1, sobre: 0 } }), puntos: [punto("A", 50, 100)] })).toEqual([]);
  });

  it("cuenta los puntos con exceso solo entre los que tienen carga máxima y señala el mayor", () => {
    const [a] = temasDe({ ...sin, lugar: fila(""), puntos: [punto("A", 300, 100), punto("B", 900, 100), punto("C", 50, 100), punto("D", 999, null)] });
    expect(a).toMatchObject({ vista: "carga", cifra: "2 de 3", nivel: "alto" });
    expect(a.critico).toBe("Río de Oro, punto B. Exceso de 800 kg/día de DBO5. Muestra del 29 de octubre de 2025");
  });

  it("en la jurisdicción nombra el municipio más crítico y en un municipio da su propio dato", () => {
    const vetas = fila("Vetas", { lluvia: { mm: 44, normal: 100 }, incendios: 1 });
    const municipios = [fila("Girón", { lluvia: { mm: 60, normal: 100 }, incendios: 1200 }), vetas];
    const todo = temasDe({ ...sin, municipios, lugar: fila("", { lluvia: { mm: 57, normal: 100 }, incendios: 1201 }) });
    expect(todo.map((a) => [a.vista, a.cifra, a.critico])).toEqual([["lluvia", "43 %", "El déficit se registra en toda la jurisdicción. La diferencia entre municipios es menor que el margen de error del satélite"], ["incendios", "100 %", "Girón, con 1.200 puntos de calor"]]);
    const [lluvia, ...otros] = temasDe({ ...sin, municipios, lugar: vetas });
    expect(lluvia.critico).toBe("El déficit se registra en todo el municipio");
    expect(otros).toEqual([]);
  });

  it("no menciona concesiones a quien no puede consultarlas", () => {
    const f = (concesiones: number | null) => [{ punto: { codigo: "GY-01", corriente: "Río Frío", fecha: "2026-09-17" }, nivel: "bajo", relacion: 0.25, concesiones }] as unknown as FilaCaudal[];
    expect(temasDe({ ...sin, lugar: fila(""), caudal: f(null) })[0].critico).not.toContain("concesi");
    expect(temasDe({ ...sin, lugar: fila(""), caudal: f(3) })[0].critico).toMatch(/3 concesiones de aguas cerca\. Aforo del 17 de septiembre de 2026$/);
  });
});
