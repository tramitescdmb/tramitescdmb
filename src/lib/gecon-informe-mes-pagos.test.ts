import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { estaPagada, facturaDesdeFila, facturasPorMes, mesDeFactura, referenciaFactura } = await import("@/lib/gecon-informe-mes-pagos");

// Filas como las trae el conjunto de facturas de SECOP II (ibyt-yi2f), con datos de ejemplo.
const fila = (x: Record<string, unknown>) => ({
  id_contrato: "CO1.PCCNTR.0000001",
  id_pago: "5",
  numero_de_factura: "DSE-21021",
  fecha_factura: "2026-12-01 10:15:00.0000000",
  radicado: "005",
  estado: "Pagado",
  pago_confirmado: true,
  ...x,
});

describe("facturas de SECOP II en el informe del mes (PR C2)", () => {
  it("lee la fila: «No definido» es vacío y la fecha queda AAAA-MM-DD", () => {
    expect(facturaDesdeFila(fila({}))).toEqual({ idPago: 5, numeroFactura: "DSE-21021", radicado: "005", fechaFactura: "2026-12-01", estado: "Pagado", pagoConfirmado: true });
    expect(facturaDesdeFila(fila({ numero_de_factura: "No definido", radicado: "No definido", fecha_factura: undefined, estado: "Registro" }))).toMatchObject({
      numeroFactura: null,
      radicado: null,
      fechaFactura: null,
    });
  });

  it("el mes sale del n.º de la factura si es un número, si no del radicado y si no del n.º del pago", () => {
    expect(mesDeFactura(facturaDesdeFila(fila({ numero_de_factura: "002", radicado: "009", id_pago: "7" })), 6)).toBe(2);
    expect(mesDeFactura(facturaDesdeFila(fila({})), 6)).toBe(5);
    expect(mesDeFactura(facturaDesdeFila(fila({ radicado: "R-77" })), 6)).toBe(5);
    expect(mesDeFactura(facturaDesdeFila(fila({ radicado: "R-77", id_pago: "9" })), 6)).toBeNull();
  });

  it("pagada solo con el estado «Pagado»; «En Gestión» es una cuenta radicada", () => {
    expect(estaPagada(facturaDesdeFila(fila({})))).toBe(true);
    expect(estaPagada(facturaDesdeFila(fila({ estado: "En Gestión", pago_confirmado: true })))).toBe(false);
  });

  it("una factura por mes: la pagada o la más reciente; sin datos no cuenta", () => {
    const filas = [
      fila({ radicado: "004", id_pago: "4", estado: "En Gestión", fecha_factura: "2026-11-03" }),
      fila({ radicado: "004", id_pago: "4", numero_de_factura: "DSE-20250", estado: "Pagado", fecha_factura: "2026-11-02" }),
      fila({ radicado: "005", id_pago: "5", estado: "En Gestión", fecha_factura: "2026-12-01" }),
      fila({ radicado: "005", id_pago: "5", estado: "En Gestión", numero_de_factura: "DSE-21100", fecha_factura: "2026-12-05" }),
      fila({ numero_de_factura: "No definido", radicado: "No definido", fecha_factura: undefined, id_pago: "6", estado: "Registro" }),
    ];
    const porMes = facturasPorMes(filas, 6);
    expect([...porMes.keys()].sort()).toEqual([4, 5]);
    expect(porMes.get(4)).toMatchObject({ numeroFactura: "DSE-20250", estado: "Pagado" });
    expect(porMes.get(5)).toMatchObject({ numeroFactura: "DSE-21100" });
  });

  it("lo que queda anotado en el informe", () => {
    expect(referenciaFactura(facturaDesdeFila(fila({})))).toBe("Factura DSE-21021 · radicado 005 · pago 5 del plan de pagos · del 2026-12-01 · estado «Pagado»");
  });
});
