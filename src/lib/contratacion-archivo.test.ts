import { describe, expect, it } from "vitest";
import { construirWhereArchivoContratos, nombreEnZip } from "@/lib/contratacion-archivo";
import type { PermisosUsuario } from "@/lib/permisos";
import type { ModuloAplicativo, RolContratacion } from "@/generated/prisma/client";

const admin: PermisosUsuario = {
  esAdmin: true,
  tramites: new Map(),
  secciones: new Set(),
  correspondencia: null,
  dependenciaId: null,
  puedeFirmar: true,
  rolesContratacion: new Set<RolContratacion>(),
  contratistaId: null,
  supervisaExpedientes: new Set<string>(),
  asignadoExpedientes: new Set<string>(),
  cargos: new Set<string>(),
  cargosEncargo: new Set<string>(),
  modulos: new Set<ModuloAplicativo>(["GECON"]),
  porPerfil: new Set<string>(),
  matriz: new Map<string, Set<string>>(),
};

describe("archivo de GECON", () => {
  it("solo trae contratos cerrados y aplica año de cierre y subserie", () => {
    const where = construirWhereArchivoContratos({ anioCierre: "2026", subserieId: "sin" }, admin);
    const and = where.AND as object[];
    expect(and).toContainEqual({ cerrado: true });
    expect(and).toContainEqual({ subserieId: null });
    expect(and).toContainEqual({ fechaCierre: { gte: new Date("2026-01-01T05:00:00Z"), lt: new Date("2027-01-01T05:00:00Z") } });
  });

  it("ignora un año mal escrito", () => {
    const and = construirWhereArchivoContratos({ anioCierre: "20x6" }, admin).AND as object[];
    expect(and.some((c) => "fechaCierre" in c)).toBe(false);
  });

  it("limpia nombres de archivo para el ZIP", () => {
    expect(nombreEnZip('Acta: "final"/v2.pdf')).toBe("Acta_ _final_v2.pdf");
    expect(nombreEnZip("   ")).toBe("documento");
  });
});
