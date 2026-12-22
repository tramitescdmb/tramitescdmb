import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { contratosPorConsultar } = await import("@/lib/gecon-tesoreria");

describe("Tesorería: consulta a SECOP II al abrir la bandeja", () => {
  const ahora = new Date("2026-12-09T15:00:00Z").getTime();
  const fila = (expedienteId: string, enlazadoSecop: boolean, minutos: number | null) => ({
    expedienteId,
    enlazadoSecop,
    consultadoSecopEn: minutos === null ? null : new Date(ahora - minutos * 60_000),
  });

  it("solo los contratos enlazados cuya última consulta tiene más de una hora, sin repetir", () => {
    expect(contratosPorConsultar([fila("a", true, 90), fila("a", true, 90), fila("b", true, 20), fila("c", false, null), fila("d", true, null)], ahora)).toEqual(["a", "d"]);
  });

  it("máximo 15 por vez", () => {
    expect(contratosPorConsultar(Array.from({ length: 20 }, (_, i) => fila(`e${i}`, true, null)), ahora)).toHaveLength(15);
  });
});
