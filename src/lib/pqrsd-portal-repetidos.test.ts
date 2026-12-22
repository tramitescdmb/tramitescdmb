import { describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/db", () => ({ db: { comunicacion: { findMany: (...a: unknown[]) => findMany(...a) } } }));
vi.mock("@/lib/storage", () => ({ buildStoragePath: vi.fn(), uploadDocumentoNuevo: vi.fn() }));
const anular = vi.fn();
vi.mock("@/lib/correspondencia", () => ({
  radicarRecibida: vi.fn(),
  anularComunicacion: (...a: unknown[]) => anular(...a),
  RadicacionRepetidaError: class extends Error {},
}));

import { anularRepetidosPortal, ETIQUETA_PQRSD_PORTAL, radicadosRepetidosPortal } from "./pqrsd-portal";

const fila = (id: string, numero: string, hora: number) => ({ id, radicado: `R-${id}`, fechaRadicacion: new Date(2026, 11, 15, hora), palabrasClave: [ETIQUETA_PQRSD_PORTAL, numero] });

describe("radicados repetidos del portal", () => {
  it("agrupa por número, conserva el primero y anula solo los demás", async () => {
    findMany.mockResolvedValue([fila("a", "100", 1), fila("b", "200", 2), fila("c", "100", 3), fila("d", "100", 4)]);
    const grupos = await radicadosRepetidosPortal();
    expect(grupos).toHaveLength(1);
    expect(grupos[0].conserva.id).toBe("a");
    expect(grupos[0].repetidos.map((r) => r.id)).toEqual(["c", "d"]);

    const { anulados } = await anularRepetidosPortal("u1");
    expect(anulados.map((a) => a.id)).toEqual(["c", "d"]);
    expect(anular).toHaveBeenCalledTimes(2);
    expect(anular.mock.calls[0][0]).toBe("c");
  });
});
