import { describe, expect, it } from "vitest";
import { unirPermisos } from "@/lib/red-monitoreo-cruce";
import type { Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { interpretarZona, interpretarZonas, motivo, puntosPorVisitar, tramitesDeZona, veredasDeZona, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";

const peor = { parametro: "Coliformes fecales", unidad: "NMP/100 mL", valor: 24000, objetivo: "máximo 1.000", veces: 24 };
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
    expect(motivo(zonas[0].puntos[0])).toBe("Lleva 800 kg/día de DBO5 por encima de la carga máxima permitida");
    expect(motivo(zonas[1].puntos[0])).toBe("Cumplen el objetivo de calidad 70 de 100 resultados de laboratorio (70 %). Lo más alejado del objetivo es Coliformes fecales: 24.000 NMP/100 mL, y el máximo permitido es 1.000 NMP/100 mL (24 veces el máximo)");
    expect(interpretarZonas(zonas, "la jurisdicción", 6)[0]).toBe("La primera es la zona 1, Río de Oro en Girón. Lleva 800 kg/día de DBO5 por encima de la carga máxima permitida.");
  });

  it("no pierde el punto sin índice ni caudal, y no dice que cumple donde nadie midió", () => {
    expect(puntosPorVisitar([], casos.map((c) => c.prioridad)).map((p) => p.codigo)).toContain("A");
    expect(interpretarZonas([], "Vetas", 0)[0]).toContain("no se puede establecer");
    expect(interpretarZonas([], "Vetas", 2)[0]).toContain("los 2 puntos evaluados cumplen");
  });

  it("reúne los trámites de la zona con los vertimientos primero", () => {
    const fila = (clave: string, tipo: string, lat: number) => ({ clave, tipo, numero: `Res. ${clave}`, estado: null, fecha: null, lat, lon: -73.1, enlace: "/x", vereda: "Chocoa" });
    const cerca = tramitesDeZona(zonas[0], unirPermisos([fila("1", "Concesión", 7.001), fila("2", "Vertimientos", 7.02), fila("3", "Vertimientos", 7.1)], []));
    expect(cerca.map((x) => x.clave)).toEqual(["2", "1"]);
    expect(veredasDeZona(zonas[0], cerca)).toEqual(["Acapulco", "Chocoa"]);
    expect(interpretarZona(zonas[0], cerca).join(" ")).toContain("se cubren también B.");
    expect(interpretarZona(zonas[0], cerca)[0]).toContain("muestra del 29 de octubre de 2025. Además, cumplen el objetivo de calidad 90 de 100 resultados de laboratorio (90 %)");
    expect(interpretarZona(zonas[1], []).at(-1)).toContain("en la visita");
  });
});
