import { enTexto } from "@/lib/red-monitoreo-partes";
import { describe, expect, it } from "vitest";
import { filasCaudal, interpretarCaudal, interpretarPuntoCaudal, nivelCaudal, resumirAforos, textoRelacion, type PuntoCaudal } from "@/lib/red-monitoreo-caudal";
import type { Permiso } from "@/lib/red-monitoreo-cruce";

const a = (fecha: string, valor: number) => ({ fecha, valor });
const p = (codigo: string, caudal: number, habitual: number | null, lat = 7.1) => ({ id: codigo, codigo, corriente: `Río ${codigo}`, municipio: "Girón", lat, lon: -73.1, caudal, habitual, anteriores: habitual ? 3 : 1, fecha: "2025-10-01" }) as PuntoCaudal;
const c = (lat: number, clase = "concesion") => ({ clave: String(lat), clase, lat, lon: -73.1 }) as Permiso;
const permisos = { permisos: [c(7.2), c(7.2001), c(7.2, "vertimiento"), c(8)], total: 4 };

describe("caudal frente al habitual", () => {
  it("compara el último aforo con la mediana de los anteriores", () => {
    const aforos = [a("2025-10-01", 40), a("2020-01-01", 100), a("2021-01-01", 200), a("2022-01-01", 5000), a("2023-01-01", 0), a("2018-01-01", 150), a("2019-01-01", 250)];
    expect(resumirAforos(aforos)).toEqual({ caudal: 40, fecha: "2025-10-01", habitual: 200, anteriores: 5, mismaEpoca: false });
    const deOctubre = [30, 35, 40, 45, 50].map((v, i) => a(`${2015 + i}-11-01`, v));
    expect(resumirAforos([...aforos, ...deOctubre])).toEqual({ caudal: 40, fecha: "2025-10-01", habitual: 40, anteriores: 5, mismaEpoca: true });
    expect(resumirAforos(aforos.slice(0, 3))).toMatchObject({ habitual: null, anteriores: 2 });
    expect(resumirAforos(aforos, "2026-01-01")).toBeNull();
  });
  it("clasifica en los cortes y no redondea hacia el otro grupo", () => {
    expect([49.7, 50, 150, 150.2].map((x) => nivelCaudal(p("X", x, 100)))).toEqual(["bajo", "habitual", "habitual", "alto"]);
    expect([textoRelacion(49.7), textoRelacion(150.2)]).toEqual(["49 %", "151 %"]);
    expect(nivelCaudal(p("X", 10, null))).toBe("poco");
  });
  it("pone primero el caudal bajo con más concesiones cerca, y no cuenta otros trámites", () => {
    const filas = filasCaudal([p("A", 90, 100), p("B", 10, 100), p("C", 40, 100, 7.2), p("D", 5, null)], permisos, 2);
    expect(filas.map((f) => [f.punto.codigo, f.concesiones])).toEqual([["C", 2], ["B", 0], ["A", 0], ["D", 0]]);
    const t = interpretarCaudal("la jurisdicción", filas, 2);
    expect(t.resultado).toContain("C (Río C), con 40 L/s en el aforo del 1 de octubre de 2025");
    expect(t.significado).toBe("Por lo anterior, en esos puntos hay menos agua de la habitual. Hay concesiones de aguas a 2 km o menos en 1 de 2.");
  });
  it("sin permiso no nombra las concesiones", () => {
    const filas = filasCaudal([p("C", 40, 100, 7.2)], null, 2);
    expect(enTexto(interpretarCaudal("Girón", filas, 2)) + enTexto(interpretarPuntoCaudal(filas[0], 2))).not.toMatch(/concesiones/);
  });
});
