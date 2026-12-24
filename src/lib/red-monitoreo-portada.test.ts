import { describe, expect, it } from "vitest";
import { seriesMedidas, sinRepetidas } from "@/lib/red-monitoreo-portada";

const de = (estacionId: string, parametro: string) => ({ estacionId, parametro });

describe("cifras de lo que el SIC tiene cargado", () => {
  const series = [
    de("AIRE:43", "PM25"),
    de("AIRE:43", "O3"),
    de("AIRE:43", "O38H"),
    de("AIRE:43", "PICOPM25"),
    de("AIRE:43", "NIVEL1PM25"),
    de("AIRE:43", "PRECIP"),
    de("RHC:A43", "PRECIPITACION"),
    de("RHC:100", "NIVEL"),
    de("MDC:RO-01", "PH"),
    de("MDC:RO-01", "ICA7"),
  ];

  it("no cuenta los índices, los máximos de 1 u 8 horas ni el apoyo de los niveles", () => {
    expect(seriesMedidas(series).map((s) => s.parametro)).toEqual(["PM25", "O3", "PRECIP", "PRECIPITACION", "NIVEL", "PH"]);
  });

  it("cuenta una vez lo de las estaciones automáticas, que está en el aire y en hidrometeorología", () => {
    expect(sinRepetidas(seriesMedidas(series)).map((s) => s.estacionId)).toEqual(["AIRE:43", "AIRE:43", "AIRE:43", "RHC:100", "MDC:RO-01"]);
  });
});
