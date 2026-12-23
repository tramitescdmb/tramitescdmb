import { describe, expect, it } from "vitest";
import { PARAMETROS } from "@/lib/red-monitoreo";
import { definicionParametro, explicarParametro } from "@/lib/red-monitoreo-parametros";

describe("explicación de los parámetros", () => {
  it("todos los parámetros de consulta tienen definición", () => {
    expect(PARAMETROS.filter((p) => !definicionParametro(p.red, p.codigo)).map((p) => p.codigo)).toEqual([]);
  });

  it("el límite sale de la tabla de parámetros, con su tiempo de exposición", () => {
    expect(explicarParametro("AIRE", "PM25")).toContain("37 µg/m³ en 24 horas y 25 µg/m³ en el año");
    expect(explicarParametro("AIRE", "O38H")).toContain("100 µg/m³ en 8 horas");
    expect(explicarParametro("AIRE", "NO2")).toContain("Nivel máximo permisible: 60 µg/m³ en el año");
  });

  it("los índices del agua no citan un límite que ninguna norma fija", () => {
    for (const c of ["ICA7", "ICOMI", "ICOMO", "ICOSUS", "FOSFOROTOTAL"]) expect(explicarParametro("MDC", c)).not.toMatch(/máximo permisible|objetivo de calidad/);
    expect(explicarParametro("MDC", "DBO5")).toContain("objetivo de calidad");
  });
});
