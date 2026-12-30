import { describe, expect, it } from "vitest";
import { csvSismos, estacionesDe, GRAVEDAD, inicioDe, leerEnvio, lugarEnEspanol, nivelDe, periodoDe, sismosDe } from "@/lib/red-monitoreo-sismos";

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
    // Con un municipio solo cuentan sus estaciones: en Piedecuesta el primero no pasa del ruido.
    expect(sismosDe(envio, estaciones, { municipio: "Piedecuesta" })).toEqual([]);
    expect(sismosDe(envio, estaciones, { desde: inicioDe("30", envio) }).map((s) => s.id)).toEqual(["us1"]);
    expect(periodoDe("x")).toBe("365");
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
    expect(csv[1]).toContain(";us1;Sede de la CDMB;CDMB;Bucaramanga;3,1;0,2;Moderado".replace("Moderado", nivelDe(3.1).nombre));
    expect(csv[3]).toContain(";LMES;Piedecuesta;9;8;No se distingue del ruido");
  });
});
