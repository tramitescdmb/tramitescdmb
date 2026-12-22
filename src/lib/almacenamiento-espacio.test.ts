import { describe, expect, it } from "vitest";
import { capacidad, debeMedirse, decidirAviso, nivelDe, validarVolumen, formatoBytes, type Lectura } from "@/lib/almacenamiento-espacio";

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
      cuotaBytes: null,
      medirCarpeta: false,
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

describe("capacidad asignada (disco compartido)", () => {
  const TB = 1024 ** 4;
  const nas: Lectura = { ok: true, totalBytes: 46 * TB, usadosBytes: 40 * TB, libresBytes: 6 * TB, usoPct: 87, mismoDiscoQueServidor: false };
  it("calcula sobre lo que ocupa la carpeta frente a lo asignado, no sobre el volumen", () => {
    const c = capacidad(nas, { cuotaBytes: BigInt(3 * TB), usoCarpetaBytes: BigInt(Math.round(0.3 * TB)) });
    expect(c.base).toBe("cuota");
    expect(c.usoPct).toBeCloseTo(10, 5);
    expect(c.libresBytes).toBeCloseTo(2.7 * TB, -3);
    expect(nivelDe(nas, { umbralAvisoPct: 80, umbralCriticoPct: 90, discoAparte: true, cuotaBytes: BigInt(3 * TB), usoCarpetaBytes: BigInt(Math.round(0.3 * TB)) })).toBe("OK");
  });
  it("sin capacidad asignada, el porcentaje del disco compartido no avisa mientras haya espacio libre", () => {
    const GB = 1024 ** 3;
    const v = { umbralAvisoPct: 92, umbralCriticoPct: 97, discoAparte: true, medirCarpeta: true, cuotaBytes: null, usoCarpetaBytes: BigInt(Math.round(2.47 * GB)) };
    expect(nivelDe({ ...nas, libresBytes: 3.64 * TB, usoPct: 92.1 }, v)).toBe("OK");
    expect(nivelDe({ ...nas, libresBytes: 1 * TB, usoPct: 97.8 }, v)).toBe("OK");
    expect(nivelDe({ ...nas, libresBytes: 150 * GB, usoPct: 99.7 }, v)).toBe("AVISO");
    expect(nivelDe({ ...nas, libresBytes: 40 * GB, usoPct: 99.9 }, v)).toBe("CRITICO");
    // Un disco aparte pequeño y casi vacío no avisa por tener menos de 200 GB.
    expect(nivelDe({ ...nas, libresBytes: 90 * GB, usoPct: 10 }, v)).toBe("OK");
    // El disco del servidor sigue avisando por porcentaje aunque se mida su carpeta.
    expect(nivelDe({ ...nas, libresBytes: 3 * TB, usoPct: 93 }, { ...v, discoAparte: false })).toBe("AVISO");
  });
  it("si el disco compartido se llena antes que la cuota, manda lo que de verdad queda", () => {
    const lleno: Lectura = { ...nas, libresBytes: 0.1 * TB };
    const c = capacidad(lleno, { cuotaBytes: BigInt(3 * TB), usoCarpetaBytes: BigInt(Math.round(0.3 * TB)) });
    expect(c.libresBytes).toBeCloseTo(0.1 * TB, -3);
    expect(c.usoPct).toBeGreaterThan(95);
  });
  it("sin medir todavía no da alerta", () => {
    expect(capacidad(nas, { cuotaBytes: BigInt(3 * TB), usoCarpetaBytes: null }).sinMedir).toBe(true);
  });
  it("con capacidad asignada obliga a medir la carpeta", () => {
    const d = validarVolumen({ nombre: "NAS", ruta: "/mnt/nas", discoAparte: true, umbralAvisoPct: 80, umbralCriticoPct: 90, cuotaGb: "3072", medirCarpeta: false });
    expect(d.medirCarpeta).toBe(true);
    expect(d.cuotaBytes).toBe(BigInt(3072 * 1024 ** 3));
  });
  it("mide cada hora", () => {
    const ahora = new Date("2026-12-12T12:00:00Z");
    expect(debeMedirse({ activo: true, medirCarpeta: true, usoCarpetaEn: null }, ahora)).toBe(true);
    expect(debeMedirse({ activo: true, medirCarpeta: true, usoCarpetaEn: new Date(ahora.getTime() - 30 * 60_000) }, ahora)).toBe(false);
    expect(debeMedirse({ activo: true, medirCarpeta: true, usoCarpetaEn: new Date(ahora.getTime() - 3600_000) }, ahora)).toBe(true);
  });
});
