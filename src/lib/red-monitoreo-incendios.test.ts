import { beforeEach, describe, expect, it, vi } from "vitest";
import { kilometrosAJurisdiccion, municipioEnJurisdiccion } from "@/lib/jurisdiccion-cdmb-servidor";
import { MUNICIPIOS_JURISDICCION_CDMB } from "@/lib/municipios";
import { sumarDias } from "@/lib/red-monitoreo";
import type { Dia } from "@/lib/red-monitoreo-estadistica";
import { diasDeRed, episodiosDeRed, evidencia, leer } from "@/lib/red-monitoreo-humo";
import { ARCHIVO, conteo, cubierto, enJurisdiccion, enRegion, incendiosHasta, leerRecientes, sinArchivo } from "@/lib/red-monitoreo-incendios";

const CABEZA = "latitude,longitude,bright_ti4,scan,track,acq_date,acq_time,satellite,confidence,version,bright_ti5,frp,daynight";
const fila = (la: number, lo: number, dia: string, confianza = "nominal") => `${la},${lo},330,0.4,0.4,${dia},1800,N20,${confianza},2.0NRT,290,5,D`;
const DIAS = ["2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-22"];
const responder = (r: unknown) => vi.stubGlobal("fetch", vi.fn(async () => r));

beforeEach(() => {
  delete (globalThis as { incendiosNasa?: unknown }).incendiosNasa;
});

describe("incendios por satélite", () => {
  it("lee el archivo reciente: región, sin confianza baja y por celda de medio grado", () => {
    const dias = leerRecientes([CABEZA, fila(7.6, -72.6, "2026-12-20"), fila(7.7, -72.7, "2026-12-20", "high"), fila(7.6, -72.6, "2026-12-20", "low"), fila(-20, -60, "2026-12-20"), fila(-20, -60, "2026-12-21")].join("\n"));
    expect(dias).toEqual({ "2026-12-20": { celdas: { "15,-146": 2 }, puntos: [] }, "2026-12-21": { celdas: {}, puntos: [] } });
    // Dentro de la jurisdicción se guarda cada detección, con la hora de Colombia.
    expect(leerRecientes([CABEZA, fila(7.2, -73.2, "2026-12-20")].join("\n"))["2026-12-20"].puntos).toMatchObject([{ fecha: "2026-12-20", hora: "13:00", municipio: municipioEnJurisdiccion(7.2, -73.2) }]);
    expect(() => leerRecientes("<html>error</html>")).toThrow();
  });

  it("usa solo los días completos y anteriores a hoy, y no completa lo que falta entre el archivo y la lectura", async () => {
    responder({ ok: true, text: async () => [CABEZA, ...DIAS.flatMap((d) => [fila(7.2, -73.2, d), fila(8.7, -72.2, d)])].join("\n") });
    const i = await incendiosHasta("2026-12-22");
    expect(i.reciente).toEqual({ desde: "2026-12-16", hasta: "2026-12-21" });
    expect(conteo(i, "2026-12-21")).toEqual([5, 5]);
    expect(conteo(i, "2026-12-19")).toBeNull();
    expect(cubierto(i, "2026-06-01")).toBe(false);
    expect(enRegion(i, "2026-12-17", "2026-12-21")).toBe(10);
    expect(sinArchivo(i, "2025-06-01", "2026-12-21")).toEqual({ desde: "2026-01-01", hasta: "2026-12-15" });
    expect(sinArchivo(i, "2023-01-01", "2025-12-31")).toBeNull();
    expect(sinArchivo(i, "2026-12-17", "2026-12-21")).toBeNull();
    const propios = enJurisdiccion(i, "2026-12-17", "2026-12-21");
    expect(propios.map((x) => [x.fecha, x.municipio])).toEqual(["21", "20", "19", "18", "17"].map((d) => [`2026-12-${d}`, municipioEnJurisdiccion(7.2, -73.2)]));
  });

  it("mide la distancia desde el límite de los 13 municipios, no desde un punto", () => {
    expect(kilometrosAJurisdiccion(7.12, -73.12)).toBe(0);
    expect(municipioEnJurisdiccion(7.12, -73.12)).toBe("Bucaramanga");
    // Cúcuta (7,894, -72,503) queda a unos 50 o 60 km del límite y a más de 100 de Bucaramanga.
    expect(kilometrosAJurisdiccion(7.894, -72.503)).toBeGreaterThan(40);
    expect(kilometrosAJurisdiccion(7.894, -72.503)).toBeLessThan(75);
    expect(municipioEnJurisdiccion(7.894, -72.503)).toBeNull();
  });

  it("el archivo cuenta los 13 municipios", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    responder({ ok: false, status: 503 });
    const xs = enJurisdiccion(await incendiosHasta("2026-12-22"), ARCHIVO.desde, ARCHIVO.hasta);
    expect(xs).toHaveLength(536);
    expect(xs.every((x) => (MUNICIPIOS_JURISDICCION_CDMB as readonly string[]).includes(x.municipio))).toBe(true);
    expect(xs.filter((x) => x.municipio === "Rionegro")).toHaveLength(163);
  });

  it("si la NASA no contesta, la pantalla abre a los 4 segundos y no se vuelve a consultar en cada visita", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-22T12:00:00Z") });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const pedir = vi.fn(() => new Promise((_, rechazar) => setTimeout(() => rechazar(new Error("sin salida")), 25_000)));
    vi.stubGlobal("fetch", pedir);
    const primera = incendiosHasta("2026-12-22");
    await vi.advanceTimersByTimeAsync(4000);
    expect((await primera).reciente).toBeNull();
    await vi.advanceTimersByTimeAsync(21_000);
    expect((await incendiosHasta("2026-12-22")).reciente).toBeNull();
    expect(pedir).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-12-22T12:11:00Z"));
    responder({ ok: true, text: async () => [CABEZA, ...DIAS.map((d) => fila(7.2, -73.2, d))].join("\n") });
    expect((await incendiosHasta("2026-12-22")).reciente).toEqual({ desde: "2026-12-16", hasta: "2026-12-21" });
    vi.useRealTimers();
  });

  it("sin respuesta de la NASA queda el archivo", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    responder({ ok: false, status: 503 });
    const i = await incendiosHasta("2026-12-22");
    expect(i.reciente).toBeNull();
    expect(conteo(i, "2026-12-21")).toBeNull();
    // El 13 de abril de 2024, durante el periodo más alto del PM2.5, hubo muchos incendios en la región.
    expect(conteo(i, "2024-04-13")![1]).toBeGreaterThan(1000);
    expect(ARCHIVO).toEqual({ desde: "2022-01-01", hasta: "2025-12-31" });
  });
});

