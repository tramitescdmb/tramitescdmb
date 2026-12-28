import { describe, expect, it } from "vitest";
import { unirPermisos } from "@/lib/red-monitoreo-cruce";
import { corrientesConExceso, resumirDecision } from "@/lib/red-monitoreo-decision";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";

const punto = (codigo: string, corriente: string, kg: number, admite: number | null, objetivo: number | null = admite === null ? null : 12) =>
  ({ id: codigo, codigo, municipio: "Girón", lat: 7, lon: -73.1, carga: { kg, admite, objetivo, norma: null, caudal: 100, concentracion: 20, menorQue: false, fecha: "2025-10-29", corriente } }) as PuntoPanorama;
const puntos = [punto("A", "Río Frío", 300, 200), punto("B", "Río de Oro", 1000, 400), punto("C", "Río de Oro", 100, 400), punto("D", "Quebrada", 50, null), punto("E", "Río Tona", 5, 10)];
const vertimiento = (id: string) => ({ clave: id, tipo: "Vertimientos", numero: `Res. ${id}`, estado: null, fecha: null, lat: 7.001, lon: -73.1, enlace: "" });
const permisos = { permisos: unirPermisos([vertimiento("1"), vertimiento("2")], []), total: 2 };

describe("resumen para decidir sobre la carga contaminante", () => {
  it("ordena las corrientes por el punto donde más sobra", () => {
    expect(corrientesConExceso(puntos).map((c) => [c.corriente, c.pasan, c.evaluados, c.peor.codigo, Math.round(c.reducir * 100)])).toEqual([["Río de Oro", 1, 2, "B", 60], ["Río Frío", 1, 1, "A", 33]]);
  });

  it("dice cómo está el lugar, dónde empezar y qué hacer", () => {
    const r = resumirDecision(puntos, permisos, 2)!;
    expect(r.datos.map((d) => d.cifra)).toEqual(["2 de 4 puntos", "B, Río de Oro"]);
    expect(r.datos[1].texto).toBe("Exceso de 600 kg/día. Hay que reducir el 60 % de la carga que lleva ese punto.");
    expect(r.acciones[1]).toContain("los 2 vertimientos con resolución a 2 km o menos");
    expect(resumirDecision(puntos, null, 2)!.acciones[1]).toContain("permisos de vertimiento");
    expect(resumirDecision(puntos, { permisos: [], total: 0 }, 2)!.acciones[1]).toContain("descargas sin permiso");
  });

  it("no da por bueno ni por malo un punto sin objetivo", () => {
    expect(resumirDecision(puntos, permisos, 2, "D")).toMatchObject({ sobra: null, datos: [{ cifra: "50 kg/día" }, { cifra: "Sin definir" }] });
    expect(resumirDecision([punto("F", "X", 5, null, 2)], permisos, 2, "F")!.acciones[0]).toContain("laboratorio");
    expect(resumirDecision([puntos[4]], permisos, 2)).toMatchObject({ sobra: false, datos: [{ texto: "Ninguno lleva más DBO5 de la que admite el río." }] });
    expect(resumirDecision([], permisos, 2)).toBeNull();
  });
});
