import { describe, expect, it } from "vitest";
import { ACTUAL, type PuntoAvance } from "@/lib/red-monitoreo-avance";
import { avancePorParametro, caudalYCalidad, cuatroCargas, frenteAJurisdiccion, incendiosPorVereda, lluviaDelAnio, motivosPorPunto, pesoTerritorial, porParametro, porTipo, type MuestraPunto } from "@/lib/red-monitoreo-detalle";
import type { FilaMunicipio } from "@/lib/red-monitoreo-panorama";

const m = (codigo: string, parametro: string, fecha: string, valor: number, menorQue = false): MuestraPunto => ({ codigo, parametro, fecha, valor, menorQue });
const [A, B] = ["2025-01-14", "2025-10-20"];
/** RT-02 y RT-01A tienen objetivo: coliformes 20 y 50 NMP/100 mL, DBO5 3 mg/L. */
const muestras = [
  m("RT-02", "COLIFORMESFECALES", A, 200), m("RT-02", "COLIFORMESFECALES", B, 400), m("RT-02", "DBO5", A, 2), m("RT-02", "DBO5", B, 2),
  m("RT-02", "CAUDAL", A, 100), m("RT-02", "CAUDAL", B, 300), m("RT-02", "ICOMO", A, 0.5), m("RT-02", "ICOSUS", A, 0.1),
  m("RT-01A", "COLIFORMESFECALES", A, 10), m("RT-01A", "COLIFORMESFECALES", B, 900), m("RT-01A", "DBO5", A, 2), m("RT-01A", "DBO5", B, 6),
  m("RT-01A", "CAUDAL", A, 200), m("RT-01A", "CAUDAL", B, 100),
];
const textos = (filas: unknown[][]) => filas.map((f) => f.map((c) => (typeof c === "string" ? c : (c as { texto: string }).texto)));

