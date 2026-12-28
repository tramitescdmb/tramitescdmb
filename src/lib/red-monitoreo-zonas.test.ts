import { describe, expect, it } from "vitest";
import { unirPermisos } from "@/lib/red-monitoreo-cruce";
import { interpretarZona, tramitesDeZona, veredasDeZona, zonasPorVisitar } from "@/lib/red-monitoreo-zonas";

const punto = (codigo: string, lat: number, kg: number, admite: number | null = 100) => ({ id: codigo, codigo, lugar: "", corriente: "Río de Oro", municipio: "Girón", vereda: codigo === "A" ? "Acapulco" : null, lat, lon: -73.1, kg, admite });
const fila = (clave: string, tipo: string, lat: number) => ({ clave, tipo, numero: `Res. ${clave}`, estado: null, fecha: null, lat, lon: -73.1, enlace: "/x", vereda: "Chocoa" });

describe("zonas por visitar", () => {
  const zonas = zonasPorVisitar([punto("B", 7.03, 300), punto("A", 7, 900), punto("C", 7.2, 200), punto("D", 7.01, 50), punto("E", 7.01, 999, null)]);

  it("agrupa los puntos con exceso alrededor del mayor y deja por fuera los que cumplen o no tienen objetivo", () => {
    expect(zonas.map((z) => [z.n, z.puntos.map((p) => p.codigo)])).toEqual([[1, ["A", "B"]], [2, ["C"]]]);
  });

  it("cuenta cada trámite una vez, con la distancia a su punto más cercano y los vertimientos primero", () => {
    const permisos = unirPermisos([fila("1", "Concesión", 7.001), fila("2", "Vertimientos", 7.025), fila("3", "Vertimientos", 7.1)], []);
    const cerca = tramitesDeZona(zonas[0], permisos, 5);
    expect(cerca.map((x) => x.clave)).toEqual(["2", "1"]);
    expect(Math.round(cerca[0].metros)).toBe(556);
    expect(veredasDeZona(zonas[0], cerca)).toEqual(["Acapulco", "Chocoa"]);
    expect(interpretarZona(zonas[0], cerca, 5)).toContain("Una salida cubre 2 puntos: A y B. Hay 1 vertimiento con resolución");
    expect(interpretarZona(zonas[1], [], 2)).toContain("descargas sin permiso aguas arriba de C");
  });
});
