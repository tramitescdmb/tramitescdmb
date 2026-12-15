import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { cambiosSinAplicar, ESPERA_SERVICIO_MS, generarClave, normalizarIps, rutaRed, slug, validarEquipo } from "./escaneres-red";

describe("slug", () => {
  it("deja solo minúsculas, números y guiones", () => {
    expect(slug("  Ventanilla Única #2 ")).toBe("ventanilla-unica-2");
    expect(slug("Archivo central — piso 3")).toBe("archivo-central-piso");
    expect(slug("¡¡!!")).toBe("");
  });
});

describe("generarClave", () => {
  it("genera letras y números sin caracteres confusos", () => {
    const c = generarClave();
    expect(c).toMatch(/^[A-Za-z0-9]{16}$/);
    expect(c).not.toMatch(/[0O1lI]/);
    expect(generarClave()).not.toBe(c);
  });
});

describe("normalizarIps", () => {
  it("acepta IP y redes, sin repetidos", () => {
    expect(normalizarIps(" 192.168.7.50, 192.168.7.0/24 192.168.7.50 ")).toBe("192.168.7.50 192.168.7.0/24");
    expect(normalizarIps("")).toBe("");
  });
  it("rechaza lo que no es IPv4", () => {
    expect(() => normalizarIps("192.168.7.300")).toThrow();
    expect(() => normalizarIps("escaner.local")).toThrow();
    expect(() => normalizarIps("10.0.0.1; rm -rf /")).toThrow();
  });
});

describe("validarEquipo", () => {
  it("exige nombre y responsable", () => {
    expect(validarEquipo({ nombre: " Ventanilla ", responsableId: "u1", ipEscaner: "" })).toEqual({ nombre: "Ventanilla", responsableId: "u1", ipEscaner: null });
    expect(() => validarEquipo({ nombre: "a", responsableId: "u1", ipEscaner: "" })).toThrow();
    expect(() => validarEquipo({ nombre: "Ventanilla", responsableId: "", ipEscaner: "" })).toThrow();
  });
});

describe("rutaRed y cambiosSinAplicar", () => {
  it("arma la ruta SMB", () => {
    expect(rutaRed("192.168.7.61", "escaner-ventanilla")).toBe("\\\\192.168.7.61\\escaner-ventanilla");
  });
  it("avisa solo cuando un cambio lleva más de la espera sin aplicarse", () => {
    const ahora = Date.now();
    const base = { activo: true, recurso: "escaner-x", estadoRed: "PENDIENTE" };
    expect(cambiosSinAplicar([{ ...base, actualizadoEn: new Date(ahora - 60_000) }], ahora)).toBe(false);
    expect(cambiosSinAplicar([{ ...base, actualizadoEn: new Date(ahora - ESPERA_SERVICIO_MS - 1) }], ahora)).toBe(true);
    expect(cambiosSinAplicar([{ ...base, estadoRed: "APLICADO", actualizadoEn: new Date(0) }], ahora)).toBe(false);
  });
});
