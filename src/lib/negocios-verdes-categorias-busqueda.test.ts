import { describe, expect, it } from "vitest";
import { CATEGORIAS_BUSQUEDA_NV, SLUG_OTROS_NV, clasificarNegocioNV } from "./negocios-verdes-categorias-busqueda";

describe("clasificarNegocioNV", () => {
  it("usa primero el producto", () => {
    const r = clasificarNegocioNV({ nombre: "Finca La Esperanza", producto: "Miel de abejas y polen" });
    expect(r.motivo).toBe("producto");
    expect(r.slugs).toContain("miel");
  });

  it("si el producto no dice nada, usa el nombre", () => {
    const r = clasificarNegocioNV({ nombre: "Café de la montaña", producto: "" });
    expect(r.motivo).toBe("nombre");
    expect(r.slugs.length).toBeGreaterThan(0);
  });

  it("reconoce las categorías agregadas (consultoría, cerdos, trucha, aguas)", () => {
    expect(clasificarNegocioNV({ nombre: "X", producto: "Consultoría ambiental" }).slugs).toEqual(["educacion-y-consultoria-ambiental"]);
    expect(clasificarNegocioNV({ nombre: "X", producto: "Cerdo en pie" }).slugs).toEqual(["ganaderia-sostenible"]);
    expect(clasificarNegocioNV({ nombre: "X", producto: "Trucha" }).slugs).toEqual(["piscicultura"]);
    expect(clasificarNegocioNV({ nombre: "X", producto: "Plantas de tramiento de aguas" }).slugs).toEqual(["tratamiento-de-aguas"]);
  });

  it("lo que no reconoce va a «Otros negocios verdes»: nadie queda sin categoría", () => {
    const r = clasificarNegocioNV({ nombre: "Azrentame SAS", producto: "Alquiler canchas de fútbol" });
    expect(r.motivo).toBe("otros");
    expect(r.slugs).toEqual([SLUG_OTROS_NV]);
  });

  it("todas las categorías tienen slug único", () => {
    const slugs = CATEGORIAS_BUSQUEDA_NV.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
