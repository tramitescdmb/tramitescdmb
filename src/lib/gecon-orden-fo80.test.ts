import { describe, expect, it } from "vitest";
import requisitosJson from "../../data/contratacion/requisitos.json";
import { CAUSAL_CPS } from "@/lib/gecon-catalogo-cps";
import { esCausalCps, numeroFo80, ordenarComoFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { documentoOferente } from "@/lib/gecon-solicitud";

type Fila = RequisitoOrdenableFo80 & { obligatorio: boolean; modalidadSeleccion: string | null; aplicaTipoContrato?: string };

const catalogo = (requisitosJson as Partial<Fila>[]).map((r) => ({ ...r, causalContratacionDirecta: r.causalContratacionDirecta ?? null }) as Fila);

/** Lo que pide el checklist de una etapa de un CD-CPS antes de ordenar: obligatorios primero y luego por orden. */
function checklistCps(etapa: Fila["etapa"]): Fila[] {
  return catalogo
    .filter(
      (r) =>
        r.etapa === etapa &&
        (r.modalidadSeleccion === null || r.modalidadSeleccion === "CONTRATACION_DIRECTA") &&
        (r.causalContratacionDirecta === null || r.causalContratacionDirecta === CAUSAL_CPS) &&
        r.aplicaTipoContrato !== "SOLO_OBRA"
    )
    .sort((a, b) => Number(b.obligatorio) - Number(a.obligatorio) || a.orden - b.orden);
}

describe("orden del A-BS-FO80 en CD-CPS", () => {
  it("reconoce la causal CPS", () => {
    expect(esCausalCps(CAUSAL_CPS)).toBe(true);
    expect(esCausalCps(null)).toBe(false);
    expect(esCausalCps("URGENCIA_MANIFIESTA")).toBe(false);
  });

  it("numera los requisitos generales del catálogo según el FO80", () => {
    const base = { orden: 1, etapa: "PRECONTRACTUAL" as const, causalContratacionDirecta: null };
    expect(numeroFo80({ ...base, nombre: "Requerimiento técnico", codigoFormato: "A-BS-FO85" })).toBe(2);
    expect(numeroFo80({ ...base, nombre: "Estudio del sector", codigoFormato: "A-BS-FO76 / A-BS-FO77" })).toBe(4);
    expect(numeroFo80({ ...base, nombre: "Solicitud de personal", codigoFormato: "A-BS-FO86", causalContratacionDirecta: CAUSAL_CPS, orden: 10 })).toBe(5);
    expect(numeroFo80({ ...base, nombre: "Certificado de Disponibilidad Presupuestal (CDP)", codigoFormato: null })).toBe(9);
    expect(numeroFo80({ ...base, nombre: "Hoja de vida SIGEP", codigoFormato: null })).toBe(13);
    expect(numeroFo80({ ...base, nombre: "Anexo complementario", codigoFormato: "A-BS-FO100" })).toBe(33);
    expect(numeroFo80({ ...base, nombre: "Certificación de personal insuficiente", codigoFormato: null, causalContratacionDirecta: CAUSAL_CPS, orden: 106 })).toBe(6);
  });

  it("no confunde el CDP y el RP de la adición ni lo que no figura en el FO80", () => {
    expect(numeroFo80({ nombre: "Certificado de Disponibilidad Presupuestal de la adición", codigoFormato: null, orden: 19, etapa: "CONTRACTUAL", causalContratacionDirecta: null })).toBeNull();
    expect(numeroFo80({ nombre: "Registro Presupuestal de la adición", codigoFormato: null, orden: 22, etapa: "CONTRACTUAL", causalContratacionDirecta: null })).toBeNull();
    expect(numeroFo80({ nombre: "Registro Presupuestal (RP)", codigoFormato: null, orden: 20, etapa: "CONTRACTUAL", causalContratacionDirecta: null })).toBe(36);
    expect(numeroFo80({ nombre: "Registro Presupuestal (RP)", codigoFormato: null, orden: 16, etapa: "PRECONTRACTUAL", causalContratacionDirecta: null })).toBe(36);
    expect(numeroFo80({ nombre: "Acta de inicio CPS", codigoFormato: "A-BS-FO112", orden: 1, etapa: "CONTRACTUAL", causalContratacionDirecta: null })).toBe(41);
    expect(numeroFo80({ nombre: "Constancia de disponibilidad presupuestal para el pago final", codigoFormato: null, orden: 6, etapa: "POSTCONTRACTUAL", causalContratacionDirecta: null })).toBeNull();
    expect(numeroFo80({ nombre: "Acta administrativa de justificación", codigoFormato: "A-BS-FO94", orden: 11, etapa: "PRECONTRACTUAL", causalContratacionDirecta: null })).toBeNull();
  });

  it("en la etapa precontractual la solicitud FO86 va antes que la hoja de vida SIGEP y el orden sigue el FO80", () => {
    const ordenados = ordenarComoFo80(checklistCps("PRECONTRACTUAL"));
    const nombres = ordenados.map((r) => r.nombre);
    const pos = (texto: string) => nombres.findIndex((n) => n.toLowerCase().includes(texto.toLowerCase()));
    expect(pos("personal idóneo")).toBeLessThan(pos("SIGEP"));
    const numeros = ordenados.map(numeroFo80).filter((n): n is number => n !== null);
    expect(numeros).toEqual([...numeros].sort((a, b) => a - b));
    // Lo que no figura en el FO80 queda al final.
    const primeroSinNumero = ordenados.findIndex((r) => numeroFo80(r) === null);
    expect(ordenados.slice(primeroSinNumero).every((r) => numeroFo80(r) === null)).toBe(true);
    expect(nombres[0]).toMatch(/Requerimiento técnico/i);
  });

  it("el RP y la designación del supervisor van al final de Precontractual, en el orden del FO80 (36 y 40)", () => {
    const nombres = ordenarComoFo80(checklistCps("PRECONTRACTUAL")).map((r) => r.nombre);
    const pos = (n: string) => nombres.indexOf(n);
    expect(pos("Registro Presupuestal (RP)")).toBeGreaterThan(-1);
    expect(pos("Registro Presupuestal (RP)")).toBeLessThan(pos("Designación de supervisor"));
    expect(pos("Certificación de la cuenta bancaria del oferente")).toBeGreaterThan(pos("Designación de supervisor"));
  });

  it("en la etapa contractual el acta de inicio va primero", () => {
    const nombres = ordenarComoFo80(checklistCps("CONTRACTUAL")).map((r) => r.nombre);
    expect(nombres[0]).toBe("Acta de inicio de la ejecución");
    expect(nombres).not.toContain("Registro Presupuestal (RP)");
    expect(nombres).not.toContain("Designación de supervisor");
  });

  it("dentro del n.º 15 va la hoja de vida, luego la educación formal y luego la no formal, venga como venga de la base", () => {
    const del15 = checklistCps("PRECONTRACTUAL").filter((r) => numeroFo80(r) === 15);
    for (const entrada of [del15, [...del15].reverse()]) {
      const nombres = ordenarComoFo80(entrada).filter((r) => numeroFo80(r) === 15).map((r) => r.nombre.split(" ")[0] + " " + r.nombre.split(" ")[1]);
      expect(nombres.slice(0, 3)).toEqual(["Hoja de", "Educación formal:", "Educación no"]);
    }
  });

  it("deja igual el orden de lo que no figura en el FO80", () => {
    const sinFo80 = checklistCps("POSTCONTRACTUAL").filter((r) => numeroFo80(r) === null);
    expect(ordenarComoFo80(sinFo80)).toEqual(sinFo80);
  });
});

describe("documento del oferente", () => {
  it("se guarda sin puntos ni espacios", () => {
    expect(documentoOferente("1.098.765.432")).toBe("1098765432");
    expect(documentoOferente(" 1098 765 ")).toBe("1098765");
    expect(documentoOferente("900.123.456-7")).toBe("900123456-7");
    expect(documentoOferente(null)).toBe("");
  });
});
