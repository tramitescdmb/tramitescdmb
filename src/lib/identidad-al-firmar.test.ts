import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
const contratistaFindUnique = vi.fn();
vi.mock("@/lib/db", () => ({
  db: {
    expedienteContractual: { findMany: (...a: unknown[]) => findMany(...a) },
    contratista: { findUnique: (...a: unknown[]) => contratistaFindUnique(...a) },
  },
}));

const { calcularIdentidadAlFirmar, valorCongelado } = await import("@/lib/identidad-al-firmar");

const base = {
  id: "u1",
  denominacionEmpleo: null as string | null,
  denominacionComplemento: null,
  denominacionEncargo: false,
  sexo: "M",
  rolesContratacion: [] as ("CONTRATISTA" | "SUPERVISOR_INTERVENTOR")[],
  actoAdministrativoCargo: null,
  dependencia: { nombre: "Oficina de Contratación" } as { nombre: string } | null,
};

describe("cargo y dependencia que quedan en la firma", () => {
  beforeEach(() => {
    findMany.mockReset();
    contratistaFindUnique.mockReset();
    contratistaFindUnique.mockResolvedValue({ id: "c1" });
  });

  it("funcionario de planta: su cargo y la dependencia de su ficha", async () => {
    const r = await calcularIdentidadAlFirmar({ ...base, denominacionEmpleo: "JEFE_OFICINA" }, "SGDEA");
    expect(r).toEqual({ cargoAlFirmar: "Jefe de Oficina", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "Oficina de Contratación" });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("contratista sin contrato vigente (p. ej. propuesta en la etapa precontractual): sin cargo ni dependencia", async () => {
    findMany.mockResolvedValue([]);
    const r = await calcularIdentidadAlFirmar({ ...base, rolesContratacion: ["CONTRATISTA"] }, "GECON");
    expect(r).toEqual({ cargoAlFirmar: "", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "" });
  });

  it("contratista en GECON sin registro de contratista: sin cargo ni dependencia, aunque su ficha tenga una oficina", async () => {
    contratistaFindUnique.mockResolvedValue(null);
    const r = await calcularIdentidadAlFirmar({ ...base, denominacionEmpleo: "CONTRATISTA" }, "GECON");
    expect(r.cargoAlFirmar).toBe("");
    expect(r.dependenciaAlFirmar).toBe("");
  });

  it("fuera de GECON, el contratista firma con la dependencia de su ficha y no se consultan contratos", async () => {
    for (const modulo of ["SGDEA", "TRAMITES"] as const) {
      const r = await calcularIdentidadAlFirmar({ ...base, denominacionEmpleo: "CONTRATISTA" }, modulo);
      expect(r).toEqual({ cargoAlFirmar: "Contratista", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "Oficina de Contratación" });
    }
    expect(findMany).not.toHaveBeenCalled();
    expect(contratistaFindUnique).not.toHaveBeenCalled();
  });

  it("contratista con contrato vigente: cargo Contratista y la dependencia solicitante del contrato", async () => {
    findMany.mockResolvedValue([
      { id: "e2", dependenciaSolicitanteId: "d2", dependenciaSolicitante: { nombre: "Subdirección Administrativa y Financiera - SAF" } },
      { id: "e1", dependenciaSolicitanteId: "d1", dependenciaSolicitante: { nombre: "Oficina Asesora de Direccionamiento Estratégico Institucional - ADEI" } },
    ]);
    const r = await calcularIdentidadAlFirmar({ ...base, rolesContratacion: ["CONTRATISTA"] }, "GECON");
    expect(r).toEqual({ cargoAlFirmar: "Contratista", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "Subdirección Administrativa y Financiera - SAF" });
  });

  it("si firma un documento de uno de sus contratos vigentes, usa la dependencia de ese contrato", async () => {
    findMany.mockResolvedValue([
      { id: "e2", dependenciaSolicitanteId: "d2", dependenciaSolicitante: { nombre: "SAF" } },
      { id: "e1", dependenciaSolicitanteId: "d1", dependenciaSolicitante: { nombre: "ADEI" } },
    ]);
    const r = await calcularIdentidadAlFirmar({ ...base, rolesContratacion: ["CONTRATISTA"] }, "GECON", { expedienteContractualId: "e1" });
    expect(r.dependenciaAlFirmar).toBe("ADEI");
  });
});

describe("valor congelado al mostrar la firma", () => {
  it("cadena vacía: firmó sin ese dato; null: firma anterior, se usa el actual", () => {
    expect(valorCongelado("", () => "Actual")).toBeNull();
    expect(valorCongelado(null, () => "Actual")).toBe("Actual");
    expect(valorCongelado(undefined, () => "Actual")).toBe("Actual");
    expect(valorCongelado("ADEI", () => "Actual")).toBe("ADEI");
  });
});
