import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FICHA_CUMPLIMIENTO } from "@/lib/red-monitoreo-fichas";
import { METODOS } from "@/lib/red-monitoreo-metodos";
import { VISTAS_RELIEVE } from "@/lib/red-monitoreo-panorama-vistas";
import { DESCRIPCION_VISTA, describir, SECCIONES, TABLAS, terminosDe } from "@/lib/red-monitoreo-secciones";

const pantallas = readdirSync("src/app/red-monitoreo", { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith("page.tsx")).map((f) => readFileSync(`src/app/red-monitoreo/${f}`, "utf8")).join("\n");
const todas = [...Object.values(SECCIONES), ...Object.values(DESCRIPCION_VISTA)];

describe("descripción de cada sección", () => {
  it("la tienen todas las pantallas y todas las vistas de Panorama", () => {
    const titulos = [...pantallas.matchAll(/<(?:TituloVista|CabeceraSatelite)[^>]*?titulo="([^"]+)"/g)].map((m) => m[1]).filter((t) => !t.startsWith("Panorama"));
    expect(titulos.length).toBeGreaterThan(12);
    for (const t of [...titulos, ...Object.values(FICHA_CUMPLIMIENTO).map((f) => f.titulo), ...METODOS.map((m) => m.nombre), "Tablero", "Consulta de datos", "Minería de datos"]) expect(SECCIONES, t).toHaveProperty([t]);
    expect(Object.keys(DESCRIPCION_VISTA)).toEqual(Object.keys(VISTAS_RELIEVE));
  });

  it("solo nombra tablas que lee el extractor, y no sin sesión", () => {
    const extractor = readFileSync("scripts/red-monitoreo/extraer-red-monitoreo.sh", "utf8");
    for (const d of todas) for (const x of (d.tablas ?? "").match(/[a-z]+_[a-z0-9_]+/g) ?? []) expect(extractor, x).toContain(x);
    expect(describir(SECCIONES.Tablero, false, "MDC").tablas).toBeUndefined();
    expect(describir(SECCIONES.Tablero, true, "MDC").tablas).toBe(TABLAS.MDC);
  });

  it("sin preguntas ni proveedores", () => {
    expect(todas.flatMap((d) => Object.values(d)).filter((t) => /[¿?]|Oracle/.test(t))).toEqual([]);
  });

  it("explica los términos técnicos que usa y no dice «con permiso»", () => {
    const de = (k: keyof typeof DESCRIPCION_VISTA) => terminosDe(DESCRIPCION_VISTA[k]).map((t) => t.nombre);
    expect(de("caudal")).toEqual(expect.arrayContaining(["Aforo", "Caudal", "Caudal habitual", "Concesión de aguas", "Captación"]));
    expect(de("carga")).toEqual(expect.arrayContaining(["Carga contaminante", "DBO5", "Concentración", "Vertimiento", "Trámite con resolución"]));
    expect(todas.flatMap((d) => Object.values(d)).filter((t) => /con permiso/i.test(t))).toEqual([]);
  });
});
