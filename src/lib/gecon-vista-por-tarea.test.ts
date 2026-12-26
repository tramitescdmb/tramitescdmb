import { describe, expect, it } from "vitest";
import { esFo80DeSusRoles } from "@/lib/gecon-vista-por-tarea";
import { esPasoDelDocumento, salidaNormal } from "@/lib/gecon-paso-por-documento";

const cps = (n: number) => ({ nombre: `Doc ${n}`, etapa: "PRECONTRACTUAL" as const, orden: 100 + n, codigoFormato: null, causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" as const });

describe("vista reducida por tarea", () => {
  it("cada rol ve solo los documentos de su parte", () => {
    expect(esFo80DeSusRoles(["PRESUPUESTO"], cps(9))).toBe(true);
    expect(esFo80DeSusRoles(["PRESUPUESTO"], cps(7))).toBe(true);
    expect(esFo80DeSusRoles(["PRESUPUESTO"], cps(15))).toBe(false); // hoja de vida del oferente
    expect(esFo80DeSusRoles(["TALENTO_HUMANO"], cps(6))).toBe(true);
    expect(esFo80DeSusRoles(["TALENTO_HUMANO"], cps(9))).toBe(false);
    expect(esFo80DeSusRoles(["BANCO_PROYECTOS"], cps(3))).toBe(true);
    expect(esFo80DeSusRoles(["TESORERIA"], cps(42))).toBe(true);
    expect(esFo80DeSusRoles(["PRESUPUESTO"], null)).toBe(false);
  });
});

describe("paso que se completa al dejar listo su documento", () => {
  it("reconoce el paso de cada documento", () => {
    expect(esPasoDelDocumento("Expedir el CDP", 9)).toBe(true);
    expect(esPasoDelDocumento("Certificar existencia en el PAA", 8)).toBe(true);
    expect(esPasoDelDocumento("Expedir el CDP", 8)).toBe(false);
    expect(esPasoDelDocumento("Propuesta y aceptación del oferente", 12)).toBe(false);
  });
  it("toma la única salida normal y no las de rechazo ni las que se asignan a mano", () => {
    expect(
      salidaNormal([
        { id: "a", etiqueta: "CDP expedido", destinoAsignaAMano: false },
        { id: "b", etiqueta: "Rechazar: no hay disponibilidad presupuestal", destinoAsignaAMano: false },
      ])?.id
    ).toBe("a");
    expect(salidaNormal([{ id: "a", etiqueta: "Asignar", destinoAsignaAMano: true }])).toBeNull();
    expect(salidaNormal([{ id: "a", etiqueta: "Uno", destinoAsignaAMano: false }, { id: "b", etiqueta: "Otro", destinoAsignaAMano: false }])).toBeNull();
  });
});
