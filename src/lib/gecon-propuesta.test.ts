import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { CLAVES_MATRIZ, definicionAviso } from "@/lib/avisos-correo";
import { plantillaDeEvento } from "@/lib/plantillas-correo-base";
import {
  constanciaPdf,
  esDevolucionAlOferente,
  esEtiquetaDeEnvio,
  esPasoDePropuesta,
  esPasoVerificarPropuesta,
  esPropuestaValidada,
  etiquetaDocumento,
  faltantesParaEnviar,
  requisitoDistinto,
  grupoParaOferente,
  type EstadoPropuesta,
} from "@/lib/gecon-propuesta";
import { mensajePropuestaDevuelta, mensajePropuestaEnviada } from "@/lib/gecon-propuesta-avisos";
import { RANURAS_SOLICITUD } from "@/lib/gecon-solicitud";
import { esPasoDeInvitacion } from "@/lib/gecon-cuenta-dominio";
import { PLANTILLAS_FLUJO } from "@/lib/flujos-plantillas";

const req = (orden: number, extra: Partial<{ nombre: string; codigoFormato: string | null; etapa: "PRECONTRACTUAL" | "CONTRACTUAL" }> = {}) => ({
  nombre: extra.nombre ?? "Requisito",
  codigoFormato: extra.codigoFormato ?? null,
  orden,
  etapa: extra.etapa ?? ("PRECONTRACTUAL" as const),
  causalContratacionDirecta: "SERVICIOS_PROFESIONALES_APOYO" as const,
});

describe("qué ve el oferente (A-BS-FO80)", () => {
  it("la invitación, su propuesta y sus documentos; nada de lo interno", () => {
    expect(grupoParaOferente(req(0, { codigoFormato: "A-BS-FO109" }))).toBe("INVITACION");
    expect(grupoParaOferente(req(112))).toBe("PROPUESTA");
    for (const n of [113, 114, 115, 116, 121, 124, 125, 126, 127, 128, 131]) expect(grupoParaOferente(req(n)), String(n)).toBe("SUYO");
    // RT, certificación de Talento Humano, CDP, verificaciones de Contratación, acta de idoneidad.
    for (const n of [101, 106, 109, 117, 118, 119, 120, 122, 129, 132]) expect(grupoParaOferente(req(n)), String(n)).toBeNull();
    expect(grupoParaOferente(req(0, { codigoFormato: "A-BS-FO85" }))).toBeNull();
    expect(grupoParaOferente(null)).toBeNull();
  });

  it("la carta de presentación ya no se carga en la solicitud: la presenta el oferente", () => {
    expect(RANURAS_SOLICITUD.some((r) => /carta de presentaci/i.test(r.nombre))).toBe(false);
  });
});

describe("pasos del flujo", () => {
  it("reconoce el paso de la propuesta, la validación y la devolución por sus etiquetas, sin tildes ni mayúsculas", () => {
    expect(esPasoDePropuesta([{ etiqueta: "Propuesta enviada" }])).toBe(true);
    expect(esPasoDePropuesta([{ etiqueta: "Invitación publicada" }])).toBe(false);
    expect(esEtiquetaDeEnvio("  PROPUESTA ENVIADA ")).toBe(true);
    expect(esEtiquetaDeEnvio(null)).toBe(false);
    expect(esPropuestaValidada("Propuesta válida")).toBe(true);
    expect(esPropuestaValidada("Devolver al oferente")).toBe(false);
    expect(esDevolucionAlOferente("Devolver al oferente")).toBe(true);
    expect(esDevolucionAlOferente("Devolver para corregir")).toBe(false);
    expect(esDevolucionAlOferente(null)).toBe(false);
  });

  it("el paso 16 es el de verificar, no el de asignar el abogado", () => {
    expect(esPasoVerificarPropuesta("Verificar la propuesta del oferente")).toBe(true);
    expect(esPasoVerificarPropuesta("Asignar el abogado de la propuesta")).toBe(false);
    expect(esPasoVerificarPropuesta(null)).toBe(false);
  });
});

