import { beforeEach, describe, expect, it, vi } from "vitest";
import { fechaDelMes, hayMes, texto } from "@/lib/red-monitoreo-calendario";
import { coberturaRed } from "@/lib/red-monitoreo-cobertura";

const consulta = vi.fn();
const serie = (estacionId: string, parametro: string, desde: string, hasta: string) => ({ estacionId, parametro, desde, hasta, registros: 1 });

vi.mock("@/lib/db", () => ({ db: { $queryRaw: (...x: unknown[]) => consulta(...x) } }));
vi.mock("@/lib/red-monitoreo-datos", () => ({
  catalogoRed: async () => ({
    series: [
      serie("AIRE:nueva", "PM25", "2022-09-03", "2026-10-31"),
      serie("AIRE:cerrada", "PM25", "1998-01-01", "2011-12-31"),
      serie("AIRE:con-vacio", "PM25", "2001-01-01", "2026-10-31"),
      serie("RHC:lluvia", "PRECIPITACION", "1979-01-01", "2026-10-31"),
    ],
  }),
}));

beforeEach(() => consulta.mockReset().mockResolvedValue([]));

describe("estaciones con datos en el periodo", () => {
  it("deja fuera las que terminaron antes o empezaron después", async () => {
    expect(await coberturaRed("AIRE", { desde: "2023-01-01", hasta: "2026-10-31" })).toEqual(["AIRE:nueva|PM25", "AIRE:con-vacio|PM25"]);
    expect(consulta).not.toHaveBeenCalled();
  });

  it("revisa los datos de la serie que cubre el periodo de lado a lado, porque puede tener un vacío", async () => {
    expect(await coberturaRed("AIRE", { desde: "2015-01-01", hasta: "2015-12-31" })).toEqual([]);
    expect(consulta).toHaveBeenCalledTimes(1);
    consulta.mockResolvedValue([{ estacionId: "AIRE:con-vacio", parametro: "PM25" }]);
    expect(await coberturaRed("AIRE", { desde: "2015-01-01", hasta: "2015-12-31" })).toEqual(["AIRE:con-vacio|PM25"]);
  });
});

describe("calendario", () => {
  const limites = { desde: "2022-09-03", hasta: "2026-10-31" };

  it("solo ofrece meses entre los límites y con datos", () => {
    expect(hayMes("1960-01", limites)).toBe(false);
    expect(hayMes("2022-09", limites)).toBe(true);
    expect(hayMes("2023-05", limites, new Set(["2023-06"]))).toBe(false);
  });

  it("al escoger un mes toma su primer o su último día, sin salirse de los límites", () => {
    expect(fechaDelMes(2022, 9, "desde", limites)).toBe("2022-09-03");
    expect(fechaDelMes(2024, 2, "hasta", limites)).toBe("2024-02-29");
    expect(texto("2025-11-01")).toBe("01/11/2025");
    expect(texto("2025-11")).toBe("11/2025");
  });
});
