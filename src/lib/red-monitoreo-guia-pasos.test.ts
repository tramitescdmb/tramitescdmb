import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { claveGuia, exigeRuta, GUIAS_PANTALLA, recorridoMenu, selector } from "@/lib/red-monitoreo-guia-pasos";

const leer = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
const codigo = leer("src/components/red-monitoreo") + leer("src/app/red-monitoreo");
const guias = Object.entries(GUIAS_PANTALLA);
const menu = recorridoMenu(() => true);
const PANTALLAS = readdirSync("src/app/red-monitoreo", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx") && !/^(cargas|avanzado)\/page/.test(f)).map((f) => `/red-monitoreo/${f}`.replace(/\/page\.tsx$/, ""));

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
    const textos = [...guias.map(([, g]) => g), menu].flatMap((g) => [g.nombre, ...g.pasos.flatMap((p) => [p.titulo, p.texto, p.haga ?? "", ...(p.encuentra ?? []).flat()])]);
    expect(textos.filter((t) => t.length > 290 || /[¿?]|Oracle|geovisor|histórico/i.test(t))).toEqual([]);
  });

  it("toda pantalla tiene guía y empieza por lo que se encuentra en ella", () => {
    expect(PANTALLAS.filter((r) => !(r in GUIAS_PANTALLA))).toEqual([]);
    expect(guias.filter(([, g]) => g.pasos[0]?.titulo !== "Qué encuentra aquí" || !g.pasos[0].encuentra?.length).map(([r]) => r)).toEqual([]);
  });

  it("el recorrido señala cada opción del menú y del encabezado, y solo dice lo que la persona puede abrir", () => {
    expect(menu.pasos.map((p) => p.titulo)).toEqual(["Panorama", "Consulta de datos", "Cumplimiento normativo", "Análisis", "Informes", "Mis informes", "Estado de la red", "Sincronización", "Volver al SIC", "Ayuda"]);
    const fuente = readFileSync("src/components/red-monitoreo/MenuRed.tsx", "utf8") + readFileSync("src/app/red-monitoreo/layout.tsx", "utf8");
    expect(fuente).toContain("data-seccion={nombre}");
    for (const p of menu.pasos) expect(fuente, p.titulo).toMatch(new RegExp(`(nombre: |data-seccion=)"${p.titulo}"`));
    const sin = recorridoMenu(() => false);
    expect(JSON.stringify(sin)).not.toMatch(/Minería|Episodios|Sincronización|Estado de la red/);
    expect(exigeRuta("/red-monitoreo/avanzado/incendios")).toBe("RED_MINERIA");
    expect(exigeRuta("/red-monitoreo/mis-informes")).toBe("RED_CONSTRUCTOR");
    expect(exigeRuta("/red-monitoreo")).toBeUndefined();
  });

  it("la inferencia tiene su propia guía", () => {
    expect(claveGuia("/red-monitoreo/mineria", "inferencia")).toBe("/red-monitoreo/mineria?vista=inferencia");
    expect(claveGuia("/red-monitoreo/panorama", "carga")).toBe("/red-monitoreo/panorama");
  });
});
