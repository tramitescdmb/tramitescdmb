import { beforeEach, describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/db", () => ({ db: { usuario: { findMany: (...a: unknown[]) => findMany(...a) } } }));

const { responsablesDelPaso, responsablesPersonales } = await import("@/lib/flujos-responsables");

const ctx = { dependenciaDestinoId: null, dependenciaOrigenId: null, radicadoPorId: "radicador", asignadosIds: ["abogado"], supervisoresIds: ["supervisor"] };
const instancia = { asignadoAId: "manual", iniciadoPorId: "inicio", ejecuciones: [{ responsableId: "anterior" }] };

describe("responsables personales del paso", () => {
  it("resuelve cada asignación personal", () => {
    expect(responsablesPersonales({ asignacion: "MANUAL" }, instancia, ctx)).toEqual(["manual"]);
    expect(responsablesPersonales({ asignacion: "RADICADOR" }, instancia, ctx)).toEqual(["radicador"]);
    expect(responsablesPersonales({ asignacion: "RESPONSABLE_PASO_ANTERIOR" }, instancia, ctx)).toEqual(["anterior"]);
    expect(responsablesPersonales({ asignacion: "RESPONSABLE_PASO_ANTERIOR" }, { ...instancia, ejecuciones: [] }, ctx)).toEqual(["inicio"]);
    expect(responsablesPersonales({ asignacion: "PERSONAL_ASIGNADO" }, instancia, ctx)).toEqual(["abogado"]);
    expect(responsablesPersonales({ asignacion: "SUPERVISOR" }, instancia, ctx)).toEqual(["supervisor"]);
    expect(responsablesPersonales({ asignacion: "DEPENDENCIA_FIJA" }, instancia, ctx)).toEqual([]);
  });

  it("no comparte el arreglo del expediente", () => {
    const lista = responsablesPersonales({ asignacion: "PERSONAL_ASIGNADO" }, instancia, ctx);
    lista.push("otro");
    expect(ctx.asignadosIds).toEqual(["abogado"]);
  });
});

describe("responsables del paso con rol de GECON", () => {
  beforeEach(() => {
    findMany.mockReset();
    findMany.mockResolvedValue([{ id: "servidor1" }, { id: "servidor2" }]);
  });

  it("en GECON suma a las personas con el rol del paso, una sola consulta por rol", async () => {
    const paso = { asignacion: "CARGO", cargoClave: "GECON:SERVIDOR_DESIGNADO" };
    const cache = new Map<string, Promise<string[]>>();
    expect(await responsablesDelPaso(paso, instancia, { modulo: "GECON", ctx }, cache)).toEqual(["servidor1", "servidor2"]);
    expect(await responsablesDelPaso(paso, instancia, { modulo: "GECON", ctx }, cache)).toEqual(["servidor1", "servidor2"]);
    expect(findMany).toHaveBeenCalledTimes(1);
    const where = findMany.mock.calls[0][0].where;
    expect(where.rolesContratacion).toEqual({ has: "SERVIDOR_DESIGNADO" });
    expect(where.modulosAcceso).toEqual({ has: "GECON" });
  });

  it("no consulta roles para cargos normales ni fuera de GECON", async () => {
    expect(await responsablesDelPaso({ asignacion: "CARGO", cargoClave: "Profesional Universitario" }, instancia, { modulo: "GECON", ctx })).toEqual([]);
    expect(await responsablesDelPaso({ asignacion: "CARGO", cargoClave: "GECON:SERVIDOR_DESIGNADO" }, instancia, { modulo: "SGDEA", ctx })).toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("quita vacíos y repetidos", async () => {
    expect(await responsablesDelPaso({ asignacion: "MANUAL" }, { ...instancia, asignadoAId: null }, { modulo: "GECON", ctx })).toEqual([]);
    expect(
      await responsablesDelPaso({ asignacion: "SUPERVISOR" }, instancia, { modulo: "GECON", ctx: { ...ctx, supervisoresIds: ["s", "s", "t"] } })
    ).toEqual(["s", "t"]);
  });
});
