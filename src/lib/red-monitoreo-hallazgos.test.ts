import { describe, expect, it } from "vitest";
import { parametroDe } from "@/lib/red-monitoreo";
import { agruparFaltas, compararMes, hallazgosDiarios, hallazgosIca7, mesAnterior, ordenar, textoCambioMes, ultimoMes, type MesEstacion } from "@/lib/red-monitoreo-hallazgos";

const pm25 = parametroDe("AIRE", "PM25")!;
const lluvia = parametroDe("RHC", "PRECIPITACION")!;
const fila = (mes: string, promedio: number, mas: Partial<MesEstacion> = {}): MesEstacion => ({ estacionId: "AIRE:1", mes, promedio, maximo: promedio * 2, n: 30, sobre: 0, ...mas });

describe("hallazgos del mes", () => {
  it("compara con el mismo mes de los años anteriores y solo con meses completos", () => {
    const c = compararMes([fila("2023-10", 10), fila("2024-10", 12), fila("2025-10", 14), fila("2025-09", 90), fila("2022-10", 90, { n: 10 }), fila("2027-10", 90), fila("2026-10", 18)], "2026-10", false)!;
    expect(c).toMatchObject({ valor: 18, historico: 12, anios: 3, record: null });
    expect(c.cambio).toBeCloseTo(0.5);
    expect(compararMes([fila("2024-10", 12), fila("2025-10", 14), fila("2026-10", 18)], "2026-10", false)).toBeNull();
  });

  it("el récord exige cinco años anteriores y reemplaza a la anomalía", () => {
    const previos = [2021, 2022, 2023, 2024, 2025].map((a, i) => fila(`${a}-10`, 10 + i));
    const alto = hallazgosDiarios(pm25, [...previos, fila("2026-10", 20)], "2026-10").hallazgos;
    expect(alto.map((h) => [h.tipo, h.sentido])).toEqual([["record", "desmejora"]]);
    expect(hallazgosDiarios(pm25, [...previos.slice(2), fila("2026-10", 20)], "2026-10").hallazgos.map((h) => h.tipo)).toEqual(["anomalia"]);
    expect(alto[0].texto).toBe("El promedio del mes es 20 µg/m³. El promedio de los años anteriores es 12 µg/m³: la diferencia es de 8 µg/m³ más (67 %). Es el más alto de ese mes en 6 años con datos.");
    expect([textoCambioMes(0.36), textoCambioMes(-0.3), textoCambioMes(11.38)]).toEqual(["36 %", "30 %", "12,4 veces"]);
    expect(hallazgosDiarios(pm25, [...previos, fila("2026-10", 13)], "2026-10").hallazgos).toEqual([]);
  });

  it("la lluvia usa el total del mes y no se califica como mejora ni desmejora", () => {
    const filas = [2023, 2024, 2025].map((a) => ({ ...fila(`${a}-10`, 4), estacionId: "RHC:1" }));
    const { hallazgos, comparacion } = hallazgosDiarios(lluvia, [...filas, { ...fila("2026-10", 6), estacionId: "RHC:1" }], "2026-10");
    expect(comparacion).toMatchObject({ valor: 186, historico: 124 });
    expect(hallazgos).toMatchObject([{ tipo: "anomalia", sentido: null }]);
  });

  it("cuenta los días sobre el límite", () => {
    const [h] = hallazgosDiarios(pm25, [fila("2026-10", 20, { sobre: 2, maximo: 41 })], "2026-10").hallazgos;
    expect(h.texto).toBe("2 días superan el nivel máximo permisible de 37 µg/m³. El valor más alto es 41 µg/m³.");
  });

  it("pide verificar un valor muy alejado del límite", () => {
    const [h] = hallazgosDiarios(parametroDe("AIRE", "SO2")!, [fila("2026-10", 20, { sobre: 1, maximo: 1183 })], "2026-10").hallazgos;
    expect(h.texto).toContain("veces el límite: se debe verificar la medición antes de concluir.");
  });

  it("avisa la falta de datos solo de estaciones que venían midiendo", () => {
    expect(mesAnterior("2026-02", 3)).toBe("2025-11");
    expect(hallazgosDiarios(pm25, [fila("2026-08", 20)], "2026-10").hallazgos.map((h) => h.texto)).toEqual(["No tiene datos válidos en el mes."]);
    expect(hallazgosDiarios(pm25, [fila("2026-10", 20, { n: 12 })], "2026-10").hallazgos.map((h) => h.tipo)).toEqual(["datos"]);
    expect(hallazgosDiarios(pm25, [fila("2025-10", 20)], "2026-10").hallazgos).toEqual([]);
  });

  it("el ICA7 se compara con la mediana de las muestras anteriores del punto", () => {
    const ica7 = parametroDe("MDC", "ICA7")!;
    const previas = ["2023-01-01", "2024-01-01", "2024-08-01", "2025-01-01"].map((fecha) => ({ fecha, valor: 0.6 }));
    expect(hallazgosIca7(ica7, "MDC:1", [...previas, { fecha: "2026-10-05", valor: 0.45 }], "2026-10")).toMatchObject([{ tipo: "categoria", sentido: "desmejora", texto: expect.stringContaining("con valores entre 0,60 y 0,60") }]);
    expect(hallazgosIca7(ica7, "MDC:1", [...previas, { fecha: "2026-10-05", valor: 0.65 }], "2026-10")).toEqual([]);
    expect(hallazgosIca7(ica7, "MDC:1", [...previas.slice(1), { fecha: "2026-10-05", valor: 0.2 }], "2026-10")).toEqual([]);
  });

  it("reúne en una línea los parámetros sin datos de la misma estación", () => {
    const falta = (estacionId: string, parametro: string) => ({ tipo: "datos" as const, red: "AIRE" as const, estacionId, parametro, magnitud: 1, sentido: null, texto: "No tiene datos válidos en el mes." });
    const xs = agruparFaltas([falta("1", "PM25"), falta("1", "PM10"), falta("2", "PM10")], (p) => p);
    expect(xs.map((h) => h.texto)).toEqual(["Menos del 75 % de los días del mes con dato válido en PM25 y PM10.", "No tiene datos válidos en el mes."]);
  });

  it("no toma por defecto un mes en curso", () => {
    expect(ultimoMes("2026-12-21")).toBe("2026-11");
    expect(ultimoMes("2026-10-31")).toBe("2026-10");
  });

  it("ordena por tipo y luego por magnitud", () => {
    const h = (tipo: "excedencia" | "anomalia", magnitud: number) => ({ tipo, magnitud, red: "AIRE" as const, estacionId: "", parametro: "", sentido: null, texto: "" });
    expect(ordenar([h("anomalia", 0.9), h("excedencia", 1), h("excedencia", 3)]).map((x) => x.magnitud)).toEqual([3, 1, 0.9]);
  });
});