describe("días altos e incendios", () => {
  const fechas = Array.from({ length: 1000 }, (_, i) => sumarDias("2023-01-01", i));
  const humo = new Map(fechas.map((f, i) => [f, i % 50 < 3 ? 900 : i % 20]));
  const estacion = (factor: number): Dia[] => fechas.map((fecha) => ({ fecha, valor: factor * (humo.get(fecha)! > 500 ? 20 : 10) }));
  const incendios = (f: string) => (f < "2025-06-01" ? humo.get(f)! : null);
  const dias = diasDeRed([estacion(1), estacion(1.5)], incendios);

  it("compara cada estación con lo habitual de su mes y une los días seguidos", () => {
    const [ultimo, ...resto] = episodiosDeRed(dias);
    expect(ultimo.lectura).toBe("sin-archivo");
    const conArchivo = resto.filter((e) => e.lectura !== "sin-archivo");
    expect(conArchivo[0]).toMatchObject({ dias: 3, lectura: "compatible", pico: { veces: expect.closeTo(2, 6), afectadas: 2, miden: 2, valor: 25 } });
    expect(episodiosDeRed(dias.slice(0, 40))).toHaveLength(1);
  });

  it("un día con una sola estación no representa a la red", () => {
    expect(diasDeRed([estacion(1)], incendios)).toEqual([]);
  });

  it("la evidencia separa los días altos de los demás", () => {
    const e = evidencia(dias)!;
    expect(e.altos.conIncendios).toBe(1);
    expect(e.demas.conIncendios).toBeLessThan(0.25);
    expect(e.quintos[4].cambio).toBeGreaterThan(e.quintos[0].cambio);
    expect(evidencia(dias.slice(0, 300))).toBeNull();
  });

  it("lee el percentil sin afirmar de más", () => {
    expect([null, 0.8, 0.79, 0.5, 0.49].map(leer)).toEqual(["sin-archivo", "compatible", "dudosa", "dudosa", "sin-senal"]);
  });
});
