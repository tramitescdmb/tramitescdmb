import { describe, expect, it } from "vitest";
import {
  cargosAlAplicar,
  debeAplicarse,
  debeTerminar,
  errorDatosAsignacion,
  esCargoUnico,
  fechaSola,
  filtroTitulares,
  hoyColombia,
  textoActoCargo,
  type DatosAsignacionCargo,
} from "@/lib/cargos-unicos";

const base: DatosAsignacionCargo = {
  tipo: "NOMBRAMIENTO",
  denominacion: "SUBDIRECTOR",
  dependenciaId: "saf",
  usuarioId: "u1",
  actoTipo: "Resolución",
  actoNumero: "0123",
  actoFecha: "2026-12-10",
  desde: "2026-12-16",
  hasta: null,
};

describe("Cargos únicos", () => {
  it("son únicos Director General, Secretario General, Subdirector, Jefe de Oficina y Coordinador de Grupo", () => {
    for (const c of ["DIRECTOR_GENERAL", "SECRETARIO_GENERAL", "SUBDIRECTOR", "JEFE_OFICINA", "COORDINADOR_GRUPO"]) expect(esCargoUnico(c)).toBe(true);
    for (const c of ["PROFESIONAL_ESPECIALIZADO", "SECRETARIO", "CONTRATISTA", null, undefined, ""]) expect(esCargoUnico(c)).toBe(false);
  });

  it("el Director y el Secretario General son uno en la entidad; los demás, uno por dependencia", () => {
    expect(filtroTitulares("DIRECTOR_GENERAL", "dg")).toEqual({ activo: true, denominacionEmpleo: "DIRECTOR_GENERAL" });
    expect(filtroTitulares("SUBDIRECTOR", "saf")).toEqual({ activo: true, denominacionEmpleo: "SUBDIRECTOR", dependenciaId: "saf" });
  });

  it("pide acto, número, fecha y, en un encargo, la fecha de fin", () => {
    expect(errorDatosAsignacion(base)).toBeNull();
    expect(errorDatosAsignacion({ ...base, actoNumero: " " })).toMatch(/número/);
    expect(errorDatosAsignacion({ ...base, actoTipo: "Memorando" })).toMatch(/tipo de acto/);
    expect(errorDatosAsignacion({ ...base, denominacion: "PROFESIONAL_ESPECIALIZADO" })).toMatch(/cargo/);
    expect(errorDatosAsignacion({ ...base, tipo: "ENCARGO" })).toMatch(/fecha en que termina/);
    expect(errorDatosAsignacion({ ...base, tipo: "ENCARGO", hasta: "2026-12-15" })).toMatch(/antes de empezar/);
    expect(errorDatosAsignacion({ ...base, tipo: "ENCARGO", hasta: "2026-12-31" })).toBeNull();
    expect(errorDatosAsignacion({ ...base, hasta: "2026-12-31" })).toMatch(/nombramiento no lleva/);
  });

  it("se aplica el día en que rige y el encargo termina el día siguiente a su fecha de fin", () => {
    const hoy = fechaSola("2026-12-16");
    expect(debeAplicarse({ estado: "PROGRAMADA", desde: fechaSola("2026-12-16") }, hoy)).toBe(true);
    expect(debeAplicarse({ estado: "PROGRAMADA", desde: fechaSola("2026-12-17") }, hoy)).toBe(false);
    expect(debeAplicarse({ estado: "VIGENTE", desde: fechaSola("2026-12-01") }, hoy)).toBe(false);
    expect(debeTerminar({ estado: "VIGENTE", tipo: "ENCARGO", hasta: fechaSola("2026-12-16") }, hoy)).toBe(false);
    expect(debeTerminar({ estado: "VIGENTE", tipo: "ENCARGO", hasta: fechaSola("2026-12-15") }, hoy)).toBe(true);
    expect(debeTerminar({ estado: "VIGENTE", tipo: "NOMBRAMIENTO", hasta: null }, hoy)).toBe(false);
  });

  it("hoy es la fecha de Colombia, no la de UTC", () => {
    // 16-dic 22:00 en Bogotá = 17-dic 03:00 UTC.
    expect(hoyColombia(new Date("2026-12-17T03:00:00Z")).toISOString().slice(0, 10)).toBe("2026-12-16");
  });

  it("el encargado recibe el cargo con (E) y el titular lo deja; el acto queda en la ficha", () => {
    const c = cargosAlAplicar({ tipo: "ENCARGO", denominacion: "SUBDIRECTOR", dependenciaId: "saf", acto: textoActoCargo("Resolución", "0123", fechaSola("2026-12-10")) });
    expect(c.nuevo).toEqual({ denominacionEmpleo: "SUBDIRECTOR", denominacionComplemento: null, denominacionEncargo: true, actoAdministrativoCargo: "Resolución 0123 de 2026", dependenciaId: "saf" });
    expect(c.anterior.denominacionEmpleo).toBeNull();
    expect(cargosAlAplicar({ tipo: "NOMBRAMIENTO", denominacion: "SUBDIRECTOR", dependenciaId: "saf", acto: "x" }).nuevo.denominacionEncargo).toBe(false);
  });
});
