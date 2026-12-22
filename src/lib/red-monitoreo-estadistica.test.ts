import { describe, expect, it } from "vitest";
import { parametroDe, sumarDias } from "@/lib/red-monitoreo";
import {
  atipicos,
  CATEGORIAS_AGUA,
  categoriaAgua,
  desviaciones,
  efectoLluvia,
  excedencias,
  leerTendencia,
  masAltos,
  mesTipico,
  porDiaSemana,
  porMesYAnio,
  proporcionFina,
  resumen,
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
    expect(leerTendencia(null, PM25).texto).toBe("Sin serie suficiente");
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
    expect(efectoLluvia(pm, lluvia)).toEqual({ conLluvia: 10, sinLluvia: 20, diasCon: 40, diasSin: 40, desde: "2026-01-01", hasta: "2026-03-21" });
    expect(efectoLluvia(pm, lluvia.slice(0, 20))).toBeNull();
  });
});

describe("resumen", () => {
  it("lista los resultados y omite las diferencias pequeñas", () => {
    const datos = resumen(PM25, {
      tendencia: tendencia(anios([20, 18, 16, 14, 12, 10])),
      mes: [10, 12, 20, 12, 11, 11, 11, 11, 11, 11, 11, 11],
      semana: [10, 10, 10, 10, 10, 10, 9.8],
      lluvia: { conLluvia: 9, sinLluvia: 12, diasCon: 40, diasSin: 40, desde: "2026-01-01", hasta: "2026-03-21" },
    });
    expect(datos).toEqual([
      { etiqueta: "Tendencia 2018-2023", valor: "Mejora (−2 µg/m³ por año)" },
      { etiqueta: "Mes más alto", valor: "marzo" },
      { etiqueta: "Mes más bajo", valor: "enero" },
      { etiqueta: "Variación en días con lluvia", valor: "−25 %" },
    ]);
  });
});

describe("indicadores de seguimiento", () => {
  it("la probabilidad de la tendencia coincide con la tabla normal", () => {
    expect(tendencia(anios([20, 18, 16, 14, 12, 10]))!.p).toBeCloseTo(0.0085, 3);
    expect(tendencia(anios([7, 7, 7, 7, 7, 7]))!.p).toBeCloseTo(1, 3);
  });

  it("cuenta los días sobre el límite y el periodo continuo más largo", () => {
    const dias = serie("2025-12-30", 10, (_, i) => ([1, 2, 3, 6].includes(i) ? 40 : 20)).filter((_, i) => i !== 5);
    expect(excedencias(dias, 37)).toEqual({ anios: [{ anio: 2025, dias: 1, validos: 2 }, { anio: 2026, dias: 3, validos: 7 }], racha: { dias: 3, desde: "2025-12-31" } });
    expect(excedencias(serie("2026-01-01", 5, () => 37), 37).racha).toBeNull();
  });

  it("un día sin dato corta el periodo continuo", () => {
    const dias = serie("2026-01-01", 5, () => 40).filter((d) => d.fecha !== "2026-01-03");
    expect(excedencias(dias, 37).racha).toEqual({ dias: 2, desde: "2026-01-01" });
  });

  it("compara cada mes con los años anteriores", () => {
    const meses = porMesYAnio(serie("2022-01-01", 1461, (f) => (f.startsWith("2025") ? 15 : 10)), PM25);
    const r = desviaciones(meses);
    expect(r).toHaveLength(12);
    expect(r[0]).toEqual({ anio: 2025, mes: 0, valor: 15, historico: 10, cambio: 0.5 });
    expect(desviaciones(porMesYAnio(serie("2024-01-01", 700, () => 10), PM25))).toEqual([]);
  });

  it("calcula la proporción de PM2.5 con los días que tienen ambas mediciones", () => {
    const fina = serie("2025-01-01", 120, () => 10);
    expect(proporcionFina(fina, serie("2025-01-01", 100, () => 25))).toEqual([{ anio: 2025, valor: 40, n: 100 }]);
    expect(proporcionFina(fina, serie("2025-01-01", 60, () => 25))).toEqual([]);
  });
});

describe("empates", () => {
  it("nombra juntos los meses casi iguales y no destaca cuando son muchos", () => {
    expect(masAltos([19.1, 19, 18.9, 12, 12, 11])).toEqual([0, 1, 2]);
    expect(masAltos([10, 10, 10, 10, 10, 10, 8])).toEqual([]);
    expect(resumen(PM25, { tendencia: null, mes: null, lluvia: null, semana: [10, 10, 10, 10, 10, 10, 8] })).toEqual([{ etiqueta: "Día más bajo", valor: "domingo" }]);
  });
});

describe("categorías del agua", () => {
  it("ubica los cortes de la escala de Oracle", () => {
    expect([0, 19.9, 20, 37, 52, 79, 100].map((v) => CATEGORIAS_AGUA[categoriaAgua(v)].nombre)).toEqual(["Pésima", "Pésima", "Inadecuada", "Dudosa", "Buena", "Óptima", "Óptima"]);
  });
});
