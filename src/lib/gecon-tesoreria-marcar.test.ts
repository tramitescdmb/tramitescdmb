import { describe, expect, it } from "vitest";
import type { ModuloAplicativo, RolContratacion } from "@/generated/prisma/client";
import { puedeMarcarCuentaPagada, type PermisosUsuario } from "@/lib/permisos";

const base = (cambios: Partial<PermisosUsuario>): PermisosUsuario => ({
  esAdmin: false,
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
  ...cambios,
});

describe("Tesorería marca pagada una cuenta (contrato sin enlace con SECOP II)", () => {
  it("solo quien tiene el rol Tesorería", () => {
    expect(puedeMarcarCuentaPagada(base({ rolesContratacion: new Set<RolContratacion>(["TESORERIA"]) }))).toBe(true);
    expect(puedeMarcarCuentaPagada(base({}))).toBe(false);
    expect(puedeMarcarCuentaPagada(base({ rolesContratacion: new Set<RolContratacion>(["JEFE_CONTRATACION"]) }))).toBe(false);
  });
  it("el administrador sin el rol Tesorería no la marca, aunque vea la bandeja", () => {
    expect(puedeMarcarCuentaPagada(base({ esAdmin: true }))).toBe(false);
  });
});
