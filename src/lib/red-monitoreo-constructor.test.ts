import { describe, expect, it } from "vitest";
import { agrupacionValida, emparejar, enConjunto, evaluarCruce, graficasPara, relacion, resumir, type LadoCruce, type Par } from "@/lib/red-monitoreo-constructor";

const lado = (red: LadoCruce["red"], parametro: string, ids: [string, string | null][]): LadoCruce => ({ red, parametro, nombre: parametro, estaciones: ids.map(([id, municipio]) => ({ id, nombre: id, municipio })) });
const periodos = (x: Record<string, [string, string]>) => new Map(Object.entries(x).map(([k, [desde, hasta]]) => [k, { desde, hasta }]));

describe("evaluarCruce", () => {
  const pm = lado("AIRE", "PM25", [["AIRE:1", "Girón"]]);
  it("sí: misma estación y fechas, también si la automática está en Hidrometeorología", () => {
    const b = lado("RHC", "PRECIPITACION", [["RHC:A1", "Girón"], ["RHC:9", "Girón"]]);
    const r = evaluarCruce(pm, b, periodos({ "AIRE:1|PM25": ["2023-01-01", "2024-01-01"], "RHC:A1|PRECIPITACION": ["2020-01-01", "2023-06-01"], "RHC:9|PRECIPITACION": ["2020-01-01", "2024-06-01"] }));
    expect(r).toEqual({ nivel: "si", sitios: [{ nombre: "AIRE:1", a: ["AIRE:1"], b: ["RHC:A1"] }] });
  });
  it("con ajuste: solo comparten municipio", () => {
    const r = evaluarCruce(pm, lado("MDC", "DQO", [["MDC:5", "Girón"], ["MDC:6", "Tona"]]), periodos({ "AIRE:1|PM25": ["2023-01-01", "2024-01-01"], "MDC:5|DQO": ["2010-01-01", "2024-01-01"], "MDC:6|DQO": ["2010-01-01", "2024-01-01"] }));
    expect(r).toEqual({ nivel: "ajuste", sitios: [{ nombre: "Girón", a: ["AIRE:1"], b: ["MDC:5"] }] });
  });
  it("no: fechas distintas, lugares distintos o la misma variable", () => {
    const lluvia = lado("RHC", "PRECIPITACION", [["RHC:9", "Girón"]]);
    const p = { "AIRE:1|PM25": ["2022-09-01", "2026-01-01"], "AIRE:1|PRECIP": ["2022-09-01", "2026-01-01"] } as Record<string, [string, string]>;
    expect(evaluarCruce(pm, lluvia, periodos({ ...p, "RHC:9|PRECIPITACION": ["1980-01-01", "2011-01-31"] }))).toMatchObject({ nivel: "no", motivo: expect.stringContaining("1980 a 2011") });
    expect(evaluarCruce(pm, lado("MDC", "DQO", [["MDC:6", "Tona"]]), periodos({ ...p, "MDC:6|DQO": ["2010-01-01", "2024-01-01"] }))).toMatchObject({ nivel: "no", motivo: expect.stringContaining("lugares distintos") });
    expect(evaluarCruce(lado("AIRE", "PRECIP", [["AIRE:1", null]]), lluvia, periodos({ ...p, "RHC:9|PRECIPITACION": ["2023-01-01", "2024-01-31"] }))).toMatchObject({ nivel: "no", motivo: expect.stringContaining("misma variable") });
    expect(evaluarCruce(pm, lado("MDC", "DQO", []), periodos(p))).toMatchObject({ nivel: "no", motivo: expect.stringContaining("DQO no tiene datos") });
  });
});

