import { describe, expect, it } from "vitest";
import { contaminanteDe, filasCarga, PARAMETROS_PANEL_CARGA, type DatoCarga } from "@/lib/red-monitoreo-panel-carga";
import { municipalDe } from "@/lib/red-monitoreo-panel-municipal";
import { PLANTILLAS } from "@/lib/red-monitoreo-panel";
import { parametroDe } from "@/lib/red-monitoreo";
import { CORRIENTES, tramoDe } from "@/lib/red-monitoreo-rios";

const punto = CORRIENTES.flatMap((c) => c.puntos).find((p) => tramoDe(p)?.objetivos.DBO5?.max !== undefined)!;
const maximo = tramoDe(punto)!.objetivos.DBO5!.max!;
const d = (parametro: string, fecha: string, valor: number, codigo = punto, menorQue = false): DatoCarga => ({ estacionId: `MDC:${codigo}`, codigo, parametro, fecha, valor, menorQue });

describe("carga contaminante en el constructor", () => {
  it("junta caudal y concentración de la misma muestra, por mes", () => {
    const [f, ...mas] = filasCarga([d("CAUDAL", "2025-03-04", 1000), d("DBO5", "2025-03-04", maximo * 2), d("CAUDAL", "2025-03-20", 1000), d("DBO5", "2025-03-20", maximo / 2), d("CAUDAL", "2025-03-25", 500)], "DBO5", false);
    expect(mas).toEqual([]);
    expect(f).toMatchObject({ clave: "2025-03", n: 2, cuentas: [1, 1] });
    expect(f.max).toBeCloseTo(1000 * maximo * 2 * 0.0864);
    expect(f.suma).toBeCloseTo(1000 * maximo * 2.5 * 0.0864);
  });

  it("un punto sin objetivo de calidad tiene carga, pero no se clasifica", () => {
    expect(filasCarga([d("CAUDAL", "2025-03-04", 100, "ZZ-99"), d("DBO5", "2025-03-04", 5, "ZZ-99")], "DBO5", true)).toMatchObject([{ clave: "2025-03-04", n: 1, cuentas: [0, 0] }]);
  });

  it("solo reconoce sus códigos, y lo de las plantillas existe", () => {
    expect([contaminanteDe("MDC", "CARGA_DBO5"), contaminanteDe("AIRE", "CARGA_DBO5"), contaminanteDe("MDC", "CARGA_OTRO"), contaminanteDe("MDC", "DBO5")]).toEqual(["DBO5", null, null, null]);
    for (const z of PLANTILLAS.flatMap((p) => p.piezas)) expect(parametroDe(z.red, z.parametro) ?? municipalDe(z.red, z.parametro) ?? PARAMETROS_PANEL_CARGA.find((p) => p.codigo === z.parametro), z.parametro).toBeDefined();
  });
});
