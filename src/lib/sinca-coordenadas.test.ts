import { beforeEach, describe, expect, it, vi } from "vitest";

const listarSolicitudes = vi.fn();
const obtenerResolucionDetalle = vi.fn();
const updateMany = vi.fn(async () => ({ count: 1 }));
const findMany = vi.fn();
vi.mock("@/lib/sinca", () => ({ listarSolicitudes, obtenerResolucionDetalle }));
vi.mock("@/lib/db", () => ({
  db: {
    sincaResolucion: { findMany, updateMany },
    sincaEtapa: { findMany: async () => [] },
    sincaSolicitudEstudio: { deleteMany: vi.fn(), createMany: vi.fn() },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  },
}));

const { enriquecerResoluciones } = await import("./sinca-sync");
const { cargarEstudioYCoordenadas } = await import("./sinca-estudio");

const fila = (nro: number) => ({ nrosolicitud_sol: nro, estado_sol: { label: "Estudio" }, geojson_GMS: { coordinates: [-73.1, 7.1] } });

beforeEach(() => vi.clearAllMocks());

describe("cargarEstudioYCoordenadas", () => {
  it("completa coordenadas con la misma lectura y solo donde faltan", async () => {
    findMany.mockResolvedValue([{ nroSolicitud: 2 }]);
    listarSolicitudes.mockResolvedValue({ data: [fila(1), fila(2)], last_page: 1, total: 2 });
    const [a, b] = await Promise.all([cargarEstudioYCoordenadas(), cargarEstudioYCoordenadas()]);
    expect(a).toMatchObject({ ok: true, enEstudio: 2, coordenadasCompletadas: 1 });
    expect(b).toBe(a);
    expect(listarSolicitudes).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ nroSolicitud: 2 }) }));
  });
});

describe("enriquecerResoluciones", () => {
  it("se detiene al cumplir el tiempo máximo", async () => {
    findMany.mockResolvedValue(Array.from({ length: 40 }, (_, i) => ({ nroSolicitud: i + 1, fechaResolucion: null })));
    obtenerResolucionDetalle.mockImplementation(() => new Promise((_, no) => setTimeout(() => no(new Error("lento")), 30)));
    await enriquecerResoluciones({ limiteMs: 50 });
    expect(obtenerResolucionDetalle.mock.calls.length).toBeLessThan(40);
  });
});
