import { compararEstaciones, filtrarSismos, leerFiltrosSismos, porAnio, porEstacion, porMagnitud, porProfundidad } from "@/lib/red-monitoreo-sismos-analisis";
import { describe, expect, it } from "vitest";
import { csvSismos, epicentroDe, estacionesDe, GRAVEDAD, leerEnvio, lugarEnEspanol, nivelDe, rangoSismos, sismosDe, sismosPorMes } from "@/lib/red-monitoreo-sismos";
import { ordenarSismos } from "@/lib/red-monitoreo-sismos-orden";

const estacion = (codigo: string, latitud: number, longitud: number, ultimo: string | null = "2026-12-30T14:40:00Z", red = "OS") => ({ codigo, red, latitud, longitud, lugar: codigo, ultimo });
const sismo = (id: string, fecha: string, lecturas: { estacion: string; pga: number; ruido: number }[], latitud = 6.75, longitud = -73.02) => ({ id, fecha, magnitud: 4.3, tipo: "mb", latitud, longitud, profundidad: 150, lugar: "5 km W of Cepitá, Colombia", lecturas });

const envio = leerEnvio({
  generado: "2026-12-30T14:45:00Z",
  desde: "2024-01-01",
  estaciones: [estacion("CDMB", 7.1188, -73.1192), estacion("VNAZ", 7.1345, -73.1327), estacion("LMES", 6.8974, -73.036, "2026-12-20T16:09:00Z"), estacion("LEJOS", 4.6, -74.08), { codigo: "<b>", red: "OS", latitud: 7, longitud: -73 }],
  sismos: [
    sismo("us1", "2026-12-29T08:50:21Z", [{ estacion: "CDMB", pga: 3.1, ruido: 0.2 }, { estacion: "VNAZ", pga: 1, ruido: 0.1 }, { estacion: "LMES", pga: 9, ruido: 8 }]),
    // Una sola estación no basta.
    sismo("us2", "2026-11-02T07:57:28Z", [{ estacion: "CDMB", pga: 5, ruido: 0.4 }, { estacion: "VNAZ", pga: 0.5, ruido: 0.4 }]),
    sismo("us3", "2025-01-02T00:00:00Z", [], 7.58, -73.04),
    { ...sismo("us4", "2026-12-01T00:00:00Z", []), magnitud: "4" },
  ],
})!;

describe("sismos de la jurisdicción", () => {
  it("no acepta un envío sin forma ni datos sueltos inválidos", () => {
    expect(leerEnvio(null)).toBeNull();
    expect(leerEnvio({ generado: "ayer", estaciones: [], sismos: [] })).toBeNull();
    expect(envio.estaciones.map((e) => e.codigo)).toEqual(["CDMB", "VNAZ", "LMES", "LEJOS"]);
    expect(envio.sismos.map((s) => s.id)).toEqual(["us1", "us2", "us3"]);
  });

  it("muestra solo las estaciones de los 13 municipios y dice cuáles tienen señal", () => {
    const estaciones = estacionesDe(envio);
    expect(estaciones.map((e) => [e.codigo, e.municipio, e.transmite])).toEqual([["CDMB", "Bucaramanga", true], ["VNAZ", "Bucaramanga", true], ["LMES", "Piedecuesta", false]]);
    expect(estaciones[0]!.propietario).toContain("Observatorio");
  });

  it("cuenta los sismos que se distinguen del ruido o con epicentro en la jurisdicción", () => {
    const estaciones = estacionesDe(envio);
    const todos = sismosDe(envio, estaciones);
    expect(todos.map((s) => [s.id, s.maxima?.estacion ?? null, s.epicentro])).toEqual([["us1", "CDMB", null], ["us3", null, "Suratá"]]);
    expect(epicentroDe(todos[0]!)).toBe("epicentro fuera de la jurisdicción, 5 km al occidente de Cepitá");
    expect(epicentroDe(todos[1]!)).toContain("epicentro en Suratá");
    // Con un municipio solo cuentan sus estaciones: en Piedecuesta el primero no pasa del ruido.
    expect(sismosDe(envio, estaciones, { municipio: "Piedecuesta" })).toEqual([]);
    expect(sismosDe(envio, estaciones, { inicio: rangoSismos({ periodo: "30" }, envio).inicio }).map((s) => s.id)).toEqual(["us1"]);
    expect(sismosDe(envio, estaciones, { soloDentro: true }).map((s) => s.id)).toEqual(["us3"]);
  });

  it("filtra por las fechas pedidas sin salirse de las que tienen datos", () => {
    expect(rangoSismos({ periodo: "x" }, envio)).toMatchObject({ clave: "365", desde: "2025-12-30", hasta: "2026-12-30" });
    const libre = rangoSismos({ desde: "2025-01-01", hasta: "2025-01-01" }, envio);
    expect(libre.clave).toBeNull();
    // El sismo de las 00:00 del 2 de enero en hora universal fue el 1 en Colombia.
    expect(sismosDe(envio, estacionesDe(envio), { inicio: libre.inicio, fin: libre.fin }).map((s) => s.id)).toEqual(["us3"]);
    expect(rangoSismos({ desde: "2030-01-01", hasta: "1990-01-01" }, envio)).toMatchObject({ desde: "2024-01-01", hasta: "2026-12-30" });
    expect(rangoSismos({ desde: "ayer" }, envio).clave).toBe("365");
  });

  it("cuenta por mes, también los meses sin sismos, y ordena la lista", () => {
    const sismos = sismosDe(envio, estacionesDe(envio));
    expect(sismosPorMes(sismos, { desde: "2026-11-15", hasta: "2027-01-02" })).toEqual([{ mes: "2026-11", total: 0 }, { mes: "2026-12", total: 1 }, { mes: "2027-01", total: 0 }]);
    const filas = [
      { fecha: "2026-01-01", magnitud: 4, lugar: "b", municipio: null, profundidad: 150, pga: null },
      { fecha: "2026-02-01", magnitud: 5, lugar: "a", municipio: "Girón", profundidad: 10, pga: 2 },
      { fecha: "2026-03-01", magnitud: 4, lugar: "c", municipio: null, profundidad: 90, pga: 3 },
    ];
    const meses = (clave: "fecha" | "magnitud" | "pga" | "municipio" | "profundidad", sube: boolean) => ordenarSismos(filas, { clave, sube }).map((f) => Number(f.fecha.slice(5, 7)));
    expect(meses("magnitud", false)).toEqual([2, 3, 1]);
    expect(meses("pga", true)).toEqual([2, 3, 1]);
    expect(meses("municipio", true)).toEqual([2, 3, 1]);
    expect(meses("profundidad", true)).toEqual([2, 3, 1]);
    expect(meses("fecha", false)).toEqual([3, 2, 1]);
  });

  it("clasifica el movimiento según el porcentaje de la gravedad", () => {
    const de = (porciento: number) => nivelDe((porciento / 100) * GRAVEDAD).nombre;
    expect([de(0.01), de(0.1), de(1), de(4), de(8), de(15), de(60)]).toEqual(["No se siente", "Débil", "Leve", "Moderado", "Fuerte", "Muy fuerte", "Severo"]);
  });

  it("dice el lugar en español", () => {
    expect(lugarEnEspanol("5 km W of Cepitá, Colombia")).toBe("5 km al occidente de Cepitá");
    expect(lugarEnEspanol("13 km SSW of Piedecuesta, Colombia")).toBe("13 km al sursuroeste de Piedecuesta");
    expect(lugarEnEspanol("northern Colombia")).toBe("Norte de Colombia");
    expect(lugarEnEspanol("")).toBe("Sin lugar registrado");
  });

  it("descarga una fila por estación, con su origen", () => {
    const csv = csvSismos(sismosDe(envio, estacionesDe(envio))).split("\r\n");
    expect(csv[0]).toContain("Identificador USGS");
    expect(csv).toHaveLength(5);
    // La longitud es un número negativo, no una fórmula.
    expect(csv[1]).toContain(";6,75;-73,02;");
    expect(csv[1]).toContain(";us1;Sede de la CDMB;CDMB;Bucaramanga;3,1;0,2;Moderado".replace("Moderado", nivelDe(3.1).nombre));
    expect(csv[3]).toContain(";LMES;Piedecuesta;9;8;No se distingue del ruido");
  });
});

