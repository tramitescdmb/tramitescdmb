import { describe, expect, it } from "vitest";
import {
  atributosPagina,
  compactarPreferencias,
  filtroPagina,
  leerCookiePreferencias,
  normalizarPreferencias,
  PREFERENCIAS_PREDETERMINADAS,
  teclaDe,
  valorCookiePreferencias,
} from "./preferencias-ui";

describe("preferencias de visualización", () => {
  it("descarta valores desconocidos y usa los predeterminados", () => {
    const p = normalizarPreferencias({ texto: 999, color: "rosado", contraste: "sí", atajos: { inicio: "ñ", menu: "x", otra: "y" }, velocidadVoz: 9 });
    expect(p.texto).toBe(100);
    expect(p.color).toBe("normal");
    expect(p.contraste).toBe(false);
    expect(p.atajos).toEqual({ menu: "x" });
    expect(p.velocidadVoz).toBe(1);
    expect(normalizarPreferencias(null)).toEqual(PREFERENCIAS_PREDETERMINADAS);
  });

  it("guarda solo lo que cambia y lo recupera de la cookie", () => {
    const p = normalizarPreferencias({ texto: 125, color: "deuteranopia", lupa: true, temaMenu: "azul", menuContraido: true });
    expect(compactarPreferencias(p)).toEqual({ texto: 125, color: "deuteranopia", lupa: true, temaMenu: "azul", menuContraido: true });
    expect(leerCookiePreferencias(valorCookiePreferencias(p))).toEqual(p);
    expect(leerCookiePreferencias("%7Bno-json")).toEqual(PREFERENCIAS_PREDETERMINADAS);
  });

  it("arma el filtro y los atributos de la página", () => {
    expect(filtroPagina(PREFERENCIAS_PREDETERMINADAS)).toBeUndefined();
    expect(filtroPagina(normalizarPreferencias({ color: "protanopia", contraste: true }))).toBe("url(#a11y-protanopia) contrast(1.35)");
    expect(atributosPagina(normalizarPreferencias({ texto: 150, enlaces: true }))).toEqual({ "data-a11y-texto": "150", "data-a11y-enlaces": "" });
  });

  it("usa la letra del atajo que escogió la persona", () => {
    expect(teclaDe(PREFERENCIAS_PREDETERMINADAS, "menu")).toBe("m");
    expect(teclaDe(normalizarPreferencias({ atajos: { menu: "q" } }), "menu")).toBe("q");
  });
});

describe("colores del SGDEA escogidos por la persona", () => {
  it("acepta las paletas conocidas, incluida EME Soft, y descarta las demás", () => {
    expect(normalizarPreferencias({ paletaSgdea: "eme" }).paletaSgdea).toBe("eme");
    expect(normalizarPreferencias({ paletaSgdea: "tinta" }).paletaSgdea).toBe("tinta");
    expect(normalizarPreferencias({ paletaSgdea: "fucsia" }).paletaSgdea).toBeNull();
    expect(normalizarPreferencias({}).paletaSgdea).toBeNull();
  });
});
