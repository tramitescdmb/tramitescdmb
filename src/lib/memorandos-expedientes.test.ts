import { describe, expect, it } from "vitest";
import { claveExpedienteMemorandos, codigoExpedienteMemorandos, leerClaveExpedienteMemorandos, whereDeExpediente } from "@/lib/memorandos-expedientes";
import { construirWhereCorrespondencia } from "@/lib/correspondencia-data";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";

describe("clave de expediente de memorandos", () => {
  it("ida y vuelta con oficina, subserie y año", () => {
    const k = { dependenciaId: "cmdep123", subserieId: "cmsub456", anio: 2026 };
    expect(leerClaveExpedienteMemorandos(claveExpedienteMemorandos(k))).toEqual(k);
  });

  it("sin oficina o sin clasificación TRD", () => {
    const k = { dependenciaId: null, subserieId: null, anio: 2025 };
    expect(claveExpedienteMemorandos(k)).toBe("sin-oficina.sin-trd.2025");
    expect(leerClaveExpedienteMemorandos("sin-oficina.sin-trd.2025")).toEqual(k);
  });

  it("rechaza claves mal formadas", () => {
    expect(leerClaveExpedienteMemorandos("abc")).toBeNull();
    expect(leerClaveExpedienteMemorandos("a.b.20x6")).toBeNull();
    expect(leerClaveExpedienteMemorandos("a.b.c.2026")).toBeNull();
    expect(leerClaveExpedienteMemorandos("a b.c.2026")).toBeNull();
  });

  it("filtra exactamente por oficina, subserie (también nula) y año", () => {
    expect(whereDeExpediente({ dependenciaId: "d", subserieId: null, anio: 2026 })).toEqual({ dependenciaOrigenId: "d", subserieId: null, anio: 2026 });
  });
});

describe("código del expediente", () => {
  it("usa los códigos que registra la entidad (sin valores fijos)", () => {
    expect(codigoExpedienteMemorandos({ dependencia: { codigo: "110" }, subserie: { codigo: "3", serie: { codigo: "45" } }, anio: 2026 })).toBe("110-45.3-2026");
    expect(codigoExpedienteMemorandos({ dependencia: null, subserie: null, anio: 2026 })).toBe("SIN-OFICINA-SIN-TRD-2026");
  });
});

describe("el SGDEA no muestra memorandos", () => {
  it("toda consulta de la bandeja excluye los memorandos", () => {
    expect(construirWhereCorrespondencia({}).AND).toContainEqual(SIN_MEMORANDOS);
    const conTipo = construirWhereCorrespondencia({ tipo: "INTERNA" });
    // «INTERNA» ya no es un tipo de filtro válido del SGDEA y el filtro base los deja fuera.
    expect(conTipo).toEqual(construirWhereCorrespondencia({}));
  });
});
