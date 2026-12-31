import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { relacionadasDe, responder } from "@/lib/asistente/buscador";
import { GUIAS, SUGERENCIAS_POR_MODULO, type ModuloAyuda } from "@/lib/asistente/guias";
import { SECCIONES_MODULO, type ConMenu } from "@/lib/asistente/secciones";

const leer = (f: string) => readFileSync(f, "utf8");
const MENUS: Partial<Record<ConMenu, string>> = {
  TRAMITES: "src/components/TramitesTabs.tsx",
  VITAL: "src/components/VitalTabs.tsx",
  SINCA: "src/components/HistoricoTabs.tsx",
  SGDEA: "src/components/CorrespondenciaTabs.tsx",
  GECON: "src/components/ContratacionTabs.tsx",
  MEMORANDOS: "src/components/memorandos/MemorandosTabs.tsx",
  NEGOCIOS_VERDES: "src/components/negocios-verdes/admin/ShellAdminNV.tsx",
  TASA_RETRIBUTIVA: "src/components/tasa-retributiva/TasaTabs.tsx",
  ADMIN: "src/components/SidebarNav.tsx",
};
const modulos = Object.keys(SECCIONES_MODULO) as ConMenu[];
const de = (m: ConMenu) => SECCIONES_MODULO[m];

