import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f }));

import { parametroDe } from "@/lib/red-monitoreo";
import { filaDe, rotuloCorto } from "@/lib/red-monitoreo-ficha-estacion";

const dato = (valor: number, mas = {}) => ({ parametro: "", fecha: "2026-08-22", valor, menorQue: false, total: 0, dias: 0, ...mas });
const agua = { red: "MDC" as const, codigo: "RO - 01" };

describe("ficha de una estación", () => {
  it("usa la sigla cuando el nombre la trae", () => {
    expect(["PM10", "TEMP"].map((c) => rotuloCorto(parametroDe("AIRE", c)!))).toEqual(["PM10", "Temperatura del aire"]);
    expect(["ICA7", "ICOMO", "DBO5", "OD"].map((c) => rotuloCorto(parametroDe("MDC", c)!))).toEqual(["ICA7", "ICOMO", "DBO5", "Oxígeno disuelto"]);
  });

  it("el aire lleva su ICA y la lluvia, el total de 30 días", () => {
    expect(filaDe({ red: "AIRE", codigo: "44" }, parametroDe("AIRE", "PM25")!, dato(20))).toMatchObject({ valor: "20 µg/m³", nota: expect.stringMatching(/^ICA del aire \d+, Aceptable$/) });
    expect(filaDe({ red: "RHC", codigo: "1" }, parametroDe("RHC", "PRECIPITACION")!, dato(0, { total: 86, dias: 28 }))).toMatchObject({ nombre: "Precipitación, 30 días", valor: "86 mm", nota: "28 días con dato" });
  });

  it("el agua lleva la categoría del índice o el objetivo de su tramo", () => {
    expect(filaDe(agua, parametroDe("MDC", "ICA7")!, dato(0.71))).toMatchObject({ valor: "0,71", nota: "Aceptable" });
    expect(filaDe(agua, parametroDe("MDC", "DBO5")!, dato(2)).nota).toMatch(/^Cumple el objetivo \(máximo \d+\)$/);
    expect(filaDe(agua, parametroDe("MDC", "DBO5")!, dato(500)).nota).toMatch(/^No cumple el objetivo/);
  });

  it("no juzga una muestra «menor que» cuando el límite del método supera el objetivo", () => {
    expect(filaDe(agua, parametroDe("MDC", "DBO5")!, dato(500, { menorQue: true }))).toMatchObject({ valor: "< 500 mg O₂/L", nota: expect.stringMatching(/^Objetivo máximo/), categoria: null });
  });
});
