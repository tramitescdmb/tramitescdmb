import { beforeEach, describe, expect, it, vi } from "vitest";

const db = {
  expedienteDocumental: { findUnique: vi.fn(), update: vi.fn() },
  documentoFisico: { updateMany: vi.fn() },
  ubicacionArchivo: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), create: vi.fn(), findFirst: vi.fn() },
  $transaction: vi.fn(async (ops: unknown[]) => ops),
};
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/expedientes-documentales", () => ({ generarNumeroExpediente: vi.fn(async () => "X-2026-000001") }));

const { armarNodos, resumenVacio } = await import("@/lib/archivo-fisico-datos");
const { darDeBajaFisico, darDeBajaUnidad, crearLugaresEnLote } = await import("@/lib/archivo-fisico");

const lugar = (id: string, tipo: "SEDE" | "ESTANTE" | "CAJA", nombre: string, parentId: string | null, ruta: string) => ({ id, tipo, nombre, codigo: null, parentId, ruta, activa: true, bajaEn: null });
const exp = (id: string, ubicacionId: string, serie: string, folios: number[]) => ({
  id, numero: id, asunto: id, estado: "ABIERTO", ubicacionId, ubicacionDetalle: null, origenFisico: true,
  fechaApertura: new Date("2019-05-14"), fechaCierre: null, serie: { codigo: serie, nombre: serie }, subserie: null,
  fisicos: folios.map((numeroFolios) => ({ numeroFolios })), _count: { documentos: 0 },
});

beforeEach(() => vi.clearAllMocks());

describe("armario: totales por lugar", () => {
  it("cada lugar suma lo que hay en todo lo que contiene", () => {
    const lugares = [
      lugar("s", "SEDE", "P", null, "Sede P"),
      lugar("e", "ESTANTE", "1", "s", "Sede P › Estante 1"),
      lugar("c1", "CAJA", "1", "e", "Sede P › Estante 1 › Caja 1"),
      lugar("c2", "CAJA", "2", "e", "Sede P › Estante 1 › Caja 2"),
    ];
    const nodos = armarNodos(lugares, [exp("a", "c1", "12.3", [100, 40]), exp("b", "c1", "5.1", [10]), exp("c", "c2", "12.3", [5])], []);
    expect(nodos.get("c1")!.total).toMatchObject({ expedientes: 2, folios: 150 });
    expect([...nodos.get("c1")!.total.series.keys()].sort()).toEqual(["12.3", "5.1"]);
    expect(nodos.get("e")!.total).toMatchObject({ expedientes: 3, folios: 155 });
    expect(nodos.get("s")!.total.expedientes).toBe(3);
    expect(nodos.get("e")!.hijos.map((h) => h.nombre)).toEqual(["1", "2"]);
    expect(resumenVacio().expedientes).toBe(0);
  });
});

describe("digitalizar y dar de baja", () => {
  const base = { numero: "X-1", origen: "SGDEA", origenFisico: true, bajaFisicaEn: null, ubicacionId: "c1", ubicacionDetalle: "tomo 1", ubicacion: { ruta: "Caja 1" }, documentos: [{ id: "d" }], fisicos: [] };

  it("exige copia digital antes de dar de baja la parte física", async () => {
    db.expedienteDocumental.findUnique.mockResolvedValue({ ...base, documentos: [] });
    await expect(darDeBajaFisico("e", "u")).rejects.toThrow(/copias digitalizadas/);
  });

  it("no repite una baja", async () => {
    db.expedienteDocumental.findUnique.mockResolvedValue({ ...base, bajaFisicaEn: new Date() });
    await expect(darDeBajaFisico("e", "u")).rejects.toThrow(/ya se dio de baja/);
  });

  it("libera el lugar y deja constancia de dónde estaba", async () => {
    db.expedienteDocumental.findUnique.mockResolvedValue(base);
    const r = await darDeBajaFisico("e", "u");
    expect(r).toEqual({ numero: "X-1", lugar: "Caja 1 (tomo 1)" });
    expect(db.expedienteDocumental.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ ubicacionId: null, bajaFisicaPorId: "u", bajaFisicaDetalle: "Caja 1 (tomo 1)" }) }));
  });

  it("solo se da de baja una unidad vacía", async () => {
    db.ubicacionArchivo.findUnique.mockResolvedValue({ ruta: "Caja 1", activa: true, bajaEn: null, hijos: [], _count: { expedientes: 1, fisicos: 0 } });
    await expect(darDeBajaUnidad("c1")).rejects.toThrow(/Todavía hay expedientes/);
    db.ubicacionArchivo.findUnique.mockResolvedValue({ ruta: "Caja 1", activa: true, bajaEn: null, hijos: [], _count: { expedientes: 0, fisicos: 0 } });
    await expect(darDeBajaUnidad("c1")).resolves.toBe("Caja 1");
    expect(db.ubicacionArchivo.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ activa: false }) }));
  });
});

describe("lotes de lugares", () => {
  it("rechaza cantidades fuera de rango", async () => {
    await expect(crearLugaresEnLote(null, "CAJA", 0)).rejects.toThrow(/cuántos/);
    await expect(crearLugaresEnLote(null, "CAJA", 500)).rejects.toThrow(/hasta 200/);
    await expect(crearLugaresEnLote(null, "BARRIL", 3)).rejects.toThrow(/tipo/);
  });
});
