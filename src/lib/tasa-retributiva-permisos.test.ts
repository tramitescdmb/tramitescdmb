import { describe, expect, it } from "vitest";
import { matrizDesdeReglas, matrizSemilla, PERFILES_SEMILLA, permisosDeReferencia } from "@/lib/perfiles-equivalencia";
import { CARGO_SUBDIRECTOR_SEYCA, puedeCargarTasaRetributiva, puedeVerTasaRetributiva, type PermisosUsuario } from "@/lib/permisos";

const conRol = (clave: string, extra: Partial<PermisosUsuario> = {}) => ({ ...permisosDeReferencia(PERFILES_SEMILLA.find((p) => p.claveOrigen === clave)!.rol), ...extra });
const accesos = (p: PermisosUsuario) => [puedeVerTasaRetributiva(p), puedeCargarTasaRetributiva(p)];

describe("acceso a Tasa retributiva", () => {
  it("cada rol da lo suyo, sin necesitar el módulo de trámites", () => {
    expect(accesos(conRol("TASA_RETRIBUTIVA:CONSULTA", { modulos: new Set() }))).toEqual([true, false]);
    expect(accesos(conRol("TASA_RETRIBUTIVA:CARGA", { modulos: new Set() }))).toEqual([true, true]);
  });

  it("con la casilla del módulo apagada solo entra el administrador", () => {
    const ocultosEnMenu = new Set(["INSTRUMENTOS"] as const);
    expect(accesos(conRol("TASA_RETRIBUTIVA:CARGA", { ocultosEnMenu }))).toEqual([false, false]);
    expect(accesos(conRol("TASA_RETRIBUTIVA:CARGA", { cargos: new Set([CARGO_SUBDIRECTOR_SEYCA]), ocultosEnMenu }))).toEqual([false, false]);
    expect(accesos(conRol("TASA_RETRIBUTIVA:CONSULTA", { esAdmin: true, ocultosEnMenu }))).toEqual([true, true]);
  });

  it("quien solo trabaja en trámites no entra", () => {
    const tramites = PERFILES_SEMILLA.filter((p) => p.modulo === "TRAMITES");
    expect(tramites.length).toBeGreaterThan(0);
    for (const p of tramites) {
      expect(accesos(permisosDeReferencia(p.rol)), p.nombre).toEqual([false, false]);
      expect(matrizSemilla(p)["tasaRetributiva.consulta"], p.nombre).toBeUndefined();
    }
  });

  it("el rol de tasa no abre nada más", () => {
    expect(Object.entries(matrizDesdeReglas(conRol("TASA_RETRIBUTIVA:CARGA"))).filter(([, a]) => a.length).map(([f]) => f)).toContain("tasaRetributiva.consulta");
    expect(matrizSemilla(PERFILES_SEMILLA.find((p) => p.claveOrigen === "TASA_RETRIBUTIVA:CONSULTA")!)).not.toHaveProperty("tramites.expedientes");
  });
});
