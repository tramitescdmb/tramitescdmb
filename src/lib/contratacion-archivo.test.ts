import { describe, expect, it } from "vitest";
import { archivoEnZip, construirWhereArchivoContratos, nombreEnZip } from "@/lib/contratacion-archivo";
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

describe("archivoEnZip", () => {
  it("agrega la extensión del archivo guardado a un documento del catálogo", () => {
    expect(archivoEnZip({ nombre: "Requerimiento técnico", storagePath: "_subidas/x/1765-rt.pdf" })).toBe("Requerimiento técnico.pdf");
  });
  it("no repite la extensión si el nombre ya la trae", () => {
    expect(archivoEnZip({ nombre: "Constancia.PDF", storagePath: "contratos/2026/a/constancia.pdf" })).toBe("Constancia.pdf");
  });
  it("usa el tipo si la ruta no tiene extensión", () => {
    expect(archivoEnZip({ nombre: "Planilla", storagePath: "x/planilla", mimeType: "application/pdf" })).toBe("Planilla.pdf");
  });
  it("numera antes de la extensión y limpia caracteres no válidos", () => {
    expect(archivoEnZip({ nombre: "Acta: pago/final", storagePath: "x/1-acta.pdf" }, 2)).toBe("Acta_ pago_final (2).pdf");
  });
});
