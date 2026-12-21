import { describe, expect, it } from "vitest";
import requisitosJson from "../../data/contratacion/requisitos.json";
import { CAUSAL_CPS } from "@/lib/gecon-catalogo-cps";
import type { RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { CARGA_POR_FO80 } from "@/lib/gecon-quien-carga";
import { RANURAS_SOLICITUD } from "@/lib/gecon-solicitud";
import {
  FIRMA_POR_FO80,
  comoSeFirmaRequisito,
  mensajeNoSeFirma,
  soloSeValida,
  textoSoloSeValida,
  type ExpedienteFirma,
} from "@/lib/gecon-firma-requisito";

type Fila = RequisitoOrdenableFo80 & { modalidadSeleccion: string | null; aplicaTipoContrato?: string };

const precontractualCps = (requisitosJson as Partial<Fila>[])
  .map((r) => ({ ...r, modalidadSeleccion: r.modalidadSeleccion ?? null, causalContratacionDirecta: r.causalContratacionDirecta ?? null }) as Fila)
  .filter(
    (r) =>
      r.etapa === "PRECONTRACTUAL" &&
      (r.modalidadSeleccion === null || r.modalidadSeleccion === "CONTRATACION_DIRECTA") &&
      (r.causalContratacionDirecta === null || r.causalContratacionDirecta === CAUSAL_CPS) &&
      r.aplicaTipoContrato !== "SOLO_OBRA"
  );

const CPS: ExpedienteFirma = { modalidadSeleccion: "CONTRATACION_DIRECTA", causalContratacionDirecta: CAUSAL_CPS };

function regla(nombre: string) {
  const r = precontractualCps.find((x) => x.nombre === nombre);
  if (!r) throw new Error(`No está en el catálogo: ${nombre}`);
  return comoSeFirmaRequisito(r, CPS);
}

describe("qué se firma en GECON y qué solo se valida (CD-CPS, precontractual)", () => {
  it("lo que se firmó en la solicitud solo se valida: RT, A-BS-FO86 y certificación de Talento Humano", () => {
    for (const nombre of [
      "Requerimiento técnico",
      "Solicitud de personal idóneo para desarrollar el objeto contractual",
      "Certificación de personal insuficiente",
    ]) {
      expect(regla(nombre)?.modo, nombre).toBe("VIENE_FIRMADO");
      expect(soloSeValida(regla(nombre)), nombre).toBe(true);
    }
  });

  it("las casillas de la solicitud que llevan firma quedan como «ya viene firmado»", () => {
    for (const ranura of RANURAS_SOLICITUD.filter((r) => r.firma)) {
      const r = precontractualCps.find((x) =>
        ranura.requisitoCatalogo?.codigoFormato
          ? x.codigoFormato === ranura.requisitoCatalogo.codigoFormato
          : x.nombre === (ranura.requisitoCatalogo?.nombre ?? ranura.nombre)
      );
      expect(comoSeFirmaRequisito(r!, CPS)?.modo, ranura.clave).toBe("VIENE_FIRMADO");
    }
  });

  it("los documentos del oferente, las consultas, el CDP y el RP son externos", () => {
    for (const nombre of [
      "Hoja de vida SIGEP",
      "Documento de identidad",
      "Registro Único Tributario (RUT) actualizado",
      "Certificación de la cuenta bancaria del oferente",
      "Verificación de antecedentes fiscales (Contraloría General de la República)",
      "Consulta de inhabilidades por delitos sexuales cometidos contra menores de 18 años",
      "Consulta de afiliación en la ADRES (antes FOSYGA)",
      "Certificado de Disponibilidad Presupuestal (CDP)",
      "Registro Presupuestal (RP)",
    ]) {
      expect(regla(nombre)?.modo, nombre).toBe("EXTERNO");
    }
  });

  it("el anexo complementario al contrato no lleva firma (A-BS-PR29, act. 18, nota 1)", () => {
    expect(regla("Anexo complementario al contrato de prestación de servicios")?.modo).toBe("SIN_FIRMA");
  });

  it("se firma en GECON lo que elabora Contratación o la dependencia para el contrato", () => {
    for (const nombre of [
      "Solicitud de certificado del Plan Anual de Adquisiciones y del CDP",
      "Certificado de existencia en el Plan Anual de Adquisiciones",
      "Estudio del sector / estudio de mercado",
      "Estudios y documentos previos",
      "Invitación a presentar propuesta",
      "Acta de verificación de idoneidad y selección del contratista",
      "Acta de aprobación de garantías",
      "Designación de supervisor",
    ]) {
      expect(regla(nombre)?.modo, nombre).toBe("SE_FIRMA");
      expect(soloSeValida(regla(nombre)), nombre).toBe(false);
    }
    expect(regla("Solicitud de certificado del Plan Anual de Adquisiciones y del CDP")?.quien).toMatch(/Director General/);
  });

  it("cubre los mismos números del FO80 que «quién carga»", () => {
    expect(Object.keys(FIRMA_POR_FO80).sort()).toEqual(Object.keys(CARGA_POR_FO80).sort());
  });

  it("fuera del CD-CPS, de la etapa precontractual o del FO80 no hay regla", () => {
    const rt = precontractualCps.find((x) => x.nombre === "Requerimiento técnico")!;
    expect(comoSeFirmaRequisito(rt, { modalidadSeleccion: "MINIMA_CUANTIA", causalContratacionDirecta: null })).toBeNull();
    expect(comoSeFirmaRequisito({ ...rt, etapa: "CONTRACTUAL" }, CPS)).toBeNull();
    expect(regla("Aviso de no limitación a Mipymes")).toBeNull();
    expect(soloSeValida(null)).toBe(false);
  });

  it("explica por qué solo se valida", () => {
    const rt = regla("Requerimiento técnico")!;
    expect(textoSoloSeValida(rt)).toBe(
      "Ya viene firmado: El jefe de la dependencia, en la solicitud (A-BS-PR29, act. 4). En GECON solo se revisa y se aprueba."
    );
    expect(mensajeNoSeFirma(rt)).toMatch(/^Este documento no se firma en GECON\. Ya viene firmado/);
  });
});
