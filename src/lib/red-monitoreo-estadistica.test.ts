import { describe, expect, it } from "vitest";
import { parametroDe, sumarDias } from "@/lib/red-monitoreo";
import {
  proporcionMismosMeses,
  puntajesZ,
  agruparNiveles,
  atipicos,
  CATEGORIAS_AGUA,
  categoriaAgua,
  colaChi2,
  desviaciones,
  desviacionesConjuntas,
  efectoLluvia,
  excedencias,
  friedman,
  kruskalWallis,
  lluviaReciente,
  leerTendencia,
  mannWhitney,
  masAltos,
  mesTipico,
  porDiaSemana,
  porMesYAnio,
  promediarMeses,
  proporcionFina,
  resumen,
  resumirAnio,
  semanasCompletas,
  tendencia,
  tendenciaRegional,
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

describe("todas las estaciones", () => {
  it("una estación nueva con valores altos no se toma como aumento", () => {
    const sin = tendenciaRegional([anios([20, 18, 16, 14, 12, 10])])!;
    const con = tendenciaRegional([anios([20, 18, 16, 14, 12, 10]), anios([90]).map((a) => ({ ...a, anio: 2023 }))])!;
    expect(con).toEqual(sin);
  });

  it("dos estaciones iguales no aportan más evidencia que una", () => {
    const xs = anios([20, 17, 18, 14, 15, 10, 11, 8]);
    const una = tendenciaRegional([xs])!;
    const dos = tendenciaRegional([xs, xs])!;
    expect(dos.s).toBe(2 * una.s);
    expect(dos.varianza).toBeCloseTo(4 * una.varianza, 6);
    expect(dos.porAnio).toBeCloseTo(una.porAnio, 6);
  });

  it("estaciones con cambios opuestos no dan tendencia común", () => {
    expect(tendenciaRegional([anios([20, 18, 16, 14, 12, 10]), anios([10, 12, 14, 16, 18, 20])])?.sentido).toBe("estable");
    expect(tendenciaRegional([anios([20, 18])])).toBeNull();
  });

  it("promedia los meses y compara cada estación con su propia historia", () => {
    const vieja = porMesYAnio(serie("2022-01-01", 1461, (f) => (f.startsWith("2025") ? 15 : 10)), PM25);
    const nueva = porMesYAnio(serie("2025-01-01", 365, () => 95), PM25);
    expect(promediarMeses([vieja, nueva]).get(2025)?.[0]).toBe(55);
    expect(desviacionesConjuntas([vieja, nueva])[0]).toEqual({ anio: 2025, mes: 0, valor: 15, historico: 10, cambio: 0.5 });
    expect(desviacionesConjuntas([nueva])).toEqual([]);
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
    expect(efectoLluvia(pm, lluvia)).toEqual({ conLluvia: 10, sinLluvia: 20, diasCon: 40, diasSin: 40, desde: "2026-01-01", hasta: "2026-03-21", p: expect.closeTo(0, 6), u: 0, z: expect.any(Number), superioridad: 0 });
    expect(efectoLluvia(pm, lluvia.slice(0, 20))).toBeNull();
  });
});

describe("resumen", () => {
  it("lista los resultados y omite las diferencias pequeñas", () => {
    const datos = resumen(PM25, {
      tendencia: tendencia(anios([20, 18, 16, 14, 12, 10])),
      mes: [10, 12, 20, 12, 11, 11, 11, 11, 11, 11, 11, 11],
      semana: [10, 10, 10, 10, 10, 10, 9.8],
      lluvia: { conLluvia: 9, sinLluvia: 12, diasCon: 40, diasSin: 40, desde: "2026-01-01", hasta: "2026-03-21", p: 0, u: 0, z: -7, superioridad: 0 },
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
    expect(excedencias(dias, 37)).toMatchObject({ anios: [{ anio: 2025, dias: 1, validos: 2 }, { anio: 2026, dias: 3, validos: 7 }], racha: { dias: 3, desde: "2025-12-31" } });
    expect(excedencias(dias, 37)).toMatchObject({ porMes: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], repite: { dias: 2, de: 4 } });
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
    expect(proporcionFina(fina, serie("2025-01-01", 100, () => 25))).toMatchObject([{ anio: 2025, valor: 40, n: 100, fina: 10, total: 25 }]);
    expect(proporcionFina(fina, serie("2025-01-01", 60, () => 25))).toEqual([]);
  });

  it("compara la proporción de dos años solo con los meses que tienen los dos", () => {
    // 2024 completo, con la mitad en enero a junio y el 80 % después; 2025 solo de julio a diciembre.
    const alta = (f: string) => (Number(f.slice(5, 7)) <= 6 ? 10 : 16);
    const fina = [...serie("2024-01-01", 366, () => 0).map((d) => ({ ...d, valor: alta(d.fecha) })), ...serie("2025-07-01", 184, () => 16)];
    const filas = proporcionFina(fina, fina.map((d) => ({ ...d, valor: 20 })));
    expect(Math.round(filas[0].valor)).toBe(65);
    expect(proporcionMismosMeses(filas)).toMatchObject({ meses: [6, 7, 8, 9, 10, 11], anios: [{ anio: 2024, valor: 80 }, { anio: 2025, valor: 80 }] });
    expect(proporcionMismosMeses(filas.slice(0, 1))).toBeNull();
  });

  it("no señala como atípicos los días altos normales de una concentración", () => {
    // Lognormal: cuantiles regulares de una distribución asimétrica.
    const dias = serie("2020-01-01", 1000, () => 0).map((d, i) => ({ ...d, valor: Math.exp(2.5 + 0.6 * Math.tan(1.3 * (2 * ((i + 0.5) / 1000) - 1)) / 1.4) }));
    expect(puntajesZ(dias, { logaritmo: true }).filter((d) => d.z >= 3.5).length).toBeLessThan(puntajesZ(dias).filter((d) => d.z >= 3.5).length);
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
  it("ubica los cortes de la escala del IDEAM", () => {
    expect([0, 0.25, 0.254, 0.26, 0.5, 0.51, 0.7, 0.71, 0.9, 0.91, 1].map((v) => CATEGORIAS_AGUA[categoriaAgua(v)].nombre)).toEqual(
      ["Muy mala", "Muy mala", "Muy mala", "Mala", "Mala", "Regular", "Regular", "Aceptable", "Aceptable", "Buena", "Buena"],
    );
  });
});

describe("pruebas de comparación", () => {
  // Valores de referencia de tablas de chi cuadrado y de scipy.stats.
  it("calcula la cola de la chi cuadrado", () => {
    expect(colaChi2(19.675, 11)).toBeCloseTo(0.05, 4);
    expect(colaChi2(12.592, 6)).toBeCloseTo(0.05, 4);
    expect(colaChi2(3.841, 1)).toBeCloseTo(0.05, 4);
    expect(colaChi2(5000, 6)).toBe(0);
    expect(colaChi2(0, 6)).toBe(1);
  });

  it("Kruskal-Wallis distingue grupos separados y exige tres datos de cada uno", () => {
    expect(kruskalWallis([[1, 2, 3], [4, 5, 6], [7, 8, 9]])?.p).toBeCloseTo(0.02732, 4);
    expect(kruskalWallis([[1, 1, 1], [1, 1, 1]])?.p).toBe(1);
    expect(kruskalWallis([[1, 2, 3], [4, 5]])).toBeNull();
  });

  it("Friedman compara dentro de cada semana", () => {
    const semanas = Array.from({ length: 12 }, (_, i) => [5, 5, 5, 5, 5, 4, 3].map((x) => x + i));
    expect(friedman(semanas)!.p).toBeLessThan(0.001);
    expect(friedman(semanas.slice(0, 9))).toBeNull();
    expect(friedman(semanas.map(() => [1, 1, 1]))?.p).toBe(1);
  });

  it("Mann-Whitney no ve diferencia entre grupos iguales", () => {
    expect(mannWhitney([1, 2, 3, 4, 5], [1, 2, 3, 4, 5]).p).toBeCloseTo(1, 1);
    expect(mannWhitney([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]).p).toBeCloseTo(0.01219, 3);
  });

  it("toma solo semanas completas de lunes a domingo", () => {
    expect(semanasCompletas(serie("2026-01-07", 14, (_, i) => i))).toEqual([[5, 6, 7, 8, 9, 10, 11]]);
  });
});

describe("agrupamiento de estaciones", () => {
  it("separa tres niveles y no agrupa pocas estaciones", () => {
    expect(agruparNiveles([30, 31, 10, 11, 20, 21])).toEqual([2, 2, 0, 0, 1, 1]);
    expect(agruparNiveles([1, 2, 3, 4, 5])).toBeNull();
    expect(agruparNiveles([5, 5, 5, 5, 5, 5])).toBeNull();
  });

  it("usa el logaritmo cuando los valores difieren en órdenes de magnitud", () => {
    expect(agruparNiveles([1, 2, 100, 200, 10000, 20000])).toEqual([0, 0, 1, 1, 2, 2]);
  });
});

describe("lluvia reciente", () => {
  const octubres = (estacionId: string, valores: Record<number, number>) => Object.entries(valores).map(([anio, valor]) => ({ estacionId, mes: `${anio}-10`, valor }));

  it("compara cada estación con su propio promedio y deja por fuera las que no tienen historia", () => {
    const r = lluviaReciente([...octubres("A", { 2023: 100, 2024: 100, 2025: 100, 2026: 150 }), ...octubres("NUEVA", { 2026: 900 }), ...octubres("RETIRADA", { 2001: 50, 2002: 50, 2003: 50 })], "1979-01-01")!;
    expect(r.ultimo).toEqual({ anio: 2026, mes: 9, valor: 525, estaciones: 2 });
    expect(r.meses).toEqual([{ anio: 2026, mes: 9, valor: 150, historico: 100, cambio: 0.5, estaciones: 1 }]);
    expect(r.estaciones).toEqual([
      { estacionId: "NUEVA", valor: 900, historico: null },
      { estacionId: "A", valor: 150, historico: 100 },
    ]);
  });

  it("no muestra meses anteriores al periodo", () => {
    expect(lluviaReciente(octubres("A", { 2023: 100 }), "2026-01-01")).toBeNull();
    expect(lluviaReciente([], "2026-01-01")).toBeNull();
  });
});
