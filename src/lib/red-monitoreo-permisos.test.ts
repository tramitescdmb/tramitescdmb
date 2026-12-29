import { describe, expect, it } from "vitest";
import { PERFILES_SEMILLA, matrizSemilla } from "@/lib/perfiles-equivalencia";
import { accedeRedMonitoreo, puedeConstruirRed, puedeDescargarRed, puedeMineriaRed, puedeSincronizarRed, puedeVerTablasRed } from "@/lib/red-monitoreo-permisos";

const conRol = (clave: string, extra: Record<string, unknown> = {}) => {
  const matriz = matrizSemilla(PERFILES_SEMILLA.find((s) => s.claveOrigen === clave)!);
  return { esAdmin: false, modulos: new Set(["RED_MONITOREO"]), matriz: new Map(Object.entries(matriz).map(([f, a]) => [f, new Set<string>(a)])), ...extra } as never;
};
const accesos = (p: never) => [accedeRedMonitoreo(p), puedeDescargarRed(p), puedeMineriaRed(p)];

describe("roles de Red de monitoreo", () => {
  it("Consulta ve el tablero y los datos; Analista además descarga y usa la minería", () => {
    expect(accesos(conRol("RED_MONITOREO:CONSULTA"))).toEqual([true, false, false]);
    expect(accesos(conRol("RED_MONITOREO:ANALISTA"))).toEqual([true, true, true]);
  });

  it("sin el módulo habilitado o sin rol no hay acceso; el administrador entra siempre", () => {
    expect(accesos(conRol("RED_MONITOREO:ANALISTA", { modulos: new Set() }))).toEqual([false, false, false]);
    expect(accesos(conRol("NEGOCIOS_VERDES:GESTION"))).toEqual([false, false, false]);
    expect(accesos(conRol("NEGOCIOS_VERDES:GESTION", { esAdmin: true, modulos: new Set() }))).toEqual([true, true, true]);
  });

  it("sincronizar es un permiso aparte: Consulta, Analista y Constructor no lo traen", () => {
    expect(puedeSincronizarRed(conRol("RED_MONITOREO:ANALISTA"))).toBe(false);
    expect(puedeSincronizarRed(conRol("RED_MONITOREO:ANALISTA", { esAdmin: true }))).toBe(true);
    expect(puedeSincronizarRed(conRol("RED_MONITOREO:CONSULTA", { matriz: new Map([["redMonitoreo.consulta", new Set(["LEER"])], ["redMonitoreo.sincronizacion", new Set(["ACTUALIZAR"])]]) }))).toBe(true);
  });

  it("solo el constructor de informes, además del administrador, usa «Mis informes»", () => {
    expect(accesos(conRol("RED_MONITOREO:CONSTRUCTOR"))).toEqual([true, true, false]);
    expect(["CONSULTA", "ANALISTA", "CONSTRUCTOR"].map((n) => puedeConstruirRed(conRol(`RED_MONITOREO:${n}`)))).toEqual([false, false, true]);
    expect(puedeConstruirRed(conRol("RED_MONITOREO:CONSTRUCTOR", { modulos: new Set() }))).toBe(false);
    expect(puedeConstruirRed(conRol("RED_MONITOREO:ANALISTA", { esAdmin: true }))).toBe(true);
  });

  it("los nombres de las tablas solo los ven el administrador del SIC y el de la red", () => {
    expect(["CONSULTA", "ANALISTA", "CONSTRUCTOR", "ADMINISTRADOR"].map((n) => puedeVerTablasRed(conRol(`RED_MONITOREO:${n}`)))).toEqual([false, false, false, true]);
    expect(puedeVerTablasRed(conRol("RED_MONITOREO:CONSULTA", { esAdmin: true }))).toBe(true);
    expect(puedeVerTablasRed(conRol("RED_MONITOREO:ADMINISTRADOR", { modulos: new Set() }))).toBe(false);
  });

  it("el administrador de la red usa todo el módulo", () => {
    const p = conRol("RED_MONITOREO:ADMINISTRADOR");
    expect([...accesos(p), puedeConstruirRed(p), puedeSincronizarRed(p)]).toEqual([true, true, true, true, true]);
  });

  it("la minería y la descarga requieren el permiso de ver", () => {
    expect(accesos(conRol("RED_MONITOREO:CONSULTA", { matriz: new Map([["redMonitoreo.mineria", new Set(["LEER"])], ["redMonitoreo.consulta", new Set(["CREAR"])]]) }))).toEqual([false, false, false]);
  });
});
