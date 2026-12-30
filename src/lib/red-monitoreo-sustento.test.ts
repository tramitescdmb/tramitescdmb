import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { recorridoCargas, type MuestraCarga } from "@/lib/red-monitoreo-cargas";
import type { FilaMunicipio, Panorama } from "@/lib/red-monitoreo-panorama";
import { sustentoCargas, sustentoPanorama } from "@/lib/red-monitoreo-sustento";

const m = (codigo: string, caudal: number, concentracion: number): MuestraCarga => ({ codigo, fecha: "2025-10-29", caudal, concentracion, menorQue: false });
const { puntos, mayor } = recorridoCargas(["A", "B"], [m("A", 1000, 2.5), m("B", 2000, 10)]);
const cargas = sustentoCargas({ parametro: "DBO5", nombre: "DBO5", punto: puntos[1], tramo: mayor, admisible: { ...puntos[1], objetivo: 5, tramo: "D", norma: "Acuerdo", admite: 864, exceso: 864 }, repetido: { de: "A", a: "B", veces: 3, campanas: 4 } });

const color = { nombre: "", fondo: "", texto: "" };
const fila: FilaMunicipio = { municipio: "Girón", hectareas: 1000, paramo: 0, protegida: 250, conservacion: 250, baja: 100, alta: 900, aire: null, agua: { puntos: 2, mediana: 0.5, categoria: color, cumplen: 2, evaluados: 3 }, carga: null, lluvia: { mm: 80, normal: 160 }, incendios: 10 };
const panorama = {
  puntos: [{ id: "AIRE:1", codigo: "1", nombre: "Ciudadela", red: "AIRE", lat: 7, lon: -73, municipio: "Girón", valor: "55", medido: 14, fecha: "2026-01-01", categoria: color }, { id: "MDC:1", codigo: "RO-01", nombre: "Río de Oro", red: "MDC", lat: 7, lon: -73, municipio: "Girón", valor: "0,50", medido: 0.5, fecha: "2025-10-29", categoria: color, carga: { caudal: 1000, concentracion: 20, menorQue: false, fecha: "2025-10-29", kg: 1728, admite: 432, corriente: "Río de Oro" } }],
  rangoAgua: { desde: "2023-11-01", hasta: "2025-10-31" }, rangoIncendios: { desde: "2025-01-01", hasta: "2025-12-31" }, periodo: null, rangoLluvia: { desde: "2026-02", hasta: "2026-02" }, lluviaPedida: true,
} as unknown as Panorama;
const variables = { saturacion: 90, sst: 10, dqo: 15, conductividad: 100, nitrogeno: 3, fosforo: 0.2, ph: 7.5, coliformes: 40 };
const ficha = sustentoPanorama(panorama, fila, { codigo: "RO-01", fecha: "2025-10-29", variables });

describe("sustento de las cifras", () => {
  it("reemplaza en la fórmula los mismos datos de la pantalla", () => {
    expect(cargas.map((c) => c.ejemplo?.latex)).toEqual([
      String.raw`C_c = 2.000 \times 10 \times 0{,}0036 \times 24 = 1.728\ \text{kg/día}`,
      String.raw`\Delta C_c = 1.728 - 216 = 1.512\ \text{kg/día}`,
      String.raw`\begin{aligned} C_{adm} &= 2.000 \times 5 \times 0{,}0036 \times 24 = 864 \\ E &= 1.728 - 864 = 864\ \text{kg/día} \end{aligned}`,
      String.raw`f = \frac{3}{4} \times 100 = 75\ \%`,
    ]);
    expect(ficha.find((c) => c.titulo.startsWith("Páramo"))?.ejemplo?.latex).toContain(String.raw`\frac{250}{1.000} \times 100 = 25`);
    expect(ficha.find((c) => c.titulo.startsWith("Lluvia"))?.datos.find((d) => d.simbolo === "d")?.valor).toBe("28");
    expect(ficha.find((c) => c.vista === "carga")?.ejemplo?.latex).toContain(String.raw`= 1.728\ \text{kg/día}`);
  });

  it("solo cita tablas y campos que lee el extractor", () => {
    const extractor = readFileSync("scripts/red-monitoreo/extraer-red-monitoreo.sh", "utf8");
    const datos = [...cargas, ...ficha].flatMap((c) => c.datos).filter((d) => d.tabla);
    expect(datos.length).toBeGreaterThan(15);
    for (const d of datos) for (const x of `${d.tabla} ${d.campo}`.match(/[a-z]+_[a-z0-9_]+/g)!) expect(extractor, x).toContain(x);
  });
});
