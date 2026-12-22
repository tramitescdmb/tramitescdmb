import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { construirWhereHistorico } = await import("./sinca-data");

describe("construirWhereHistorico — coordenadas de visita", () => {
  it("«con» limita a las solicitudes con coordenadas de visita", () => {
    expect(construirWhereHistorico({ visita: "con" }, null, [5, 7])).toEqual({ AND: [{ nroSolicitud: { in: [5, 7] } }] });
  });

  it("«con» sin ninguna visita cargada no devuelve nada", () => {
    expect(construirWhereHistorico({ visita: "con" }, null, [])).toEqual({ AND: [{ nroSolicitud: { in: [] } }] });
  });

  it("«sin» excluye las que tienen visita y, sin visitas cargadas, no filtra", () => {
    expect(construirWhereHistorico({ visita: "sin" }, null, [5])).toEqual({ AND: [{ nroSolicitud: { notIn: [5] } }] });
    expect(construirWhereHistorico({ visita: "sin" }, null, [])).toEqual({});
  });

  it("se combina con los demás filtros", () => {
    const w = construirWhereHistorico({ visita: "con", municipio: "Girón", coordenadas: "con" }, null, [9]);
    expect(w.AND).toEqual([{ municipio: "Girón" }, { lat: { not: null }, lon: { not: null } }, { nroSolicitud: { in: [9] } }]);
  });

  it("sin el filtro de visita no cambia nada", () => {
    expect(construirWhereHistorico({}, null, [1, 2])).toEqual({});
  });
});
