import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));

const { validarNoticiaNV, fechaNoticiaNV } = await import("@/lib/negocios-verdes-noticias");

describe("validarNoticiaNV", () => {
  const base = { titulo: "Feria verde 2026", resumen: "Resumen suficientemente largo." };

  it("exige título y resumen", () => {
    expect(validarNoticiaNV({ ...base, titulo: " " })).toEqual({ error: "Escriba el título de la noticia." });
    expect(validarNoticiaNV({ ...base, resumen: "corto" })).toHaveProperty("error");
  });

  it("solo acepta enlaces http(s)", () => {
    expect(validarNoticiaNV({ ...base, enlaceUrl: "javascript:alert(1)" })).toHaveProperty("error");
    const ok = validarNoticiaNV({ ...base, enlaceUrl: "cdmb.gov.co/noticia" });
    expect(ok).toMatchObject({ enlaceUrl: "https://cdmb.gov.co/noticia" });
  });

  it("guarda la fecha a mediodía de Bogotá y respeta «publicada»", () => {
    const d = validarNoticiaNV({ ...base, fecha: "2026-12-09", publicada: false });
    if ("error" in d) throw new Error(d.error);
    expect(d.fechaPublicacion.toISOString()).toBe("2026-12-09T17:00:00.000Z");
    expect(d.publicada).toBe(false);
    expect(fechaNoticiaNV(d.fechaPublicacion.toISOString())).toBe("9 de diciembre de 2026");
  });

  it("rechaza fechas mal escritas", () => {
    expect(validarNoticiaNV({ ...base, fecha: "09/12/2026" })).toHaveProperty("error");
  });
});
