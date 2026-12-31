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
    expect(t).toContain("El promedio más alto se presentó en A, con 15 µg/m³, y el más bajo en B, con 10 µg/m³.");
  });

  it("deja fuera de la comparación a las estaciones con menos del 75 % de los días", () => {
    const t = consulta([serie("A"), serie("B", { media: 12 }), serie("C", { media: 50, n: 10 })]);
    expect(t).toContain("El promedio más alto se presentó en A");
    expect(t).toContain("C (10 días) no alcanza el 75 % de los días y no se incluye en la comparación.");
    expect(consulta([serie("A", { n: 5 }), serie("B", { n: 6 })])).toContain("Ninguna de las 2 estaciones tiene dato válido en el 75 % de los días");
  });

  it("compara con el mismo periodo del año anterior", () => {
    expect(consulta([serie("A")], { cambios: [{ estacionId: "A", antes: 20, ahora: 15 }] })).toContain("el promedio en A disminuyó de 20 a 15 µg/m³ (−25 %).");
    expect(consulta([serie("A"), serie("B")], { cambios: [{ estacionId: "A", antes: 10, ahora: 15 }, { estacionId: "B", antes: 15, ahora: 15 }] })).toContain("aumentó en 1 y varió menos del 5 % en 1 de las 2 estaciones comparables. El mayor cambio fue el de A, de 10 a 15 µg/m³ (+50 %).");
  });

  it("en el agua usa la mediana, su categoría y los resultados bajo el límite de detección", () => {
    const ICA7 = parametroDe("MDC", "ICA7")!;
    const t = consulta([serie("RO-01", { n: 2, mediana: 0.34, minimo: 0.3, maximo: 0.38, menorQue: 1 })], { p: ICA7, muestreo: true });
    expect(t).toContain("una mediana (valor central) de 0,34, categoría Mala.");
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
    expect(anual).toContain("La concentración más alta fue 36 µg/m³, en A, el 1 de febrero de 2026, por debajo del límite de 37 µg/m³.");
    expect(anual).toContain("que será obligatorio a partir de 2030");
    expect(textoDe(comentarioTableroAire({ ...datos, rango: MES }))).not.toContain("límite anual");
  });

  it("resume el ICA7 de los puntos y compara los dos últimos años", () => {
    const t = textoDe(comentarioTableroAgua({ puntos: [{ estacionId: "A", valor: 0.3, muestras: 2 }, { estacionId: "B", valor: 0.8, muestras: 1 }], anios: [{ anio: "2025", cuentas: [0, 2, 0, 0, 0] }, { anio: "2026", cuentas: [0, 1, 0, 1, 0] }], nombre }));
    expect(t).toContain("El punto con el ICA7 más bajo es A (0,30, Mala) y el más alto, B (0,80, Aceptable).");
    expect(t).toContain("En 2026, 1 de 2 puntos se clasificaron en Mala o Muy mala (50 %); en 2025 fueron 2 de 2 (100 %).");
  });

  it("dice cuánto llovió el último mes frente a los años anteriores", () => {
    const base = { meses: null, anios: [], porEstacion: [], totales: [], nombre };
    const mes = { anio: 2026, mes: 9, valor: 90, historico: 120, cambio: -0.25, estaciones: 30 };
    expect(textoDe(comentarioTableroLluvia({ ...base, reciente: { ultimo: { anio: 2026, mes: 9, valor: 90, estaciones: 30 }, meses: [mes], estaciones: [] } }))).toBe(
      "La lluvia de octubre de 2026 es 25 % menor que el promedio de ese mes en los años anteriores (120 mm).",
    );
    expect(textoDe(comentarioTableroLluvia({ ...base, reciente: { ultimo: { anio: 2026, mes: 9, valor: 95, estaciones: 33 }, meses: [mes], estaciones: [] } }))).toContain("en las 30 estaciones con historia suficiente (90 mm), es 25 % menor que el promedio de ese mes en los años anteriores");
  });

  it("no compara como año extremo uno medido por muy pocas estaciones", () => {
    const anios = [
      { anio: 2010, valor: 2500, estaciones: 3 },
      { anio: 2023, valor: 900, estaciones: 30 },
      { anio: 2024, valor: 1400, estaciones: 36 },
      { anio: 2025, valor: 1100, estaciones: 36 },
    ];
    const t = textoDe(comentarioTableroLluvia({ meses: null, anios, porEstacion: [], totales: [], nombre }));
    expect(t).toContain("Entre los años medidos por 18 estaciones o más, el más lluvioso fue 2024");
    expect(t).not.toContain("2010");
    expect(textoDe(comentarioTableroLluvia({ meses: null, anios: anios.slice(0, 3), porEstacion: [], totales: [], nombre }))).not.toContain("lluvioso");
  });

  it("encadena el resultado con lo que significa y lo que procede", () => {
    const [sobre] = comentarioConsulta({ p: PM25, rango: MES, muestreo: false, resumen: [serie("A", { sobre: 2, maximo: 50 })], cambios: [], nombre }).filter((a) => a.tono);
    expect(sobre.significado).toBe("Por lo anterior, en esos días PM2.5 no cumplió el límite de la Resolución 2254 de 2017.");
    expect(sobre.seguimiento).toMatch(/^En consecuencia, se recomienda verificar en la estación/);
    const [bien] = comentarioConsulta({ p: PM25, rango: MES, muestreo: false, resumen: [serie("A")], cambios: [], nombre }).filter((a) => a.tono);
    expect(bien.significado).toBe("Por lo anterior, PM2.5 cumplió el límite de la Resolución 2254 de 2017 en los días con dato válido.");
  });

  it("resume lluvia, niveles y ríos sin inventar cuando no hay datos", () => {
    expect(comentarioTableroLluvia({ meses: null, anios: [], porEstacion: [], totales: [], nombre })).toEqual([]);
    expect(textoDe(comentarioNiveles({ lista: [], rango: MES, nombre }))).toMatch(/^Del 1 al 31 de octubre de 2026, ninguna estación/);
    expect(comentarioRios({ p: parametroDe("MDC", "OD")!, puntos: [], parametros: [], filas: [] })).toEqual([]);
    const rio = comentarioRios({ p: parametroDe("MDC", "OD")!, puntos: [], parametros: [{ nombre: "Oxígeno disuelto" }], filas: [{ codigo: "RO-01", celdas: [{ cumplen: 0, total: 4 }] }, { codigo: "RO-02", celdas: [{ cumplen: 2, total: 4 }] }] });
    expect(textoDe(rio)).toBe("El objetivo de calidad con menor cumplimiento es el de oxígeno disuelto, con 2 de 8 muestras (25 %); en RO-01 ninguna muestra lo cumple.");
  });
});
