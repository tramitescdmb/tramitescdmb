import { describe, expect, it } from "vitest";
import { parametroDe, sumarDias } from "@/lib/red-monitoreo";
import {
  atipicos,
  CATEGORIAS_AGUA,
  categoriaAgua,
  efectoLluvia,
  hallazgos,
  leerTendencia,
  masAltos,
  mesTipico,
  porDiaSemana,
  porMesYAnio,
  resumirAnio,
  tendencia,
  type Dia,
} from "@/lib/red-monitoreo-estadistica";

const PM25 = parametroDe("AIRE", "PM25")!;
const LLUVIA = parametroDe("AIRE", "PRECIP")!;
const OD = parametroDe("MDC", "OD")!;

const serie = (desde: string, n: number, valor: (fecha: string, i: number) => number): Dia[] =>
  Array.from({ length: n }, (_, i) => {
    const fecha = sumarDias(desde, i);
    return { fecha, valor: valor(fecha, i) };
  });
const anios = (xs: number[]) => xs.map((valor, i) => ({ anio: 2018 + i, valor, n: 365 }));

describe("resumen por año y por mes", () => {
  it("descarta años incompletos y lleva la lluvia al año completo", () => {
    expect(resumirAnio(2025, 15, 14, 200, PM25, true)).toBeNull();
    expect(resumirAnio(2025, 15, 14, 300, PM25, true)?.valor).toBe(15);
    expect(resumirAnio(2025, 4, 0, 300, LLUVIA, true)?.valor).toBe(1460);
    expect(resumirAnio(2025, 9, 6, 2, OD, false)?.valor).toBe(6);
  });

  it("omite los meses con menos del 75 % de los días", () => {
    const meses = porMesYAnio(serie("2025-01-01", 45, () => 2), LLUVIA);
    expect(meses.get(2025)?.slice(0, 2)).toEqual([62, null]);
  });

  it("encuentra el mes típico solo con dos años o más de cada mes", () => {
    const alto = (f: string) => (f.slice(5, 7) === "03" ? 30 : 10);
    expect(mesTipico(porMesYAnio(serie("2024-01-01", 366, alto), PM25))).toBeNull();
    expect(mesTipico(porMesYAnio(serie("2024-01-01", 731, alto), PM25))?.indexOf(30)).toBe(2);
  });

  it("empieza la semana en lunes", () => {
    const semana = porDiaSemana(serie("2026-01-05", 140, (_, i) => (i % 7 === 6 ? 5 : 10)));
    expect(semana).toEqual([10, 10, 10, 10, 10, 10, 5]);
  });
});

describe("tendencia", () => {
  it("exige cinco años y un cambio que no sea casualidad", () => {
    expect(tendencia(anios([20, 18, 16, 14]))).toBeNull();
    expect(tendencia(anios([20, 18, 16, 14, 12, 10]))).toMatchObject({ sentido: "baja", porAnio: -2, desde: 2018, hasta: 2023 });
    expect(tendencia(anios([20, 14, 19, 15, 21, 16]))?.sentido).toBe("estable");
    expect(tendencia(anios([7, 7, 7, 7, 7, 7]))?.sentido).toBe("estable");
  });

  it("interpreta el cambio según el parámetro", () => {
    const baja = tendencia(anios([20, 18, 16, 14, 12, 10]));
    expect(leerTendencia(baja, PM25).texto).toBe("Mejora");
    expect(leerTendencia(baja, OD).texto).toBe("Empeora");
    expect(leerTendencia(baja, LLUVIA).texto).toBe("Disminuye");
    expect(leerTendencia(null, PM25).texto).toBe("Faltan años");
  });
});

describe("días fuera de lo común y lluvia", () => {
  it("marca solo los valores muy lejos de lo habitual", () => {
    const r = atipicos(serie("2026-01-01", 100, (_, i) => (i === 50 ? 90 : 10 + (i % 5))));
    expect(r.map((x) => x.fecha)).toEqual(["2026-02-20"]);
    expect(atipicos(serie("2026-01-01", 100, () => 10))).toEqual([]);
  });

  it("compara días con lluvia y sin ella", () => {
    const pm = serie("2026-01-01", 80, (_, i) => (i % 2 ? 10 : 20));
    const lluvia = serie("2026-01-01", 80, (_, i) => (i % 2 ? 5 : 0));
    expect(efectoLluvia(pm, lluvia)).toEqual({ conLluvia: 10, sinLluvia: 20, diasCon: 40, diasSin: 40 });
    expect(efectoLluvia(pm, lluvia.slice(0, 20))).toBeNull();
  });
});

describe("frases", () => {
  it("resume los hallazgos y calla las diferencias pequeñas", () => {
    const frases = hallazgos(PM25, {
      anios: [],
      tendencia: tendencia(anios([20, 18, 16, 14, 12, 10])),
      mes: [10, 12, 20, 12, 11, 11, 11, 11, 11, 11, 11, 11],
      semana: [10, 10, 10, 10, 10, 10, 9.8],
      lluvia: { conLluvia: 9, sinLluvia: 12, diasCon: 40, diasSin: 40 },
    });
    expect(frases).toEqual([
      "Entre 2018 y 2023 mejora: baja cerca de 2 µg/m³ por año.",
      "El mes más alto suele ser marzo; el mes más bajo suele ser enero. Entre el más alto y el más bajo hay 50 % de diferencia.",
      "En los días con lluvia el valor es 25 % menor que en los días sin lluvia.",
    ]);
  });
});

describe("empates", () => {
  it("nombra juntos los meses casi iguales y no destaca cuando son muchos", () => {
    expect(masAltos([19.1, 19, 18.9, 12, 12, 11])).toEqual([0, 1, 2]);
    expect(masAltos([10, 10, 10, 10, 10, 10, 8])).toEqual([]);
    const base = { anios: [], tendencia: null, mes: null, lluvia: null };
    expect(hallazgos(PM25, { ...base, semana: [10, 10, 10, 10, 10, 10, 8] })).toEqual([
      "El día de la semana más bajo suele ser el domingo. Entre el más alto y el más bajo hay 20 % de diferencia.",
    ]);
  });
});

describe("categorías del agua", () => {
  it("ubica los cortes de la escala de Oracle", () => {
    expect([0, 19.9, 20, 37, 52, 79, 100].map((v) => CATEGORIAS_AGUA[categoriaAgua(v)].nombre)).toEqual(["Pésima", "Pésima", "Inadecuada", "Dudosa", "Buena", "Óptima", "Óptima"]);
  });
});
