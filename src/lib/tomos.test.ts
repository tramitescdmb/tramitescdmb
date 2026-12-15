import { describe, expect, it } from "vitest";
import { conformarTomos } from "./tomos";

const docs = (...folios: number[]) => folios.map((f, i) => ({ id: `d${i + 1}`, numeroFolios: f }));

describe("tomos", () => {
  it("sin máximo es un solo tomo con foliación continua", () => {
    const r = conformarTomos(docs(10, 20, 30), null);
    expect(r.tomos).toEqual([{ tomo: 1, folioDesde: 1, folioHasta: 60, folios: 60, documentos: 3 }]);
    expect(r.porDocumento.get("d3")).toEqual({ tomo: 1, folioDesde: 31, folioHasta: 60 });
  });
  it("cierra el tomo cuando el documento siguiente pasa del máximo, sin partir documentos", () => {
    const r = conformarTomos(docs(100, 80, 50, 120), 200);
    expect(r.tomos.map((t) => [t.tomo, t.folios, t.documentos])).toEqual([[1, 180, 2], [2, 170, 2]]);
    expect(r.porDocumento.get("d3")).toEqual({ tomo: 2, folioDesde: 181, folioHasta: 230 });
    expect(r.tomos[1].folioDesde).toBe(181);
  });
  it("un documento mayor que el máximo forma su propio tomo", () => {
    const r = conformarTomos(docs(10, 500, 10), 200);
    expect(r.tomos.map((t) => [t.folios, t.documentos])).toEqual([[10, 1], [500, 1], [10, 1]]);
  });
  it("expediente vacío no tiene tomos y un folio inválido cuenta como 1", () => {
    expect(conformarTomos([], 200).tomos).toEqual([]);
    expect(conformarTomos(docs(0), 200).tomos[0].folios).toBe(1);
  });
});
