import { describe, expect, it } from "vitest";
import {
  aplicaInformeDelMes,
  contratistaPuedeEditar,
  documentoBloqueado,
  esNumeroPlanilla,
  faltantesParaAccion,
  firmantesDelDocumento,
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
