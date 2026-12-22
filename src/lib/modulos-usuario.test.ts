import { describe, expect, it } from "vitest";
import { avisosFichaGecon, faltanteModulo } from "@/lib/modulos-usuario";

const vacio = { tramites: 0, rolCorrespondencia: null, rolesContratacion: [], secciones: [] };

describe("faltanteModulo", () => {
  it("señala lo que falta configurar en cada módulo", () => {
    expect(faltanteModulo("TRAMITES", vacio)).toBe("Sin trámites asignados");
    expect(faltanteModulo("SGDEA", vacio)).toBe("Sin rol en el SGDEA");
    expect(faltanteModulo("GECON", vacio)).toBe("Sin rol en GECON");
    expect(faltanteModulo("VITAL", { ...vacio, secciones: ["SINCA_BASE"] })).toBe("Sin secciones de VITAL");
  });

  it("no señala nada cuando el módulo tiene su configuración", () => {
    const completo = { tramites: 3, rolCorrespondencia: "FUNCIONARIO_DEPENDENCIA", rolesContratacion: ["CONTRATISTA"], secciones: ["VITAL_BASE", "SINCA_BASE"] };
    for (const m of ["TRAMITES", "SGDEA", "GECON", "VITAL", "SINCA"] as const) expect(faltanteModulo(m, completo)).toBeNull();
  });
});

describe("avisosFichaGecon", () => {
  const completa = {
    rol: "FUNCIONARIO",
    rolesContratacion: ["SERVIDOR_DESIGNADO"],
    modulosAcceso: ["GECON"],
    dependenciaId: "dep-oc",
    denominacionEmpleo: "TECNICO_ADMINISTRATIVO",
    cedulaONit: "9999000006",
  };

  it("no avisa nada con la ficha completa, sin roles de GECON o al administrador", () => {
    expect(avisosFichaGecon(completa)).toEqual([]);
    expect(avisosFichaGecon({ ...completa, rolesContratacion: [], modulosAcceso: [] })).toEqual([]);
    expect(avisosFichaGecon({ ...completa, rol: "ADMIN", modulosAcceso: [], cedulaONit: null })).toEqual([]);
  });

  it("avisa cuando tiene rol de GECON sin el módulo habilitado", () => {
    expect(avisosFichaGecon({ ...completa, modulosAcceso: ["SGDEA"] })[0]).toContain("no está habilitado");
  });

  it("avisa a la Unidad Gestora y al jefe sin dependencia", () => {
    expect(avisosFichaGecon({ ...completa, rolesContratacion: ["UNIDAD_GESTORA"], dependenciaId: null })[0]).toContain("no tiene dependencia");
    expect(avisosFichaGecon({ ...completa, dependenciaId: null })).toEqual([]);
  });

  it("avisa a quien firma sin identificación o sin cargo; no al contratista", () => {
    expect(avisosFichaGecon({ ...completa, rolesContratacion: ["JEFE_DEPENDENCIA"], cedulaONit: null, denominacionEmpleo: null })[0]).toContain(
      "número de identificación (Datos personales) y cargo (Firma)"
    );
    expect(avisosFichaGecon({ ...completa, denominacionEmpleo: " " })[0]).toContain("le falta cargo (Firma)");
    expect(avisosFichaGecon({ ...completa, rolesContratacion: ["CONTRATISTA"], cedulaONit: null, denominacionEmpleo: null })).toEqual([]);
  });
});
