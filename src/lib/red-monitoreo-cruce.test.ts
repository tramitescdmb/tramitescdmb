import { describe, expect, it } from "vitest";
import { cercanos, claseDe, contar, interpretarCruce, porExceso, porRevisar, unirPermisos } from "@/lib/red-monitoreo-cruce";

const fila = (clave: string, tipo: string, lat: number, numero = `Res. ${clave}`) => ({ clave, tipo, numero, estado: null, fecha: null, lat, lon: -73.1, enlace: `/historico/solicitudes/${clave}`, detalle: "Finca de Ana" });
const punto = { codigo: "RO-01", lugar: "Río de Oro", lat: 7, lon: -73.1, kg: 500, admite: 200 };

describe("cruce de la carga con los trámites resueltos", () => {
  it("clasifica el trámite por su nombre", () => {
    expect(["Permiso de Vertimientos", "Concesión de aguas superficiales", "Ocupación de cauces, playas y lechos", "Aprovechamiento forestal", "Concesión forestal"].map(claseDe)).toEqual(["vertimiento", "concesion", "cauce", "otro", "otro"]);
  });

  it("prefiere la coordenada de la visita, exige resolución y no pasa el proyecto", () => {
    const r = unirPermisos([fila("1", "Concesión", 7.001)], [fila("1", "Concesión", 7.9), fila("2", "Concesión", 7.002), fila("3", "Concesión", 7.002, "Solicitud 3"), { ...fila("4", "Concesión", 7.002), estado: "Negada" }]);
    expect(r.map((p) => [p.clave, p.lat, p.visita])).toEqual([["1", 7.001, true], ["2", 7.002, false]]);
    expect(JSON.stringify(r)).not.toContain("Ana");
  });

  it("busca a la distancia pedida, del más cercano al más lejano", () => {
    const permisos = unirPermisos([fila("1", "Vertimientos", 7.015), fila("2", "Concesión", 7.001), fila("3", "Concesión", 7.03)], []);
    expect(cercanos(punto, permisos, 2).map((p) => p.clave)).toEqual(["2", "1"]);
    expect(contar(cercanos(punto, permisos, 5))).toEqual([{ clase: "vertimiento", n: 1 }, { clase: "concesion", n: 2 }]);
  });

  it("interpreta según lo que hay cerca y si sobra carga", () => {
    const permisos = unirPermisos([fila("1", "Vertimientos", 7.001), fila("2", "Concesión", 7.001)], []);
    expect(interpretarCruce(punto, permisos, 2)).toEqual([
      "Exceso de 300 kg/día. Conviene verificar primero ese vertimiento: si cumple lo autorizado y si descarga aguas arriba del punto.",
      "La concesión de esa zona puede estar tomando agua que no cumple el objetivo de calidad: conviene comparar el uso autorizado con la calidad medida.",
    ]);
    expect(interpretarCruce({ ...punto, admite: 900 }, permisos, 2)).toEqual(["A 2 km o menos hay 1 vertimiento y 1 concesión de aguas con resolución. En este punto no hay exceso de carga."]);
    expect(interpretarCruce(punto, permisos, 2, false)[0]).toMatch(/^Conviene verificar primero ese vertimiento/);
    expect(interpretarCruce(punto, permisos.slice(1), 2, false)[0]).toMatch(/^No hay permisos de vertimiento con ubicación registrada a 2 km o menos/);
    expect(interpretarCruce({ ...punto, admite: null }, permisos.slice(1), 2, false)).toEqual(["A 2 km o menos hay 1 concesión de aguas con resolución.", "Una concesión autoriza a tomar agua, no a descargar. Entre los trámites ubicados no hay vertimientos."]);
    expect(interpretarCruce(punto, [], 1)[0]).toContain("en la visita");
  });

  it("pone primero los vertimientos y los puntos con más exceso", () => {
    const permisos = unirPermisos([fila("1", "Concesión", 7.001), fila("2", "Vertimientos", 7.015), fila("3", "Vertimientos", 7.01)], []);
    expect(porRevisar(cercanos(punto, permisos, 2)).map((p) => p.clave)).toEqual(["3", "2", "1"]);
    expect(porExceso([{ kg: 900, admite: null }, { kg: 10, admite: 50 }, { kg: 500, admite: 200 }, { kg: 950, admite: null }]).map((p) => p.kg)).toEqual([500, 10, 950, 900]);
  });
});
