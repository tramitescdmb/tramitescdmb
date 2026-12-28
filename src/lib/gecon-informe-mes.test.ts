import { describe, expect, it } from "vitest";
import {
  aplicaInformeDelMes,
  codigoActaDelMes,
  codigosDelPaquete,
  CODIGOS_DEL_INFORME,
  contratistaPuedeEditar,
  documentoDelMes,
  documentosDelMes,
  esActaFinalDelMes,
  problemaActaDelUltimoMes,
  documentoBloqueado,
  esNumeroPlanilla,
  faltantesParaAccion,
  faltantesParaPaquete,
  firmantesDelDocumento,
  numeroCuenta,
  PAQUETES_SECOP,
  QUIEN_TIENE_EL_INFORME,
  periodoIniciado,
  problemaPlanilla,
  requiereMotivo,
  siguienteEstado,
} from "@/lib/gecon-informe-mes";

describe("informe del mes del CD-CPS", () => {
  it("recorre contratista, supervisor y Subdirector", () => {
    expect(siguienteEstado("PENDIENTE", "ENVIAR")).toBe("ENVIADO");
    expect(siguienteEstado("ENVIADO", "REVISAR")).toBe("REVISADO");
    expect(siguienteEstado("REVISADO", "APROBAR")).toBe("APROBADO");
  });

  it("una devolución o un rechazo vuelve al contratista, que envía otra vez", () => {
    expect(siguienteEstado("ENVIADO", "DEVOLVER")).toBe("DEVUELTO");
    expect(siguienteEstado("DEVUELTO", "ENVIAR")).toBe("ENVIADO");
    expect(siguienteEstado("REVISADO", "RECHAZAR")).toBe("RECHAZADO");
    expect(siguienteEstado("RECHAZADO", "ENVIAR")).toBe("ENVIADO");
  });

  it("no deja saltarse pasos ni tocar un mes aprobado", () => {
    expect(siguienteEstado("PENDIENTE", "REVISAR")).toBeNull();
    expect(siguienteEstado("ENVIADO", "APROBAR")).toBeNull();
    expect(siguienteEstado("ENVIADO", "ENVIAR")).toBeNull();
    for (const a of ["ENVIAR", "DEVOLVER", "REVISAR", "APROBAR", "RECHAZAR"] as const) expect(siguienteEstado("APROBADO", a)).toBeNull();
  });

  it("devolver y rechazar piden motivo; el contratista solo edita lo que está en sus manos", () => {
    expect(requiereMotivo("DEVOLVER")).toBe(true);
    expect(requiereMotivo("RECHAZAR")).toBe(true);
    expect(requiereMotivo("REVISAR")).toBe(false);
    expect(contratistaPuedeEditar("DEVUELTO")).toBe(true);
    expect(contratistaPuedeEditar("ENVIADO")).toBe(false);
    expect(contratistaPuedeEditar("APROBADO")).toBe(false);
  });

  it("número de planilla de 6 dígitos o más, como en SECOP II", () => {
    expect(esNumeroPlanilla("8812345678")).toBe(true);
    expect(esNumeroPlanilla(" 123456 ")).toBe(true);
    expect(esNumeroPlanilla("12345")).toBe(false);
    expect(esNumeroPlanilla("12-3456")).toBe(false);
    expect(esNumeroPlanilla(null)).toBe(false);
  });
});

const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

