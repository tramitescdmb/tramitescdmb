import { describe, expect, it } from "vitest";
import { codigoPunto, conCoordenadas, CORRIENTES, cumple, cumplimiento, mayorDeterioro, medianasAnuales, PUNTOS_CON_COORDENADAS, textoObjetivo, tramoDe } from "./red-monitoreo-rios";

const punto = (codigo: string, valor: number) => ({ codigo, nombre: codigo, valor, muestras: 1 });
const estacion = (codigo: string, latitud: number | null = null, red = "MDC") => ({ red, codigo, latitud, longitud: latitud === null ? null : -73 });

describe("recorrido de los ríos", () => {
  it("todos los puntos del recorrido tienen coordenadas dentro de la jurisdicción en orden de unidad", () => {
    const puntos = CORRIENTES.flatMap((r) => [...r.puntos]) as string[];
    expect(puntos.filter((p) => !PUNTOS_CON_COORDENADAS.includes(p))).toEqual([]);
    for (const r of CORRIENTES) expect(new Set(r.puntos).size, r.nombre).toBe(r.puntos.length);
    for (const c of PUNTOS_CON_COORDENADAS) {
      const { latitud, longitud } = conCoordenadas(estacion(c));
      expect(latitud, c).toBeGreaterThan(6.8);
      expect(latitud, c).toBeLessThan(7.8);
      expect(longitud, c).toBeGreaterThan(-73.8);
      expect(longitud, c).toBeLessThan(-72.8);
    }
  });

  it("completa solo lo que falta y solo en la red de agua", () => {
    expect(conCoordenadas(estacion("RO-01")).latitud).toBeCloseTo(7.148, 2);
    expect(conCoordenadas(estacion("RO-01", 7)).latitud).toBe(7);
    expect(conCoordenadas(estacion("RO-01", null, "RHC")).latitud).toBeNull();
    expect(conCoordenadas(estacion("XX-99")).latitud).toBeNull();
  });

  it("encuentra el tramo que más desmejora según el sentido del parámetro", () => {
    const p = [punto("A", 80), punto("B", 75), punto("C", 40), punto("D", 60)];
    expect(mayorDeterioro(p, "mas")).toMatchObject({ de: { codigo: "B" }, a: { codigo: "C" }, cambio: -35 });
    expect(mayorDeterioro(p, "menos")).toMatchObject({ de: { codigo: "C" }, a: { codigo: "D" }, cambio: 20 });
    expect(mayorDeterioro(p, undefined)).toBeNull();
    expect(mayorDeterioro([punto("A", 1), punto("B", 2)], "mas")).toBeNull();
  });

  it("asigna a cada punto los objetivos de su tramo", () => {
    expect(tramoDe("RO-05")).toMatchObject({ clave: "A", norma: "Acuerdo CDMB 1368 de 2018", objetivos: { DBO5: { max: 3 }, OD: { min: 6 }, COLIFORMESFECALES: { max: 2000 } } });
    expect(tramoDe("RO-01")).toMatchObject({ clave: "E", objetivos: { DBO5: { max: 20 }, OD: { min: 5 }, NITRATOS: { max: 1.17 } } });
    expect(tramoDe("RF-1A")).toMatchObject({ clave: "6", objetivos: { SOLIDOSSUSPENDIDOS: { max: 100 } } });
    expect(tramoDe("RM-01")).toMatchObject({ clave: "4", objetivos: { DQO: { max: 40 } } });
    expect(Object.keys(tramoDe("SA-01")!.objetivos)).toEqual(["DBO5", "SOLIDOSSUSPENDIDOS", "OD"]);
    expect(tramoDe("SA-03")!.objetivos).toMatchObject({ PH: { min: 7, max: 9 }, COLIFORMESFECALES: { max: 2000 } });
    expect(tramoDe("LA-03")).toMatchObject({ clave: "9", objetivos: { SOLIDOSSUSPENDIDOS: { max: 100 }, OD: { min: 2 } } });
    expect(tramoDe("SL-04")!.objetivos.PH).toEqual({ min: 4.5, max: 9 });
    expect(tramoDe("QA-01")).toBeNull();
    expect(codigoPunto("RV - 05")).toBe("RV-05");
    expect(tramoDe(codigoPunto("RC2/RT-02A"))).not.toBeNull();
  });

  it("evalúa el objetivo con el límite incluido y omite lo que no se puede saber", () => {
    expect([cumple(3, { max: 3 }), cumple(3.1, { max: 3 }), cumple(6, { min: 6 }), cumple(6.9, { min: 7, max: 9 }), cumple(9, { min: 7, max: 9 })]).toEqual([true, false, true, false, true]);
    const muestras = [{ valor: 2, menorQue: true }, { valor: 5, menorQue: true }, { valor: 4, menorQue: false }];
    expect(cumplimiento(muestras, { max: 3 })).toEqual({ cumplen: 1, total: 2 });
    expect([textoObjetivo({ max: 1.17 }), textoObjetivo({ min: 7.5 }), textoObjetivo({ min: 7, max: 9 })]).toEqual(["máximo 1,17", "mínimo 7,5", "entre 7 y 9"]);
  });

  it("calcula la mediana de cada año", () => {
    expect([...medianasAnuales([{ fecha: "2024-02-01", valor: 1 }, { fecha: "2024-08-01", valor: 3 }, { fecha: "2025-01-01", valor: 9 }])]).toEqual([[2024, 2], [2025, 9]]);
  });
});
