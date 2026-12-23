import { describe, expect, it } from "vitest";
import type { AlertasDocumento } from "@/lib/gecon-alertas-externas";
import { fechaDelCertificado, filasAntecedentes, leerCertificado, resumenAntecedentes, type CertificadoExpediente, type ClaveCertificado } from "@/lib/gecon-certificados";

const HOY = "2026-12-23";
const DOC = "1098000111";
// Frases oficiales de cada certificado; el documento es ficticio.
const LIMPIOS: Record<ClaveCertificado, string> = {
  antecedentes_disciplinarios: `Bogotá DC, 09 de diciembre del 2026. La PROCURADURIA GENERAL DE LA NACIÓN certifica que una vez consultado el Sistema (SIRI), el(la) señor(a) con Cédula de ciudadanía Número ${DOC}: NO REGISTRA SANCIONES NI INHABILIDADES VIGENTES`,
  antecedentes_fiscales: `Que una vez consultado el Sistema de Información del Boletín de Responsables Fiscales 'SIBOR', hoy miércoles 09 de diciembre de 2026, a las 14:37:29, el número de identificación ${DOC}, NO SE ENCUENTRA REPORTADO COMO RESPONSABLE FISCAL.`,
  antecedentes_judiciales: `La Policía Nacional de Colombia informa: Que siendo las 02:39:08 PM horas del 09/12/2026, el ciudadano identificado con: Cédula de Ciudadanía Nº ${DOC} NO TIENE ASUNTOS PENDIENTES CON LAS AUTORIDADES JUDICIALES`,
  rnmc: `Que a la fecha, 09/12/2026 02:39:51 p. m. el ciudadano con Cédula de Ciudadanía Nº. ${DOC}. NO TIENE MEDIDAS CORRECTIVAS PENDIENTES POR CUMPLIR.`,
  delitos_sexuales: `Consulta de inhabilidades Ley 1918 de 2018. 09/12/2026. El ciudadano con CC ${DOC} NO REGISTRA INHABILIDAD`,
  redam: `REDAM. Fecha 09/12/2026. El ciudadano identificado con CC ${DOC} NO SE ENCUENTRA INSCRITO en el registro de deudores alimentarios morosos`,
};
const claves = Object.keys(LIMPIOS) as ClaveCertificado[];

describe("lectura de certificados", () => {
  it.each(claves)("%s: no registra, con su fecha", (clave) => {
    expect(leerCertificado(clave, LIMPIOS[clave], DOC, HOY)).toEqual({ estado: "SIN_REGISTROS", fecha: "2026-12-09" });
  });
  it.each(claves)("%s: sin la negación nunca queda sin registros", (clave) => {
    const r = leerCertificado(clave, LIMPIOS[clave].replace(/\bNO /g, ""), DOC, HOY).estado;
    expect(r).toBe(clave === "antecedentes_judiciales" ? "REVISAR" : "CON_REGISTROS");
  });
  it("deja para revisión lo que se contradice y lo que es de otra entidad", () => {
    expect(leerCertificado("rnmc", `${LIMPIOS.rnmc} TIENE MEDIDAS CORRECTIVAS PENDIENTES`, DOC, HOY).estado).toBe("REVISAR");
    expect(leerCertificado("antecedentes_fiscales", LIMPIOS.rnmc, DOC, HOY).estado).toBe("REVISAR");
  });
  it("exige el documento de la persona, con o sin puntos", () => {
    expect(leerCertificado("rnmc", LIMPIOS.rnmc, "1098000112", HOY).estado).toBe("OTRO_DOCUMENTO");
    expect(leerCertificado("rnmc", LIMPIOS.rnmc, "98000111", HOY).estado).toBe("OTRO_DOCUMENTO");
    expect(leerCertificado("rnmc", LIMPIOS.rnmc.replace(DOC, "1.098.000.111"), DOC, HOY).estado).toBe("SIN_REGISTROS");
    expect(leerCertificado("antecedentes_fiscales", LIMPIOS.antecedentes_fiscales.replace(DOC, "8902015730"), "890201573", HOY).estado).toBe("SIN_REGISTROS");
  });
  it("un escaneado no trae texto", () => {
    expect(leerCertificado("redam", null, DOC, HOY).estado).toBe("SIN_TEXTO");
    expect(leerCertificado("redam", "Página 1", DOC, HOY).estado).toBe("SIN_TEXTO");
  });
  it("toma la fecha más reciente que no sea futura", () => {
    expect(fechaDelCertificado("Ley del 15 de agosto de 2000. Expedido el 1 de diciembre de 2026. Válido hasta 01/03/2027", HOY)).toBe("2026-12-01");
    expect(fechaDelCertificado("sin fecha", HOY)).toBeNull();
  });
});

