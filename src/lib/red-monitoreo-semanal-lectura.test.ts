import { describe, expect, it } from "vitest";
import { parametroDe } from "@/lib/red-monitoreo";
import type { Mineria } from "@/lib/red-monitoreo-analisis";
import { lecturaSemanal } from "@/lib/red-monitoreo-lecturas";

const leer = (q: number) => {
  const p = parametroDe("AIRE", "PM25")!;
  const m = { semana: [20, 20, 20, 20, 20, 19, 16], pSemana: { valor: q, n: 200, p: 0.0005 } } as unknown as Mineria;
  return lecturaSemanal(m, { p, unidad: "µg/m³" } as Parameters<typeof lecturaSemanal>[1]).interpretacion;
};

describe("lectura por día de la semana", () => {
  it("dice que no todas las semanas siguen el orden cuando la concordancia es baja", () => {
    expect(leer(74)).toContain("No todas las semanas siguen ese orden.");
    expect(leer(600)).not.toContain("No todas las semanas");
    expect(leer(74)).not.toContain("se repite");
  });
});
