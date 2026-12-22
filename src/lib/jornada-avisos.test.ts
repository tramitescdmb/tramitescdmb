import { describe, expect, it } from "vitest";
import { aplazarHasta, bloquesJornada, type JornadaAvisos } from "@/lib/jornada-avisos";

// Jornada partida de la Corporación: 8:00–12:00 y 2:00–5:45 p. m. (hora de Colombia, UTC-5).
const j: JornadaAvisos = { cal: { diasSemana: [1, 2, 3, 4, 5], diasNoLaborables: new Set() }, inicio: "08:00", fin: "12:00", inicioTarde: "14:00", finTarde: "17:45" };
const col = (iso: string) => new Date(`${iso}-05:00`);

describe("aplazarHasta", () => {
  it("dentro de la jornada no aplaza", () => {
    expect(aplazarHasta(col("2026-12-14T08:00:00"), j)).toBeNull();
    expect(aplazarHasta(col("2026-12-14T11:59:00"), j)).toBeNull();
    expect(aplazarHasta(col("2026-12-14T17:44:00"), j)).toBeNull();
  });
  it("antes de las 8:00 espera a las 8:00 del mismo día", () => {
    expect(aplazarHasta(col("2026-12-14T07:30:00"), j)).toEqual(col("2026-12-14T08:00:00"));
  });
  it("al mediodía espera a las 2:00 p. m.", () => {
    expect(aplazarHasta(col("2026-12-14T12:00:00"), j)).toEqual(col("2026-12-14T14:00:00"));
  });
  it("después de las 5:45 p. m. espera al día hábil siguiente", () => {
    expect(aplazarHasta(col("2026-12-14T17:45:00"), j)).toEqual(col("2026-12-15T08:00:00"));
  });
  it("sábado y domingo esperan al lunes", () => {
    expect(aplazarHasta(col("2026-12-12T07:52:00"), j)).toEqual(col("2026-12-14T08:00:00"));
    expect(aplazarHasta(col("2026-12-13T15:00:00"), j)).toEqual(col("2026-12-14T08:00:00"));
  });
  it("salta festivos de ley (Navidad 2026 es viernes)", () => {
    expect(aplazarHasta(col("2026-12-24T18:00:00"), j)).toEqual(col("2026-12-28T08:00:00"));
  });
  it("salta días no laborados de la entidad", () => {
    const cal = { ...j.cal, diasNoLaborables: new Set(["2026-12-15"]) };
    expect(aplazarHasta(col("2026-12-14T18:00:00"), { ...j, cal })).toEqual(col("2026-12-16T08:00:00"));
  });
  it("cerca de la medianoche usa la fecha de Colombia, no la UTC", () => {
    // Viernes 18-dic 9:00 p. m. en Colombia = sábado 02:00 UTC.
    expect(aplazarHasta(col("2026-12-18T21:00:00"), j)).toEqual(col("2026-12-21T08:00:00"));
  });
  it("jornada continua sin bloque de la tarde", () => {
    expect(bloquesJornada({ inicio: "08:00", fin: "17:00" })).toEqual([[480, 1020]]);
  });
});
