import { describe, expect, it } from "vitest";
import { firmasDelCierre, polizasVigentes } from "@/lib/gecon-cierre-expediente";

describe("cierre del CD-CPS (D3 y D4, 9-dic-2026)", () => {
  it("la evaluación del proveedor la firman el supervisor y el contratista; el acta de cierre, el Jefe de Contratación", () => {
    expect(firmasDelCierre("A-BS-FO133")).toEqual([
      { quien: "SUPERVISOR", rol: "FIRMA" },
      { quien: "CONTRATISTA", rol: "FIRMA" },
    ]);
    expect(firmasDelCierre("A-BS-FO134")).toEqual([{ quien: "JEFE_CONTRATACION", rol: "FIRMA" }]);
    expect(firmasDelCierre("A-BS-FO126")).toEqual([]);
    expect(firmasDelCierre(null)).toEqual([]);
  });

  it("las pólizas vigentes en SECOP II solo se avisan (D4 corregida, 10-dic-2026)", () => {
    const hoy = new Date("2026-12-20T00:00:00Z");
    const filas = [
      // Como vienen en los datos abiertos de SECOP II (gjp9-cutm): sin el detalle de los amparos.
      { tipopoliza: "Contrato de Seguro", subtipopoliza: "No Definido", numeropoliza: "96-44-101", fechafinpoliza: "2027-06-12 00:00:00.0000000 -05:00", estado: "Aceptada" },
      { tipopoliza: "Contrato de Seguro", numeropoliza: "96-44-100", fechafinpoliza: "2026-12-12T00:00:00.000", estado: "Aceptada" },
      { tipopoliza: "Contrato de Seguro", numeropoliza: "96-44-099", fechafinpoliza: "2027-12-31T00:00:00.000", estado: "Rechazada" },
      { tipopoliza: "Contrato de Seguro", numeropoliza: "sin fecha" },
    ];
    expect(polizasVigentes(filas, hoy)).toEqual(["póliza n.º 96-44-101 (Contrato de Seguro) vigente hasta el 2027-06-12"]);
    // Vence hoy: todavía está vigente.
    expect(polizasVigentes([{ fechafinpoliza: "2026-12-20" }], hoy)).toEqual(["póliza vigente hasta el 2026-12-20"]);
    expect(polizasVigentes([], hoy)).toEqual([]);
    expect(polizasVigentes(null, hoy)).toEqual([]);
  });
});
