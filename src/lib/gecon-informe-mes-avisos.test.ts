import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { destinatariosInformeDelMes, esEventoInformeMes, mensajeInformeDelMes } = await import("@/lib/gecon-informe-mes-avisos");

describe("avisos del informe del mes", () => {
  const d = { contratistaId: "c", supervisoresIds: ["s1", "s2"], unidadGestoraIds: ["ug"] };

  it("a quién le llega cada aviso", () => {
    expect(destinatariosInformeDelMes("INFORME_MES_ENVIADO", d)).toEqual(["s1", "s2"]);
    expect(destinatariosInformeDelMes("INFORME_MES_DEVUELTO", d)).toEqual(["c"]);
    expect(destinatariosInformeDelMes("INFORME_MES_REVISADO", d)).toEqual(["ug", "c"]);
    expect(destinatariosInformeDelMes("INFORME_MES_APROBADO", d)).toEqual(["c", "s1", "s2", "ug"]);
    expect(destinatariosInformeDelMes("INFORME_MES_RECHAZADO", d)).toEqual(["c", "s1", "s2"]);
    expect(destinatariosInformeDelMes("INFORME_MES_PAGADO", d)).toEqual(["c", "s1", "s2"]);
    expect(destinatariosInformeDelMes("INFORME_MES_POR_PAGAR", { ...d, tesoreriaIds: ["t1", "t2"] })).toEqual(["t1", "t2"]);
    expect(destinatariosInformeDelMes("INFORME_MES_POR_PAGAR", d)).toEqual([]);
  });

  it("reconoce los eventos del informe", () => {
    expect(esEventoInformeMes("INFORME_MES_POR_PAGAR")).toBe(true);
    expect(esEventoInformeMes("INFORME_MES_APROBADO")).toBe(true);
    expect(esEventoInformeMes("INFORME_MES_RECHAZADO")).toBe(true);
    expect(esEventoInformeMes("PROPUESTA_ENVIADA")).toBe(false);
  });

  it("el aviso de pago aprobado lleva el n.º de la cuenta y el de rechazo el motivo", () => {
    const base = { contratista: "Laura", codigoProceso: "CD-CPS-0006-2026", mes: "mes 2 (1 dic – 31 dic 2026)" };
    const aprobado = mensajeInformeDelMes("INFORME_MES_APROBADO", { ...base, numeroCuenta: "002" }, "/x");
    expect(JSON.stringify(aprobado)).toContain("002");
    const rechazado = mensajeInformeDelMes("INFORME_MES_RECHAZADO", { ...base, motivo: "El valor del acta no coincide." }, "/x");
    expect(JSON.stringify(rechazado)).toContain("El valor del acta no coincide.");
  });
});
