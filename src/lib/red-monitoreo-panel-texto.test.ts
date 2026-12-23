import { describe, expect, it } from "vitest";
import { imagenesSinUso, rutaImagen } from "@/lib/red-monitoreo-panel-imagenes";
import type { Conjunto, Fila } from "@/lib/red-monitoreo-panel";
import { aplica, calcularMarcas, leerTexto, textoPlano, usaDatos } from "@/lib/red-monitoreo-panel-texto";

const RANGO = { desde: "2025-01-01", hasta: "2025-12-31" };
const p = { nombre: "Material particulado PM2.5", unidad: "µg/m³", max: 1000, limite: { valor: 37, texto: "Resolución 2254 de 2017, 24 horas" }, limiteAnual: 25, continua: true };
const anio = (e: number, a: number, valor: number): Fila[] =>
  Array.from({ length: 12 }, (_, i) => {
    const n = new Date(Date.UTC(a, i + 1, 0)).getUTCDate();
    return { e, clave: `${a}-${String(i + 1).padStart(2, "0")}`, suma: (valor + i) * n, n, max: valor + i + 5, min: valor, sobre: 0 };
  });
const c: Conjunto = {
  estaciones: [{ id: "AIRE:1", nombre: "Uno", municipio: "Girón", lat: null, lon: null }, { id: "AIRE:2", nombre: "Dos", municipio: "Lebrija", lat: null, lon: null }],
  filas: [...anio(0, 2024, 10), ...anio(0, 2025, 12), ...anio(1, 2025, 30)],
  categorias: null,
};

describe("bloques de texto", () => {
  it("escribe los datos del periodo", () => {
    const m = calcularMarcas(c, p, RANGO, {});
    expect(m["valor más alto"]).toBe("46 µg/m³");
    expect(m["fecha del más alto"]).toBe("diciembre de 2025");
    expect(m["estación del más alto"]).toBe("Dos");
    expect(m.cambio).toBe("+2 µg/m³");
    expect(m.norma).toContain("por encima del límite anual de 25 µg/m³");
    expect(m.norma).toContain("Ningún día superó");
    expect(m.extremos).toContain("más alto fue diciembre de 2025");
  });

  it("sigue los filtros y avisa cuando no hay datos", () => {
    const m = calcularMarcas(c, p, RANGO, { estacion: "AIRE:1" });
    expect(m.resumen).toMatch(/^El promedio de PM2\.5 en la estación Uno fue/);
    expect(m.norma).toContain("por debajo del límite anual");
    const nada = calcularMarcas(c, p, { desde: "2010-01-01", hasta: "2010-12-31" }, {});
    expect(nada.promedio).toBe("sin datos");
    expect(nada.resumen).toMatch(/^No hay datos suficientes/);
  });

  it("dice qué estaciones se eligieron", () => {
    expect(calcularMarcas({ ...c, filas: c.filas.filter((f) => f.e === 0) }, p, RANGO, {}, true).lugar).toBe("la estación Uno");
    expect(calcularMarcas(c, p, RANGO, {}, true).lugar).toBe("las estaciones Uno y Dos");
  });

  it("los índices no repiten su nombre como unidad", () => {
    const m = calcularMarcas(c, { nombre: "ICA7, índice de calidad del agua", unidad: "ICA7", max: 1, continua: false }, RANGO, {});
    expect(m.promedio).toMatch(/^[\d,]+$/);
    expect(m.resumen).toContain("promedio del ICA7 en todas las estaciones");
  });

  it("lee títulos, viñetas y marcas; lo demás queda igual", () => {
    const rs = leerTexto("# Aire\n- Fue [Promedio] en [otra cosa]\n\nFin");
    expect(rs.map((r) => r.tipo)).toEqual(["titulo", "vineta", "parrafo", "parrafo"]);
    expect(rs[1].trozos).toContainEqual({ dato: "promedio" });
    expect(textoPlano(rs, { promedio: "17 µg/m³" })).toEqual(["Aire", "• Fue 17 µg/m³ en [otra cosa]", "", "Fin"]);
    expect(usaDatos({ texto: "[otra cosa]" })).toBe(false);
    expect(usaDatos({ texto: "[Resumen]" })).toBe(true);
    expect(usaDatos({ texto: "[Resumen]", renglones: [] })).toBe(false);
    expect(aplica("norma", { ...p, limite: undefined, limiteAnual: undefined })).toBe(false);
  });

  it("al eliminar un tablero solo sobran las imágenes que nadie más usa", () => {
    const [a, b] = ["11111111-1111-4111-8111-111111111111.png", "22222222-2222-4222-8222-222222222222.jpg"];
    const con = (...ns: string[]) => JSON.stringify(ns.map((imagen) => ({ tipo: "imagen", trozos: [], imagen })));
    expect(imagenesSinUso(con(a, b), [con(b)])).toEqual([a]);
    expect(rutaImagen("u1", a)).toBe(`RedMonitoreo/informes/u1/${a}`);
    expect(rutaImagen("u1", "../../x.png")).toBeNull();
    expect(rutaImagen("../u2", a)).toBeNull();
  });

  it("numera cada lista desde 1", () => {
    const de = (tipo: "numero" | "parrafo") => ({ tipo, trozos: [{ texto: "x" }] });
    expect(textoPlano([de("numero"), de("numero"), de("parrafo"), de("numero")], null)).toEqual(["1. x", "2. x", "x", "1. x"]);
  });
});
