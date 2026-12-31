import { describe, expect, it, vi } from "vitest";
import { intervalo, textoSinCalor } from "@/lib/red-monitoreo-formato";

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

describe("textos de fechas", () => {
  it("un periodo de un solo día no se escribe como rango", () => {
    expect(intervalo("2026-01-01", "2026-01-01")).toBe("1 de enero de 2026");
    expect(intervalo("2026-01-01", "2026-01-31")).toBe("1 de enero de 2026 a 31 de enero de 2026");
  });

  it("sin puntos de calor, dice si el periodo es anterior al archivo o posterior al último día", () => {
    const calor = { desde: "2022-01-01", hasta: "2025-12-31" };
    expect(textoSinCalor("2030-01-01", calor)).toBe("El último registro de puntos de calor del satélite es del 31 de diciembre de 2025, antes del periodo elegido.");
    expect(textoSinCalor("2018-01-01", calor)).toBe("El archivo de puntos de calor de la NASA inicia en 2022.");
  });
});
