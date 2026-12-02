import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { esContratistaPersona, oficinaDeUsuario, whereUsuariosDeOficina, whereUsuariosConOficina } = await import("@/lib/oficina-usuario");

describe("oficina de una persona (solo ficha, sin GECON)", () => {
  it("planta y contratista: la oficina es la de su ficha", () => {
    expect(oficinaDeUsuario({ dependenciaId: "dep-1" })).toBe("dep-1");
    expect(oficinaDeUsuario({ dependenciaId: null })).toBeNull();
  });

  it("las personas de una oficina son las que la tienen en su ficha", () => {
    expect(whereUsuariosDeOficina("dep-1")).toEqual({ dependenciaId: "dep-1" });
    expect(whereUsuariosConOficina()).toEqual({ dependenciaId: { not: null } });
    expect(JSON.stringify(whereUsuariosDeOficina("dep-1"))).not.toContain("expedientes");
  });

  it("con cargo de planta en la ficha manda la ficha, aunque quede un rol Contratista de antes", () => {
    expect(esContratistaPersona({ denominacionEmpleo: "JEFE_OFICINA", rolesContratacion: ["CONTRATISTA"] })).toBe(false);
    expect(esContratistaPersona({ denominacionEmpleo: "PRACTICANTE", rolesContratacion: ["CONTRATISTA"] })).toBe(true);
    expect(esContratistaPersona({ denominacionEmpleo: "CONTRATISTA", rolesContratacion: [] })).toBe(true);
  });
});
