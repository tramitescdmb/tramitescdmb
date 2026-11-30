import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/db", () => ({ db: { expedienteContractual: { findMany: (...a: unknown[]) => findMany(...a) } } }));

const { calcularIdentidadAlFirmar, valorCongelado } = await import("@/lib/identidad-al-firmar");

const base = {
  denominacionEmpleo: null as string | null,
  denominacionComplemento: null,
  denominacionEncargo: false,
  sexo: "M",
  rolesContratacion: [] as ("CONTRATISTA" | "SUPERVISOR_INTERVENTOR")[],
  actoAdministrativoCargo: null,
  dependencia: { nombre: "Oficina de Contratación" } as { nombre: string } | null,
  contratista: null as { id: string } | null,
};

describe("cargo y dependencia que quedan en la firma", () => {
  beforeEach(() => findMany.mockReset());

  it("funcionario de planta: su cargo y la dependencia de su ficha", async () => {
    const r = await calcularIdentidadAlFirmar({ ...base, denominacionEmpleo: "JEFE_OFICINA" }, "SGDEA");
    expect(r).toEqual({ cargoAlFirmar: "Jefe de Oficina", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "Oficina de Contratación" });
    expect(findMany).not.toHaveBeenCalled();
  });

  it("contratista sin contrato vigente (p. ej. propuesta en la etapa precontractual): sin cargo ni dependencia", async () => {
    findMany.mockResolvedValue([]);
    const r = await calcularIdentidadAlFirmar({ ...base, rolesContratacion: ["CONTRATISTA"], contratista: { id: "c1" } }, "GECON");
    expect(r).toEqual({ cargoAlFirmar: "", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "" });
  });

  it("contratista sin perfil de contratista: sin cargo ni dependencia, aunque su ficha tenga una oficina", async () => {
    const r = await calcularIdentidadAlFirmar({ ...base, denominacionEmpleo: "CONTRATISTA" }, "SGDEA");
    expect(r.cargoAlFirmar).toBe("");
    expect(r.dependenciaAlFirmar).toBe("");
  });

  it("contratista con contrato vigente: cargo Contratista y la dependencia solicitante del contrato", async () => {
    findMany.mockResolvedValue([
      { id: "e2", dependenciaSolicitanteId: "d2", dependenciaSolicitante: { nombre: "Subdirección Administrativa y Financiera - SAF" } },
      { id: "e1", dependenciaSolicitanteId: "d1", dependenciaSolicitante: { nombre: "Oficina Asesora de Direccionamiento Estratégico Institucional - ADEI" } },
    ]);
    const r = await calcularIdentidadAlFirmar({ ...base, rolesContratacion: ["CONTRATISTA"], contratista: { id: "c1" } }, "GECON");
    expect(r).toEqual({ cargoAlFirmar: "Contratista", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "Subdirección Administrativa y Financiera - SAF" });
  });

  it("si firma un documento de uno de sus contratos vigentes, usa la dependencia de ese contrato", async () => {
    findMany.mockResolvedValue([
      { id: "e2", dependenciaSolicitanteId: "d2", dependenciaSolicitante: { nombre: "SAF" } },
      { id: "e1", dependenciaSolicitanteId: "d1", dependenciaSolicitante: { nombre: "ADEI" } },
    ]);
    const r = await calcularIdentidadAlFirmar({ ...base, rolesContratacion: ["CONTRATISTA"], contratista: { id: "c1" } }, "GECON", { expedienteContractualId: "e1" });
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
