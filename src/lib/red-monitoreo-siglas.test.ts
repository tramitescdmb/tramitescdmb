import { describe, expect, it } from "vitest";
import { siglasDe } from "@/lib/red-monitoreo-siglas";

const de = (t: string) => siglasDe(t).map((s) => s.sigla);

describe("siglas de la pantalla", () => {
  it("explica solo las que aparecen, primero lo que se mide", () => {
    expect(de("IDEAM. Material particulado PM2.5 (12 µg/m³) y DBO5")).toEqual(["PM2.5", "DBO5", "µg/m³", "IDEAM"]);
    expect(de("Lluvia por municipio")).toEqual([]);
  });
  it("no confunde una sigla con parte de otra ni con un código", () => {
    expect(de("ICA7")).toEqual(["ICA7"]);
    expect(de("ICA del aire")).toEqual(["ICA"]);
    expect(de("Punto CO-01")).toEqual(["CO-01"]);
    expect(de("NOAA-20 y MERRA-2")).toEqual(["NOAA", "MERRA-2"]);
    expect(de("Punto RO-O-2PA, LR-02A")).toEqual(["RO-O-2PA"]);
  });
  it("reconoce los gases con subíndice o con número", () => {
    expect(de("O₃, NO2, SO₂ y CO")).toEqual(["O₃", "NO₂", "SO₂", "CO"]);
  });
});
