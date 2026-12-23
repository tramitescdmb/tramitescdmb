import { describe, expect, it } from "vitest";
import { parametroDe } from "@/lib/red-monitoreo";
import { comentarioConsulta, comentarioEstado, comentarioNiveles, comentarioRios, comentarioTableroAgua, comentarioTableroAire, comentarioTableroLluvia, lapso, nombreCorto, type Apartado } from "@/lib/red-monitoreo-comentarios";
import type { ResumenSerie } from "@/lib/red-monitoreo-resumen";

/** El texto corrido, sin las marcas de la cifra principal. */
const textoDe = (xs: Apartado[]) => xs.map((a) => [a.texto, ...(a.puntos ?? []).map((p) => p.join(": "))].join("\n").replaceAll("**", "")).join("\n");

const PM25 = parametroDe("AIRE", "PM25")!;
const nombre = (id: string) => id;
const MES = { desde: "2026-10-01", hasta: "2026-10-31" };
const serie = (estacionId: string, x: Partial<ResumenSerie> = {}): ResumenSerie => ({
  estacionId,
  n: 31,
  media: 15,
  mediana: 15,
  suma: 465,
  minimo: 5,
  maximo: 30,
  fechaMinimo: "2026-10-02",
  fechaMaximo: "2026-10-20",
  sobre: 0,
  conLluvia: 0,
  menorQue: 0,
  ...x,
});
const consulta = (resumen: ResumenSerie[], x = {}) => textoDe(comentarioConsulta({ p: PM25, rango: MES, muestreo: false, resumen, cambios: [], nombre, ...x }));