describe("resumir y emparejar", () => {
  const fila = (clave: string, n: number) => ({ estacionId: "a", clave, promedio: 2, suma: 2 * n, maximo: 9, minimo: 1, n });
  it("exige el 75 % de los días solo a lo que se mide a diario", () => {
    expect(resumir([fila("2024-02", 21), fila("2024-04", 23)], {}, true, "usual").map((v) => v.clave)).toEqual(["2024-04"]);
    expect(resumir([fila("2024-02", 1)], {}, false, "maximo")).toEqual([{ estacionId: "a", clave: "2024-02", valor: 9 }]);
  });
  it("la lluvia se suma en el mes y se lleva a los días del año en el año", () => {
    expect(resumir([fila("2024-04", 30)], { acumulado: true }, true, "usual")[0].valor).toBe(60);
    expect(resumir([fila("2023", 300)], { acumulado: true }, true, "usual")[0].valor).toBe(730);
  });
  it("solo quedan los grupos con los dos datos, con el promedio de las estaciones de cada lado", () => {
    const v = (estacionId: string, clave: string, valor: number) => ({ estacionId, clave, valor });
    expect(emparejar([{ nombre: "Girón", a: ["a", "b"], b: ["c"] }], [v("a", "2024-01", 2), v("b", "2024-01", 4), v("a", "2024-02", 1)], [v("c", "2024-01", 7), v("c", "2024-03", 8)], "usual")).toEqual([{ sitio: "Girón", clave: "2024-01", x: 3, y: 7 }]);
    expect(enConjunto([v("a", "2", 2), v("b", "1", 4), v("b", "2", 6)], "maximo")).toEqual([{ clave: "1", valor: 4 }, { clave: "2", valor: 6 }]);
  });
});

describe("relacion", () => {
  // Generador fijo para que la prueba dé siempre lo mismo.
  let s = 7;
  const azar = () => ((s = (s * 16807) % 2147483647) / 2147483647) - 0.5;
  const meses = Array.from({ length: 96 }, (_, i) => `${2016 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`);
  const pares = (f: (i: number) => [number, number]): Par[] => meses.map((clave, i) => ({ sitio: "x", clave, x: f(i)[0], y: f(i)[1] }));

  it("compartir solo la temporada no es una relación", () => {
    const r = relacion(pares((i) => [Math.sin((i * Math.PI) / 6) * 10 + azar(), Math.sin((i * Math.PI) / 6) * 10 + azar()]), "mes", true)!;
    expect(r.sinTemporada).toBe(true);
    expect(r.clara).toBe(false);
  });
  it("reconoce una relación inversa", () => {
    const base = meses.map(azar);
    const r = relacion(pares((i) => [base[i], -base[i] + azar() * 0.2]), "mes", true)!;
    expect(r.clara).toBe(true);
    expect(r.rho).toBeLessThan(-0.8);
  });
  it("sin suficientes pares no da resultado", () => expect(relacion(pares((i) => [i, i]).slice(0, 7), "mes", false)).toBeNull());
});

describe("opciones", () => {
  const rango = { desde: "2023-01-01", hasta: "2024-12-31" };
  const motivos = (extra: object) => Object.fromEntries(graficasPara({ cruce: false, continua: true, categorias: false, estaciones: 1, agrupar: "mes", rango, ...extra }).map((g) => [g.tipo, g.motivo === null]));
  it("solo ofrece las gráficas que sirven", () => {
    expect(motivos({})).toEqual({ lineas: true, columnas: true, estaciones: false, calor: true, torta: false, dispersion: false, tabla: true });
    expect(motivos({ cruce: true, categorias: true, estaciones: 5 })).toEqual({ lineas: true, columnas: false, estaciones: false, calor: false, torta: false, dispersion: true, tabla: true });
    expect(motivos({ agrupar: "dia" }).columnas).toBe(false);
  });
  it("no agrupa por día un periodo largo", () => {
    expect(agrupacionValida("dia", rango, true)).toBe("dia");
    expect(agrupacionValida("dia", { ...rango, desde: "2010-01-01" }, true)).toBe("anio");
    expect(agrupacionValida("constructor", rango, true)).toBe("mes");
  });
});
