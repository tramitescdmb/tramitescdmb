import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import type { EstacionRed } from "./red-monitoreo-datos";
import { componerInformeAgua, lecturaIca7, lecturaIcos, lecturaObjetivos } from "./red-monitoreo-informe-agua";
import { informeAguaWord } from "./red-monitoreo-informe-agua-word";
import { corrienteDe, tramoDe } from "./red-monitoreo-rios";

const punto = (codigo: string, nombre: string): EstacionRed => ({ id: `MDC:${codigo}`, red: "MDC", codigo, nombre, tipo: "Calidad", municipio: null, latitud: null, longitud: null });
const dato = (codigo: string, parametro: string, fecha: string, valor: number) => ({ estacionId: `MDC:${codigo}`, parametro, fecha, valor, menorQue: false });

const RANGO = { desde: "2025-01-01", hasta: "2025-12-31" };
const informe = componerInformeAgua(
  [punto("RF-B", "Río Frío <abajo>"), punto("RO-01", "Bocas"), punto("XX-1", "Sin tramo"), punto("RO-06", "Sin muestras")],
  RANGO,
  [
    dato("RO-01", "ICA7", "2025-02-10", 0.6),
    dato("RO-01", "ICA7", "2025-08-10", 0.3),
    dato("RO-01", "ICOMO", "2025-02-10", 0.9),
    dato("RO-01", "FOSFOROTOTAL", "2025-02-10", 1.4),
    dato("RO-01", "DBO5", "2025-02-10", 40),
    dato("RO-01", "DBO5", "2025-08-10", 10),
    dato("RF-B", "ICA7", "2025-03-01", 0.8),
    dato("RF-B", "ICOSUS", "2025-03-01", 0.1),
    dato("XX-1", "FOSFOROTOTAL", "2025-03-01", 0.005),
  ],
  [
    { rango: { desde: "2024-01-01", hasta: "2024-12-31" }, filas: [{ estacionId: "MDC:RO-01", promedio: 0.6 }] },
    { rango: { desde: "2023-01-01", hasta: "2023-12-31" }, filas: [] },
  ],
);

describe("informe de corrientes", () => {
  it("ubica cada punto en su corriente", () => {
    expect(corrienteDe("RO-01").nombre).toBe("Río de Oro");
    expect(corrienteDe("TAM-01").nombre).toBe("Afluentes del río Negro");
    expect(corrienteDe("RL-10").nombre).toBe("Río Lebrija");
    expect(corrienteDe("LB-01").nombre).toBe("Quebrada La Baja");
    expect(corrienteDe("PES-01").nombre).toBe("Afluentes del río Jordán");
    expect(corrienteDe("XX-1").nombre).toBe("Otras corrientes");
    // El informe 2020-2025 los evalúa con el tramo 12; el Umpalá y el Jordán no tienen tramo asignado.
    expect(["RL-09", "RL-10"].map((c) => tramoDe(c)?.objetivos.DBO5.max)).toEqual([30, 30]);
    expect(["UP-01", "RJ-01", "QA-01", "QA-02", "PES-01"].map(tramoDe)).toEqual([null, null, null, null, null]);
    expect(corrienteDe("XX-1").orden).toBeGreaterThan(corrienteDe("PES-01").orden);
  });

  it("ordena los puntos por corriente y omite los que no tienen muestras", () => {
    expect(informe.puntos.map((p) => p.codigo)).toEqual(["RO-01", "RF-B", "XX-1"]);
    expect(informe.puntos[0]).toMatchObject({ ica7: { media: expect.closeTo(0.45, 6), muestras: 2, minimo: { fecha: "2025-08-10", valor: 0.3 } }, anteriores: [0.6], fechas: ["2025-02-10", "2025-08-10"] });
    expect(informe.anteriores).toHaveLength(1);
  });

  it("describe el ICA7 y su cambio de categoría", () => {
    const lectura = lecturaIca7(informe);
    const t = lectura.resultado.join(" ");
    expect(lectura.significado).toBe("Por lo anterior, la calidad del agua es desfavorable en 1 de 2 puntos, en categoría Mala o Muy mala.");
    expect(lectura.seguimiento).toContain("se recomienda priorizar RO-01");
    expect(t).toContain("Mala (1 punto) y Aceptable (1 punto)");
    expect(t).toContain("El ICA7 más bajo corresponde a RO-01 (Río de Oro), con 0,45, categoría Mala.");
    expect(t).toContain("Frente a 2024, 0 puntos mejoraron de categoría, 1 desmejoró y 0 se mantuvieron.");
    expect(t).toContain("1 punto no tiene ICA7");
  });

  it("describe cada índice de contaminación y los objetivos", () => {
    const [icomi, icomo, icosus, icotro] = lecturaIcos(informe).resultado;
    expect(icomi).toContain("ICOMI (mineralización): sin muestras");
    expect(icomo).toContain("Muy alta (1 punto)");
    expect(icosus).toContain("Ninguna (1 punto)");
    expect(icotro).toContain("Oligotrófico (1 punto) e Hipereutrófico (1 punto)");
    expect(lecturaObjetivos(informe).resultado).toEqual(["0 de 1 punto evaluado cumplió los objetivos de calidad de su tramo en todas las muestras.", "El parámetro con menor cumplimiento fue Demanda bioquímica de oxígeno (DBO5): 50 % de 2 muestras."]);
  });

  it("genera el Word con los cinco índices, tablas y gráfica nativa", async () => {
    const zip = await JSZip.loadAsync(await informeAguaWord(informe));
    const xml = await zip.file("word/document.xml")!.async("string");
    expect(xml).toContain("Informe anual de calidad del agua en corrientes hídricas");
    for (const t of ["ICA7", "ICOMI", "ICOMO", "ICOSUS", "ICOTRO", "Hipereutrófico", "Río Frío &lt;abajo&gt;", "1 de 2"]) expect(xml).toContain(t);
    expect(Object.keys(zip.files).some((f) => /^word\/charts\/chart.*\.xml$/.test(f))).toBe(true);
    expect(xml).not.toMatch(/undefined|NaN/);
    expect(xml).not.toContain("Municipio");
  });
});
