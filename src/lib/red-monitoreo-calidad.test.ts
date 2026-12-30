import { describe, expect, it } from "vitest";
import { conVacios, marcas } from "@/components/red-monitoreo/Columnas";
import { limiteVigenteDesde, notaVigencia } from "@/lib/red-monitoreo";
import { busquedaDe } from "@/lib/red-monitoreo-datos";
import { notaFosforo } from "@/lib/red-monitoreo-ico";
import { parametrosRepetidos, reunirRepetidas, textoRepetida, type RachaRepetida } from "@/lib/red-monitoreo-repetidas";
import { estacionesPorAnio, porNivel } from "@/lib/red-monitoreo-sismos-analisis";

const racha = (parametro: string, desde: string, hasta: string, dias: number, a = "AIRE:44", b = "AIRE:45"): RachaRepetida => ({ a, b, parametro, desde, hasta, dias });

describe("series repetidas entre estaciones", () => {
  it("reúne los parámetros y los tramos cercanos de una misma pareja", () => {
    const [r, ...resto] = reunirRepetidas([racha("PM25", "2024-04-01", "2024-08-10", 132), racha("PM25", "2024-08-15", "2024-12-31", 139), racha("O3", "2024-04-01", "2024-12-31", 270)]);
    expect(resto).toEqual([]);
    expect(r).toMatchObject({ desde: "2024-04-01", hasta: "2024-12-31", dias: 271, parametros: ["O3", "PM25"] });
    expect(textoRepetida(r, (id) => (id === "AIRE:44" ? "Club Unión" : "Piedecuesta"))).toMatch(/^Club Unión y Piedecuesta tienen los mismos valores en 271 días, .*: se debe verificar a qué estación corresponden\.$/);
    expect(parametrosRepetidos(r)).toContain("PM2.5");
  });

  it("separa los tramos lejanos y las parejas distintas", () => {
    expect(reunirRepetidas([racha("PM25", "2024-01-01", "2024-01-31", 31), racha("PM25", "2024-06-01", "2024-06-30", 30), racha("PM25", "2024-01-01", "2024-01-31", 31, "AIRE:32")])).toHaveLength(3);
  });
});

describe("control de calidad de lo que se muestra", () => {
  it("el límite de 24 horas del material particulado rige desde julio de 2018", () => {
    expect([limiteVigenteDesde("PM10"), limiteVigenteDesde("O38H")]).toEqual(["2018-07-01", "2018-01-01"]);
    expect(notaVigencia("PM10", "2015-01-01")).toContain("1 de julio de 2018");
    expect(notaVigencia("PM10", "2019-01-01")).toBe("");
  });

  it("un eje de años conserva los que no tienen dato", () => {
    expect(conVacios([{ etiqueta: "2014", valor: 40 }, { etiqueta: "2017", valor: 30 }]).map((d) => [d.etiqueta, d.valor])).toEqual([["2014", 40], ["2015", null], ["2016", null], ["2017", 30]]);
    expect(conVacios([{ etiqueta: "ene", valor: 1 }, { etiqueta: "mar", valor: 2 }])).toHaveLength(2);
    expect([marcas(63), marcas(1.05), marcas(400)]).toEqual([[20, 40, 60], [0.5, 1], [200, 400]]);
  });

  it("la dirección de la descarga conserva varias estaciones", () => {
    expect(busquedaDe(new URLSearchParams("red=AIRE&estacion=43&estacion=44"))).toEqual({ red: ["AIRE"], estacion: ["43", "44"] });
  });

  it("el fósforo en el valor más bajo que se repite no es concluyente", () => {
    expect(notaFosforo([0.05, 0.3])).toContain("no es concluyente");
    expect(notaFosforo([0.3])).toBe("");
  });

  it("los niveles de los sismos suman el total, y cada año dice cuántas estaciones registraron", () => {
    const sismos = [{ maxima: null }, { maxima: { pga: 5 } }] as never;
    expect(porNivel(sismos).reduce((t, p) => t + p.total, 0)).toBe(2);
    const l = (estacion: string) => ({ estacion, pga: 1, ruido: 0 });
    // 1 de enero de 2025 en hora universal todavía es 2024 en Colombia.
    expect([...estacionesPorAnio([{ fecha: "2025-01-01T02:00:00Z", lecturas: [l("A"), l("B"), l("X")] }], new Set(["A", "B"]))]).toEqual([["2024", 2]]);
  });
});