describe("lo que falta para enviar (pasos 14 y 15)", () => {
  const doc = (aceptado: boolean) => ({ nombre: "RUT", aceptadoEn: aceptado ? new Date() : null });

  it("propuesta cargada y firmada, y todos los documentos aceptados", () => {
    expect(faltantesParaEnviar({ propuesta: null, documentos: [] })).toEqual(["Cargue su propuesta (carta de presentación)."]);
    expect(faltantesParaEnviar({ propuesta: { firmada: false }, documentos: [doc(false)] })).toEqual(["Firme su propuesta.", "Acepte el documento cargado a su nombre."]);
    expect(faltantesParaEnviar({ propuesta: { firmada: true }, documentos: [doc(false), doc(false), doc(true)] })).toEqual([
      "Acepte los 2 documentos cargados a su nombre.",
    ]);
    expect(faltantesParaEnviar({ propuesta: { firmada: true }, documentos: [doc(true)] })).toEqual([]);
  });

  it("después de una devolución exige una versión nueva, aunque la anterior esté firmada (decisión del 6-dic)", () => {
    const devuelta = new Date("2026-12-06T18:33:00Z");
    const antes = { firmada: true, createdAt: new Date("2026-12-06T17:59:00Z") };
    const despues = { firmada: false, createdAt: new Date("2026-12-06T18:35:00Z") };
    expect(faltantesParaEnviar({ propuesta: antes, documentos: [doc(true)], devolucion: { fecha: devuelta } })).toEqual([
      "Cargue y firme una versión nueva de su propuesta: la anterior se la devolvieron.",
    ]);
    expect(faltantesParaEnviar({ propuesta: despues, documentos: [doc(true)], devolucion: { fecha: devuelta } })).toEqual(["Firme su propuesta."]);
    expect(faltantesParaEnviar({ propuesta: { ...despues, firmada: true }, documentos: [doc(true)], devolucion: { fecha: devuelta } })).toEqual([]);
  });
});

describe("nombre de cada documento", () => {
  it("no repite el requisito cuando el documento se llama igual (cargado desde el checklist)", () => {
    const rut = { nombre: "Registro Único Tributario (RUT) actualizado", requisito: "Registro Único Tributario (RUT) actualizado" };
    expect(requisitoDistinto(rut)).toBeNull();
    expect(etiquetaDocumento(rut)).toBe("Registro Único Tributario (RUT) actualizado");
    expect(requisitoDistinto({ nombre: "registro unico tributario (rut) actualizado ", requisito: rut.requisito })).toBeNull();
    const otro = { nombre: "rut-2026.pdf", requisito: rut.requisito };
    expect(requisitoDistinto(otro)).toBe(rut.requisito);
    expect(etiquetaDocumento(otro)).toBe("Registro Único Tributario (RUT) actualizado: rut-2026.pdf");
    expect(etiquetaDocumento({ nombre: "constancia.pdf", requisito: "" })).toBe("constancia.pdf");
  });
});

describe("constancia del paso 15", () => {
  const fecha = new Date("2026-12-06T15:30:00Z");
  const base: EstadoPropuesta = {
    expediente: { id: "e1", numero: "CDMB-CTO-2026-000007", codigoProceso: "CD-CPS-0007-2026", objeto: "Apoyo profesional ≥ 6 meses", dependencia: "SEYCA", profesional: null },
    oferente: { nombre: "Ana Pérez", documento: "1098765432" },
    invitacion: [],
    propuesta: { id: "p1", nombre: "propuesta.pdf", requisito: "Carta", mimeType: "application/pdf", createdAt: fecha, subidoPor: "Ana", firmada: true, firmadaEn: fecha, solicitudFirmaId: null },
    documentos: Array.from({ length: 40 }, (_, i) => ({
      id: `d${i}`,
      nombre: `documento-${i}.pdf`,
      requisito: "Registro Único Tributario (RUT) actualizado",
      mimeType: "application/pdf",
      createdAt: fecha,
      subidoPor: "Unidad Gestora",
      aceptadoEn: fecha,
      observacion: i === 3 ? "La fecha del RUT no es la última 🙂" : null,
    })),
    constancias: [],
    momento: "PROPUESTA",
    devolucion: null,
    enviadaEn: null,
    puedeEditar: true,
    faltan: [],
  };

  it("genera un PDF válido, de varias páginas si la lista es larga, aunque haya caracteres fuera de WinAnsi", async () => {
    const bytes = await constanciaPdf(base, fecha);
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBeGreaterThan(1);
    expect(pdf.getTitle()).toBe("Constancia de aceptación del oferente");
  });
});

