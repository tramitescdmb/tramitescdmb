import { describe, expect, it } from "vitest";
import { faltantesDeLosMeses, FALTA_PAGO_SECOP, mesesDelContrato, resumenParaCierre } from "@/lib/gecon-cierre-cps";

// El contrato 210-17017-8 de la ayuda: del 28 de julio al 12 de diciembre de 2026, seis meses.
const fechas = { fechaInicio: new Date("2026-07-28T00:00:00Z"), fechaFinEstimada: new Date("2026-12-12T00:00:00Z") };
const aprobadoYPagado = (periodo: string) => ({ periodo, estado: "APROBADO" as const, pagoConfirmadoEn: new Date("2026-12-01T00:00:00Z") });

describe("paso a Postcontractual del CD-CPS (D5, 9-dic-2026)", () => {
  const cinco = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].map(aprobadoYPagado);

  it("arma los meses del contrato con el estado de su informe y el pago de SECOP II", () => {
    const meses = mesesDelContrato(fechas, [...cinco, { periodo: "2026-12", estado: "REVISADO", pagoConfirmadoEn: null }]);
    expect(meses).toHaveLength(6);
    expect(meses[0]).toMatchObject({ numero: 1, estado: "APROBADO", pagado: true });
    expect(meses[5]).toMatchObject({ numero: 6, estado: "REVISADO", pagado: false });
    expect(mesesDelContrato(fechas, [])[2]).toMatchObject({ estado: "PENDIENTE", pagado: false });
  });

  it("pide cada mes aprobado por el Subdirector y pagado en SECOP II", () => {
    const sinAprobar = faltantesDeLosMeses(mesesDelContrato(fechas, [...cinco, { periodo: "2026-12", estado: "REVISADO", pagoConfirmadoEn: null }]), true);
    expect(sinAprobar).toHaveLength(1);
    expect(sinAprobar[0]).toMatch(/^mes 6 \(.*\): «Revisado por el supervisor»; falta que el Subdirector apruebe el pago$/);
    const sinPagar = faltantesDeLosMeses(mesesDelContrato(fechas, [...cinco, { periodo: "2026-12", estado: "APROBADO", pagoConfirmadoEn: null }]), true);
    expect(sinPagar).toHaveLength(1);
    expect(sinPagar[0]!.endsWith(FALTA_PAGO_SECOP)).toBe(true);
    expect(faltantesDeLosMeses(mesesDelContrato(fechas, [...cinco, aprobadoYPagado("2026-12")]), true)).toEqual([]);
  });

  it("sin enlace con SECOP II solo se revisa la aprobación (el pago se pasa con motivo)", () => {
    expect(faltantesDeLosMeses(mesesDelContrato(fechas, [...cinco, { periodo: "2026-12", estado: "APROBADO", pagoConfirmadoEn: null }]), false)).toEqual([]);
  });

  it("sin fechas no se sabe cuáles son los meses", () => {
    expect(faltantesDeLosMeses(mesesDelContrato({ fechaInicio: null, fechaFinEstimada: null }, []), true)[0]).toMatch(/fechas de inicio y terminación/);
  });

  it("el aviso de plazo vencido dice qué falta o que ya se puede pasar (D6)", () => {
    expect(resumenParaCierre(mesesDelContrato(fechas, [...cinco, { periodo: "2026-12", estado: "APROBADO", pagoConfirmadoEn: null }]), true)).toBe(
      "1 mes(es) aprobados sin pago en SECOP II"
    );
    expect(resumenParaCierre(mesesDelContrato(fechas, cinco.slice(0, 4)), true)).toBe("2 mes(es) sin pago aprobado");
    expect(resumenParaCierre(mesesDelContrato(fechas, [...cinco, aprobadoYPagado("2026-12")]), true)).toMatch(/ya puede pasarlo a Postcontractual/);
    expect(resumenParaCierre(mesesDelContrato(fechas, [...cinco, aprobadoYPagado("2026-12")]), false)).toMatch(/con un motivo/);
  });
});