/** Rutas de las pantallas, sin los grupos entre paréntesis. */
const paginas = new Set(
  readdirSync("src/app", { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith("page.tsx"))
    .map((f) => `/${f.replace(/\/?page\.tsx$/, "").split("/").filter((p) => !p.startsWith("(")).join("/")}`)
);
const existe = (href: string) => paginas.has(href.split(/[?#]/)[0]!);

describe("secciones del menú", () => {
  it.each(Object.entries(MENUS))("%s: los nombres y las direcciones son los del menú", (m, archivo) => {
    let codigo = leer(archivo);
    if (m === "ADMIN") codigo = codigo.slice(codigo.indexOf("ITEMS_ADMIN"), codigo.indexOf("ITEM_VOLVER_SIC"));
    const secciones = de(m as ConMenu);
    const hrefs = [...codigo.matchAll(/href: "(\/[^"]*)"/g)].map((x) => x[1]!).filter((h) => !["/", "/negocios-verdes"].includes(h));
    const mapa = secciones.map((s) => s.href);
    expect(mapa.filter((h) => !hrefs.includes(h)), "sobran en secciones.ts").toEqual([]);
    expect(hrefs.filter((h) => !mapa.includes(h)), "faltan en secciones.ts").toEqual([]);
    for (const n of new Set(secciones.flatMap((s) => [s.nombre, ...(s.grupo ? [s.grupo] : [])]))) expect(codigo, n).toContain(`"${n}"`);
  });

  it("Red de monitoreo: menú, pestañas y botones de arriba", () => {
    const codigo = ["MenuRed", "PestanasMineria", "PestanasSatelite", "PestanasInforme"].map((f) => leer(`src/components/red-monitoreo/${f}.tsx`)).join("\n") + leer("src/lib/red-monitoreo-fichas.ts") + leer("src/app/red-monitoreo/layout.tsx");
    const mapa = de("RED_MONITOREO");
    const hrefs = [...codigo.matchAll(/"(\/red-monitoreo\/?[^"$]*)"/g)].map((x) => x[1]!);
    const agrupan = ["/red-monitoreo/municipio", "/red-monitoreo/avanzado", "/red-monitoreo/informes"];
    expect([...new Set(hrefs)].filter((h) => !agrupan.includes(h) && !mapa.some((s) => s.href === h))).toEqual([]);
    expect(mapa.filter((s) => !hrefs.includes(s.href)).map((s) => s.href)).toEqual([]);
  });

  it("cada sección abre una pantalla que existe, dice qué trae y su guía existe", () => {
    const ids = new Set(GUIAS.map((g) => g.id));
    for (const m of modulos)
      for (const s of de(m)) {
        expect(existe(s.href), `${m}: ${s.href}`).toBe(true);
        expect(s.encuentra.length, `${m}: ${s.nombre}`).toBeGreaterThan(15);
        expect(s.encuentra.length, `${m}: ${s.nombre}`).toBeLessThan(230);
        expect(s.encuentra, s.nombre).toMatch(/\.$/);
        if (s.guia) expect(ids, `${m}: ${s.nombre}`).toContain(s.guia);
      }
  });

  it("los enlaces y las relacionadas de todas las guías existen", () => {
    const ids = new Set(GUIAS.map((g) => g.id));
    for (const g of GUIAS) {
      for (const e of g.enlaces ?? []) expect(existe(e.href), `${g.id}: ${e.href}`).toBe(true);
      for (const r of g.relacionadas ?? []) expect(ids, `${g.id}: ${r}`).toContain(r);
    }
  });
});

describe("el asistente dice qué hay en cada sección", () => {
  const op = (moduloActual: ModuloAyuda) => ({ puede: () => true, tiene: () => true, moduloActual });
  const id = (q: string, m: ModuloAyuda) => {
    const r = responder(q, op(m));
    return r.tipo === "guia" ? r.guia.id : r.tipo;
  };

  it.each(modulos)("%s: menú completo, cada grupo y cada opción", (m) => {
    for (const q of ["¿Qué hay en cada sección?", "qué encontramos en cada sección", "secciones del menú", "qué opciones tiene el menú"]) expect(id(q, m), q).toBe(`menu:${m}`);
    const r = responder("qué hay en cada sección", op(m));
    if (r.tipo !== "guia") throw new Error("sin guía");
    const grupos = new Set(de(m).flatMap((s) => s.grupo ?? []));
    expect(r.relacionadas).toHaveLength(grupos.size);
    for (const g of grupos) expect(id(`¿Qué hay en ${g}?`, m)).toBe(`menu:${m}:${g}`);
    for (const s of de(m)) {
      const x = responder(`¿Qué encuentro en la sección de ${s.nombre}?`, op(m));
      expect(x.tipo === "guia" && x.guia.menu, `${m}: ${s.nombre}`).toBe(true);
    }
  });

  it.each([
    ["para qué sirve la bandeja de digitalización", "SGDEA", "menu:SGDEA:Ventanilla única → Bandeja de digitalización"],
    ["bandeja de digitalización", "SGDEA", "sgdea-escaneres"],
    ["qué hay en el panel de control del sgdea", "SGDEA", "menu:SGDEA:Panel de control"],
    ["qué trae el visor", "RED_MONITOREO", "menu:RED_MONITOREO:Panorama → Visor"],
    ["qué hay en estado de la red", "RED_MONITOREO", "menu:RED_MONITOREO:Encabezado → Estado de la red"],
    ["qué es el ICA7", "RED_MONITOREO", "red-ica7"],
    ["cómo cambio de módulo", "GECON", "volver-al-sic"],
    ["qué me toca hacer en gecon", "GECON", "gecon-le-toca-hacer"],
    ["cómo cargo las evidencias del mes", "GECON", "gecon-evidencias-obligaciones"],
    ["validé un documento por error", "GECON", "gecon-validar-documentos"],
    ["cómo invito al oferente", "GECON", "gecon-invitar-oferente"],
  ] as [string, ModuloAyuda, string][])("«%s» en %s → %s", (q, m, esperada) => {
    expect(id(q, m)).toBe(esperada);
  });

  it("no muestra lo que el rol no puede ver", () => {
    const sin = { puede: () => true, tiene: () => false, moduloActual: "RED_MONITOREO" as const };
    const r = responder("qué hay en cada sección", sin);
    if (r.tipo !== "guia") throw new Error("sin guía");
    expect(r.guia.pasos!.join(" ")).not.toMatch(/Minería|Sincronización|Informes/);
    expect(relacionadasDe(r.guia, "RED_MONITOREO", sin).length).toBe(4);
  });

  it("las sugerencias iniciales tienen respuesta", () => {
    for (const [m, qs] of Object.entries(SUGERENCIAS_POR_MODULO)) for (const q of qs) expect(["guia", "aclarar", "charla"], `${m}: ${q}`).toContain(responder(q, op(m as ModuloAyuda)).tipo);
  });
});

it("las páginas de ayuda muestran las secciones", () => {
  for (const f of ["src/app/contratacion/ayuda/page.tsx", "src/app/correspondencia/ayuda/page.tsx", "src/app/(tramites-ambientales)/tramites-ambientales/ayuda/page.tsx"]) expect(leer(f)).toContain("<SeccionesMenu");
  expect(existsSync("src/components/SeccionesMenu.tsx")).toBe(true);
});
