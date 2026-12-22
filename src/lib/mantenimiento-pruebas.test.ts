import { beforeEach, describe, expect, it, vi } from "vitest";

const db = {
  comunicacion: { findMany: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn() },
  comunicacionDocumento: { findMany: vi.fn() },
  expedienteDocumental: { findMany: vi.fn(), deleteMany: vi.fn() },
  documentoArchivo: { findMany: vi.fn() },
  prestamoExpediente: { deleteMany: vi.fn() },
  firma: { deleteMany: vi.fn() },
  tercero: { deleteMany: vi.fn() },
  consecutivoRadicado: { updateMany: vi.fn() },
  $transaction: vi.fn(async (ops: unknown[]) => ops),
};
const deleteDocumento = vi.fn(async () => undefined);
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/storage", () => ({ deleteDocumento }));

const { reiniciarDatosPruebaSgdea } = await import("@/lib/mantenimiento-pruebas");

beforeEach(() => {
  vi.clearAllMocks();
  db.comunicacion.findMany.mockResolvedValue([{ id: "c1", terceroId: "t1" }]);
  db.comunicacionDocumento.findMany.mockResolvedValue([{ storagePath: "com/a.pdf" }]);
  db.expedienteDocumental.findMany.mockResolvedValue([{ id: "x1" }, { id: "x2" }]);
  db.documentoArchivo.findMany.mockResolvedValue([{ storagePath: "exp/b.pdf" }]);
  db.firma.deleteMany.mockResolvedValue({ count: 1 });
  db.comunicacion.deleteMany.mockResolvedValue({ count: 1 });
  db.expedienteDocumental.deleteMany.mockResolvedValue({ count: 2 });
  db.tercero.deleteMany.mockResolvedValue({ count: 1 });
  db.consecutivoRadicado.updateMany.mockResolvedValue({ count: 3 });
});

describe("reiniciar datos de prueba del SGDEA", () => {
  it("borra también los expedientes del SGDEA con sus archivos", async () => {
    const r = await reiniciarDatosPruebaSgdea();
    expect(db.expedienteDocumental.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { origen: "SGDEA" } }));
    expect(db.prestamoExpediente.deleteMany).toHaveBeenCalledWith({ where: { expedienteDocumentalId: { in: ["x1", "x2"] } } });
    expect(db.expedienteDocumental.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ["x1", "x2"] } } });
    expect(deleteDocumento).toHaveBeenCalledWith("com/a.pdf");
    expect(deleteDocumento).toHaveBeenCalledWith("exp/b.pdf");
    expect(r).toMatchObject({ comunicaciones: 1, expedientes: 2, documentosExpediente: 1, archivosStorage: 2 });
  });

  it("conserva los memorandos y su consecutivo", async () => {
    await reiniciarDatosPruebaSgdea();
    expect(db.comunicacion.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tipo: { not: "INTERNA" } } }));
    const series = db.consecutivoRadicado.updateMany.mock.calls[0][0].where.serie.in;
    expect(series).toEqual(["R", "E", "X"]);
  });

  it("sin expedientes del SGDEA no borra ninguno", async () => {
    db.expedienteDocumental.findMany.mockResolvedValue([]);
    const r = await reiniciarDatosPruebaSgdea();
    expect(db.expedienteDocumental.deleteMany).not.toHaveBeenCalled();
    expect(r.expedientes).toBe(0);
  });
});
