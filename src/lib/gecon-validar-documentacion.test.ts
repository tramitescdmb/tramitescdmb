import { describe, expect, it } from "vitest";
import { PLANTILLAS_FLUJO } from "@/lib/flujos-plantillas";
import { CAUSAL_CPS } from "@/lib/gecon-catalogo-cps";
import {
  ETIQUETA_DOCUMENTACION_VALIDADA,
  esEtiquetaDocumentacionValidada,
  mensajeFaltaValidar,
  requisitosSinValidarDeLaUnidadGestora,
  type DocumentoParaValidar,
} from "@/lib/gecon-validar-documentacion";

const cps = { modalidadSeleccion: "CONTRATACION_DIRECTA" as const, causalContratacionDirecta: CAUSAL_CPS };
const req = (nombre: string, orden: number) => ({ nombre, orden, etapa: "PRECONTRACTUAL" as const, codigoFormato: null, causalContratacionDirecta: CAUSAL_CPS });
let n = 0;
const doc = (requisito: ReturnType<typeof req>, estadoValidacion: string, minuto: number): DocumentoParaValidar => ({
  id: `d${++n}`,
  requisitoId: requisito.nombre,
  estadoValidacion,
  createdAt: new Date(2026, 11, 23, 8, minuto),
  requisito,
});
const RT = req("Requerimiento técnico", 102);
const CEDULA = req("Documento de identidad", 125);
const ESTUDIOS = req("Estudios y documentos previos", 110);

describe("primer paso del Profesional líder: validar lo de la Unidad Gestora", () => {
  it("la plantilla CD-CPS con propuesta empieza por validar la documentación y luego pide el PAA y el CDP", () => {
    const t = PLANTILLAS_FLUJO.find((p) => p.nombre === "Contratación directa CD-CPS con propuesta en GECON (A-BS-PR29)")!;
    expect(t.pasos[0]).toMatchObject({ clave: "validar_documentacion", asignacion: "PERSONAL_ASIGNADO" });
    expect(t.pasos[0]!.transiciones).toEqual([{ etiqueta: ETIQUETA_DOCUMENTACION_VALIDADA, hacia: "solicitud_paa_cdp" }]);
    expect(esEtiquetaDocumentacionValidada(" Documentación validada ")).toBe(true);
    expect(esEtiquetaDocumentacionValidada("Solicitudes enviadas")).toBe(false);
  });

  it("cuenta lo pendiente y lo devuelto sin corregir de la Unidad Gestora, no lo de Contratación", () => {
    const docs = [doc(RT, "APROBADO", 1), doc(CEDULA, "PENDIENTE", 2), doc(ESTUDIOS, "PENDIENTE", 3)];
    expect(requisitosSinValidarDeLaUnidadGestora(docs, cps)).toEqual(["Documento de identidad"]);
  });

  it("un devuelto con versión corregida no cuenta, pero la corrección sí mientras esté pendiente", () => {
    expect(requisitosSinValidarDeLaUnidadGestora([doc(RT, "RECHAZADO", 1)], cps)).toEqual(["Requerimiento técnico"]);
    expect(requisitosSinValidarDeLaUnidadGestora([doc(RT, "RECHAZADO", 1), doc(RT, "APROBADO", 5)], cps)).toEqual([]);
    expect(requisitosSinValidarDeLaUnidadGestora([doc(RT, "RECHAZADO", 1), doc(RT, "PENDIENTE", 5)], cps)).toEqual(["Requerimiento técnico"]);
  });

  it("fuera del CD-CPS no bloquea y el mensaje resume la lista", () => {
    expect(requisitosSinValidarDeLaUnidadGestora([doc(CEDULA, "PENDIENTE", 1)], { modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null })).toEqual([]);
    const m = mensajeFaltaValidar(["a", "b", "c", "d", "e", "f", "g"]);
    expect(m).toContain("a; b; c; d; e y 2 más");
  });
});
