import { describe, it, expect } from "vitest";
import { construirWhereCorrespondencia, parseConsultaBusqueda } from "@/lib/correspondencia-data";

describe("parseConsultaBusqueda (MoReq 4.2)", () => {
  it("un solo término", () => {
    expect(parseConsultaBusqueda("agua")).toEqual([{ texto: "agua", excluir: false }]);
  });

  it("varios términos se combinan (Y implícito)", () => {
    expect(parseConsultaBusqueda("concesion agua")).toEqual([
      { texto: "concesion", excluir: false },
      { texto: "agua", excluir: false },
    ]);
  });

  it("frase exacta entre comillas", () => {
    expect(parseConsultaBusqueda('"concesión de aguas"')).toEqual([
      { texto: "concesión de aguas", excluir: false },
    ]);
  });

  it("exclusión con guion", () => {
    expect(parseConsultaBusqueda("agua -residual")).toEqual([
      { texto: "agua", excluir: false },
      { texto: "residual", excluir: true },
    ]);
  });

  it("exclusión de una frase", () => {
    expect(parseConsultaBusqueda('permiso -"aguas lluvias"')).toEqual([
      { texto: "permiso", excluir: false },
      { texto: "aguas lluvias", excluir: true },
    ]);
  });

  it("el asterisco actúa como separador/comodín", () => {
    expect(parseConsultaBusqueda("vert*")).toEqual([{ texto: "vert", excluir: false }]);
    expect(parseConsultaBusqueda("perm*agua")).toEqual([
      { texto: "perm", excluir: false },
      { texto: "agua", excluir: false },
    ]);
  });

  it("un guion suelto no rompe nada", () => {
    expect(parseConsultaBusqueda("-")).toEqual([]);
  });
});

describe("filtro PQRSD de la bandeja (Ventanilla única)", () => {
  it("con pqrsd=si solo trae recibidas clasificadas como PQRSD", () => {
    const where = construirWhereCorrespondencia({ pqrsd: "si" });
    expect(where.AND).toContainEqual({ tipo: "RECIBIDA", tipoPqrsd: { not: null } });
  });

  it("sin el filtro no restringe por tipo de PQRSD", () => {
    const where = construirWhereCorrespondencia({});
    expect(JSON.stringify(where)).not.toContain("tipoPqrsd");
  });
});
