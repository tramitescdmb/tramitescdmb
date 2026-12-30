import { describe, expect, it, vi } from "vitest";

const catalogo = vi.hoisted(() => ({ series: [{ estacionId: "MDC:1", parametro: "ICA7", desde: "2017-01-05", hasta: "2026-11-19" }], meses: { MDC: ["2025-12", "2026-11"], AIRE: ["2026-10"], RHC: [] } }));
const calor = vi.hoisted(() => ({ reciente: null as { desde: string; hasta: string } | null }));
vi.mock("@/lib/red-monitoreo-datos", async (o) => ({ ...(await o<typeof import("@/lib/red-monitoreo-datos")>()), catalogoRed: async () => catalogo }));
vi.mock("@/lib/red-monitoreo-incendios", async (o) => ({ ...(await o<typeof import("@/lib/red-monitoreo-incendios")>()), incendiosHasta: async () => ({ dias: new Map(), consultado: null, falta: null, ...calor }) }));
vi.mock("@/lib/db", () => ({ db: {} }));

const { hastaElDato, periodosPanorama } = await import("@/lib/red-monitoreo-panorama");

describe("calendario del Panorama", () => {
  it("llega hasta el último punto de calor cuando es posterior a las mediciones", async () => {
    calor.reciente = { desde: "2026-01-01", hasta: "2026-12-28" };
    const p = (await periodosPanorama())!;
    expect(p.limites).toEqual({ desde: "2017-01-05", hasta: "2026-12-28" });
    expect(p.meses).toContain("2026-12");
  });

  it("no se extiende si al satélite le faltan días del año", async () => {
    calor.reciente = { desde: "2026-12-22", hasta: "2026-12-28" };
    expect((await periodosPanorama())!.limites.hasta).toBe("2026-11-19");
  });

  it("cada tema dice solo hasta dónde tiene datos", () => {
    const periodo = { desde: "2026-01-01", hasta: "2026-12-28" };
    expect(hastaElDato(periodo, "2026-11-19")).toEqual({ desde: "2026-01-01", hasta: "2026-11-19" });
    expect(hastaElDato(periodo, "2027-03-01")).toEqual(periodo);
    expect(hastaElDato({ desde: "2026-12-01", hasta: "2026-12-28" }, "2026-11-19")).toBeNull();
  });
});
