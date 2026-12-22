import { describe, expect, it } from "vitest";
import requisitosJson from "../../data/contratacion/requisitos.json";
import { ordenComoRequisitoDeEjecucion, planAjustesManual, type RequisitoParaAjuste } from "@/lib/gecon-ajustes-manual";
import { conActaInicioCps, CODIGO_ACTA_INICIO_CPS } from "@/lib/contratacion";

const r = (x: Partial<RequisitoParaAjuste> & { nombre: string }): RequisitoParaAjuste => ({ id: x.nombre, codigoFormato: null, etapa: "CONTRACTUAL", orden: 1, ...x });

describe("GECON · requisitos de ejecución en Precontractual (Manual A-BS-MA01, 6.2.7.7)", () => {
  it("reconoce la designación del supervisor y el RP del contrato, no el RP ni el CDP de la adición", () => {
    expect(ordenComoRequisitoDeEjecucion({ nombre: "Designación de supervisor", codigoFormato: "A-BS-FO74" })).toBe(17);
    expect(ordenComoRequisitoDeEjecucion({ nombre: "Registro Presupuestal (RP)", codigoFormato: null })).toBe(16);
    expect(ordenComoRequisitoDeEjecucion({ nombre: "Registro Presupuestal de la adición", codigoFormato: null })).toBeNull();
    expect(ordenComoRequisitoDeEjecucion({ nombre: "Certificado de Disponibilidad Presupuestal de la adición", codigoFormato: null })).toBeNull();
    expect(ordenComoRequisitoDeEjecucion({ nombre: "Acta de cambio de supervisor", codigoFormato: "A-BS-FO119" })).toBeNull();
  });

  it("mueve solo lo que está en Contractual y cuenta sus documentos; repetirlo no hace nada", () => {
    const catalogo = [
      r({ id: "rp", nombre: "Registro Presupuestal (RP)", orden: 20 }),
      r({ id: "fo74", nombre: "Designación de supervisor", codigoFormato: "A-BS-FO74", orden: 2 }),
      r({ id: "rpa", nombre: "Registro Presupuestal de la adición", orden: 22 }),
      r({ id: "inicio", nombre: "Acta de inicio de la ejecución", codigoFormato: "A-BS-FO124" }),
    ];
    const plan = planAjustesManual(catalogo, new Map([["fo74", 3]]));
    expect(plan.mover).toEqual([
      { id: "rp", nombre: "Registro Presupuestal (RP)", de: "CONTRACTUAL", a: "PRECONTRACTUAL", orden: 16, documentos: 0 },
      { id: "fo74", nombre: "Designación de supervisor", de: "CONTRACTUAL", a: "PRECONTRACTUAL", orden: 17, documentos: 3 },
    ]);
    const yaMovido = catalogo.map((x) => (x.id === "rp" || x.id === "fo74" ? { ...x, etapa: "PRECONTRACTUAL" as const } : x));
    expect(planAjustesManual(yaMovido, new Map()).mover).toEqual([]);
  });

  it("la siembra ya trae el RP y la designación en Precontractual: con ella no hay nada que mover", () => {
    const sembrado = (requisitosJson as { nombre: string; etapa: string; codigoFormato: string | null; orden: number }[]).map((x, i) =>
      r({ id: String(i), nombre: x.nombre, codigoFormato: x.codigoFormato, etapa: x.etapa as RequisitoParaAjuste["etapa"], orden: x.orden })
    );
    expect(planAjustesManual(sembrado, new Map()).mover).toEqual([]);
    const pre = sembrado.filter((x) => x.etapa === "PRECONTRACTUAL").map((x) => x.nombre);
    expect(pre).toContain("Registro Presupuestal (RP)");
    expect(pre).toContain("Designación de supervisor");
  });
});

describe("GECON · acta de inicio de los CPS (Manual A-BS-MA01, cap. 7.1)", () => {
  it("en CD-CPS el requisito del acta de inicio se pide con el A-BS-FO112", () => {
    const fo124 = { id: "x", nombre: "Acta de inicio de la ejecución", codigoFormato: "A-BS-FO124", obligatorio: true };
    expect(conActaInicioCps(fo124)).toMatchObject({ id: "x", codigoFormato: CODIGO_ACTA_INICIO_CPS, obligatorio: true });
    expect(conActaInicioCps(fo124).nombre).toMatch(/prestación de servicios profesionales/);
    const otro = { nombre: "Informe de supervisión", codigoFormato: "A-BS-FO116" };
    expect(conActaInicioCps(otro)).toBe(otro);
  });
});
