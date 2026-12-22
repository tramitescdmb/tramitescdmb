import { describe, expect, it } from "vitest";
import requisitosJson from "../../data/contratacion/requisitos.json";
import { CAUSAL_CPS } from "@/lib/gecon-catalogo-cps";
import type { RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { RANURAS_SOLICITUD } from "@/lib/gecon-solicitud";
import {
  CARGA_POR_FO80,
  mensajeQuienCarga,
  puedeCargarSegunQuien,
  quienCargaEnTexto,
  quienCargaRequisito,
  type Cargador,
  type ExpedienteQuienCarga,
} from "@/lib/gecon-quien-carga";

type Fila = RequisitoOrdenableFo80 & { modalidadSeleccion: string | null; aplicaTipoContrato?: string };

const catalogo = (requisitosJson as Partial<Fila>[]).map(
  (r) => ({ ...r, modalidadSeleccion: r.modalidadSeleccion ?? null, causalContratacionDirecta: r.causalContratacionDirecta ?? null }) as Fila
);

/** Lo que pide la etapa precontractual de un CD-CPS. */
const precontractualCps = catalogo.filter(
  (r) =>
    r.etapa === "PRECONTRACTUAL" &&
    (r.modalidadSeleccion === null || r.modalidadSeleccion === "CONTRATACION_DIRECTA") &&
    (r.causalContratacionDirecta === null || r.causalContratacionDirecta === CAUSAL_CPS) &&
    r.aplicaTipoContrato !== "SOLO_OBRA"
);

const CPS: ExpedienteQuienCarga = { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: CAUSAL_CPS };

function requisito(nombre: string): Fila {
  const r = precontractualCps.find((x) => x.nombre === nombre);
  if (!r) throw new Error(`No está en el catálogo: ${nombre}`);
  return r;
}

const deSolicitud = (nombre: string) => quienCargaRequisito(requisito(nombre), CPS, true);

describe("quién carga cada documento precontractual del CD-CPS", () => {
  it("la solicitud del certificado del PAA y del CDP es de Contratación, no de la Unidad Gestora (A-BS-PR29, act. 6)", () => {
    const quien = deSolicitud("Solicitud de certificado del Plan Anual de Adquisiciones y del CDP");
    expect(quien).toEqual(["CONTRATACION"]);
    expect(puedeCargarSegunQuien(quien, new Set<Cargador>(["UNIDAD_GESTORA"]))).toBe(false);
    expect(puedeCargarSegunQuien(quien, new Set<Cargador>(["CONTRATACION"]))).toBe(true);
  });

  it("el RT y el A-BS-FO86 son de la Unidad Gestora", () => {
    expect(deSolicitud("Requerimiento técnico")).toEqual(["UNIDAD_GESTORA"]);
    expect(deSolicitud("Solicitud de personal idóneo para desarrollar el objeto contractual")).toEqual(["UNIDAD_GESTORA"]);
  });

  it("las certificaciones son de quien las expide", () => {
    expect(deSolicitud("Certificación de personal insuficiente")).toEqual(["TALENTO_HUMANO"]);
    expect(deSolicitud("Certificación de registro del proyecto en el Banco de Programas y Proyectos")).toEqual(["BANCO_PROYECTOS"]);
    expect(deSolicitud("Certificado de existencia en el Plan Anual de Adquisiciones")).toEqual(["CONTRATACION"]);
    expect(deSolicitud("Certificado de Disponibilidad Presupuestal (CDP)")).toEqual(["PRESUPUESTO", "CONTRATACION"]);
    expect(deSolicitud("Registro Presupuestal (RP)")).toEqual(["PRESUPUESTO", "SERVIDOR_DESIGNADO"]);
  });

  it("los documentos que elabora la Oficina de Contratación son solo suyos", () => {
    for (const nombre of [
      "Estudios y documentos previos",
      "Estudio del sector / estudio de mercado",
      "Invitación a presentar propuesta",
      "Anexo complementario al contrato de prestación de servicios",
      "Acta de verificación de idoneidad y selección del contratista",
      "Consulta de afiliación en la ADRES (antes FOSYGA)",
      "Carta de presentación de la propuesta (sin inhabilidades ni incompatibilidades)",
    ]) {
      expect(deSolicitud(nombre), nombre).toEqual(["CONTRATACION"]);
    }
  });

  it("el Servidor designado carga solo lo de la legalización: RP y acta de garantías (A-BS-PR29, act. 23, 24 y 26)", () => {
    expect(deSolicitud("Acta de aprobación de garantías")).toEqual(["SERVIDOR_DESIGNADO"]);
    const servidor = new Set<Cargador>(["SERVIDOR_DESIGNADO"]);
    expect(puedeCargarSegunQuien(deSolicitud("Registro Presupuestal (RP)"), servidor)).toBe(true);
    for (const nombre of ["Estudios y documentos previos", "Solicitud de certificado del Plan Anual de Adquisiciones y del CDP", "Requerimiento técnico"]) {
      expect(puedeCargarSegunQuien(deSolicitud(nombre), servidor), nombre).toBe(false);
    }
  });

  it("los antecedentes los carga la Unidad Gestora y los verifica Contratación; delitos sexuales y profesión, solo la Unidad Gestora", () => {
    expect(deSolicitud("Verificación de antecedentes fiscales (Contraloría General de la República)")).toEqual(["UNIDAD_GESTORA", "CONTRATACION"]);
    expect(deSolicitud("Verificación de la situación militar (menores de 50 años)")).toEqual(["UNIDAD_GESTORA", "CONTRATACION"]);
    expect(deSolicitud("Consulta de inhabilidades por delitos sexuales cometidos contra menores de 18 años")).toEqual(["UNIDAD_GESTORA"]);
    expect(deSolicitud("Antecedentes disciplinarios de la profesión (Rama Judicial, COPNIA u otro consejo profesional)")).toEqual(["UNIDAD_GESTORA"]);
  });

  it("la designación del supervisor la carga la Unidad Gestora o el jefe de la dependencia", () => {
    expect(deSolicitud("Designación de supervisor")).toEqual(["UNIDAD_GESTORA", "JEFE_DEPENDENCIA"]);
  });

  it("cada casilla de la solicitud queda en un requisito que carga su responsable", () => {
    for (const ranura of RANURAS_SOLICITUD) {
      const r = precontractualCps.find((x) =>
        ranura.requisitoCatalogo?.codigoFormato
          ? x.codigoFormato === ranura.requisitoCatalogo.codigoFormato
          : x.nombre === (ranura.requisitoCatalogo?.nombre ?? ranura.nombre)
      );
      expect(r, ranura.clave).toBeDefined();
      expect(quienCargaRequisito(r!, CPS, true), ranura.clave).toContain(ranura.responsable);
    }
  });

  it("todo requisito precontractual del CD-CPS que figura en el FO80 tiene quién lo carga", () => {
    const sinRegla = precontractualCps.filter((r) => quienCargaRequisito(r, CPS, true) === null).map((r) => r.nombre);
    // Lo que no figura en el FO80 (no aplica a CD-CPS o lo agrega Contratación) queda sin restricción.
    expect(sinRegla.sort()).toEqual(
      [
        "Acta administrativa de justificación de la contratación directa",
        "Aviso de no limitación a Mipymes",
      ].sort()
    );
  });

  it("en un expediente sin solicitud (lo creó Contratación) Contratación también puede cargar lo de los demás", () => {
    expect(quienCargaRequisito(requisito("Requerimiento técnico"), CPS, false)).toEqual(["UNIDAD_GESTORA", "CONTRATACION"]);
    expect(quienCargaRequisito(requisito("Certificación de personal insuficiente"), CPS, false)).toEqual(["TALENTO_HUMANO", "CONTRATACION"]);
    expect(quienCargaRequisito(requisito("Estudios y documentos previos"), CPS, false)).toEqual(["CONTRATACION"]);
  });

  it("no restringe fuera del CD-CPS ni fuera de la etapa precontractual", () => {
    const rt = requisito("Requerimiento técnico");
    expect(quienCargaRequisito(rt, { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: "URGENCIA_MANIFIESTA" }, true)).toBeNull();
    expect(quienCargaRequisito(rt, { modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null }, true)).toBeNull();
    expect(quienCargaRequisito({ ...rt, etapa: "CONTRACTUAL" }, CPS, true)).toBeNull();
    expect(puedeCargarSegunQuien(null, new Set())).toBe(true);
  });

  it("solo usa números del A-BS-FO80", () => {
    for (const n of Object.keys(CARGA_POR_FO80).map(Number)) expect(n >= 1 && n <= 46).toBe(true);
  });

  it("dice quién lo carga", () => {
    expect(quienCargaEnTexto(["CONTRATACION"])).toBe("la Oficina de Contratación (Profesional líder)");
    expect(quienCargaEnTexto(["PRESUPUESTO", "CONTRATACION"])).toBe("el Grupo de Presupuesto de la SAF o la Oficina de Contratación (Profesional líder)");
    expect(mensajeQuienCarga(["CONTRATACION"])).toBe("Este documento lo carga la Oficina de Contratación (Profesional líder) (A-BS-FO80 y A-BS-PR29).");
  });
});
