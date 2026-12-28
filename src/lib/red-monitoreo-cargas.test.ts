import { describe, expect, it } from "vitest";
import { campanas, carga, cargaAdmisible, mayorExceso, muestrasCarga, recorridoCargas, repeticiones, type MuestraCarga } from "@/lib/red-monitoreo-cargas";

const m = (codigo: string, fecha: string, caudal: number, concentracion: number, menorQue = false): MuestraCarga => ({ codigo, fecha, caudal, concentracion, menorQue });

describe("carga contaminante", () => {
  it("convierte L/s y mg/L en kg por día", () => expect(carga(1000, 10)).toBeCloseTo(864));

  it("une el caudal y la concentración del mismo punto y día, y descarta la que no tiene los dos", () => {
    const d = (codigo: string, parametro: string, fecha: string, valor: number) => ({ codigo, parametro, fecha, valor, menorQue: parametro === "DBO5" });
    expect(muestrasCarga([d("A", "DBO5", "2025-10-01", 4), d("A", "CAUDAL", "2025-10-01", 50), d("A", "CAUDAL", "2025-10-02", 60), d("B", "DBO5", "2025-10-01", 9), d("C", "CAUDAL", "2025-10-01", 0), d("C", "DBO5", "2025-10-01", 3)], "DBO5")).toEqual([m("A", "2025-10-01", 50, 4, true)]);
  });

  it("usa la última muestra de cada punto y señala el mayor aumento", () => {
    const r = recorridoCargas(["A", "B", "C"], [m("B", "2025-10-02", 200, 10), m("A", "2025-10-01", 100, 10), m("A", "2024-01-01", 900, 90), m("C", "2025-10-03", 300, 20)]);
    expect(r.puntos.map((p) => Math.round(p.carga))).toEqual([86, 173, 518]);
    expect([r.mayor?.de.codigo, r.mayor?.a.codigo]).toEqual(["B", "C"]);
  });

  it("no compara muestras de fechas distantes ni dos resultados «menor que»", () => {
    const r = recorridoCargas(["A", "B", "C"], [m("A", "2025-10-01", 100, 10), m("B", "2025-10-20", 200, 2, true), m("C", "2025-10-20", 900, 2, true)]);
    expect(r.tramos.map((t) => [t.cambio, t.motivo])).toEqual([[null, "otra fecha"], [null, "sin medir"]]);
    expect(r.mayor).toBeNull();
  });

  it("cuenta en cuántas campañas se repite el tramo de mayor aumento", () => {
    const campana = (mes: string, b: number, c: number) => [m("A", `2025-${mes}-01`, 100, 10), m("B", `2025-${mes}-02`, 100, b), m("C", `2025-${mes}-03`, 100, c)];
    const todas = [...campana("01", 20, 90), ...campana("03", 20, 90), ...campana("05", 20, 90), ...campana("07", 80, 90)];
    expect(campanas(todas)).toHaveLength(4);
    expect(repeticiones(["A", "B", "C"], todas)).toEqual([
      { de: "B", a: "C", veces: 3, campanas: 4 },
      { de: "A", a: "B", veces: 1, campanas: 4 },
    ]);
    expect(repeticiones(["A", "B", "C"], todas.slice(0, 9))).toEqual([]);
  });

  it("compara la carga con la que admite el objetivo del tramo y omite el «menor que» que no permite saberlo", () => {
    const punto = (codigo: string, concentracion: number, menorQue = false) => ({ ...m(codigo, "2025-10-01", 1000, concentracion, menorQue), carga: carga(1000, concentracion) });
    const objetivo = cargaAdmisible([punto("RO-01", 1)], "DBO5")[0].objetivo;
    const r = cargaAdmisible([punto("RO-01", objetivo * 3), punto("RO-02", 0.1), punto("RO-04", 9999, true), punto("NO-EXISTE", 5)], "DBO5");
    expect(r.map((x) => x.codigo)).toEqual(["RO-01", "RO-02"]);
    expect(r[0].exceso).toBeCloseTo(carga(1000, objetivo * 2));
    expect(mayorExceso(r)?.codigo).toBe("RO-01");
    expect(cargaAdmisible([punto("RO-01", 5)], "FOSFOROTOTAL")).toEqual([]);
  });
});
