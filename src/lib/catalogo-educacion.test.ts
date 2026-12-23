import { describe, expect, it } from "vitest";
import { buscarEn } from "@/lib/catalogo-educacion";

const lista = [
  { n: "UNIVERSIDAD INDUSTRIAL DE SANTANDER", m: "Bucaramanga", a: 1 },
  { n: "UNIDADES TECNOLÓGICAS DE SANTANDER", m: "Bucaramanga", a: 1 },
  { n: "CORPORACIÓN UNIVERSITARIA DE SANTANDER", m: "Bucaramanga", a: 0 },
  { n: "UNIVERSIDAD DE ANTIOQUIA", m: "Medellín", a: 1 },
];
const txt = (x: (typeof lista)[number]) => `${x.n} ${x.m}`;

describe("buscador del catálogo de educación", () => {
  it("encuentra por partes de palabras, sin tildes y en cualquier orden", () => {
    expect(buscarEn(lista, "univ industrial sant", txt).map((x) => x.n)).toEqual(["UNIVERSIDAD INDUSTRIAL DE SANTANDER"]);
    expect(buscarEn(lista, "tecnologicas", txt).map((x) => x.n)).toEqual(["UNIDADES TECNOLÓGICAS DE SANTANDER"]);
    expect(buscarEn(lista, "medellin", txt).map((x) => x.n)).toEqual(["UNIVERSIDAD DE ANTIOQUIA"]);
    expect(buscarEn(lista, "  ", txt)).toEqual([]);
  });

  it("primero lo que empieza por lo escrito y lo activo", () => {
    const r = buscarEn(lista, "santander", txt, 20, (x) => 1 - x.a).map((x) => x.n);
    expect(r).toEqual(["UNIDADES TECNOLÓGICAS DE SANTANDER", "UNIVERSIDAD INDUSTRIAL DE SANTANDER", "CORPORACIÓN UNIVERSITARIA DE SANTANDER"]);
    expect(buscarEn(lista, "universidad", txt).map((x) => x.n)[0]).toBe("UNIVERSIDAD DE ANTIOQUIA");
  });
});