describe("documentos del mes: GECON prepara y firma, SECOP II radica y paga (7-dic-2026)", () => {
  it("solo CD-CPS", () => {
    expect(aplicaInformeDelMes({ modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" })).toBe(true);
    expect(aplicaInformeDelMes({ modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: null })).toBe(false);
    expect(aplicaInformeDelMes({ modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null })).toBe(false);
  });

  it("las evidencias no son documento del mes en GECON (van solo en SECOP II)", () => {
    expect(documentoBloqueado("EVIDENCIAS", "APROBADO")).toBe(false);
    expect(firmantesDelDocumento("EVIDENCIAS")).toEqual([]);
  });

  it("cada quien carga lo suyo mientras el informe lo permite", () => {
    expect(documentoBloqueado("A-BS-FO132", "PENDIENTE")).toBe(false);
    expect(documentoBloqueado("A-BS-FO132", "ENVIADO")).toBe(true);
    expect(documentoBloqueado("PILA", "DEVUELTO")).toBe(false);
    expect(documentoBloqueado("A-BS-FO116", "ENVIADO")).toBe(false);
    expect(documentoBloqueado("A-BS-FO116", "REVISADO")).toBe(true);
    expect(documentoBloqueado("DOC-EQUIVALENTE", "PENDIENTE")).toBe(false);
    expect(documentoBloqueado("DOC-EQUIVALENTE", "REVISADO")).toBe(false);
    expect(documentoBloqueado("DOC-EQUIVALENTE", "APROBADO")).toBe(true);
    expect(documentoBloqueado("A-BS-FO127", "ENVIADO")).toBe(true);
    expect(documentoBloqueado("A-BS-FO127", "REVISADO")).toBe(false);
    expect(documentoBloqueado("A-BS-FO124", "APROBADO")).toBe(false); // no es del mes
  });

  it("turnos de firma: el FO127 lo firma al final el Subdirector; el FO132, contratista y luego supervisor", () => {
    expect(firmantesDelDocumento("A-BS-FO127")).toEqual(["SUPERVISOR", "CONTRATISTA", "SUBDIRECTOR"]);
    expect(firmantesDelDocumento("A-BS-FO132")).toEqual(["CONTRATISTA", "SUPERVISOR"]);
    expect(firmantesDelDocumento("DOC-EQUIVALENTE")).toEqual(["CONTRATISTA"]);
    expect(firmantesDelDocumento("E-GE-FO02")).toEqual([]);
  });

  it("el informe se envía desde que empieza el mes", () => {
    expect(periodoIniciado({ desde: d("2026-12-14") }, d("2026-12-13"))).toBe(false);
    expect(periodoIniciado({ desde: d("2026-12-14") }, d("2026-12-14"))).toBe(true);
  });

  it("planilla: número, fecha no futura y no muy anterior al periodo (mes vencido sí)", () => {
    const periodo = { desde: d("2026-11-01") };
    const hoy = d("2026-12-01");
    expect(problemaPlanilla({ numero: "9513032946", fechaPago: d("2026-11-06") }, periodo, hoy)).toBeNull();
    expect(problemaPlanilla({ numero: "95130", fechaPago: d("2026-11-06") }, periodo, hoy)).toMatch(/dígitos/);
    expect(problemaPlanilla({ numero: "9513032946", fechaPago: null }, periodo, hoy)).toMatch(/fecha/);
    expect(problemaPlanilla({ numero: "9513032946", fechaPago: d("2026-12-02") }, periodo, hoy)).toMatch(/futura/);
    expect(problemaPlanilla({ numero: "9513032946", fechaPago: d("2026-08-01") }, periodo, hoy)).toMatch(/anterior/);
  });

  it("para enviar: FO132 firmado por el contratista, planilla cargada y sus datos", () => {
    const nombres = {};
    const extra = { planillaOk: true, contratistaUsuarioId: "c", nombres };
    expect(faltantesParaAccion("ENVIAR", [], { ...extra, planillaOk: false })).toEqual(["A-BS-FO132", "PILA", "el número y la fecha de pago de la planilla"]);
    expect(faltantesParaAccion("ENVIAR", [{ codigo: "A-BS-FO132", firmantesQueFirmaron: [] }, { codigo: "PILA", firmantesQueFirmaron: [] }], extra)).toEqual([
      "la firma del contratista en «A-BS-FO132»",
    ]);
    expect(faltantesParaAccion("ENVIAR", [{ codigo: "A-BS-FO132", firmantesQueFirmaron: ["c"] }, { codigo: "PILA", firmantesQueFirmaron: [] }], extra)).toEqual([]);
  });

  it("para revisar: FO132 y FO116 firmados por el supervisor, control de procesos y planilla verificada", () => {
    const extra = { planillaOk: true, planillaVerificada: true, supervisoresIds: ["s"], nombres: { "A-BS-FO116": "Informe de supervisión" } };
    const completo = [
      { codigo: "A-BS-FO132", firmantesQueFirmaron: ["c", "s"] },
      { codigo: "A-BS-FO116", firmantesQueFirmaron: ["s"] },
      { codigo: "E-GE-FO02", firmantesQueFirmaron: [] },
    ];
    expect(faltantesParaAccion("REVISAR", completo, extra)).toEqual([]);
    expect(faltantesParaAccion("REVISAR", completo, { ...extra, planillaVerificada: false })).toEqual(["confirmar que verificó la planilla"]);
    expect(faltantesParaAccion("REVISAR", [{ codigo: "A-BS-FO132", firmantesQueFirmaron: ["c"] }, { codigo: "A-BS-FO116", firmantesQueFirmaron: [] }], extra)).toEqual([
      "la firma del supervisor en «A-BS-FO132»",
      "la firma del supervisor en «Informe de supervisión»",
      "E-GE-FO02",
    ]);
  });
});

describe("aprobación del pago y PDF para SECOP II (PR C)", () => {
  const nombres = { "A-BS-FO127": "Acta de pago parcial", "DOC-EQUIVALENTE": "Documento equivalente" };
  const ids = { contratistaUsuarioId: "c", supervisoresIds: ["s"], subdirectorId: "j", planillaOk: true, nombres };

  it("aprobar: documento equivalente firmado por el contratista y el acta con supervisor, contratista y Subdirector", () => {
    expect(faltantesParaAccion("APROBAR", [], ids)).toEqual(["Documento equivalente", "Acta de pago parcial"]);
    const casi = [
      { codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: ["c"] },
      { codigo: "A-BS-FO127", firmantesQueFirmaron: ["s", "c"] },
    ];
    expect(faltantesParaAccion("APROBAR", casi, ids)).toEqual(["la firma del Subdirector en «Acta de pago parcial»"]);
    expect(faltantesParaAccion("APROBAR", [casi[0]!, { codigo: "A-BS-FO127", firmantesQueFirmaron: ["s", "c", "j"] }], ids)).toEqual([]);
    expect(faltantesParaAccion("APROBAR", [{ codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: [] }, { codigo: "A-BS-FO127", firmantesQueFirmaron: ["j"] }], ids)).toEqual([
      "la firma del contratista en «Documento equivalente»",
      "la firma del supervisor en «Acta de pago parcial»",
      "la firma del contratista en «Acta de pago parcial»",
    ]);
  });

  it("sin Subdirector definido no se aprueba (otro jefe que firme no cuenta)", () => {
    const docs = [
      { codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: ["c"] },
      { codigo: "A-BS-FO127", firmantesQueFirmaron: ["s", "c", "otro"] },
    ];
    expect(faltantesParaAccion("APROBAR", docs, { ...ids, subdirectorId: null })[0]).toMatch(/Subdirector/);
    expect(faltantesParaAccion("APROBAR", docs, ids)).toEqual(["la firma del Subdirector en «Acta de pago parcial»"]);
  });

  it("n.º de la cuenta de cobro en SECOP II: el consecutivo del mes", () => {
    expect(numeroCuenta(1)).toBe("001");
    expect(numeroCuenta(12)).toBe("012");
  });

  it("cuenta de cobro: documento equivalente, FO132 y planilla, con el informe revisado", () => {
    expect(PAQUETES_SECOP.CUENTA.codigos).toEqual(["DOC-EQUIVALENTE", "A-BS-FO132", "PILA"]);
    const docs = [
      { codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: ["c"] },
      { codigo: "A-BS-FO132", firmantesQueFirmaron: ["c", "s"] },
      { codigo: "PILA", firmantesQueFirmaron: [] },
    ];
    expect(faltantesParaPaquete("CUENTA", "REVISADO", docs, ids)).toEqual([]);
    expect(faltantesParaPaquete("CUENTA", "APROBADO", docs, ids)).toEqual([]);
    expect(faltantesParaPaquete("CUENTA", "ENVIADO", docs, ids)).toEqual(["que el supervisor marque el informe revisado"]);
    expect(faltantesParaPaquete("CUENTA", "REVISADO", [docs[1]!, docs[2]!, { codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: [] }], ids)).toEqual([
      "la firma del contratista en «Documento equivalente»",
    ]);
  });

  it("aprobación del pago: acta e informe de supervisión, solo con el pago aprobado", () => {
    expect(PAQUETES_SECOP.APROBACION.codigos).toEqual(["A-BS-FO127", "A-BS-FO116"]);
    const docs = [
      { codigo: "A-BS-FO127", firmantesQueFirmaron: ["s", "c", "j"] },
      { codigo: "A-BS-FO116", firmantesQueFirmaron: ["s"] },
    ];
    expect(faltantesParaPaquete("APROBACION", "APROBADO", docs, ids)).toEqual([]);
    expect(faltantesParaPaquete("APROBACION", "REVISADO", docs, ids)).toEqual(["que el Subdirector apruebe el pago"]);
    expect(faltantesParaPaquete("APROBACION", "APROBADO", [docs[0]!], ids)).toEqual(["A-BS-FO116"]);
  });

  it("quién tiene el informe en cada estado", () => {
    expect(QUIEN_TIENE_EL_INFORME.ENVIADO).toBe("Supervisor");
    expect(QUIEN_TIENE_EL_INFORME.RECHAZADO).toBe("Contratista");
    expect(QUIEN_TIENE_EL_INFORME.REVISADO).toMatch(/Subdirector/);
  });
});

describe("último mes del CD-CPS: acta de recibo definitivo y pago final (decisión del 9-dic-2026)", () => {
  const nombres = { "A-BS-FO126": "Acta final", "DOC-EQUIVALENTE": "Documento equivalente" };
  const ids = { contratistaUsuarioId: "c", supervisoresIds: ["s"], subdirectorId: "j", planillaOk: true, nombres };
  const cps = { modalidadSeleccion: "CONTRATACION_DIRECTA" as const, causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" as const };
  // El contrato 210-17017-8 de la ayuda: del 28 de julio al 12 de diciembre de 2026, seis periodos.
  const fechas = { fechaInicio: new Date("2026-07-28T00:00:00Z"), fechaFinEstimada: new Date("2026-12-12T00:00:00Z") };

  it("el último mes usa el FO126 en lugar del FO127, con las mismas firmas y en el mismo lugar", () => {
    expect(codigoActaDelMes(true)).toBe("A-BS-FO126");
    expect(codigoActaDelMes(false)).toBe("A-BS-FO127");
    const ultimo = documentosDelMes(true).map((d) => d.codigo);
    const otro = documentosDelMes(false).map((d) => d.codigo);
    expect(ultimo).not.toContain("A-BS-FO127");
    // En el último mes, además, el supervisor carga la evaluación del proveedor (FO133) después del control de procesos.
    expect(ultimo.filter((c) => c !== "A-BS-FO133").indexOf("A-BS-FO126")).toBe(otro.indexOf("A-BS-FO127"));
    expect(ultimo.indexOf("A-BS-FO133")).toBe(ultimo.indexOf("E-GE-FO02") + 1);
    expect(firmantesDelDocumento("A-BS-FO126")).toEqual(["SUPERVISOR", "CONTRATISTA", "SUBDIRECTOR"]);
    expect(documentoDelMes("A-BS-FO126")?.rol).toBe("UNIDAD_GESTORA");
    expect(documentoBloqueado("A-BS-FO126", "ENVIADO")).toBe(true);
    expect(documentoBloqueado("A-BS-FO126", "REVISADO")).toBe(false);
    expect(CODIGOS_DEL_INFORME).toContain("A-BS-FO126");
  });

  it("aprobar el último pago pide el FO126 con las tres firmas", () => {
    const equivalente = { codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: ["c"] };
    expect(faltantesParaAccion("APROBAR", [equivalente], { ...ids, codigoActa: "A-BS-FO126" })).toEqual(["Acta final"]);
    expect(faltantesParaAccion("APROBAR", [equivalente, { codigo: "A-BS-FO126", firmantesQueFirmaron: ["s", "c"] }], { ...ids, codigoActa: "A-BS-FO126" })).toEqual([
      "la firma del Subdirector en «Acta final»",
    ]);
    expect(faltantesParaAccion("APROBAR", [equivalente, { codigo: "A-BS-FO126", firmantesQueFirmaron: ["s", "c", "j"] }], { ...ids, codigoActa: "A-BS-FO126" })).toEqual([]);
    // Un FO127 en el último mes no sirve para aprobar.
    expect(faltantesParaAccion("APROBAR", [equivalente, { codigo: "A-BS-FO127", firmantesQueFirmaron: ["s", "c", "j"] }], { ...ids, codigoActa: "A-BS-FO126" })).toEqual(["Acta final"]);
  });

  it("la aprobación del pago del último mes lleva el FO126", () => {
    expect(codigosDelPaquete("APROBACION", true)).toEqual(["A-BS-FO126", "A-BS-FO116", "A-BS-FO133"]);
    expect(codigosDelPaquete("APROBACION", false)).toEqual(["A-BS-FO127", "A-BS-FO116"]);
    expect(codigosDelPaquete("CUENTA", true)).toEqual(PAQUETES_SECOP.CUENTA.codigos);
    const docs = [
      { codigo: "A-BS-FO126", firmantesQueFirmaron: ["s", "c", "j"] },
      { codigo: "A-BS-FO116", firmantesQueFirmaron: ["s"] },
      { codigo: "A-BS-FO133", firmantesQueFirmaron: ["s", "c"] },
    ];
    expect(faltantesParaPaquete("APROBACION", "APROBADO", docs, { ...ids, ultimoMes: true })).toEqual([]);
    expect(faltantesParaPaquete("APROBACION", "APROBADO", docs, ids)).toEqual(["A-BS-FO127"]);
  });

  it("la evaluación del proveedor (FO133) va con la última cuenta (28-dic-2026)", () => {
    expect(firmantesDelDocumento("A-BS-FO133")).toEqual(["SUPERVISOR", "CONTRATISTA"]);
    expect(documentoDelMes("A-BS-FO133")?.rol).toBe("SUPERVISOR");
    expect(documentosDelMes(false).map((d) => d.codigo)).not.toContain("A-BS-FO133");
    expect(esActaFinalDelMes({ ...cps, ...fechas }, "A-BS-FO133", "2026-12")).toBe(true);
    expect(esActaFinalDelMes({ ...cps, ...fechas }, "A-BS-FO133", "2026-11")).toBe(false);
    const base = [
      { codigo: "A-BS-FO132", firmantesQueFirmaron: ["c", "s"] },
      { codigo: "A-BS-FO116", firmantesQueFirmaron: ["s"] },
      { codigo: "E-GE-FO02", firmantesQueFirmaron: [] },
    ];
    const revisar = (docs: typeof base, ultimoMes: boolean) => faltantesParaAccion("REVISAR", docs, { ...ids, planillaOk: true, planillaVerificada: true, ultimoMes });
    expect(revisar(base, false)).toEqual([]);
    expect(revisar(base, true)).toHaveLength(1);
    expect(revisar([...base, { codigo: "A-BS-FO133", firmantesQueFirmaron: [] }], true)[0]).toMatch(/firma del supervisor/);
    expect(revisar([...base, { codigo: "A-BS-FO133", firmantesQueFirmaron: ["s"] }], true)).toEqual([]);
    // Para aprobar el último pago, además, la firma del contratista en la evaluación.
    const aprobar = [
      { codigo: "DOC-EQUIVALENTE", firmantesQueFirmaron: ["c"] },
      { codigo: "A-BS-FO126", firmantesQueFirmaron: ["s", "c", "j"] },
      { codigo: "A-BS-FO133", firmantesQueFirmaron: ["s"] },
    ];
    expect(faltantesParaAccion("APROBAR", aprobar, { ...ids, planillaOk: true, codigoActa: "A-BS-FO126", ultimoMes: true }).join()).toMatch(/firma del contratista/);
  });

  it("el FO126 se asocia solo al último mes de un CD-CPS", () => {
    expect(esActaFinalDelMes({ ...cps, ...fechas }, "A-BS-FO126", "2026-12")).toBe(true);
    expect(esActaFinalDelMes({ ...cps, ...fechas }, "A-BS-FO126", "2026-11")).toBe(false);
    expect(esActaFinalDelMes({ ...cps, ...fechas }, "A-BS-FO127", "2026-12")).toBe(false);
    expect(esActaFinalDelMes({ ...cps, ...fechas }, "A-BS-FO126", null)).toBe(false);
    expect(esActaFinalDelMes({ modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null, ...fechas }, "A-BS-FO126", "2026-12")).toBe(false);
    expect(esActaFinalDelMes({ ...cps, fechaInicio: null, fechaFinEstimada: null }, "A-BS-FO126", "2026-12")).toBe(false);
  });

  it("en el último mes no se carga el acta de pago parcial", () => {
    expect(problemaActaDelUltimoMes({ ...cps, ...fechas }, "A-BS-FO127", "2026-12")).toMatch(/A-BS-FO126/);
    expect(problemaActaDelUltimoMes({ ...cps, ...fechas }, "A-BS-FO127", "2026-11")).toBeNull();
    expect(problemaActaDelUltimoMes({ ...cps, ...fechas }, "A-BS-FO132", "2026-12")).toBeNull();
  });
});
