import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { claveGuia, exigeRuta, GUIAS_PANTALLA, recorridoMenu, selector } from "@/lib/red-monitoreo-guia-pasos";

const leer = (dir: string) => readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(`${dir}/${f}`, "utf8")).join("\n");
const codigo = leer("src/components/red-monitoreo") + leer("src/app/red-monitoreo");
const guias = Object.entries(GUIAS_PANTALLA);
const menu = recorridoMenu(() => true);
const PANTALLAS = readdirSync("src/app/red-monitoreo", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx") && !/^(cargas|panorama|avanzado)\/page/.test(f)).map((f) => `/red-monitoreo/${f}`.replace(/\/page\.tsx$/, ""));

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
    expect(textos.filter((t) => t.length > 290 || /[¿?]|Oracle|geovisor|histórico|resoluci[oó]n|\bres\.|decreto|acuerdo|art[ií]culo|\btabla \d|desde 2030|el botón\.|\bnota\b|causa más probable|reunión|adjuntar|list[oa]s? para/i.test(t))).toEqual([]);
  });

  it("cada parte se nombra como se lee en la pantalla y ningún paso repite a otro", () => {
    const fuentes = codigo + readdirSync("src/lib").filter((f) => f.startsWith("red-monitoreo") && !f.includes("guia-pasos")).map((f) => readFileSync(`src/lib/${f}`, "utf8")).join("\n") + readFileSync("src/lib/asistente/guias-red-monitoreo.ts", "utf8");
    const genericos = ["Los demás nombres de la lista", "Los guardados", "Plantillas", "Filtros", "Gráfica y tabla", "Páramo y áreas protegidas"];
    const nombres = guias.flatMap(([ruta, g]) => g.pasos.flatMap((p) => (p.encuentra ?? []).flatMap(([n]) => n.split(", ").map((x) => [ruta, x] as const))));
    expect(nombres.filter(([, n]) => !genericos.includes(n) && !fuentes.toLowerCase().includes(n.toLowerCase()))).toEqual([]);
    for (const [ruta, g] of guias) {
      expect(new Set(g.pasos.map((p) => p.titulo)).size, ruta).toBe(g.pasos.length);
      expect(new Set(g.pasos.map((p) => p.texto)).size, ruta).toBe(g.pasos.length);
    }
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
    expect(claveGuia("/red-monitoreo/municipio", "carga")).toBe("/red-monitoreo/municipio");
  });
});
