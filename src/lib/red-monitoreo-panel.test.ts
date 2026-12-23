import { describe, expect, it } from "vitest";
import { apilar, cambio, cruzar, filtrosDePieza, leerPanel, matriz, medir, mesesEnteros, PLANTILLAS, porPaginas, repartir, repartirCategorias, soloEstaciones, valorDe, type Conjunto, type Fila } from "@/lib/red-monitoreo-panel";

const RANGO = { desde: "2024-01-01", hasta: "2025-12-31" };
const mm = (m: number) => String(m).padStart(2, "0");
const dias = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();
const mes = (e: number, a: number, m: number, valor: number, n = dias(a, m)): Fila => ({ e, clave: `${a}-${mm(m)}`, suma: valor * n, n, max: valor + 5, min: valor - 5, sobre: valor > 30 ? n : 0, cuentas: valor > 30 ? [0, n] : [n, 0] });
const anio = (e: number, a: number, valor: number) => Array.from({ length: 12 }, (_, i) => mes(e, a, i + 1, valor));
const conjunto = (filas: Fila[], red = "AIRE"): Conjunto => ({
  estaciones: [
    { id: `${red}:1`, nombre: "Uno", municipio: "Girón", lat: null, lon: null },
    { id: `${red}:2`, nombre: "Dos", municipio: "Lebrija", lat: null, lon: null },
  ],
  filas,
  categorias: [{ nombre: "Buena", fondo: "#0f0" }, { nombre: "Mala", fondo: "#f00" }],
});
const op = (medida: "usual" | "sobre" | "cambio" | "movil" | "maximo", filtros = {}, p = {}, continua = true) => ({ p, continua, medida, filtros });
const datos = conjunto([...anio(0, 2024, 10), ...anio(0, 2025, 20), ...anio(1, 2025, 40)]);

describe("reparto y filtros", () => {
  it("cada estación pesa igual y el año incompleto no entra", () => {
    expect(repartir(datos, "anio", RANGO, op("usual")).map((p) => [p.clave, p.valor, p.estaciones])).toEqual([["2024", 10, 1], ["2025", 30, 2]]);
    expect(repartir(conjunto(anio(0, 2024, 10).slice(0, 6)), "anio", RANGO, op("usual"))).toEqual([]);
  });

  it("un filtro de mes exige solo los días de ese mes", () => {
    expect(repartir(datos, "anio", RANGO, op("usual", { temporada: "03" })).map((p) => p.clave)).toEqual(["2024", "2025"]);
  });

  it("filtra por estación y por municipio, y suma la lluvia", () => {
    expect(repartir(datos, "municipio", RANGO, op("usual", { estacion: "AIRE:2" })).map((p) => p.etiqueta)).toEqual(["Lebrija"]);
    const lluvia = repartir(conjunto(anio(0, 2025, 2)), "anio", RANGO, op("usual", {}, { acumulado: true }));
    expect(lluvia[0].valor).toBeCloseTo(730);
  });

  it("el mes con menos del 75 % de los días no entra, salvo en los muestreos", () => {
    const corto = conjunto([mes(0, 2025, 1, 10, 5)]);
    expect(valorDe(corto.filas, op("usual"))).toBeNull();
    expect(valorDe(corto.filas, op("usual", {}, {}, false))?.valor).toBe(10);
  });

  it("la pieza que origina el filtro no se filtra a sí misma", () => {
    expect(filtrosDePieza({ anio: "2025", municipio: "Girón" }, { anio: "a" }, "a")).toEqual({ municipio: "Girón" });
    expect(filtrosDePieza({ anio: "2025" }, { anio: "a" }, "b")).toEqual({ anio: "2025" });
  });
});

describe("medidas", () => {
  it("días sobre el límite, en porcentaje", () => {
    expect(repartir(datos, "estacion", RANGO, op("sobre")).map((p) => [p.etiqueta, p.valor])).toEqual([["Dos", 100], ["Uno", 0]]);
  });

  it("el cambio compara la misma estación, aunque otra entre a la red", () => {
    const de2025 = datos.filas.filter((f) => f.clave.startsWith("2025"));
    expect(cambio(datos, de2025, { p: {}, continua: true })).toEqual({ valor: 10, estaciones: 1 });
    expect(repartir(datos, "anio", RANGO, op("cambio")).map((p) => p.clave)).toEqual(["2025"]);
  });

  it("el promedio móvil usa los 12 meses que terminan en cada uno, también los anteriores al periodo", () => {
    const uno = conjunto([...anio(0, 2024, 10), ...anio(0, 2025, 22)]);
    const r = repartir(uno, "mes", { desde: "2025-01-01", hasta: "2025-12-31" }, op("movil"));
    expect(r).toHaveLength(12);
    expect(r[0].valor).toBeCloseTo(11);
    expect(r[11].valor).toBeCloseTo(22);
  });
});

