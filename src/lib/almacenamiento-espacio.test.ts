import { describe, expect, it } from "vitest";
import { decidirAviso, nivelDe, validarVolumen, formatoBytes, type Lectura } from "@/lib/almacenamiento-espacio";

const lectura = (usoPct: number, extra: Partial<Lectura> = {}): Lectura => ({
  ok: true,
  totalBytes: 100,
  usadosBytes: usoPct,
  libresBytes: 100 - usoPct,
  usoPct,
  mismoDiscoQueServidor: false,
  ...extra,
});
const umbrales = { umbralAvisoPct: 80, umbralCriticoPct: 90, discoAparte: true };

describe("nivelDe", () => {
  it("clasifica según los umbrales", () => {
    expect(nivelDe(lectura(50), umbrales)).toBe("OK");
    expect(nivelDe(lectura(80), umbrales)).toBe("AVISO");
    expect(nivelDe(lectura(95), umbrales)).toBe("CRITICO");
  });
  it("sin lectura si falla o si el disco aparte no está montado", () => {
    expect(nivelDe({ ...lectura(0), ok: false }, umbrales)).toBe("SIN_LECTURA");
    expect(nivelDe(lectura(10, { mismoDiscoQueServidor: true }), umbrales)).toBe("SIN_LECTURA");
    expect(nivelDe(lectura(10, { mismoDiscoQueServidor: true }), { ...umbrales, discoAparte: false })).toBe("OK");
  });
});

describe("decidirAviso", () => {
  const ahora = new Date("2026-12-12T12:00:00Z");
  const hace = (h: number) => new Date(ahora.getTime() - h * 3600_000);
  it("avisa la primera vez y cuando sube de nivel", () => {
    expect(decidirAviso("AVISO", { nivel: null, en: null }, ahora)).toBe("ALERTA");
    expect(decidirAviso("CRITICO", { nivel: "AVISO", en: hace(1) }, ahora)).toBe("ALERTA");
  });
  it("no repite antes de tiempo ni avisa al bajar de crítico a advertencia", () => {
    expect(decidirAviso("CRITICO", { nivel: "CRITICO", en: hace(2) }, ahora)).toBeNull();
    expect(decidirAviso("AVISO", { nivel: "CRITICO", en: hace(2) }, ahora)).toBeNull();
    expect(decidirAviso("AVISO", { nivel: "AVISO", en: hace(48) }, ahora)).toBeNull();
  });
  it("repite el crítico cada 24 horas", () => {
    expect(decidirAviso("CRITICO", { nivel: "CRITICO", en: hace(24) }, ahora)).toBe("ALERTA");
  });
  it("avisa la normalización una sola vez", () => {
    expect(decidirAviso("OK", { nivel: "CRITICO", en: hace(1) }, ahora)).toBe("NORMALIZADO");
    expect(decidirAviso("OK", { nivel: null, en: null }, ahora)).toBeNull();
  });
});

describe("validarVolumen", () => {
  it("normaliza la ruta y exige umbrales coherentes", () => {
    expect(validarVolumen({ nombre: " NAS ", ruta: "/mnt/nas//docs/", discoAparte: true, umbralAvisoPct: "80", umbralCriticoPct: "90" })).toEqual({
      nombre: "NAS",
      ruta: "/mnt/nas/docs/",
      discoAparte: true,
      umbralAvisoPct: 80,
      umbralCriticoPct: 90,
    });
    expect(() => validarVolumen({ nombre: "x", ruta: "mnt", discoAparte: false, umbralAvisoPct: 80, umbralCriticoPct: 90 })).toThrow();
    expect(() => validarVolumen({ nombre: "x", ruta: "/", discoAparte: false, umbralAvisoPct: 90, umbralCriticoPct: 80 })).toThrow();
  });
});

describe("formatoBytes", () => {
  it("usa la unidad adecuada", () => {
    expect(formatoBytes(512)).toBe("512 B");
    expect(formatoBytes(5 * 1024 ** 3)).toBe("5 GB");
  });
});
