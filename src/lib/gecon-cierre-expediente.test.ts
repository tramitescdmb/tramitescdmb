import { describe, expect, it } from "vitest";
import { firmasDelCierre, garantiasVigentes } from "@/lib/gecon-cierre-expediente";

describe("cierre del CD-CPS (D3 y D4, 9-dic-2026)", () => {
  it("la evaluación del proveedor la firma el supervisor con visto bueno del Subdirector; el acta de cierre, el Jefe de Contratación", () => {
    expect(firmasDelCierre("A-BS-FO133")).toEqual([
      { quien: "SUPERVISOR", rol: "FIRMA" },
      { quien: "SUBDIRECTOR", rol: "VISTO_BUENO" },
    ]);
    expect(firmasDelCierre("A-BS-FO134")).toEqual([{ quien: "JEFE_CONTRATACION", rol: "FIRMA" }]);
    expect(firmasDelCierre("A-BS-FO126")).toEqual([]);
    expect(firmasDelCierre(null)).toEqual([]);
  });

  it("con una garantía vigente en SECOP II el expediente no se cierra", () => {
    const hoy = new Date("2026-12-20T00:00:00Z");
    const filas = [
      { tipopoliza: "Cumplimiento", subtipopoliza: "Calidad del servicio", numeropoliza: "96-44-101", fechafinpoliza: "2027-06-12T00:00:00.000", estado: "Aprobada" },
      { tipopoliza: "Cumplimiento", numeropoliza: "96-44-100", fechafinpoliza: "2026-12-12T00:00:00.000", estado: "Aprobada" },
      { tipopoliza: "Cumplimiento", numeropoliza: "96-44-099", fechafinpoliza: "2027-12-31T00:00:00.000", estado: "Rechazada" },
      { tipopoliza: "Cumplimiento", numeropoliza: "sin fecha" },
    ];
    expect(garantiasVigentes(filas, hoy)).toEqual(["garantía n.º 96-44-101 (Cumplimiento, Calidad del servicio) vigente hasta el 2027-06-12: el expediente se cierra cuando venza"]);
    // Vence hoy: todavía está vigente.
    expect(garantiasVigentes([{ fechafinpoliza: "2026-12-20" }], hoy)).toHaveLength(1);
    expect(garantiasVigentes([], hoy)).toEqual([]);
    expect(garantiasVigentes(null, hoy)).toEqual([]);
  });
});
