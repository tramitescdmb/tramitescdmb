import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

vi.mock("@/lib/db", () => ({ db: {} }));

import { leerDisponibilidad, leerMedicion, segundosDeRestauracion } from "@/lib/indicadores-servicio";

describe("indicadores de servicio", () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "disp-"));
    process.env.DISPONIBILIDAD_DIR = dir;
  });
  afterEach(() => {
    delete process.env.DISPONIBILIDAD_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("sin archivos no hay mediciones", async () => {
    expect((await leerDisponibilidad()).hayDatos).toBe(false);
  });

  it("calcula disponibilidad, minutos sin respuesta y racha máxima", async () => {
    const ahora = new Date("2026-12-12T12:00:00Z");
    const lineas: string[] = [];
    for (let i = 0; i < 100; i++) {
      const t = new Date(ahora.getTime() - (100 - i) * 60_000).toISOString().replace(".000", "");
      const mal = i >= 10 && i < 13; // 3 minutos seguidos sin respuesta
      lineas.push(`${t} ${mal ? "000" : "200"} 0.010 ${mal ? "000" : "200"} 0.020 ${mal ? 0 : 1}`);
    }
    fs.writeFileSync(path.join(dir, "disponibilidad-202612.log"), lineas.join("\n") + "\n");
    const d = await leerDisponibilidad(ahora);
    expect(d.hayDatos).toBe(true);
    const mes = d.periodos.find((p) => p.etiqueta === "Últimos 30 días")!;
    expect(mes.mediciones).toBe(100);
    expect(mes.minutosSinRespuesta).toBe(3);
    expect(mes.rachaMaxima).toBe(3);
    expect(mes.disponibilidad).toBeCloseTo(97, 5);
    const trimestre = d.periodos.find((p) => p.limiteHoras === 10)!;
    expect(trimestre.horasInactividad).toBeCloseTo(3 / 60, 5);
    expect(d.periodos.find((p) => p.limiteHoras === 40)).toBeDefined();
  });

  it("lee el tiempo de la prueba de restauración", () => {
    expect(segundosDeRestauracion("respaldo.dump (12M) restaurado en 47 s en una base temporal")).toBe(47);
    expect(segundosDeRestauracion("sin dato")).toBeNull();
    expect(segundosDeRestauracion(null)).toBeNull();
  });

  it("interpreta el resultado guardado de una medición", () => {
    expect(leerMedicion("no es json")).toBeNull();
    expect(leerMedicion(null)).toBeNull();
    expect(leerMedicion(JSON.stringify({ rutas: [], cumple: true, usuariosSimultaneos: 10, volumen: {} }))?.cumple).toBe(true);
  });
});