describe("análisis de sismos", () => {
  const estacion = (codigo: string) => ({ codigo, nombre: codigo, municipio: "Bucaramanga", red: "OS", latitud: 7.1, longitud: -73.1, lugar: "", ultimo: null, propietario: "", transmite: false });
  const sismo = (i: number, profundidad: number, pgas: number[]) => ({ id: `s${i}`, fecha: "2026-06-01T00:00:00Z", magnitud: 4.5, tipo: "mb", latitud: 6.8, longitud: -73, profundidad, lugar: "", lecturas: pgas.map((pga, j) => ({ estacion: "ABC"[j]!, pga, ruido: 0.01 })) });

  it("reparte por profundidad y magnitud con los cortes en su grupo", () => {
    expect(porProfundidad([{ profundidad: 29 }, { profundidad: 30 }, { profundidad: 120 }, { profundidad: 150 }]).map((p) => p.total)).toEqual([1, 1, 0, 2]);
    expect(porMagnitud([{ magnitud: 3.9 }, { magnitud: 4 }, { magnitud: 6 }]).map((p) => p.total)).toEqual([1, 1, 0, 1]);
  });

  it("compara estaciones con el mismo sismo, solo profundos y con suficientes casos", () => {
    const estaciones = ["A", "B", "C"].map(estacion);
    const cinco = [1, 2, 3, 4, 5].map((i) => sismo(i, 150, [4, 2, 1]));
    expect(compararEstaciones({ sismos: cinco }, estaciones).map((c) => [c.estacion.codigo, c.veces, c.sismos])).toEqual([["A", 2, 5], ["B", 1, 5], ["C", 0.5, 5]]);
    expect(compararEstaciones({ sismos: cinco.slice(1) }, estaciones)).toEqual([]);
    expect(compararEstaciones({ sismos: cinco.map((s) => ({ ...s, profundidad: 10 })) }, estaciones)).toEqual([]);
  });

  it("acota por cada parámetro y no acota con lo desconocido", () => {
    const lista = [{ magnitud: 4, profundidad: 150, maxima: null, epicentro: null }, { magnitud: 5.2, profundidad: 10, maxima: null, epicentro: "Girón" }];
    const con = (q: Record<string, string>) => filtrarSismos(lista, leerFiltrosSismos(q)).map((s) => s.magnitud);
    expect(con({ magnitud: "5" })).toEqual([5.2]);
    expect(con({ profundidad: "70" })).toEqual([4]);
    expect(con({ zona: "dentro" })).toEqual([5.2]);
    expect(con({ movimiento: "leve" })).toEqual([]);
    expect(con({ magnitud: "99", movimiento: "x" })).toEqual([4, 5.2]);
  });

  it("cuenta por estación y por mes", () => {
    const uno = sismo(1, 150, [4, 2, 0]);
    expect(porEstacion([uno], ["A", "C"].map(estacion), []).map((e) => [e.estacion.codigo, e.sismos, e.pga])).toEqual([["A", 1, 4], ["C", 0, null]]);
    expect(porAnio([{ ...uno, maxima: null }]).map((a) => [a.anio, a.total, a.meses[4]])).toEqual([["2026", 1, 1]]);
  });
});
