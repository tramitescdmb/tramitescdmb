import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { frenteANormal, MODULOS_AMBIENTE, ultimoMesCompleto, type MesEstacion, FOTOS_AMBIENTE, FOTOS_FAUNA, municipiosConRios } from "@/lib/ambiente";
import { MODULOS_CONFIGURABLES } from "@/lib/modulos-visibles";

const carpeta = "src/app/ambiente";
const archivos = readdirSync(carpeta, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".tsx"));
const codigo = archivos.map((f) => readFileSync(`${carpeta}/${f}`, "utf8")).join("\n");
const dias = (mes: string) => (mes === "2026-11" ? 30 : 31);
const fila = (mes: string, n: number): MesEstacion => ({ estacionId: "AIRE:1", parametro: "PM25", mes, promedio: 9, dias: n });

describe("micrositio del ambiente", () => {
  it("cada módulo tiene su página y su imagen", () => {
    for (const { clave } of MODULOS_AMBIENTE) {
      expect(archivos).toContain(`${clave}/page.tsx`);
      expect(FOTOS_AMBIENTE[clave].titulo).toBeTruthy();
      expect(readFileSync(`public/ambiente/fotos/${clave}.jpg`).length).toBeGreaterThan(10_000);
    }
    for (const { archivo } of FOTOS_FAUNA) expect(readFileSync(`public/ambiente/fotos/${archivo}.jpg`).length).toBeGreaterThan(10_000);
  });
  it("no ofrece descargas ni enlaces a la Red de monitoreo", () => {
    expect(codigo).not.toMatch(/["'`]\/(api|red-monitoreo)|download|csv/i);
  });
  it("toda página revisa el acceso antes de pedir datos", () => {
    for (const f of archivos.filter((x) => x.endsWith("page.tsx"))) expect(readFileSync(`${carpeta}/${f}`, "utf8"), f).toMatch(/<PaginaAmbiente |accesoAmbiente\(\)\)\.puede\) return null/);
  });
  it("tiene su propia casilla, apagada de fábrica", () => {
    expect(MODULOS_CONFIGURABLES.some((m) => m.campo === "ambienteSitioPublico")).toBe(true);
    expect(readFileSync("prisma/schema.prisma", "utf8")).toMatch(/ambienteSitioPublico\s+Boolean @default\(false\)/);
  });
  it("publica el último mes con datos suficientes, no uno a medias", () => {
    expect(ultimoMesCompleto([fila("2026-10", 30), fila("2026-11", 12)], dias, 0.75)).toBe("2026-10");
    expect(ultimoMesCompleto([fila("2026-10", 30), fila("2026-11", 23)], dias, 0.75)).toBe("2026-11");
    expect(ultimoMesCompleto([fila("2026-11", 3)], dias, 0.75)).toBeNull();
  });
  it("agrupa los ríos por municipio", () => {
    expect(municipiosConRios([{ nombre: "Río Tona", municipios: ["Tona", "Bucaramanga"] }, { nombre: "Río Frío", municipios: ["Bucaramanga"] }])).toEqual([
      { municipio: "Bucaramanga", rios: ["Río Tona", "Río Frío"] },
      { municipio: "Tona", rios: ["Río Tona"] },
    ]);
  });
  it("compara la lluvia con lo normal", () => {
    expect(frenteANormal(100, 176)).toBe("43 % menos de lo normal");
    expect(frenteANormal(150, 100)).toBe("50 % más de lo normal");
    expect(frenteANormal(100, 100.2)).toBe("Igual a lo normal");
  });
});
