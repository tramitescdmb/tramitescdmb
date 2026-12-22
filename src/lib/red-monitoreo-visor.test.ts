import { describe, expect, it } from "vitest";
import { CATEGORIAS_ICA } from "@/lib/red-monitoreo";
import { ultimosDatos } from "@/lib/red-monitoreo-datos";
import { areaZona, circulo, csvVisor, enZona, escalaDe, filtrarVisor, geoJsonVisor, htmlReporteVisor, radioLluvia, tramosDeRio, type PuntoVisor } from "@/lib/red-monitoreo-visor";
import { CAPAS_CONTEXTO } from "@/lib/capas-contexto";
import { cargarCapa, nombresDelPunto, relacionar } from "@/lib/red-monitoreo-visor-capas";
import { municipioDe } from "@/lib/red-monitoreo-visor-datos";

const punto = (cambios: Partial<PuntoVisor>): PuntoVisor => ({
  id: "AIRE:1", red: "AIRE", codigo: "1", nombre: "Ciudadela", municipio: "Bucaramanga", lat: 7.1, lon: -73.12, valor: 52, texto: "52", indicador: "ICA del aire", categoria: CATEGORIAS_ICA[1],
  fecha: "2026-10-31", incompleto: false, detalle: [["Días válidos", "300"]], serie: [], tituloSerie: "", ...cambios,
});
const periodo = { desde: "2025-11-01", hasta: "2026-10-31" };

