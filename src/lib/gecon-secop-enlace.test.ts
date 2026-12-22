import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { desdeCuandoFalta, esNumeroProcesoSecop, esTransicionContratoEnSecop, TRANSICION_CONTRATO_EN_SECOP } = await import("@/lib/gecon-secop-enlace");

describe("enlace con SECOP II", () => {
  it("reconoce la opción «Contrato aceptado y aprobado» del flujo CD-CPS", () => {
    expect(esTransicionContratoEnSecop(TRANSICION_CONTRATO_EN_SECOP)).toBe(true);
    expect(esTransicionContratoEnSecop(" contrato aceptado y aprobado ")).toBe(true);
    expect(esTransicionContratoEnSecop("Rechazado por el contratista: ajustar")).toBe(false);
    expect(esTransicionContratoEnSecop(null)).toBe(false);
  });

  it("valida el N.º de proceso de SECOP II, que es distinto del N.º de contrato de GECON", () => {
    expect(esNumeroProcesoSecop("CO1.BDOS.11256417")).toBe(true);
    expect(esNumeroProcesoSecop(" co1.bdos.11256417 ")).toBe(true);
    expect(esNumeroProcesoSecop("210-17755-8")).toBe(false);
    expect(esNumeroProcesoSecop("CO1.PCCNTR.10239875")).toBe(false);
    expect(esNumeroProcesoSecop(null)).toBe(false);
  });

  it("la alerta corre desde «Contrato aceptado y aprobado» o, si no, desde el cierre de Precontractual", () => {
    const aceptado = new Date("2026-12-01T15:00:00Z");
    expect(
      desdeCuandoFalta({
        instanciasFlujo: [{ ejecuciones: [{ resultado: "Contrato numerado", completadoEn: new Date("2026-11-30T15:00:00Z") }, { resultado: TRANSICION_CONTRATO_EN_SECOP, completadoEn: aceptado }] }],
        etapas: [{ etapa: "PRECONTRACTUAL", completadaEn: new Date("2026-12-04T15:00:00Z") }],
      })
    ).toEqual(aceptado);
    const cierre = new Date("2026-12-04T15:00:00Z");
    expect(desdeCuandoFalta({ instanciasFlujo: [], etapas: [{ etapa: "PRECONTRACTUAL", completadaEn: cierre }] })).toEqual(cierre);
    expect(desdeCuandoFalta({ instanciasFlujo: [], etapas: [] })).toBeNull();
  });
});
