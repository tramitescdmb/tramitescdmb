/**
 * Orden del A-BS-FO80 (lista de verificación documental del contrato de prestación de servicios profesionales o de
 * apoyo a la gestión) para los expedientes CD-CPS.
 *
 * El catálogo pone primero los requisitos generales (PAA, estudios, CDP, hoja de vida SIGEP…) y después los propios de
 * la causal, así que en el checklist la hoja de vida SIGEP (n.º 13) salía antes que la solicitud FO86 (n.º 5). En CD-CPS
 * el checklist y el índice del PDF único siguen la numeración del FO80; lo que no figura en él va al final, en el orden
 * que ya traía.
 */
import type { CausalContratacionDirecta, EtapaContratacion } from "@/generated/prisma/client";

/** Causal de los contratos de prestación de servicios profesionales y de apoyo a la gestión (CD-CPS). */
export const CAUSAL_CPS: CausalContratacionDirecta = "SERVICIOS_PROFESIONALES_APOYO";

/** N.º del FO80 de cada formato del catálogo que aparece en él. */
const FO80_POR_FORMATO: Readonly<Record<string, number>> = {
  "A-BS-FO85": 2, // Requerimiento técnico
  "A-BS-FO76": 4, // Análisis del sector
  "A-BS-FO77": 4,
  "A-BS-FO86": 5, // Solicitud de certificación de personal
  "A-BS-FO69": 8, // Certificación de PAA
  "A-BS-FO75": 10, // Estudios y documentos previos
  "A-BS-FO109": 11, // Invitación a presentar oferta
  "A-BS-FO108": 11,
  "A-BS-FO100": 33, // Anexo complementario contrato
  "A-BS-FO62": 37, // Aprobación de garantías
  "A-BS-FO74": 40, // Designación del supervisor
  "A-BS-FO124": 41, // Acta de inicio
  "A-BS-FO112": 41, // Acta de inicio de los CPS (Manual A-BS-MA01, cap. 7.1)
  "A-BS-FO116": 43, // Actas de ejecución con informe de actividades y soportes
  "A-BS-FO132": 43,
  "A-BS-FO127": 43,
  PILA: 43,
};

/** Primer n.º de la lista para los requisitos propios de CD-CPS: su `orden` es 100 + n.º del FO80. */
const BASE_ORDEN_CPS = 100;

export type RequisitoOrdenableFo80 = {
  nombre: string;
  codigoFormato: string | null;
  orden: number;
  etapa: EtapaContratacion;
  causalContratacionDirecta: CausalContratacionDirecta | null;
};

export function esCausalCps(causal: CausalContratacionDirecta | null | undefined): boolean {
  return causal === CAUSAL_CPS;
}

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** N.º del requisito en el FO80, o null si no figura en él. */
export function numeroFo80(r: RequisitoOrdenableFo80): number | null {
  if (r.causalContratacionDirecta === CAUSAL_CPS && r.orden > BASE_ORDEN_CPS && r.orden < BASE_ORDEN_CPS + 100) return r.orden - BASE_ORDEN_CPS;
  const numeros = (r.codigoFormato?.toUpperCase().match(/A-BS-FO\d+|PILA/g) ?? []).flatMap((c) => (c in FO80_POR_FORMATO ? [FO80_POR_FORMATO[c]] : []));
  if (numeros.length > 0) return Math.min(...numeros);
  // Los que no tienen formato propio se reconocen por el nombre, solo en su etapa (la adición tiene su propio CDP y RP).
  const nombre = normalizar(r.nombre);
  if (nombre.includes("sigep")) return 13;
  if (nombre.includes("adicion")) return null;
  if (r.etapa === "PRECONTRACTUAL" && nombre.includes("disponibilidad presupuestal")) return 9;
  // El RP es requisito de ejecución (Manual A-BS-MA01, num. 6.2.7.7): va en Precontractual; en catálogos sin ajustar, en Contractual.
  if (r.etapa !== "POSTCONTRACTUAL" && nombre.includes("registro presupuestal")) return 36;
  return null;
}

/** Los requisitos en el orden del FO80: primero los que figuran en él, por su n.º; luego los demás, en el orden que traían. */
export function ordenarComoFo80<T extends RequisitoOrdenableFo80>(lista: readonly T[]): T[] {
  const fuera = Number.MAX_SAFE_INTEGER;
  return lista
    .map((r, i) => ({ r, i, n: numeroFo80(r) ?? fuera }))
    .sort((a, b) => a.n - b.n || a.i - b.i)
    .map((x) => x.r);
}
