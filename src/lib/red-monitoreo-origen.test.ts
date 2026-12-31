import { readdirSync, readFileSync } from "node:fs";
import katex from "katex";
import { describe, expect, it } from "vitest";
import { PARAMETROS } from "@/lib/red-monitoreo";
import { EXTERNAS_VISTA, ORIGEN, ORIGEN_DETALLE, partesDetalle, reunir, TABLAS_METODO, tablasDe, type Origen, type Parte } from "@/lib/red-monitoreo-origen";
import { VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";

const deParametros = Object.entries(ORIGEN).flatMap(([nombre, f]) => PARAMETROS.map((p): Parte => [`${nombre} ${p.codigo}`, (f as (...a: unknown[]) => Origen)(nombre === "estaciones" || nombre === "ubicacion" ? p.red : p, true)]));
const todas: Parte[] = [...deParametros, ...Object.entries(ORIGEN_DETALLE).map(([n, f]): Parte => [n, f()])];
const { tablas, formulas, externas } = reunir(todas);

describe("tablas, campos y fórmulas de cada pantalla", () => {
  it("solo cita tablas, campos y siglas que lee el extractor", () => {
    const extractor = readFileSync("scripts/red-monitoreo/extraer-red-monitoreo.sh", "utf8");
    const citadas = [...tablas.map((t) => t.x), ...Object.values(TABLAS_METODO).flat()];
    for (const t of citadas) {
      for (const x of `${t.tabla} ${t.campo}`.match(/[a-z0-9]+_[a-z0-9_]+/g)!) expect(extractor, x).toContain(x.replace(/^hora\d\d_dep$/, "_dep"));
      // El extractor busca las siglas con tilde con un comodín («S_lidos Suspendidos»).
      for (const [, sigla] of t.campo.matchAll(/«(.+?)»/g)) expect(extractor, sigla).toContain(sigla.replace(/[áéíóú]/g, "_").replace(/Kjeldahl$/, "K%"));
    }
  });

  it("todo parámetro con medición propia tiene su tabla", () => {
    for (const p of PARAMETROS) expect(tablasDe(p).length, `${p.red} ${p.codigo}`).toBeGreaterThan(p.red === "AIRE" ? 1 : 2 - Number(p.red === "RHC"));
  });

  it("las fórmulas compilan y se explican", () => {
    for (const { x } of formulas) expect(() => katex.renderToString(x.latex, { throwOnError: true, strict: false }), x.latex).not.toThrow();
    for (const { x } of formulas) expect(x.explica, x.latex).not.toBe("");
  });

  it("cada vista de Panorama dice de qué entidades vienen sus datos externos, con enlace", () => {
    for (const v of Object.keys(VISTAS_RELIEVE) as (keyof typeof VISTAS_RELIEVE)[]) expect(EXTERNAS_VISTA[v].length, v).toBeGreaterThan(0);
    for (const e of [...externas, ...Object.values(EXTERNAS_VISTA).flat()]) expect(e.enlace, e.entidad).toMatch(/^https:\/\//);
  });

  it("cada análisis de un municipio tiene su origen", () => {
    const nombres = [...readFileSync("src/lib/red-monitoreo-detalle.ts", "utf8").matchAll(/^\s+nombre: "(.+?)",$/gm)].map((m) => m[1]);
    expect(nombres.length).toBeGreaterThan(8);
    expect(partesDetalle(nombres.map((nombre) => ({ nombre }))).length).toBe(new Set(nombres).size);
  });

  it("no usa palabras que la pantalla no debe decir", () => {
    const texto = JSON.stringify([todas, EXTERNAS_VISTA]);
    expect(texto).not.toMatch(/oracle|sinca|geovisor|histórico|celda|supabase/i);
    expect(texto).not.toMatch(/undefined|NaN/);
  });

  it("toda pantalla de datos lleva un solo desplegable al final", () => {
    const paginas = readdirSync("src/app/red-monitoreo", { recursive: true }).map(String).filter((f) => f.endsWith("page.tsx") && !/^(cargas|panorama|avanzado)\/page/.test(f)); // esas tres solo redirigen
    const sin = paginas.filter((f) => !/<OrigenDatos|<FichaPlegada|<CuerpoOrigen/.test(readFileSync(`src/app/red-monitoreo/${f}`, "utf8")));
    // Ayuda, norma, métodos y lo que arma cada persona no muestran resultados propios.
    expect(sin.filter((f) => !/ayuda|normativ|metodos|mis-informes|administracion/.test(f))).toEqual([]);
  });
});
