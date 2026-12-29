import { describe, expect, it } from "vitest";
import type { Incendios, PuntoIncendio } from "@/lib/red-monitoreo-incendios";
import { cambio, filtrar, repartir, valorDe } from "@/lib/red-monitoreo-panel";
import { conjuntoIncendios, conjuntoLluvia, INCENDIOS, LLUVIA_SATELITE } from "@/lib/red-monitoreo-panel-municipal";

const MUNICIPIOS = ["Girón", "Vetas"];
const foco = (fecha: string, municipio: string): PuntoIncendio => ({ lat: 7, lon: -73, fecha, hora: "13:00", municipio, vereda: null });
const dia = (fecha: string, ...ms: string[]) => [fecha, { celdas: {}, puntos: ms.map((m) => foco(fecha, m)) }] as const;
const lectura: Incendios = { dias: new Map([dia("2024-01-05", "Girón"), dia("2025-01-05", "Girón", "Girón", "Vetas"), dia("2025-01-09", "Girón"), dia("2030-01-01", "Girón")]), reciente: null, consultado: null, falta: null };
const RANGO = { desde: "2025-01-01", hasta: "2025-12-31" };
const o = { p: INCENDIOS, continua: true, medida: "usual" as const, filtros: {} };

describe("datos por municipio en el constructor", () => {
  const c = conjuntoIncendios(lectura, MUNICIPIOS, { desde: "2024-01-01", hasta: "2030-12-31" }, false);

  it("los incendios de la jurisdicción son la suma de los municipios", () => {
    expect(repartir(c, "anio", RANGO, o)).toEqual([{ clave: "2025", etiqueta: "2025", valor: expect.closeTo(4), estaciones: 2 }]);
    expect(repartir(c, "municipio", RANGO, { ...o, filtros: { anio: "2025", mes: "2025-01" } }).map((x) => [x.etiqueta, x.valor])).toEqual([["Girón", 3], ["Vetas", 1]]);
    expect(cambio(c, filtrar(c, { mes: "2025-01" }, RANGO), o, 1)?.valor).toBe(3);
  });

  it("los días sin lectura del satélite no cuentan como días sin incendios", () => {
    expect(c.filas.some((f) => f.clave > "2025-12")).toBe(false);
    expect(conjuntoIncendios(lectura, MUNICIPIOS, { desde: "2025-01-01", hasta: "2025-01-31" }, true).filas).toHaveLength(62);
  });

  it("la lluvia es el promedio de los municipios y omite el mes sin dato", () => {
    const l = conjuntoLluvia([{ mes: "2025-01", municipios: [{ municipio: "Girón", mm: 100 }, { municipio: "Vetas", mm: 50 }] }, { mes: "2025-02", municipios: [{ municipio: "Girón", mm: NaN }, { municipio: "Otro", mm: 9 }] }], MUNICIPIOS);
    expect(l.filas).toHaveLength(2);
    expect(valorDe(l.filas, { ...o, p: LLUVIA_SATELITE })?.valor).toBe(75);
  });
});
