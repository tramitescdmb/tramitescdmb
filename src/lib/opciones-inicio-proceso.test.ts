import { describe, expect, it } from "vitest";
import { opcionesInicioProceso, type FichaParaOpciones } from "@/lib/opciones-inicio-proceso";

const base: FichaParaOpciones = { enPlataforma: { usuario: null, perfil: null }, basicos: null, contratosCdmb: [], errorSecop: null };

describe("opciones del inicio del proceso", () => {
  it("contratista nuevo con datos en SECOP II: puede usar sus datos o crearlo", () => {
    const o = opcionesInicioProceso({ ...base, basicos: { nombre: "ANA PÉREZ" } });
    expect(o.usarDatos).toMatchObject({ disponible: true, nombre: "ANA PÉREZ", registrado: false });
    expect(o.crearNuevo.disponible).toBe(true);
    expect(o.historicos).toEqual({ mostrar: true, cantidad: 0 });
  });

  it("sin datos en SECOP II solo queda crear el contratista", () => {
    const o = opcionesInicioProceso(base);
    expect(o.usarDatos.disponible).toBe(false);
    expect(o.usarDatos.motivo).toContain("Crear nuevo contratista");
    expect(o.crearNuevo.disponible).toBe(true);
  });

  it("ya registrado: usa el de la plataforma y no deja crearlo de nuevo", () => {
    const o = opcionesInicioProceso({ ...base, enPlataforma: { usuario: null, perfil: { nombre: "JUAN RUIZ" } }, basicos: { nombre: "JUAN R" } });
    expect(o.usarDatos).toMatchObject({ disponible: true, nombre: "JUAN RUIZ", registrado: true });
    expect(o.crearNuevo.disponible).toBe(false);
    expect(o.crearNuevo.motivo).toContain("JUAN RUIZ");
  });

  it("si SECOP II falla no muestra históricos pero deja crear", () => {
    const o = opcionesInicioProceso({ ...base, errorSecop: "SECOP II no respondió." });
    expect(o.historicos.mostrar).toBe(false);
    expect(o.usarDatos.motivo).toContain("no respondió");
    expect(o.crearNuevo.disponible).toBe(true);
  });

  it("cuenta los contratos históricos con la CDMB", () => {
    expect(opcionesInicioProceso({ ...base, contratosCdmb: [{}, {}] }).historicos.cantidad).toBe(2);
  });
});
