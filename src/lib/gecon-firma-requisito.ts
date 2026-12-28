/**
 * GECON · Qué documentos precontractuales del CD-CPS se firman en GECON y cuáles solo se validan.
 *
 * Hasta aquí todo documento del checklist ofrecía «Requiere firma» y «Asignar firmantes», aunque ya viniera firmado de
 * la solicitud (RT, A-BS-FO86, certificación de Talento Humano) o fuera un documento externo (los del oferente, las
 * consultas en línea, el CDP o el RP), que solo se revisan y se aprueban (21-dic-2026). Ahora, según el Manual
 * A-BS-MA01 (2.7.1 y 2.7.2) y el procedimiento A-BS-PR29, solo los que se elaboran en la Oficina de Contratación o en
 * la dependencia para el contrato van a firma en GECON; los demás se validan.
 *
 * Igual que en gecon-quien-carga.ts: solo CD-CPS y etapa precontractual; lo que no figura en el A-BS-FO80 queda como
 * estaba.
 */
import type { CausalContratacionDirecta, ModalidadSeleccion } from "@/generated/prisma/client";
import { esCausalCps, numeroFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";

/**
 * SE_FIRMA: se elabora para el contrato y se firma en GECON. VIENE_FIRMADO: se firmó en la solicitud (o lo firma el
 * oferente en «Mi propuesta»). EXTERNO: lo expide otra entidad o sistema. SIN_FIRMA: el procedimiento dice que no
 * lleva firma.
 */
export type ComoSeFirma = "SE_FIRMA" | "VIENE_FIRMADO" | "EXTERNO" | "SIN_FIRMA";

export type ReglaFirma = { modo: ComoSeFirma; quien: string; fuente: string };

const OFERENTE: ReglaFirma = { modo: "EXTERNO", quien: "Documento del oferente", fuente: "A-BS-FO80" };
const CONSULTA: ReglaFirma = { modo: "EXTERNO", quien: "Consulta o certificado en línea", fuente: "A-BS-FO80" };

export const FIRMA_POR_FO80: Readonly<Record<number, ReglaFirma>> = {
  2: { modo: "VIENE_FIRMADO", quien: "El jefe de la dependencia, en la solicitud", fuente: "A-BS-PR29, act. 4" },
  3: { modo: "EXTERNO", quien: "Lo expide el Jefe de la ADEI (Banco de Programas y Proyectos)", fuente: "A-BS-PR29, act. 3" },
  4: { modo: "SE_FIRMA", quien: "Jefe de la Oficina de Contratación", fuente: "A-BS-MA01, 2.7.2; A-BS-PR29, act. 10 y 12" },
  5: { modo: "VIENE_FIRMADO", quien: "El jefe de la dependencia, en la solicitud", fuente: "A-BS-PR29, act. 1" },
  6: { modo: "VIENE_FIRMADO", quien: "El Coordinador de Talento Humano, en la solicitud", fuente: "A-BS-PR29, act. 2" },
  7: { modo: "SE_FIRMA", quien: "Proyecta el Profesional líder; firma el Director General", fuente: "A-BS-MA01, 2.7.1 y 2.7.2; A-BS-PR29, act. 6" },
  8: { modo: "SE_FIRMA", quien: "Jefe de la Oficina de Contratación", fuente: "A-BS-MA01, 2.7.2; A-BS-PR29, act. 7" },
  9: { modo: "EXTERNO", quien: "Lo expide el Grupo de Presupuesto de la SAF", fuente: "A-BS-PR29, act. 9" },
  10: { modo: "SE_FIRMA", quien: "Jefe de la Oficina de Contratación", fuente: "A-BS-MA01, 2.7.2 y 6.1.4; A-BS-PR29, act. 11 y 12" },
  11: { modo: "SE_FIRMA", quien: "Jefe de la Oficina de Contratación", fuente: "A-BS-PR29, act. 11 y 12" },
  12: { modo: "VIENE_FIRMADO", quien: "La firma el oferente en «Mi propuesta»", fuente: "A-BS-PR29, act. 15" },
  13: OFERENTE,
  14: OFERENTE,
  15: OFERENTE,
  16: OFERENTE,
  17: CONSULTA,
  18: CONSULTA,
  19: CONSULTA,
  20: CONSULTA,
  21: CONSULTA,
  22: CONSULTA,
  23: CONSULTA,
  24: OFERENTE,
  25: OFERENTE,
  26: OFERENTE,
  27: OFERENTE,
  28: OFERENTE,
  29: CONSULTA,
  30: CONSULTA,
  31: OFERENTE,
  32: { modo: "SE_FIRMA", quien: "Jefe de la Oficina de Contratación", fuente: "A-BS-MA01, 2.7.2; A-BS-PR29, act. 16 y 18" },
  33: { modo: "SIN_FIRMA", quien: "No lleva firma; lo revisa y aprueba el Jefe de la Oficina de Contratación", fuente: "A-BS-PR29, act. 18, nota 1" },
  36: { modo: "EXTERNO", quien: "Lo expide el Grupo de Presupuesto de la SAF", fuente: "A-BS-PR29, act. 24" },
  37: { modo: "SE_FIRMA", quien: "Jefe de la Oficina de Contratación (en prestación de servicios no se exige garantía)", fuente: "Manual A-BS-MA01, num. 6.2.7.7" },
  40: { modo: "SE_FIRMA", quien: "El jefe de la dependencia (Subdirector de la oficina gestora)", fuente: "A-BS-FO80, n.º 40; A-BS-MA01, 2.7.2" },
  42: OFERENTE,
};

export type ExpedienteFirma = {
  modalidadSeleccion: ModalidadSeleccion;
  causalContratacionDirecta: CausalContratacionDirecta | null;
};

/** Cómo se firma este requisito en el expediente, o null si no hay regla (fuera del CD-CPS precontractual o del FO80). */
export function comoSeFirmaRequisito(requisito: RequisitoOrdenableFo80, expediente: ExpedienteFirma): ReglaFirma | null {
  if (expediente.modalidadSeleccion !== "CONTRATACION_DIRECTA" || !esCausalCps(expediente.causalContratacionDirecta)) return null;
  if (requisito.etapa !== "PRECONTRACTUAL") return null;
  const n = numeroFo80(requisito);
  return n === null ? null : (FIRMA_POR_FO80[n] ?? null);
}

/** No va a firma en GECON: ya viene firmado, es externo o no lleva firma. */
export function soloSeValida(regla: ReglaFirma | null): boolean {
  return regla !== null && regla.modo !== "SE_FIRMA";
}

const MOTIVO: Record<Exclude<ComoSeFirma, "SE_FIRMA">, string> = {
  VIENE_FIRMADO: "Ya viene firmado",
  EXTERNO: "Documento externo",
  SIN_FIRMA: "No lleva firma",
};

/** «Ya viene firmado (A-BS-PR29, act. 4): solo se revisa y se aprueba.» */
export function textoSoloSeValida(regla: ReglaFirma): string {
  const motivo = regla.modo === "SE_FIRMA" ? "Se firma en GECON" : MOTIVO[regla.modo];
  return `${motivo}: ${regla.quien} (${regla.fuente}). En GECON solo se revisa y se aprueba.`;
}

export function mensajeNoSeFirma(regla: ReglaFirma): string {
  return `Este documento no se firma en GECON. ${textoSoloSeValida(regla)}`;
}
