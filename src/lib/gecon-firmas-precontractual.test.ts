import { describe, expect, it } from "vitest";
import { FIRMA_POR_FO80 } from "@/lib/gecon-firma-requisito";
import { FIRMANTE_POR_FO80, secuenciaPrecontractual } from "@/lib/gecon-firmas-precontractual";

describe("firmas automáticas de Precontractual (CD-CPS)", () => {
  it("cada documento que se firma en GECON tiene quién lo firma, y solo esos", () => {
    const seFirman = Object.entries(FIRMA_POR_FO80)
      .filter(([, r]) => r.modo === "SE_FIRMA")
      .map(([n]) => Number(n))
      .sort((a, b) => a - b);
    expect(Object.keys(FIRMANTE_POR_FO80).map(Number).sort((a, b) => a - b)).toEqual(seFirman);
  });

  it("Proyectó quien carga y luego firma el principal; si es la misma persona, firma solo ella", () => {
    expect(secuenciaPrecontractual("pl", "jefe", "JEFE_CONTRATACION")).toEqual([
      { usuarioId: "pl", rol: "FIRMA", calidad: "PROYECTO", orden: 1 },
      { usuarioId: "jefe", rol: "FIRMA", calidad: "PRINCIPAL", orden: 2 },
    ]);
    expect(secuenciaPrecontractual("jefe", "jefe", "JEFE_CONTRATACION")).toEqual([{ usuarioId: "jefe", rol: "FIRMA", calidad: "PRINCIPAL", orden: 1 }]);
    expect(secuenciaPrecontractual("srv", null, "QUIEN_CARGA")).toEqual([{ usuarioId: "srv", rol: "FIRMA", calidad: "PRINCIPAL", orden: 1 }]);
    expect(secuenciaPrecontractual("pl", null, "DIRECTOR_GENERAL")).toEqual([]);
  });
});