describe("resultado por entidad", () => {
  const nada = { ok: true as const, datos: [] };
  const base: AlertasDocumento = { documento: DOC, sanciones: nada, pep: nada, multas: nada, mercantil: nada, representante: null };
  const cert = (clave: ClaveCertificado, estado: CertificadoExpediente["estado"]): CertificadoExpediente => ({ clave, estado, fecha: null, documentoId: "d" });
  const de = (a: AlertasDocumento, c: CertificadoExpediente[] | null, clave: string) => filasAntecedentes(a, c).find((f) => f.clave === clave)!;

  it("sin certificados solo afirma lo que se consulta en línea", () => {
    const filas = filasAntecedentes(base, null);
    expect(filas).toHaveLength(7);
    expect(filas.filter((f) => f.resultado === "NO_REGISTRA").map((f) => f.clave)).toEqual(["antecedentes_disciplinarios", "multas_secop"]);
    expect(filas.filter((f) => f.resultado === "SIN_VERIFICAR")).toHaveLength(5);
  });
  it("con el certificado dice registra o no registra", () => {
    expect(de(base, [cert("redam", "SIN_REGISTROS")], "redam").resultado).toBe("NO_REGISTRA");
    expect(de(base, [cert("redam", "CON_REGISTROS")], "redam")).toMatchObject({ resultado: "REGISTRA", conclusion: "Tiene inscripción en el registro de deudores alimentarios morosos" });
    for (const e of ["REVISAR", "OTRO_DOCUMENTO", "SIN_TEXTO", "FALTA"] as const) expect(de(base, [cert("redam", e)], "redam").resultado).toBe("SIN_VERIFICAR");
  });
  it("en la Procuraduría pesan más las sanciones y el certificado que no se entiende", () => {
    const sancionado: AlertasDocumento = { ...base, sanciones: { ok: true, datos: [{ numeroSiri: "1", sanciones: [], fechaEfectos: null, autoridad: null, cargo: null, entidad: null }] } };
    const clave = "antecedentes_disciplinarios";
    expect(de(sancionado, [cert(clave, "SIN_REGISTROS")], clave).resultado).toBe("REGISTRA");
    expect(de(base, [cert(clave, "REVISAR")], clave).resultado).toBe("SIN_VERIFICAR");
    expect(de({ ...base, sanciones: { ok: false } }, null, clave).resultado).toBe("SIN_VERIFICAR");
    expect(de({ ...base, sanciones: { ok: false } }, [cert(clave, "SIN_REGISTROS")], clave).resultado).toBe("NO_REGISTRA");
  });
  it("si SECOP no responde queda sin verificar", () => {
    expect(de({ ...base, multas: { ok: false } }, null, "multas_secop").resultado).toBe("SIN_VERIFICAR");
  });
  it("el resumen del expediente cuenta todas las entidades", () => {
    const todos = claves.map((c) => cert(c, "SIN_REGISTROS"));
    const con = (clave: ClaveCertificado, estado: CertificadoExpediente["estado"]) => todos.map((c) => (c.clave === clave ? { ...c, estado } : c));
    expect(resumenAntecedentes(base, todos).tono).toBe("bien");
    expect(resumenAntecedentes(base, con("redam", "CON_REGISTROS")).tono).toBe("alerta");
    expect(resumenAntecedentes(base, con("rnmc", "FALTA")).tono).toBe("incompleto");
    const multa = { plataforma: "SECOP I" as const, entidad: null, tipo: "Multa", acto: null, contrato: null, valor: null, fecha: null };
    expect(resumenAntecedentes({ ...base, multas: { ok: true, datos: [multa] } }, todos).tono).toBe("aviso");
    expect(resumenAntecedentes(base, null).tono).toBe("bien");
  });
});