describe("comentario técnico", () => {
  it("nombra el punto de agua por su código y la estación sin prefijo ni municipio", () => {
    expect(nombreCorto({ red: "MDC", codigo: "RO-01 ", nombre: "Río de Oro, puente" })).toBe("RO-01");
    expect(nombreCorto({ red: "AIRE", codigo: "44", nombre: "ESTACION CLUB UNION - BUCARAMANGA" })).toBe("Club Union");
  });

  it("no repite el mes ni el año del intervalo", () => {
    expect(lapso({ desde: "2026-01-18", hasta: "2026-01-19" })).toBe("18 al 19 de enero de 2026");
    expect(lapso({ desde: "2026-01-28", hasta: "2026-02-03" })).toBe("28 de enero al 3 de febrero de 2026");
    expect(lapso({ desde: "2025-12-28", hasta: "2026-01-03" })).toBe("28 de diciembre de 2025 al 3 de enero de 2026");
  });

  it("cuenta las excedencias y no redondea el máximo hasta el límite", () => {
    const t = consulta([serie("A", { sobre: 1, maximo: 37.04 }), serie("B", { media: 10 })]);
    expect(t).toContain("superó el límite de 37 µg/m³ en 1 de 62 días válidos, sumadas las estaciones (2 %): A (1)");
    expect(t).toContain("37,04 µg/m³, en A, el 20 de octubre de 2026");
    expect(t).toContain("La media más alta se presentó en A, con 15 µg/m³, y la más baja en B, con 10 µg/m³.");
  });

  it("deja fuera de la comparación a las estaciones con menos del 75 % de los días", () => {
    const t = consulta([serie("A"), serie("B", { media: 12 }), serie("C", { media: 50, n: 10 })]);
    expect(t).toContain("La media más alta se presentó en A");
    expect(t).toContain("C (10 días) no alcanza el 75 % de los días y no entra en la comparación.");
    expect(consulta([serie("A", { n: 5 }), serie("B", { n: 6 })])).toContain("Ninguna de las 2 estaciones tiene dato válido en el 75 % de los días");
  });

  it("compara con el mismo periodo del año anterior", () => {
    expect(consulta([serie("A")], { cambios: [{ estacionId: "A", antes: 20, ahora: 15 }] })).toContain("la media en A disminuyó de 20 a 15 µg/m³ (−25 %).");
    expect(consulta([serie("A"), serie("B")], { cambios: [{ estacionId: "A", antes: 10, ahora: 15 }, { estacionId: "B", antes: 15, ahora: 15 }] })).toContain("aumentó en 1 y varió menos del 5 % en 1 de las 2 estaciones comparables. El mayor cambio fue el de A, de 10 a 15 µg/m³ (+50 %).");
  });

  it("en el agua usa la mediana, su categoría y los resultados bajo el límite de detección", () => {
    const ICA7 = parametroDe("MDC", "ICA7")!;
    const t = consulta([serie("RO-01", { n: 2, mediana: 0.34, minimo: 0.3, maximo: 0.38, menorQue: 1 })], { p: ICA7, muestreo: true });
    expect(t).toContain("una mediana de 0,34, categoría Mala.");
    expect(t).toContain("Hay 1 resultado por debajo del límite de detección (50 %)");
    expect(t).toContain("Con menos de tres muestras");
  });

  it("en el estado de la red dice qué estación no alcanza el 75 %, cuánto se interrumpió y qué meses faltan", () => {
    const tramos = [
      { desde: "2026-09-01", hasta: "2026-09-30", etiqueta: "sep 26", dias: 30 },
      { desde: "2026-10-01", hasta: "2026-10-31", etiqueta: "oct 26", dias: 31 },
    ];
    const t = textoDe(comentarioEstado({
      p: PM25,
      rango: { desde: "2026-09-01", hasta: "2026-10-31" },
      tramos,
      filas: [
        { estacionId: "A", total: 1, tramos: [1, 1], parciales: 0, interrupcion: null },
        { estacionId: "B", total: 0.4918, tramos: [1, 0], parciales: 4, interrupcion: { desde: "2026-10-01", hasta: "2026-10-31", dias: 31 } },
      ],
      detenidas: [],
      nombre,
    }));
    expect(t).toContain("1 de 2 estaciones tienen dato válido de PM2.5");
    expect(t).toContain("B (49 %) no lo alcanza");
    expect(t).toContain("sin dato válido desde el 1 de octubre de 2026 (31 días hasta el final del periodo)");
    expect(t).toContain("Sin ningún dato válido: B, en octubre de 2026.");
    expect(t).toContain("Se descartaron 4 días por tener menos de 18 horas de medición.");
  });

  it("compara el límite anual solo con un periodo de un año", () => {
    const estaciones = [{ clave: "A", cuentas: [300, 50, 0, 0, 0, 0], n: 350, promedio: 16, completa: true, sobre: 0, maximo: { valor: 36, fecha: "2026-02-01" } }];
    const datos = { p: PM25, dias: 350, sobre: 0, estaciones, nombre };
    const anual = textoDe(comentarioTableroAire({ ...datos, rango: { desde: "2025-11-01", hasta: "2026-10-31" } }));
    expect(anual).toContain("ICA del aire por PM2.5 estuvo en categoría Buena en 300 de 350 días válidos (86 %); en Aceptable, 50 días.");
    expect(anual).toContain("exigible desde 2030");
    expect(textoDe(comentarioTableroAire({ ...datos, rango: MES }))).not.toContain("límite anual");
  });

  it("resume el ICA7 de los puntos y compara los dos últimos años", () => {
    const t = textoDe(comentarioTableroAgua({ puntos: [{ estacionId: "A", valor: 0.3, muestras: 2 }, { estacionId: "B", valor: 0.8, muestras: 1 }], anios: [{ anio: "2025", cuentas: [0, 2, 0, 0, 0] }, { anio: "2026", cuentas: [0, 1, 0, 1, 0] }], nombre }));
    expect(t).toContain("La mediana más baja es la de A (0,30) y la más alta la de B (0,80).");
    expect(t).toContain("En 2026, 1 de 2 puntos quedaron en Mala o Muy mala (50 %); en 2025 fueron 2 de 2 (100 %).");
  });

  it("dice cuánto llovió el último mes frente a su promedio histórico", () => {
    const base = { meses: null, anios: [], porEstacion: [], totales: [], nombre };
    const mes = { anio: 2026, mes: 9, valor: 90, historico: 120, cambio: -0.25, estaciones: 30 };
    expect(textoDe(comentarioTableroLluvia({ ...base, reciente: { ultimo: { anio: 2026, mes: 9, valor: 90, estaciones: 30 }, meses: [mes], estaciones: [] } }))).toBe(
      "En octubre de 2026, último mes con datos, la precipitación media fue de 90 mm en 30 estaciones. Es 25 % menor que el promedio histórico del mes (120 mm).",
    );
    expect(textoDe(comentarioTableroLluvia({ ...base, reciente: { ultimo: { anio: 2026, mes: 9, valor: 95, estaciones: 33 }, meses: [mes], estaciones: [] } }))).toContain("En las 30 que tienen historia suficiente fue de 90 mm, 25 % menor que el promedio histórico");
  });

  it("resume lluvia, niveles y ríos sin inventar cuando no hay datos", () => {
    expect(comentarioTableroLluvia({ meses: null, anios: [], porEstacion: [], totales: [], nombre })).toEqual([]);
    expect(textoDe(comentarioNiveles({ lista: [], rango: MES, nombre }))).toMatch(/^Del 1 al 31 de octubre de 2026, ninguna media móvil/);
    expect(comentarioRios({ p: parametroDe("MDC", "OD")!, puntos: [], cambio: null, parametros: [], filas: [] })).toEqual([]);
    const rio = comentarioRios({ p: parametroDe("MDC", "OD")!, puntos: [], cambio: null, parametros: [{ nombre: "Oxígeno disuelto" }], filas: [{ codigo: "RO-01", celdas: [{ cumplen: 0, total: 4 }] }, { codigo: "RO-02", celdas: [{ cumplen: 2, total: 4 }] }] });
    expect(textoDe(rio)).toBe("El objetivo de calidad que menos se cumple es el de oxígeno disuelto, con 2 de 8 muestras (25 %); en RO-01 no lo cumple ninguna.");
  });
});
