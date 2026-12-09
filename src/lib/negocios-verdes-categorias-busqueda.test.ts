import { describe, expect, it } from "vitest";
import { CATEGORIAS_BUSQUEDA_NV, clasificarNegocioNV } from "./negocios-verdes-categorias-busqueda";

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

  it("deja sin categoría lo que no reconoce", () => {
    const r = clasificarNegocioNV({ nombre: "Asesorías XYZ", producto: "Consultoría" });
    expect(r.motivo).toBe("ninguno");
    expect(r.slugs).toEqual([]);
  });

  it("todas las categorías tienen slug único", () => {
    const slugs = CATEGORIAS_BUSQUEDA_NV.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});
