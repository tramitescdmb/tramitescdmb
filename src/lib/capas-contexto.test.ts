import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CAPAS_CONTEXTO, estiloPropio } from "@/lib/capas-contexto";

const leer = (archivo: string) =>
  JSON.parse(readFileSync(path.join(process.cwd(), "public", archivo), "utf8")) as { features: { properties: { categoria?: string; nombre?: string } }[] };

describe("capas de contexto de los visores", () => {
  it("cada capa tiene su archivo con elementos", () => {
    for (const c of CAPAS_CONTEXTO) {
      expect(existsSync(path.join(process.cwd(), "public", c.archivo)), c.id).toBe(true);
      expect(leer(c.archivo).features.length, c.id).toBeGreaterThan(0);
    }
  });

  it("cada elemento de una capa con categorías tiene nombre y un color propio", () => {
    for (const c of CAPAS_CONTEXTO.filter((x) => x.categorias))
      for (const f of leer(c.archivo).features) {
        expect(c.categorias!.map((x) => x.nombre), c.id).toContain(f.properties.categoria);
        expect(f.properties.nombre, c.id).toBeTruthy();
      }
  });

  it("las capas de amenaza dicen qué no cubren", () => {
    for (const c of CAPAS_CONTEXTO.filter((x) => x.id.startsWith("amenaza_"))) expect(c.nota).toMatch(/No cubre/);
  });

  it("no cambia el estilo de las capas que ya existían", () => {
    for (const c of CAPAS_CONTEXTO.filter((x) => !x.categorias && !x.grosor)) expect(estiloPropio(c, {})).toBeNull();
  });
});
