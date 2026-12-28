import { describe, expect, it } from "vitest";
import { itemActivoGecon } from "./ContratacionTabs";

const item = (href: string, prefijo?: boolean) => ({ href, label: href, prefijo });

describe("itemActivoGecon", () => {
  it("la ficha de un expediente marca «Expedientes contractuales», pero «Nuevo expediente» no", () => {
    const lista = item("/contratacion/expedientes");
    expect(itemActivoGecon(lista, "/contratacion/expedientes")).toBe(true);
    expect(itemActivoGecon(lista, "/contratacion/expedientes/abc")).toBe(true);
    expect(itemActivoGecon(lista, "/contratacion/expedientes/abc/rotulo")).toBe(true);
    expect(itemActivoGecon(lista, "/contratacion/expedientes/nuevo")).toBe(false);
  });

  it("la ficha de una solicitud marca «Solicitudes», pero «Nueva solicitud» no", () => {
    const lista = item("/contratacion/prestacion-servicios");
    expect(itemActivoGecon(lista, "/contratacion/prestacion-servicios/abc")).toBe(true);
    expect(itemActivoGecon(lista, "/contratacion/prestacion-servicios/nueva")).toBe(false);
  });

  it("las demás opciones respetan el prefijo", () => {
    expect(itemActivoGecon(item("/contratacion/flujos", true), "/contratacion/flujos/abc")).toBe(true);
    expect(itemActivoGecon(item("/contratacion/buzon"), "/contratacion/buzon/abc")).toBe(false);
  });
});
