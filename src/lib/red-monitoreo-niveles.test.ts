import { describe, expect, it } from "vitest";
import { CONTAMINANTES_NIVEL, leerExtraccion, umbralesNivel } from "@/lib/red-monitoreo";
import { diasPorAnio, episodios, nivelDe, type FilaNivel } from "@/lib/red-monitoreo-niveles";

const fila = (parametro: string, fecha: string, valor: number, horas = 24): FilaNivel => ({ estacionId: "AIRE:44", parametro, fecha, valor, horas });

describe("niveles de prevención, alerta y emergencia", () => {
  it("usa los rangos de la tabla 4 de la Resolución 2254 de 2017", () => {
    expect(Object.fromEntries(CONTAMINANTES_NIVEL.map((c) => [c.codigo, umbralesNivel(c.ica)]))).toEqual({
      PM10: [155, 255, 355],
      PM25: [38, 56, 151],
      O3: [139, 168, 208],
      SO2: [198, 487, 798],
      NO2: [190, 678, 1222],
      CO: [10820, 14255, 17689],
    });
    expect([37.4, 37.5, 56, 151].map((v) => nivelDe("PM25", v))).toEqual([0, 1, 2, 3]);
  });

  it("une días seguidos y señala el nivel que cumple la condición de declaratoria", () => {
    const lista = episodios([
      fila("PICOPM25", "2023-03-23", 45),
      fila("NIVEL1PM25", "2023-03-23", 37, 10),
      fila("PICOPM25", "2023-03-24", 60),
      fila("NIVEL1PM25", "2023-03-24", 20, 24),
      fila("NIVEL2PM25", "2023-03-24", 36, 5),
      fila("PICOPM25", "2023-03-25", 30),
      fila("PICOPM25", "2023-03-27", 40),
      fila("NIVEL1PM25", "2023-03-27", 3, 4),
    ]);
    expect(lista).toHaveLength(2);
    expect(lista[1]).toMatchObject({ desde: "2023-03-23", hasta: "2023-03-24", nivel: 2, horas: 34, pico: 60, fechaPico: "2023-03-24", declaratoria: 1 });
    expect(lista[0]).toMatchObject({ desde: "2023-03-27", nivel: 1, horas: 4, declaratoria: 0 });
    expect(diasPorAnio(lista, { desde: "2022-09-01", hasta: "2023-12-31" })).toEqual([
      { anio: "2022", dias: [0, 0, 0] },
      { anio: "2023", dias: [2, 1, 0] },
    ]);
  });

  it("no cuenta horas de un nivel que el pico corregido ya no alcanza", () => {
    const [e] = episodios([fila("PICOO3", "2026-07-30", 150), fila("NIVEL1O3", "2026-07-30", 5, 3), fila("NIVEL2O3", "2026-07-30", 40, 6)]);
    expect(e).toMatchObject({ nivel: 1, horas: 3, declaratoria: 0 });
    expect(episodios([fila("PICOO3", "2026-07-30", 90), fila("NIVEL1O3", "2026-07-30", 48, 6)])).toEqual([]);
  });

  it("recibe los datos del extractor", () => {
    const { datos, rechazados } = leerExtraccion("D|AIRE|44|PICOPM2.5|2023-03-23|45.120|24|0\nD|AIRE|44|NIVEL1PM2.5|2023-03-23|37|10|0\nD|AIRE|44|NIVEL4PM2.5|2023-03-23|37|10|0", new Date("2026-12-22"));
    expect(datos.map((d) => d.parametro)).toEqual(["PICOPM25", "NIVEL1PM25"]);
    expect(rechazados).toBe(1);
  });
});
