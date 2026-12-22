import { describe, expect, it } from "vitest";
import { cargosConRolesGecon, claveRolGecon, etiquetaCargoClave, rolGeconDeClave } from "@/lib/flujos-roles-gecon";
import { elegirFlujoAutomaticoContrato, esResponsablePaso, type ContextoResponsable } from "@/lib/flujos";

const ctx: ContextoResponsable = {
  asignadoAId: null,
  responsableAnteriorId: null,
  comunicacion: { dependenciaDestinoId: null, dependenciaOrigenId: null, radicadoPorId: null },
};

describe("responsables por rol de GECON", () => {
  it("lee la clave «GECON:<ROL>» solo para roles que pueden tener pasos a cargo", () => {
    expect(rolGeconDeClave("GECON:PRESUPUESTO")).toBe("PRESUPUESTO");
    expect(rolGeconDeClave("GECON:CONTRATISTA")).toBeNull();
    expect(rolGeconDeClave("GECON:NO_EXISTE")).toBeNull();
    expect(rolGeconDeClave("Director(a) General")).toBeNull();
    expect(rolGeconDeClave(null)).toBeNull();
  });

  it("muestra el rol con su nombre y deja los cargos tal cual", () => {
    expect(etiquetaCargoClave("GECON:JEFE_CONTRATACION")).toBe("Rol de GECON: Jefe de la Oficina de Contratación");
    expect(etiquetaCargoClave("Secretario(a) General")).toBe("Secretario(a) General");
  });

  it("el usuario de GECON responde por los pasos de sus roles, además de sus cargos", () => {
    const cargos = cargosConRolesGecon(new Set(["Profesional Universitario"]), new Set(["SERVIDOR_DESIGNADO"] as const));
    const u = { usuarioId: "u1", dependenciaId: null, cargos, esAdministrador: false };
    const paso = (cargoClave: string) => ({ asignacion: "CARGO" as const, dependenciaId: null, cargoClave });
    expect(esResponsablePaso(paso(claveRolGecon("SERVIDOR_DESIGNADO")), ctx, u)).toBe(true);
    expect(esResponsablePaso(paso(claveRolGecon("JEFE_CONTRATACION")), ctx, u)).toBe(false);
    expect(esResponsablePaso(paso("Profesional Universitario"), ctx, u)).toBe(true);
  });
});

describe("flujo automático de GECON por causal", () => {
  const general = { id: "general", causalContratacionDirecta: null };
  const cps = { id: "cps", causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" as const };

  it("prefiere el flujo de la causal del expediente de contratación directa", () => {
    expect(elegirFlujoAutomaticoContrato([general, cps], { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" })?.id).toBe("cps");
  });

  it("usa el general para otras causales y modalidades", () => {
    expect(elegirFlujoAutomaticoContrato([cps, general], { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: "COMODATO" })?.id).toBe("general");
    expect(elegirFlujoAutomaticoContrato([cps, general], { modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null })?.id).toBe("general");
  });

  it("no inicia el flujo de una causal en expedientes de otra si no hay general", () => {
    expect(elegirFlujoAutomaticoContrato([cps], { modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null })).toBeNull();
    expect(elegirFlujoAutomaticoContrato([cps], null)).toBeNull();
  });

  it("si la causal no tiene flujo propio, cae al general", () => {
    expect(elegirFlujoAutomaticoContrato([general], { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" })?.id).toBe("general");
  });
});
