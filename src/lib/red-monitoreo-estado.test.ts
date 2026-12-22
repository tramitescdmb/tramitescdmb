import { describe, expect, it } from "vitest";
import { novedades, seriesDetenidas, tramosDe } from "./red-monitoreo-estado";

const serie = (estacionId: string, parametro: string, hasta: string) => ({ estacionId, parametro, desde: "2020-01-01", hasta, registros: 1 });

describe("estado de la red", () => {
  it("separa las que reportan, las que se detuvieron y las históricas", () => {
    const r = seriesDetenidas([
      serie("AIRE:1", "PM10", "2026-10-31"),
      serie("AIRE:1", "PM25", "2026-10-01"),
      serie("AIRE:2", "PM10", "2026-09-30"),
      serie("AIRE:3", "PM10", "2020-05-01"),
      serie("RHC:9", "NIVEL", "2026-11-30"),
    ]);
    expect(r.ultimo).toBe("2026-10-31");
    expect(r.activas).toBe(2);
    expect(r.detenidas).toEqual([{ estacionId: "AIRE:2", parametro: "PM10", ultimo: "2026-09-30", atraso: 31 }]);
    expect(seriesDetenidas([]).ultimo).toBeNull();
  });

  it("divide por meses hasta dos años y por años si el periodo es más largo", () => {
    expect(tramosDe({ desde: "2025-12-15", hasta: "2026-02-10" })).toEqual([
      { desde: "2025-12-15", hasta: "2025-12-31", etiqueta: "dic 25", dias: 17 },
      { desde: "2026-01-01", hasta: "2026-01-31", etiqueta: "ene 26", dias: 31 },
      { desde: "2026-02-01", hasta: "2026-02-10", etiqueta: "feb 26", dias: 10 },
    ]);
    expect(tramosDe({ desde: "2022-06-01", hasta: "2026-10-31" }).map((t) => t.etiqueta)).toEqual(["2022", "2023", "2024", "2025", "2026"]);
  });

  it("avisa solo lo nuevo; la primera revisión no avisa y lo que vuelve a caer se avisa de nuevo", () => {
    expect(novedades(["a", "b"], null)).toEqual([]);
    expect(novedades(["a", "b"], ["a"])).toEqual(["b"]);
    expect(novedades(["a"], ["a"])).toEqual([]);
    expect(novedades(["a"], [])).toEqual(["a"]);
  });
});
