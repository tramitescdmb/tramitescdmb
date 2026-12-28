/**
 * GECON · Quién carga cada documento de la etapa precontractual en los contratos de prestación de servicios (CD-CPS).
 *
 * Hasta aquí GECON solo miraba si la persona podía cargar en el expediente y en la etapa, no quién aporta cada
 * documento: la Unidad Gestora podía cargar, por ejemplo, la solicitud del certificado del PAA y del CDP, que es del
 * Profesional líder (21-dic-2026). Ahora cada documento del A-BS-FO80 lo carga quien le corresponde según el
 * procedimiento A-BS-PR29 y las decisiones del usuario; el Administrador o el Jefe de contratación (edición sin traza)
 * puede corregir cualquiera.
 *
 * Lo que no figura en el FO80 (requisitos que la Oficina de Contratación agregue al catálogo) y los documentos sin
 * requisito («Subir otro documento») no tienen restricción. Las etapas contractual y postcontractual tampoco: el informe
 * del mes ya tiene la suya (gecon-informe-mes-servidor.ts).
 */
import type { CausalContratacionDirecta, EtapaContratacion, ModalidadSeleccion } from "@/generated/prisma/client";
import { esCausalCps, numeroFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";

export type Cargador =
  | "CONTRATACION"
  | "SERVIDOR_DESIGNADO"
  | "UNIDAD_GESTORA"
  | "JEFE_DEPENDENCIA"
  | "TALENTO_HUMANO"
  | "BANCO_PROYECTOS"
  | "PRESUPUESTO";

export const ETIQUETA_CARGADOR: Record<Cargador, string> = {
  CONTRATACION: "la Oficina de Contratación (Profesional líder)",
  SERVIDOR_DESIGNADO: "el Servidor designado de la Oficina de Contratación",
  UNIDAD_GESTORA: "la Unidad Gestora de la dependencia",
  JEFE_DEPENDENCIA: "el jefe de la dependencia",
  TALENTO_HUMANO: "Talento Humano",
  BANCO_PROYECTOS: "el Banco de Programas y Proyectos (ADEI)",
  PRESUPUESTO: "el Grupo de Presupuesto de la SAF",
};

const UG: readonly Cargador[] = ["UNIDAD_GESTORA"];
const CONTRATACION: readonly Cargador[] = ["CONTRATACION"];

/**
 * Quién carga cada n.º del A-BS-FO80 en la etapa precontractual. «Contratación» es el Profesional líder asignado y el
 * Jefe o Administrador de contratación; el Servidor designado solo carga lo de la legalización que le asigna el
 * A-BS-PR29 (registro presupuestal, 22-dic-2026). El acta de aprobación de garantías es del Jefe de Contratación (28-dic-2026).
 */
export const CARGA_POR_FO80: Readonly<Record<number, readonly Cargador[]>> = {
  2: UG, // Requerimiento técnico A-BS-FO85 (A-BS-PR29, act. 4)
  3: ["BANCO_PROYECTOS"], // Certificación de registro del proyecto (act. 3)
  4: CONTRATACION, // Análisis del sector A-BS-FO76 (act. 10)
  5: UG, // Solicitud de personal idóneo A-BS-FO86 (act. 1)
  6: ["TALENTO_HUMANO"], // Certificación de personal insuficiente (act. 2)
  7: CONTRATACION, // Solicitud del certificado del PAA y del CDP: el Profesional líder (act. 6)
  8: CONTRATACION, // Certificado de existencia en el PAA: el Jefe de la Oficina de Contratación (act. 7)
  9: ["PRESUPUESTO", "CONTRATACION"], // CDP: lo expide Presupuesto y lo envía a Contratación (act. 9)
  10: CONTRATACION, // Estudios previos A-BS-FO75 (act. 11)
  11: CONTRATACION, // Invitación y anexo complementario A-BS-FO109 (act. 11)
  // Carta de presentación: el oferente la carga y la firma desde «Mi propuesta»; desde el expediente, solo Contratación.
  12: CONTRATACION,
  // Documentos del oferente: los entrega el oferente y los carga la Unidad Gestora (A-BS-FO80; solicitud).
  13: UG,
  14: UG,
  15: UG,
  16: UG,
  // Antecedentes y libreta militar: el oferente los entrega y la Unidad Gestora los carga (decisión del 13-dic-2026);
  // la Oficina de Contratación hace la verificación en el mismo requisito (A-BS-FO80).
  17: ["UNIDAD_GESTORA", "CONTRATACION"],
  18: ["UNIDAD_GESTORA", "CONTRATACION"],
  19: ["UNIDAD_GESTORA", "CONTRATACION"],
  20: ["UNIDAD_GESTORA", "CONTRATACION"],
  21: UG,
  22: UG, // Delitos sexuales contra menores (decisión del 18-dic-2026)
  23: UG, // Antecedentes de la profesión (decisión del 18-dic-2026)
  24: UG,
  25: UG,
  26: UG,
  27: UG,
  28: UG,
  29: CONTRATACION, // Consulta en la ADRES
  30: ["UNIDAD_GESTORA", "CONTRATACION"],
  31: UG,
  32: CONTRATACION, // Acta de verificación de idoneidad (act. 16)
  33: CONTRATACION, // Anexo complementario al contrato A-BS-FO100 (act. 17)
  36: ["PRESUPUESTO", "SERVIDOR_DESIGNADO"], // Registro presupuestal: lo pide el servidor encargado (act. 23 y 24)
  37: CONTRATACION, // Acta de aprobación de garantías A-BS-FO62: la aprueba el Jefe de Contratación (Manual 6.2.7.7); en CPS no se exige
  40: ["UNIDAD_GESTORA", "JEFE_DEPENDENCIA"], // Designación del supervisor A-BS-FO74: «Subdirector Ofic. Gestora»
  42: UG, // Certificación bancaria del oferente
};

export type ExpedienteQuienCarga = {
  modalidadSeleccion: ModalidadSeleccion;
  causalContratacionDirecta: CausalContratacionDirecta | null;
};

/**
 * Quién puede cargar este requisito en el expediente, o null si no hay restricción. Si el expediente no viene de una
 * solicitud de la Unidad Gestora (lo creó la Oficina de Contratación con «Nuevo expediente»), Contratación también
 * puede cargar los documentos que en la solicitud serían de otros.
 */
export function quienCargaRequisito(
  requisito: RequisitoOrdenableFo80,
  expediente: ExpedienteQuienCarga,
  vieneDeSolicitud: boolean
): readonly Cargador[] | null {
  if (expediente.modalidadSeleccion !== "CONTRATACION_DIRECTA" || !esCausalCps(expediente.causalContratacionDirecta)) return null;
  if (requisito.etapa !== ("PRECONTRACTUAL" satisfies EtapaContratacion)) return null;
  const n = numeroFo80(requisito);
  const base = n === null ? undefined : CARGA_POR_FO80[n];
  if (!base) return null;
  return vieneDeSolicitud || base.includes("CONTRATACION") ? base : [...base, "CONTRATACION"];
}

/** «la Unidad Gestora de la dependencia», «Talento Humano o la Oficina de Contratación»… */
export function quienCargaEnTexto(cargadores: readonly Cargador[]): string {
  const etiquetas = cargadores.map((c) => ETIQUETA_CARGADOR[c]);
  return etiquetas.length <= 1 ? (etiquetas[0] ?? "") : `${etiquetas.slice(0, -1).join(", ")} o ${etiquetas.at(-1)}`;
}

export function mensajeQuienCarga(cargadores: readonly Cargador[]): string {
  return `Este documento lo carga ${quienCargaEnTexto(cargadores)} (A-BS-FO80 y A-BS-PR29).`;
}

/** Si alguno de sus papeles en el expediente es de los que cargan el requisito. */
export function puedeCargarSegunQuien(cargadores: readonly Cargador[] | null, suyos: ReadonlySet<Cargador>): boolean {
  return cargadores === null || cargadores.some((c) => suyos.has(c));
}