describe("avisos de la propuesta", () => {
  it("están en la matriz solo para GECON, en la categoría de solicitudes y con su plantilla", () => {
    for (const evento of ["PROPUESTA_ENVIADA", "PROPUESTA_DEVUELTA"] as const) {
      expect(CLAVES_MATRIZ.filter((c) => c.endsWith(`.${evento}`))).toEqual([`GECON.${evento}`]);
      expect(definicionAviso(evento).categoria).toBe("SOLICITUDES");
      expect(plantillaDeEvento(evento, "GECON")).toBe(evento);
    }
  });

  it("enviada: quién, el proceso y cuántos documentos traen observación", () => {
    const m = mensajePropuestaEnviada({ oferente: "Ana <Pérez>", codigoProceso: "CD-CPS-0007-2026", objeto: "Apoyo", observaciones: 2 }, "/contratacion/expedientes/e1");
    expect(m.asunto).toBe("Propuesta enviada · CD-CPS-0007-2026");
    expect(m.cuerpoHtml).toContain("<strong>Ana &lt;Pérez&gt;</strong> envió su propuesta firmada");
    expect(m.cuerpoHtml).toContain("Dejó observaciones en 2 documento(s).");
    const sin = mensajePropuestaEnviada({ oferente: "Ana", codigoProceso: "CD-CPS-0007-2026", objeto: "", observaciones: 0 }, "/x");
    expect(sin.cuerpoHtml).not.toContain("Dejó observaciones");
    expect(sin.cuerpoHtml).not.toContain("Objeto:");
  });

  it("devuelta: lleva las observaciones del abogado, escapadas, y apunta a donde se le pase", () => {
    const m = mensajePropuestaDevuelta({ oferente: "Ana", codigoProceso: "CD-CPS-0007-2026", motivo: " Falta la <firma> " }, "/contratacion/propuesta/e1");
    expect(m.asunto).toBe("Propuesta devuelta · CD-CPS-0007-2026");
    expect(m.cuerpoHtml).toContain("Observaciones: Falta la &lt;firma&gt;");
    expect(m.enlace?.ruta).toBe("/contratacion/propuesta/e1");
    expect(mensajePropuestaDevuelta({ oferente: "Ana", codigoProceso: "X", motivo: "  " }, "/x").cuerpoHtml).toContain("Sin observaciones.");
  });
});

describe("plantilla CD-CPS con propuesta en GECON", () => {
  const t = PLANTILLAS_FLUJO.find((p) => p.nombre === "Contratación directa CD-CPS con propuesta en GECON (A-BS-PR29)")!;
  const paso = (clave: string) => t.pasos.find((p) => p.clave === clave)!;
  const hacia = (clave: string) => Object.fromEntries((paso(clave).transiciones ?? []).map((x) => [x.etiqueta, x.hacia]));

  it("existe, aplica a CD-CPS y mantiene el nombre de la versión anterior aparte", () => {
    expect(t.ambito).toBe("CONTRATO");
    expect(t.causalContratacionDirecta).toBe("SERVICIOS_PROFESIONALES_APOYO");
    expect(PLANTILLAS_FLUJO.some((p) => p.nombre === "Contratación directa CD-CPS (A-BS-PR29)")).toBe(true);
  });

  it("publica la invitación en GECON (dispara la cuenta de dominio y el aviso) y espera la propuesta del oferente", () => {
    expect(esPasoDeInvitacion(paso("invitacion").nombre, null)).toBe(true);
    expect(hacia("invitacion")).toEqual({ "Invitación publicada": "propuesta" });
    expect(esPasoDePropuesta(paso("propuesta").transiciones!)).toBe(true);
    expect(hacia("propuesta")).toEqual({ "Propuesta enviada": "asignar_abogado" });
    expect(t.pasos.some((p) => /secop/i.test(p.nombre) && p.clave !== "contrato_secop")).toBe(false);
  });

  it("15.1: el Servidor designado asigna a mano el abogado que verifica; 16: valida o devuelve solo al oferente", () => {
    expect(paso("asignar_abogado").cargoClave).toBe("GECON:SERVIDOR_DESIGNADO");
    expect(esPasoVerificarPropuesta(paso("asignar_abogado").nombre)).toBe(false);
    expect(paso("verificar_propuesta").asignacion).toBe("MANUAL");
    expect(esPasoVerificarPropuesta(paso("verificar_propuesta").nombre)).toBe(true);
    const h = hacia("verificar_propuesta");
    expect(Object.keys(h).filter(esPropuestaValidada).map((k) => h[k])).toEqual(["idoneidad"]);
    expect(Object.keys(h).filter(esDevolucionAlOferente).map((k) => h[k])).toEqual(["propuesta"]);
  });

  it("después de la propuesta siguen idoneidad, número, SECOP II y legalización como en la versión anterior", () => {
    expect(hacia("idoneidad")).toEqual({ "Enviar a revisión del Jefe": "revision_acta" });
    expect(hacia("revision_acta")["Aprobar y ordenar numerar"]).toBe("numero");
    expect(hacia("numero")).toEqual({ "Contrato numerado": "contrato_secop" });
    expect(hacia("envio")).toEqual({ "Documentos enviados": "legalizado" });
  });
});