describe("visor de la red de monitoreo", () => {
  it("parte el río entre puntos y cada tramo toma el punto donde termina", () => {
    const rio: [number, number][] = [[7.0, -73.1], [7.1, -73.1], [7.2, -73.1]];
    const puntos = [7.02, 7.1, 7.18].map((lat, i) => punto({ id: `MDC:P${i}`, red: "MDC", lat, lon: -73.101 }));
    const tramos = tramosDeRio("Río de prueba", [rio], puntos);
    expect(tramos.map((t) => t.hasta)).toEqual(["MDC:P1", "MDC:P2"]);
    expect(tramos[0].trazo[0][0]).toBeCloseTo(7.02, 3);
    expect(tramos[1].trazo.at(-1)![0]).toBeCloseTo(7.18, 3);
  });

  it("no ubica sobre el río un punto lejano", () => {
    const puntos = [punto({ id: "a", lat: 7.02, lon: -73.1 }), punto({ id: "b", lat: 7.1, lon: -73.2 })];
    expect(tramosDeRio("Río", [[[7.0, -73.1], [7.2, -73.1]]], puntos)).toEqual([]);
  });

  it("el área del círculo de lluvia es proporcional a los milímetros", () => {
    const [grande, chico] = [radioLluvia(2000, 2000), radioLluvia(500, 2000)];
    expect(grande).toBeGreaterThan(chico);
    expect(Number.isFinite(radioLluvia(0, 0))).toBe(true);
  });

  it("filtra por red, municipio y texto sin tildes", () => {
    const ps = [punto({}), punto({ id: "MDC:SA-07", red: "MDC", codigo: "SA-07", nombre: "Río Suratá", municipio: "Matanza" })];
    expect(filtrarVisor(ps, { redes: ["AIRE", "MDC", "RHC"], municipio: "", q: "surata" })).toHaveLength(1);
    expect(filtrarVisor(ps, { redes: ["AIRE"], municipio: "", q: "" })).toHaveLength(1);
    expect(filtrarVisor(ps, { redes: ["AIRE", "MDC"], municipio: "Matanza", q: "" })[0].codigo).toBe("SA-07");
  });

  it("las descargas nombran el índice y el último dato", () => {
    expect(csvVisor([punto({})], periodo)).toContain("ICA del aire;52");
    expect(csvVisor([punto({})], periodo)).toContain("2026-10-31");
    const geo = JSON.parse(geoJsonVisor([punto({})], periodo));
    expect(geo.features[0].geometry.coordinates).toEqual([-73.12, 7.1]);
  });

  it("una zona descuenta los huecos y acepta varios polígonos", () => {
    const cuadro = (o: number, l: number): [number, number][] => [[7 + o, -73 + o], [7 + o, -73 + o + l], [7 + o + l, -73 + o + l], [7 + o + l, -73 + o]];
    const zona = { nombre: "Páramo", poligonos: [[cuadro(0, 0.1), cuadro(0.04, 0.02)], [cuadro(1, 0.1)]] };
    expect(enZona(zona, [7.01, -72.99])).toBe(true);
    expect(enZona(zona, [7.05, -72.95])).toBe(false);
    expect(enZona(zona, [8.05, -71.95])).toBe(true);
    expect(areaZona({ ...zona, poligonos: [zona.poligonos[0]] }) / areaZona({ nombre: null, poligonos: [[cuadro(0, 0.1)]] })).toBeCloseTo(0.96, 2);
    expect(JSON.parse(geoJsonVisor([], periodo, zona)).features[0].geometry.coordinates).toHaveLength(2);
    expect(areaZona({ nombre: null, poligonos: [[circulo([7.1, -73.1], 2000)]] }) / (Math.PI * 2000 ** 2)).toBeCloseTo(1, 1);
  });

  it("los datos sin categoría oficial se reparten en cinco rangos", () => {
    const de = escalaDe("MDC", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(de(1).nombre).toBe("1 a 2");
    expect(de(10).nombre).toBe("9 a 10");
    expect(escalaDe("RHC", [5, 5])(5).nombre).toBe("5");
  });

  it("relaciona los puntos con las capas y dice dónde no hay", () => {
    const cuadro = (nombre: string, lon: number) => ({ type: "Feature" as const, properties: { nombre, tipo: "Parque" }, geometry: { type: "Polygon" as const, coordinates: [[[lon, 7], [lon + 0.1, 7], [lon + 0.1, 7.2], [lon, 7.2], [lon, 7]]] } });
    const areas = cargarCapa(CAPAS_CONTEXTO.find((c) => c.id === "areas")!, [cuadro("Con punto", -73.2), cuadro("Vecina", -73.1), cuadro("Lejana", -72)]);
    const ps = [punto({}), punto({ id: "x", lat: 6 })];
    expect(relacionar(areas, ps)).toMatchObject({ fuera: 1, sinPuntos: ["Lejana", "Vecina"], grupos: [{ nombre: "Con punto", tipo: "Parque", puntos: [{ id: "AIRE:1" }] }] });
    // La vecina comparte el borde con la zona, pero no superficie.
    expect(relacionar(areas, [ps[0]], { nombre: null, poligonos: [[[[7, -73.2], [7, -73.1], [7.2, -73.1], [7.2, -73.2]]]] }).sinPuntos).toEqual([]);
    const rio = cargarCapa(CAPAS_CONTEXTO.find((c) => c.id === "hidro")!, [{ type: "Feature", properties: { nombre: "Río" }, geometry: { type: "LineString", coordinates: [[-73.121, 7], [-73.121, 7.2]] } }]);
    expect(ps.map((p) => nombresDelPunto(rio, p))).toEqual(["Río", ""]);
    expect(csvVisor(ps, periodo, [{ nombre: "areas_protegidas", de: (p) => nombresDelPunto(areas, p) }])).toContain("Con punto");
    const html = htmlReporteVisor({ titulo: "R", periodo: "2026", filtros: [], puntos: ps, tramos: [], limites: [], capas: [relacionar(areas, ps)], generado: "hoy" });
    expect(html).toContain("1 de 2 puntos están dentro de esta capa");
    expect(html).toContain("Lejana; Vecina");
  });

  it("el reporte escapa los nombres", () => {
    const html = htmlReporteVisor({ titulo: "Reporte", periodo: "2026", filtros: [], puntos: [punto({ nombre: "<b>x</b>" })], tramos: [], limites: [{ nombre: "Bucaramanga", anillos: [[[7, -73.2], [7.2, -73.2], [7.2, -73]]] }], generado: "hoy" });
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).not.toContain("<b>x</b>");
  });

  it("ubica el municipio y descarta lo que queda por fuera de los 13", () => {
    expect(municipioDe(7.119, -73.122)).toBe("Bucaramanga");
    expect(municipioDe(4.6, -74.08)).toBeNull();
  });

  it("el último dato de cada red nombra el parámetro solo si los demás van atrás", () => {
    const serie = (estacionId: string, parametro: string, hasta: string) => ({ estacionId, parametro, desde: "2010-01-01", hasta, registros: 1 });
    expect(ultimosDatos([serie("AIRE:1", "PM25", "2026-10-31"), serie("AIRE:2", "PM10", "2026-10-31"), serie("RHC:1", "CAUDAL", "2026-11-26"), serie("RHC:2", "PRECIPITACION", "2026-10-31")])).toEqual([
      { red: "AIRE", fecha: "2026-10-31", parametro: null },
      { red: "RHC", fecha: "2026-11-26", parametro: "Caudal aforado" },
    ]);
  });
});
