import { describe, it, expect } from "vitest";
import { construirWhereCorrespondencia, parseConsultaBusqueda, soloDigitosDocumento } from "@/lib/correspondencia-data";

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

describe("criterio único de conteo (Panel de control y bandeja)", () => {
  it("sin filtro de estado no cuenta las anuladas", () => {
    expect(construirWhereCorrespondencia({}).AND).toContainEqual({ estado: { not: "ANULADA" } });
  });

  it("estado=todas no restringe el estado y estado=ANULADA trae solo anuladas", () => {
    expect(JSON.stringify(construirWhereCorrespondencia({ estado: "todas" }))).not.toContain("estado");
    expect(construirWhereCorrespondencia({ estado: "ANULADA" }).AND).toContainEqual({ estado: "ANULADA" });
  });

  it("estado=abiertas trae los radicados en gestión", () => {
    expect(construirWhereCorrespondencia({ estado: "abiertas" }).AND).toContainEqual({
      estado: { in: ["RADICADA", "EN_REPARTO", "ASIGNADA", "EN_TRAMITE", "INFORMACION_ADICIONAL_REQUERIDA"] },
    });
  });

  it("el filtro «Trasladada a trámite» filtra de verdad", () => {
    expect(construirWhereCorrespondencia({ estado: "TRASLADADA_TRAMITE" }).AND).toContainEqual({ estado: "TRASLADADA_TRAMITE" });
  });

  it("filtra por tipo de PQRSD y por canal, e ignora valores desconocidos", () => {
    expect(construirWhereCorrespondencia({ tipoPqrsd: "QUEJA" }).AND).toContainEqual({ tipoPqrsd: "QUEJA" });
    expect(construirWhereCorrespondencia({ medio: "WEB" }).AND).toContainEqual({ medio: "WEB" });
    expect(construirWhereCorrespondencia({ medio: "sin_medio" }).AND).toContainEqual({ medio: null });
    expect(JSON.stringify(construirWhereCorrespondencia({ tipoPqrsd: "x", medio: "y" }))).not.toMatch(/tipoPqrsd|medio/);
  });
});

describe("búsqueda por datos del peticionario", () => {
  it("la cédula o el NIT con puntos o guion se busca también sin ellos", () => {
    expect(soloDigitosDocumento("1.098.765.432")).toBe("1098765432");
    expect(soloDigitosDocumento("900.123.456-7")).toBe("9001234567");
    expect(soloDigitosDocumento("1098765432")).toBeNull();
    expect(soloDigitosDocumento("calle 45")).toBeNull();
  });

  it("sin la búsqueda resuelta de antemano incluye correo, teléfono y dirección", () => {
    const where = JSON.stringify(construirWhereCorrespondencia({ q: "ana@correo.com" }));
    expect(where).toContain("terceroEmail");
    expect(where).toContain("terceroTelefono");
    expect(where).toContain("terceroDireccion");
  });

  it("con la búsqueda resuelta usa la lista de radicados en vez de recorrer esos campos", () => {
    const where = JSON.stringify(construirWhereCorrespondencia({ q: "ana@correo.com" }, null, null, new Map([["ana@correo.com", ["c1"]]])));
    expect(where).toContain("c1");
    expect(where).not.toContain("terceroEmail");
  });
});
