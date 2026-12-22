import { beforeEach, describe, expect, it, vi } from "vitest";
import { conCachePanel, vaciarCachePanel } from "@/lib/cache-panel";

describe("caché del panel", () => {
  beforeEach(() => vaciarCachePanel());

  it("calcula una sola vez para solicitudes simultáneas", async () => {
    const calcular = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 20));
      return 42;
    });
    const r = await Promise.all(Array.from({ length: 10 }, () => conCachePanel("a", calcular, 1000)));
    expect(r.every((v) => v === 42)).toBe(true);
    expect(calcular).toHaveBeenCalledTimes(1);
  });

  it("devuelve el dato guardado mientras es reciente", async () => {
    const calcular = vi.fn(async () => Math.random());
    const a = await conCachePanel("b", calcular, 1000);
    const b = await conCachePanel("b", calcular, 1000);
    expect(b).toBe(a);
    expect(calcular).toHaveBeenCalledTimes(1);
  });

  it("vencido el intervalo devuelve el dato anterior y recalcula en segundo plano", async () => {
    let n = 0;
    const calcular = vi.fn(async () => ++n);
    expect(await conCachePanel("c", calcular, 1)).toBe(1);
    await new Promise((r) => setTimeout(r, 10));
    expect(await conCachePanel("c", calcular, 1)).toBe(1); // dato anterior, sin esperar
    await new Promise((r) => setTimeout(r, 10));
    expect(await conCachePanel("c", calcular, 1000)).toBe(2); // ya recalculado
  });

  it("no guarda un cálculo que falla", async () => {
    await expect(conCachePanel("d", async () => Promise.reject(new Error("x")), 1000)).rejects.toThrow("x");
    expect(await conCachePanel("d", async () => 7, 1000)).toBe(7);
  });

  it("con intervalo 0 calcula siempre", async () => {
    const calcular = vi.fn(async () => 1);
    await conCachePanel("e", calcular, 0);
    await conCachePanel("e", calcular, 0);
    expect(calcular).toHaveBeenCalledTimes(2);
  });
});
