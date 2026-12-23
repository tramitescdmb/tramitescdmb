import { describe, expect, it } from "vitest";
import { aplicar, efectosEn, escribirReducciones, ica7Con, ica7DeMuestra, leerReducciones, mismaCampania, reduccionesParaObjetivos, reduccionPara, subindicesCon, trasladar, type Enlaces, type Muestra, type PuntoSimulado, type Valores } from "@/lib/red-monitoreo-simulador";
import { enlazar } from "@/lib/red-monitoreo-simulador-datos";

const base: Valores = { SATURACION: 60, SOLIDOSSUSPENDIDOS: 100, DQO: 60, DBO5: 30, CONDUCTIVIDAD: 400, NITROGENOTOTAL: 12, FOSFOROTOTAL: 1, PH: 7.5, COLIFORMESFECALES: 2000 };
const punto = (codigo: string, valores: Valores, fecha = "2026-02-10"): PuntoSimulado => ({ codigo, nombre: codigo, muestras: [{ fecha, valores }] });
const si = { rho: 0.8, n: 20, p: 0.001, comprobada: true };
const no = { rho: 0.1, n: 20, p: 0.6, comprobada: false };

describe("simulador del ICA7", () => {
  it("sin reducción devuelve la misma muestra y el mismo ICA7", () => {
    expect(aplicar(base, {})).toEqual(base);
    expect(ica7Con(punto("A", base), {})!.mediana).toBe(ica7DeMuestra(base));
  });

  it("reduce DQO y DBO5 juntas y, en el oxígeno, solo el déficit", () => {
    const v = aplicar(base, { materia: 0.5, deficit: 0.5 });
    expect([v.DQO, v.DBO5, v.SATURACION, v.PH]).toEqual([30, 15, 80, 7.5]);
    expect(aplicar({ ...base, SATURACION: 110 }, { deficit: 0.5 }).SATURACION).toBe(110);
  });

  it("la DQO cambia por escalones: sin cruzar uno, el ICA7 no cambia", () => {
    const p = punto("A", base);
    expect(ica7Con(p, { materia: 0.3 })!.mediana).toBe(ica7Con(p, {})!.mediana);
    expect(ica7Con(p, { materia: 0.35 })!.mediana).toBeCloseTo(ica7Con(p, {})!.mediana + 0.14 * (0.51 - 0.26), 10);
  });

  it("reducir solo el nitrógeno puede bajar el ICA7", () => {
    const p = punto("A", { ...base, NITROGENOTOTAL: 16 });
    expect(ica7Con(p, { nitrogeno: 0.5 })!.mediana).toBeLessThan(ica7Con(p, {})!.mediana);
    expect(ica7Con(p, { nitrogeno: 0.5, fosforo: 0.5 })!.mediana).toBeCloseTo(ica7Con(p, {})!.mediana, 10);
  });

  it("aguas abajo se resta la misma cantidad, y no más de lo que allí se mide", () => {
    const puntos = [punto("A", { ...base, DQO: 100 }), punto("B", { ...base, DQO: 50 }), punto("C", { ...base, DQO: 200 })];
    const enlaces: Enlaces = [{ materia: si }, { materia: si }];
    const r = trasladar(puntos, enlaces, 0, { materia: 0.4 }).map((x) => x.materia);
    // A baja de 100 a 60. B, de 50 a 30: no puede perder 40. C pierde los mismos 20 de B: de 200 a 180.
    expect(r[0]).toBeCloseTo(0.4);
    expect(r[1]).toBeCloseTo(0.4);
    expect(r[2]).toBeCloseTo(0.1);
  });

  it("no cambia aguas arriba ni después de un tramo sin relación comprobada", () => {
    const puntos = ["A", "B", "C", "D"].map((c) => punto(c, base));
    const r = trasladar(puntos, [{ coliformes: si }, { coliformes: si }, { coliformes: no }], 1, { coliformes: 0.9 });
    expect(r.map((x) => x.coliformes)).toEqual([undefined, 0.9, 0.9, undefined]);
    expect(trasladar(puntos, [{}, {}, {}], 0, { solidos: 0.5 }).map((x) => x.solidos)).toEqual([0.5, undefined, undefined, undefined]);
  });

  it("la reducción mínima es la primera que pasa de categoría, o ninguna", () => {
    const p = punto("A", { ...base, COLIFORMESFECALES: 60000 });
    const r = reduccionPara(p, ["materia", "coliformes", "solidos", "conductividad", "deficit"], 0.5)!;
    expect(ica7Con(p, { materia: r, coliformes: r, solidos: r, conductividad: r, deficit: r })!.mediana).toBeGreaterThan(0.504);
    expect(reduccionPara(p, ["coliformes"], 0.9)).toBeNull();
  });

  it("cada control dice cuánto aporta al ICA7 o por qué no lo cambia", () => {
    const p = punto("A", { ...base, COLIFORMESFECALES: 60000 });
    const poco = efectosEn(p, { materia: 0.3, coliformes: 0.95, solidos: 0.5 });
    expect(poco.materia).toMatchObject({ antes: 60, despues: 42, cambio: 0 });
    expect(poco.materia!.razon).toContain("entre 40 y 80 mg/L");
    expect(poco.coliformes!.razon).toContain("por encima de 1.600");
    expect(poco.solidos!.cambio).toBeCloseTo(0.14 * 0.15, 10);
    expect([poco.solidos!.razon, poco.deficit!.razon]).toEqual([null, null]);
    expect(efectosEn(p, { coliformes: 0.99 }).coliformes!.cambio).toBeGreaterThan(0.05);
    const juntos = efectosEn(p, { nitrogeno: 0.5, fosforo: 0.5 });
    expect(juntos.nitrogeno!.razon).toContain("entre 10 y 15");
    // Una sola muestra: la suma de los aportes es el cambio del ICA7.
    const r = { materia: 0.7, solidos: 0.4, deficit: 0.5, conductividad: 0.3 };
    const suma = Object.entries(efectosEn(p, r)).reduce((s, [k, e]) => s + (k === "fosforo" ? 0 : e.cambio), 0);
    expect(suma).toBeCloseTo(ica7Con(p, r)!.mediana - ica7Con(p, {})!.mediana, 3);
  });

  it("los objetivos del tramo fijan la primera reducción que los cumple", () => {
    const p = punto("A", { ...base, COLIFORMESFECALES: 60000 });
    const r = reduccionesParaObjetivos(p, [{ parametro: "DBO5", max: 20 }, { parametro: "COLIFORMESFECALES", max: 1000 }, { parametro: "SOLIDOSSUSPENDIDOS", max: 150 }]);
    expect(r).toMatchObject({ materia: 0.35, coliformes: 0.99, solidos: 0, fosforo: 0 });
  });

  it("el escenario viaja en la dirección y se descarta si no es válido", () => {
    const r = { materia: 0.55, coliformes: 0.9999, solidos: 0, conductividad: 0, nitrogeno: 0, fosforo: 0, deficit: 0.3 };
    expect(escribirReducciones(r)).toBe("55-99.99-0-0-0-0-30");
    expect(leerReducciones(escribirReducciones(r))).toEqual(r);
    for (const mala of [undefined, "", "50-50", "50-50-50-0-0-0-x", "100-0-0-0-0-0-0"]) expect(leerReducciones(mala)).toBeNull();
  });

  it("una muestra incompleta no tiene ICA7 ni subíndices", () => {
    const p = punto("A", { DQO: 10 });
    expect(ica7Con(p, {})).toBeNull();
    expect(subindicesCon(p, {})).toBeNull();
  });

  it("relaciona dos puntos por campaña y exige ocho en común", () => {
    const serie = (dia: number, f: (i: number) => number, n = 12): Muestra[] => Array.from({ length: n }, (_, i) => ({ fecha: `${2010 + i}-03-${String(dia).padStart(2, "0")}`, valores: { DQO: f(i) } }));
    expect(mismaCampania(serie(1, (i) => i), serie(20, (i) => i))).toHaveLength(0);
    expect(enlazar(serie(1, (i) => i), serie(6, (i) => i * i), "materia")).toMatchObject({ n: 12, comprobada: true });
    expect(enlazar(serie(1, (i) => i), serie(6, (i) => -i), "materia")).toMatchObject({ comprobada: false });
    expect(enlazar(serie(1, (i) => i, 7), serie(6, (i) => i, 7), "materia")).toBeUndefined();
  });
});
