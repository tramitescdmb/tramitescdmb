import { describe, expect, it } from "vitest";
import type { EstacionRed } from "./red-monitoreo-datos";
import { archivoSemana, componerSemana, contaminanteSemana, estacionesSemana, numeroReporte, periodoSemana, semanaDe, ultimaSemana } from "./red-monitoreo-semanal";

const estacion = (codigo: string, nombre: string, latitud: number): EstacionRed => ({ id: `AIRE:${codigo}`, red: "AIRE", codigo, nombre, tipo: null, municipio: null, latitud, longitud: -73.1 });
const SEMANA = { desde: "2026-12-14", hasta: "2026-12-20" };
const PM25 = contaminanteSemana("PM25");

/** Reporte semanal R253 del SVCA. */
const R253 = [
  { e: estacion("45", "Piedecuesta", 6.99), valores: [9.58, 11.05, 11.27, 12.5, 13.87, 14.64, 15.36], ica: [42, 46, 46, 51, 53, 55, 55] },
  { e: estacion("44", "Club Unión", 7.11), valores: [9.53, 11.25, 11.09, 12.58, 13.56, 13.48, 16.23], ica: [42, 46, 46, 51, 53, 51, 57] },
  { e: estacion("43", "Colegio Gaitán", 7.13), valores: [13.56, 16.66, 16.22, 15.98, 18.26, 16.96, 20.12], ica: [53, 59, 57, 57, 61, 59, 65] },
  { e: estacion("42", "Hospital Norte", 7.15), valores: [10.85, 14.64, 11.19, 14.55, 15.04, 14.77, 17.75], ica: [46, 55, 46, 55, 55, 55, 61] },
];

describe("reporte semanal", () => {
  it("toma la semana de lunes a domingo y la última completa", () => {
    for (const d of ["2026-12-14", "2026-12-17", "2026-12-20"]) expect(semanaDe(d)).toEqual(SEMANA);
    expect(ultimaSemana("2026-12-20")).toEqual(SEMANA);
    expect(ultimaSemana("2026-10-31")).toEqual({ desde: "2026-10-19", hasta: "2026-10-25" });
  });

  it("sigue la numeración y el nombre de archivo del SVCA", () => {
    expect(numeroReporte("PM25", "2026-12-14")).toBe(253);
    expect(numeroReporte("PM25", "2026-10-19")).toBe(245);
    expect(numeroReporte("PM25", "2020-01-06")).toBeNull();
    expect(numeroReporte("PM10", "2026-12-14")).toBeNull();
    expect(archivoSemana(PM25, 253, SEMANA)).toBe("R0253.I2026-12-14-F2026-12-20");
    expect(archivoSemana(contaminanteSemana("PM10"), null, SEMANA)).toBe("PM10.I2026-12-14-F2026-12-20");
  });

  it("escribe el periodo", () => {
    expect(periodoSemana(SEMANA)).toBe("14 al 20 de diciembre de 2026");
    expect(periodoSemana(semanaDe("2026-10-01"))).toBe("28 de septiembre al 4 de octubre de 2026");
    expect(periodoSemana(semanaDe("2026-01-01"))).toBe("29 de diciembre de 2025 al 4 de enero de 2026");
  });

  it("da el mismo ICA del aire del reporte R253 y numera de sur a norte", () => {
    const filas = R253.flatMap(({ e, valores }) => valores.map((valor, i) => ({ estacionId: e.id, fecha: `2026-12-${14 + i}`, valor })));
    const r = componerSemana(PM25, SEMANA, [...R253].reverse().map((x) => x.e), filas);
    expect(r).toMatchObject({ numero: 253, limite: 37 });
    expect(r.estaciones.map((e) => [e.numero, e.nombre])).toEqual(R253.map(({ e }, i) => [i + 1, e.nombre]));
    expect(r.estaciones.map((e) => e.dias.map((d) => d.ica))).toEqual(R253.map((x) => x.ica));
    expect(r.estaciones[0].nota).toContain("acreditación");
  });

  it("deja como no disponible el día sin dato y omite las estaciones retiradas", () => {
    const r = componerSemana(PM25, SEMANA, [R253[0].e], []);
    expect(r.estaciones[0].dias).toHaveLength(7);
    expect(r.estaciones[0].dias[0]).toEqual({ fecha: "2026-12-14", valor: null, ica: null, categoria: null });
    const serie = (id: string, desde: string, hasta: string) => ({ estacionId: id, parametro: "PM25", desde, hasta, registros: 1 });
    const series = [serie("AIRE:45", "2022-09-01", "2026-11-30"), serie("AIRE:44", "2010-01-01", "2020-01-01"), serie("AIRE:43", "2027-01-01", "2027-02-01")];
    expect(estacionesSemana(R253.map((x) => x.e), series, "PM25", SEMANA).map((e) => e.codigo)).toEqual(["45"]);
  });
});