describe("otras piezas", () => {
  it("las categorías suman 100", () => {
    expect(apilar(datos, "anio", RANGO, {}).map((b) => b.partes)).toEqual([[100, 0], [expect.closeTo(50), expect.closeTo(50)]]);
  });

  it("la matriz deja vacío lo que no tiene datos", () => {
    const m = matriz(datos, "estacion", RANGO, op("usual"));
    expect(m.filas.map((f) => [f.etiqueta, f.celdas])).toEqual([["Dos", [null, 40]], ["Uno", [10, 20]]]);
    expect(m.totales).toEqual([10, 30]);
  });

  it("cruza por estación y, si no comparten, por municipio", () => {
    const agua = conjunto(anio(0, 2025, 3), "MDC");
    expect(cruzar(datos, datos, RANGO, op("usual"), op("usual")).lugar).toBe("estación");
    const r = cruzar(datos, agua, RANGO, op("usual"), op("usual"));
    expect([r.lugar, r.pares.length, r.pares[0].x, r.pares[0].y]).toEqual(["municipio", 12, 20, 3]);
  });
});

describe("medidor y páginas", () => {
  it("compara con el límite anual solo un año completo, aunque haya un mes elegido", () => {
    const p = { max: 1000, limiteAnual: 25 };
    expect(medir(datos, p, true, RANGO, {})).toEqual({ valor: 30, tope: 25, anio: "2025", estaciones: 2 });
    expect(medir(datos, p, true, RANGO, { mes: "2024-03" })?.anio).toBe("2025");
    expect(medir(conjunto(anio(0, 2025, 10).slice(0, 5)), p, true, RANGO, {})).toBeNull();
  });

  it("los índices van de 0 a 1 y lo demás no se mide", () => {
    const indice = conjunto(anio(0, 2025, 0.5));
    expect(medir(indice, { max: 1 }, false, RANGO, {})).toMatchObject({ valor: 0.5, tope: 1, anio: null });
    expect(medir(indice, { max: 500 }, false, RANGO, {})).toBeNull();
    expect(medir(indice, { max: 500 }, false, RANGO, {}, 2)).toMatchObject({ valor: 0.5, tope: 2, anio: null });
  });

  it("una pieza sin página, o de una que ya no existe, queda en la primera", () => {
    const piezas = PLANTILLAS[0].piezas.slice(0, 3).map((z, i) => ({ ...z, id: String(i), pagina: [undefined, "b", "x"][i] }));
    expect(porPaginas({ piezas, paginas: [{ id: "a", nombre: "A" }, { id: "b", nombre: "B" }] }).map((x) => x.piezas.map((z) => z.id))).toEqual([["0", "2"], ["1"]]);
    expect(porPaginas({ piezas })[0].piezas).toHaveLength(3);
  });
});

describe("estaciones de una gráfica", () => {
  it("solo entran las elegidas; sin elegir, todas", () => {
    expect(soloEstaciones(datos, undefined)).toBe(datos);
    expect(repartir(soloEstaciones(datos, ["AIRE:2"]), "anio", RANGO, op("usual")).map((p) => p.valor)).toEqual([40]);
  });

  it("la torta suma las categorías de todo el periodo", () => {
    expect(repartirCategorias(datos, {}, RANGO).map((x) => [x.etiqueta, x.valor])).toEqual([["Buena", 731], ["Mala", 365]]);
  });

  it("el cruce es por municipio cuando la estación elegida no la comparte", () => {
    const otro = conjunto(anio(0, 2025, 5), "AIRE");
    const o = op("usual");
    expect(cruzar(datos, otro, RANGO, o, o).lugar).toBe("estación");
    expect(cruzar(soloEstaciones(datos, ["AIRE:2"]), otro, RANGO, o, o).lugar).toBe("municipio");
  });
});

describe("lo guardado", () => {
  it("las plantillas se leen de vuelta y lo dañado no", () => {
    for (const p of PLANTILLAS) {
      const t = { tipo: "tablero", periodo: { clave: p.periodo }, filtros: {}, piezas: p.piezas, vistas: [] };
      expect(leerPanel(JSON.stringify(t))).toEqual(t);
    }
    expect(leerPanel("{")).toBeNull();
    expect(leerPanel('{"tipo":"tablero"}')).toBeNull();
  });

  it("el periodo toma los meses enteros", () => {
    expect(mesesEnteros({ desde: "2025-01-15", hasta: "2025-02-03" })).toEqual({ desde: "2025-01-01", hasta: "2025-02-28" });
  });
});