describe("análisis municipal detallado", () => {
  it("reparte los incumplimientos por parámetro y señala el que los concentra", () => {
    const b = porParametro(muestras, "Tona", "2025")!;
    expect(textos(b.filas)[0].slice(0, 3)).toEqual(["Coliformes fecales", "25 %", "2 de 2"]);
    expect(b.lectura.resultado).toContain("El mayor número de incumplimientos corresponde a coliformes fecales, con 3 (75 %), seguido de demanda bioquímica de oxígeno (DBO5), con 1.");
    expect(b.lectura.significado).toMatch(/^Por lo anterior, /);
    expect(b.lectura.seguimiento).toMatch(/^En consecuencia, se recomienda verificar primero los vertimientos domésticos/);
  });
  it("con empate no destaca un solo parámetro, fecha la muestra y marca en alerta lo que no cumple", () => {
    const b = porParametro([m("RT-02", "COLIFORMESFECALES", A, 200), m("RT-02", "DBO5", A, 9)], "Tona", "2025")!;
    expect(b.lectura.resultado).toBe("De 2 análisis evaluados en Tona, 2 no cumplen su objetivo de calidad. El mayor número de incumplimientos corresponde a coliformes fecales y demanda bioquímica de oxígeno (DBO5), con 1 cada uno.");
    expect(b.filas[0][1]).toMatchObject({ alerta: true });
    expect((b.filas[0][3] as { nota: string }).nota).toContain("No cumple. Muestra del 14 de enero de 2025");
  });
  it("separa lo que incumple siempre de lo que incumple a veces", () => {
    const b = motivosPorPunto(muestras, "Tona", "2025")!;
    expect(textos(b.filas)).toEqual([["RT-02", "2", "Coliformes fecales", "Ninguno"], ["RT-01A", "2", "Ninguno", expect.stringContaining("Coliformes fecales")]]);
    expect(b.lectura.resultado).toBe("1 de 2 puntos incumplen el mismo parámetro en todas sus muestras: Río Tona (RT-02).");
  });
  it("dice el tipo de contaminación más alto y los puntos sin dato", () => {
    const b = porTipo(muestras, "Tona", "2025")!;
    expect(textos(b.filas)).toEqual([["RT-02", "0,50", "0,10", "Sin dato"]]);
    expect(b.lectura.resultado).toContain("materia orgánica, en RT-02 (Río Tona): contaminación media.");
    expect(b.lectura.seguimiento).toContain("aguas arriba de RT-02.");
  });
  it("compara caudal y coliformes en las dos últimas muestras", () => {
    const b = caudalYCalidad(muestras, "Tona")!;
    expect(b.lectura.resultado).toContain("el caudal aumentó en 1 de 2 puntos y disminuyó en 1. El mayor aumento fue en RT-02 (Río Tona), de 100 a 300 L/s.");
    expect(b.lectura.resultado).toContain("los coliformes fecales se incrementaron en el único punto.");
  });
  it("calcula las cargas y solo compara donde hay objetivo", () => {
    const b = cuatroCargas([...muestras, m("RT-02", "SOLIDOSSUSPENDIDOS", B, 1)], "Tona")!;
    expect(b.columnas.join(" ")).not.toContain("DBO5");
    expect(b.nombre).toBe("Carga de sólidos, nitrógeno y fósforo");
  });
  it("suma mes a mes la diferencia con la lluvia normal", () => {
    const meses = Array.from({ length: 6 }, (_, k) => ({ mes: `2026-0${k + 1}`, mm: 50, normal: 100 }));
    const b = lluviaDelAnio(meses, "Tona")!;
    expect(textos(b.filas).at(-1)!.at(-1)).toBe("−300 mm");
    expect(b.lectura.resultado).toContain("Precipitación acumulada en 6 meses: 300 mm, el 50 % de la normal (600 mm).");
    expect(b.lectura.significado).toContain("déficit");
    expect(lluviaDelAnio(meses.slice(0, 3), "Tona")).toBeNull();
  });
  it("agrupa los incendios por vereda y no inventa los que no hay", () => {
    const f = (fecha: string, vereda: string | null) => ({ lat: 7.2, lon: -72.9, fecha, hora: "13:00", municipio: "Tona", vereda });
    const b = incendiosPorVereda([f("2024-02-01", "Uno"), f("2025-02-01", "Uno"), f("2025-08-01", null)], "Tona", { desde: "2024-01-01", hasta: "2025-12-31" })!;
    expect(textos(b.filas)).toEqual([["Uno", "1", "1", "2"], ["Fuera de las veredas registradas", "0", "1", "1"]]);
    expect(b.lectura.resultado).toContain("Por fuera de las veredas registradas, por ejemplo en la zona urbana: 1.");
    expect(b.lectura.resultado).toContain("El mes con más detecciones es febrero, con 2.");
    expect(incendiosPorVereda([], "Tona", { desde: "2024-01-01", hasta: "2025-12-31" })).toBeNull();
  });
  it("compara con la jurisdicción y ordena entre los municipios con dato", () => {
    const fila = (municipio: string, x: Partial<FilaMunicipio>) => ({ municipio, hectareas: 100, paramo: 0, protegida: 0, baja: 1, alta: 2, aire: null, agua: null, carga: null, lluvia: null, incendios: null, ...x }) as FilaMunicipio;
    const ms = [fila("Tona", { paramo: 50, incendios: 1 }), fila("Girón", { incendios: 9 }), fila("Vetas", { paramo: 80, incendios: 0 })];
    const b = frenteAJurisdiccion(ms, fila("", { hectareas: 300, paramo: 130, incendios: 10 }), "Tona")!;
    expect(textos(b.filas).map((f) => f.at(-1))).toEqual(["2.º de 3", "2.º de 3"]);
    expect(b.lectura.resultado).toBe("Frente a la jurisdicción, Tona presenta una condición más favorable en los puntos de calor por superficie y ninguna menos favorable.");
    const suelo = pesoTerritorial(ms, "Tona")!;
    expect(suelo.lectura.resultado).toBe("Tona tiene 100 hectáreas; 50 son páramo y no tiene áreas protegidas.");
    expect(textos(suelo.filas)).toEqual([["Páramo", "50", "50 %", "2.º"], ["Áreas protegidas", "0", "0 %", "No tiene"]]);
    const ambas = pesoTerritorial([fila("Vetas", { paramo: 60, protegida: 50, conservacion: 70 })], "Vetas")!;
    expect(textos(ambas.filas)[2]).toEqual(["Las dos, sin contar doble", "70", "70 %", "1.º"]);
    expect(pesoTerritorial(ms, "Vetas")!.lectura.resultado).toContain("Es la mayor extensión de páramo entre los municipios de la jurisdicción.");
  });
  it("muestra el avance de cada parámetro con los mismos puntos", () => {
    const p = { id: "x", codigo: "RT-02", nombre: "", municipio: "Tona", lat: 0, lon: 0, corriente: "Río Tona", periodos: { "2021": { DBO5: [1, 4], OD: [4, 4] }, [ACTUAL]: { DBO5: [3, 4], OD: [4, 4] } } } as PuntoAvance;
    const b = avancePorParametro([p], ["2021"], "2025", "Tona")!;
    expect(textos(b.filas)[0]).toEqual([expect.stringContaining("DBO5"), "25 %", "75 %", "+50"]);
    expect(b.lectura.resultado).toContain("y ningún parámetro lo redujo.");
    expect(b.lectura.significado).toContain("menos de 5 resultados");
  });
});
