import { describe, it, expect } from "vitest";
import { fechaDeFilaListado, mejorFechaRadicacionVital, parsearFechaVital } from "@/lib/vital-fecha";

const iso = (d: Date | null) => d?.toISOString() ?? null;

describe("parsearFechaVital", () => {
  it("lee los formatos que entrega VITAL", () => {
    expect(iso(parsearFechaVital("2026-11-17 00:00:00"))).toBe("2026-11-17T00:00:00.000Z");
    expect(iso(parsearFechaVital("2026-11-17"))).toBe("2026-11-17T00:00:00.000Z");
    expect(iso(parsearFechaVital("17/11/2026"))).toBe("2026-11-17T00:00:00.000Z");
    expect(iso(parsearFechaVital("2026-11-17 03:38:42"))).toBe("2026-11-17T08:38:42.000Z");
    expect(iso(parsearFechaVital("2026-11-17T03:38:42Z"))).toBe("2026-11-17T03:38:42.000Z");
    expect(iso(parsearFechaVital("/Date(1763337600000)/"))).toBe("2025-11-17T00:00:00.000Z");
  });
  it("descarta vacíos y valores imposibles", () => {
    for (const v of [null, "", "-2147483648", "2026-02-31", "hola", "1900-01-01", {}]) expect(parsearFechaVital(v)).toBeNull();
  });
});

describe("fechaDeFilaListado", () => {
  it("acepta los distintos nombres del campo", () => {
    expect(iso(fechaDeFilaListado({ FechaRadicacion: "2026-10-01 00:00:00" }))).toBe("2026-10-01T00:00:00.000Z");
    expect(iso(fechaDeFilaListado({ fecha_creacion: "2026-11-17" }))).toBe("2026-11-17T00:00:00.000Z");
    expect(fechaDeFilaListado({ FechaRadicacion: null, nombreActividad: "x" })).toBeNull();
  });
});

describe("mejorFechaRadicacionVital", () => {
  it("usa la que entrega VITAL; nunca la del formulario ni el nombre de un anexo", () => {
    const listado = new Date("2026-11-20T00:00:00Z");
    expect(mejorFechaRadicacionVital({ listado })?.origen).toBe("vital");
    expect(mejorFechaRadicacionVital({ respuesta: listado })?.origen).toBe("vital");
    expect(mejorFechaRadicacionVital({})).toBeNull();
  });
});

import { fechaDeRespuestaVital } from "@/lib/vital-fecha";
describe("fechaDeRespuestaVital", () => {
  it("encuentra la fecha de creación fuera del formulario y prefiere creación sobre radicación", () => {
    expect(iso(fechaDeRespuestaVital({ id_vital: "1", fecha_creacion: "2026-11-17 00:00:00", fechaRadicacion: "2026-11-20" }))).toBe("2026-11-17T00:00:00.000Z");
    expect(iso(fechaDeRespuestaVital([{ numero: 1, datos: { FechaCreacion: "17/11/2026" } }]))).toBe("2026-11-17T00:00:00.000Z");
    expect(fechaDeRespuestaVital({ otro: "x" })).toBeNull();
  });
});

import { fechaEfectivaVital, compararFechaEfectivaDesc } from "@/lib/vital-fecha";
describe("fechaEfectivaVital", () => {
  const ingreso = new Date("2026-11-30T15:00:00Z");
  it("usa la de radicación cuando VITAL la entrega", () => {
    const r = fechaEfectivaVital({ fechaRadicacion: new Date("2026-11-17T00:00:00Z"), createdAt: ingreso });
    expect(r.deIngreso).toBe(false);
    expect(r.fecha.toISOString()).toBe("2026-11-17T00:00:00.000Z");
  });
  it("sin radicación usa la de ingreso al SIC, marcada", () => {
    const r = fechaEfectivaVital({ fechaRadicacion: null, createdAt: ingreso });
    expect(r.deIngreso).toBe(true);
    expect(r.fecha).toBe(ingreso);
  });
  it("ordena las sin radicación por su ingreso, entre las demás (no al final)", () => {
    const sync = new Date("2026-12-01T00:00:00Z");
    const filas = [
      { id: "vieja", fechaRadicacion: new Date("2026-10-01T00:00:00Z"), createdAt: new Date("2026-10-02T00:00:00Z"), ultimaSincronizacion: sync },
      { id: "nueva-sin-fecha", fechaRadicacion: null, createdAt: ingreso, ultimaSincronizacion: sync },
      { id: "media", fechaRadicacion: new Date("2026-11-20T00:00:00Z"), createdAt: new Date("2026-11-21T00:00:00Z"), ultimaSincronizacion: sync },
      { id: "antigua-sin-fecha", fechaRadicacion: null, createdAt: new Date("2026-09-01T00:00:00Z"), ultimaSincronizacion: sync },
    ];
    expect(filas.sort(compararFechaEfectivaDesc).map((f) => f.id)).toEqual(["nueva-sin-fecha", "media", "vieja", "antigua-sin-fecha"]);
  });
});
