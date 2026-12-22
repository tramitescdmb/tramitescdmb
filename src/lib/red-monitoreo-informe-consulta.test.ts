import { describe, expect, it } from "vitest";
import { nombrePeriodo } from "./red-monitoreo-informe";
import { periodosConsulta } from "./red-monitoreo-informe-consulta";

const nombres = (red: "AIRE" | "MDC", ultimo: string, hoy: string) => periodosConsulta(red, ultimo, hoy).map(nombrePeriodo);

describe("periodos listos del informe", () => {
  it("en corrientes incluye lo corrido del año y el trimestre que ya terminó", () => {
    expect(nombres("MDC", "2026-09-18", "2026-12-22")).toEqual(["1 de enero de 2026 a 18 de septiembre de 2026", "Año 2025", "Año 2024", "Julio a septiembre de 2026", "Abril a junio de 2026"]);
    expect(nombres("MDC", "2026-09-18", "2026-09-20").slice(3)).toEqual(["Abril a junio de 2026", "Enero a marzo de 2026"]);
    expect(nombres("MDC", "2025-11-20", "2026-01-15")).toEqual(["Año 2025", "Año 2024", "Octubre a diciembre de 2025", "Julio a septiembre de 2025"]);
  });

  it("en aire solo ofrece periodos con todos sus días", () => {
    expect(nombres("AIRE", "2026-10-31", "2026-12-22")).toEqual(["Octubre de 2026", "Septiembre de 2026", "Julio a septiembre de 2026", "Abril a junio de 2026", "Año 2025", "Año 2024"]);
  });
});
