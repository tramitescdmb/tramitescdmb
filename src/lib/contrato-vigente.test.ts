import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { hoyParaVigencia, whereContratoVigente, whereUsuariosDeOficina, esContratistaPersona, oficinaDeUsuario } = await import("@/lib/contrato-vigente");

describe("contrato vigente en GECON", () => {
  it("hoy se toma en la fecha de Colombia (UTC-5)", () => {
    expect(hoyParaVigencia(new Date("2026-12-01T03:00:00Z")).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(hoyParaVigencia(new Date("2026-12-01T06:00:00Z")).toISOString()).toBe("2026-12-01T00:00:00.000Z");
  });

  it("exige no eliminado, etapa contractual, no cerrado y hoy entre inicio y fin", () => {
    const hoy = new Date("2026-11-30T00:00:00Z");
    expect(whereContratoVigente(hoy)).toEqual({
      eliminado: false,
      etapaActual: "CONTRACTUAL",
      cerrado: false,
      fechaInicio: { lte: hoy },
      fechaFinEstimada: { gte: hoy },
    });
  });
});

describe("oficina de una persona", () => {
  const planta = { dependenciaId: "dep-1", denominacionEmpleo: "PROFESIONAL_UNIVERSITARIO", rolesContratacion: [], contratista: null };

  it("la de planta es la de su ficha", () => {
    expect(oficinaDeUsuario(planta)).toBe("dep-1");
  });

  it("la del contratista es la de su contrato vigente, aunque la ficha diga otra", () => {
    expect(oficinaDeUsuario({ ...planta, denominacionEmpleo: null, rolesContratacion: ["CONTRATISTA"], contratista: { expedientes: [{ dependenciaSolicitanteId: "dep-9" }] } })).toBe("dep-9");
    expect(oficinaDeUsuario({ ...planta, denominacionEmpleo: "CONTRATISTA", contratista: { expedientes: [{ dependenciaSolicitanteId: "dep-9" }] } })).toBe("dep-9");
  });

  it("un contratista sin contrato vigente no está en ninguna oficina", () => {
    expect(oficinaDeUsuario({ ...planta, denominacionEmpleo: null, rolesContratacion: ["CONTRATISTA"], contratista: { expedientes: [] } })).toBeNull();
    expect(oficinaDeUsuario({ ...planta, denominacionEmpleo: null, rolesContratacion: ["CONTRATISTA"], contratista: null })).toBeNull();
  });

  it("con cargo de planta en la ficha manda la ficha, aunque quede un rol Contratista de antes", () => {
    expect(oficinaDeUsuario({ ...planta, denominacionEmpleo: "JEFE_OFICINA", rolesContratacion: ["CONTRATISTA"], contratista: null })).toBe(planta.dependenciaId);
    expect(esContratistaPersona({ denominacionEmpleo: "JEFE_OFICINA", rolesContratacion: ["CONTRATISTA"] })).toBe(false);
    expect(esContratistaPersona({ denominacionEmpleo: "PRACTICANTE", rolesContratacion: ["CONTRATISTA"] })).toBe(true);
    expect(esContratistaPersona({ denominacionEmpleo: "CONTRATISTA", rolesContratacion: [] })).toBe(true);
  });

  it("las personas de la oficina: planta de la ficha o contratista con contrato vigente en esa oficina", () => {
    const w = JSON.stringify(whereUsuariosDeOficina("dep-1", new Date("2026-11-30T00:00:00Z")));
    expect(w).toContain('{"dependenciaId":"dep-1"}');
    expect(w).toContain('{"OR":[{"denominacionEmpleo":null},{"denominacionEmpleo":{"not":"CONTRATISTA"}}]}');
    expect(w).toContain('"dependenciaSolicitanteId":"dep-1"');
    expect(w).toContain('"etapaActual":"CONTRACTUAL"');
  });
});
