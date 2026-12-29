import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { claveGuia, GUIAS_PANTALLA, selector } from "@/lib/red-monitoreo-guia-pasos";

const leer = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
const codigo = leer("src/components/red-monitoreo") + leer("src/app/red-monitoreo");
const guias = Object.entries(GUIAS_PANTALLA);

describe("guía paso a paso", () => {
  it("cada guía es de una pantalla que existe y sigue en otra que tiene guía", () => {
    for (const [ruta, g] of guias) {
      expect(existsSync(`src/app${ruta.split("?")[0]}/page.tsx`), ruta).toBe(true);
      if (g.sigue) expect(GUIAS_PANTALLA, ruta).toHaveProperty([g.sigue]);
    }
  });

  it("lo que señala está marcado en las pantallas", () => {
    for (const [ruta, g] of guias)
      for (const p of g.pasos) {
        for (const [, marca] of p.en.matchAll(/data-guia="([^"]+)"/g)) expect(codigo, `${ruta}: ${marca}`).toContain(`data-guia="${marca}"`);
        for (const [, rotulo] of p.en.matchAll(/aria-label="([^"]+)"/g)) expect(codigo, `${ruta}: ${rotulo}`).toMatch(new RegExp(`["'>]${rotulo}["'<]`));
      }
    expect(selector(">> form")).toBe('[data-guia="contenido"] form');
  });

  it("textos cortos, sin preguntas ni palabras que no van en el módulo", () => {
    const textos = guias.flatMap(([, g]) => [g.nombre, ...g.pasos.flatMap((p) => [p.titulo, p.texto, p.haga ?? ""])]);
    expect(textos.filter((t) => t.length > 290 || /[¿?]|Oracle|geovisor|histórico/i.test(t))).toEqual([]);
  });

  it("la inferencia tiene su propia guía", () => {
    expect(claveGuia("/red-monitoreo/mineria", "inferencia")).toBe("/red-monitoreo/mineria?vista=inferencia");
    expect(claveGuia("/red-monitoreo/panorama", "carga")).toBe("/red-monitoreo/panorama");
  });
});
