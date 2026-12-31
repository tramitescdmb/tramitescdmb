import { describe, expect, it } from "vitest";
import { unirPermisos } from "@/lib/red-monitoreo-cruce";
import type { Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { interpretarZona, interpretarZonas, motivo, puntosPorVisitar, tramitesDeZona, veredasDeZona, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";

const peor = { parametro: "Coliformes fecales", unidad: "NMP/100 mL", valor: 24000, objetivo: "máximo 1.000", veces: 24, cuando: "Muestra del 17 de septiembre de 2026" };
const caso = (codigo: string, lat: number, cumplen: number, carga?: { fecha: string; kg: number; admite: number | null }, p: Prioridad["peor"] = peor) => ({
  punto: { id: codigo, codigo, lat, lon: -73.1, carga } as unknown as PuntoPanorama,
  prioridad: { id: codigo, codigo, lat, lon: -73.1, corriente: "Río de Oro", municipio: "Girón", vereda: codigo === "A" ? "Acapulco" : null, cumplen, evaluados: 100, peor: p } as unknown as Prioridad,
});
const casos = [caso("B", 7.02, 50), caso("A", 7, 90, { fecha: "2025-10-29", kg: 900, admite: 100 }), caso("C", 7.2, 70), caso("D", 7.4, 85), caso("E", 7.01, 100, undefined, null), caso("F", 7.6, 95, { fecha: "2025-10-29", kg: 999, admite: null }, null)];
const zonas = zonasPorVisitar(puntosPorVisitar(casos.map((c) => c.punto), casos.map((c) => c.prioridad)));

describe("zonas por visitar", () => {
  it("incluye los puntos que incumplen aunque no tengan caudal, y deja por fuera los que cumplen", () => {
    expect(zonas.map((z) => [z.n, z.nivel, z.puntos.map((p) => p.codigo)])).toEqual([[1, "alta", ["A", "B"]], [2, "media", ["C"]], [3, "baja", ["D"]]]);
  });

  it("dice el motivo: la carga que sobra o el parámetro más alejado", () => {
    expect(motivo(zonas[0].puntos[0])).toBe("Exceso de carga: 800 kg/día de DBO5 por encima de la carga máxima permitida. Muestra del 29 de octubre de 2025");
    expect(motivo(zonas[1].puntos[0])).toBe("Cumplimiento: 70 de 100 análisis. Coliformes fecales: 24.000 NMP/100 mL; máximo permisible: 1.000 NMP/100 mL. No cumple. Muestra del 17 de septiembre de 2026");
    expect(interpretarZonas(zonas, "la jurisdicción", 6).resultado).toBe("La zona de mayor prioridad es la zona 1, Río de Oro (Girón). Exceso de carga: 800 kg/día de DBO5 por encima de la carga máxima permitida. Muestra del 29 de octubre de 2025.");
  });

  it("no pierde el punto sin índice ni caudal, y no dice que cumple donde nadie midió", () => {
    expect(puntosPorVisitar([], casos.map((c) => c.prioridad)).map((p) => p.codigo)).toContain("A");
    expect(interpretarZonas([], "Vetas", 0).significado).toContain("no es posible establecer");
    expect(interpretarZonas([], "Vetas", 2).resultado).toContain("los 2 puntos evaluados cumplen");
  });

  it("reúne los trámites de la zona con los vertimientos primero", () => {
    const fila = (clave: string, tipo: string, lat: number) => ({ clave, tipo, numero: `Res. ${clave}`, estado: null, fecha: null, lat, lon: -73.1, enlace: "/x", vereda: "Chocoa" });
    const cerca = tramitesDeZona(zonas[0], unirPermisos([fila("1", "Concesión", 7.001), fila("2", "Vertimientos", 7.02), fila("3", "Vertimientos", 7.1)], []));
    expect(cerca.map((x) => x.clave)).toEqual(["2", "1"]);
    expect(veredasDeZona(zonas[0], cerca)).toEqual(["Acapulco", "Chocoa"]);
    expect(interpretarZona(zonas[0], cerca).resultado).toContain("Otros puntos de la misma salida de campo: B.");
    expect(interpretarZona(zonas[0], cerca).resultado).toContain("Muestra del 29 de octubre de 2025. Cumplimiento: 90 de 100 análisis");
    expect(interpretarZona(zonas[1], []).seguimiento).toContain("en visita técnica");
  });
});
