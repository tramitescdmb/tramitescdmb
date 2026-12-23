// GECON · Documentos de la lista de verificación A-BS-FO80 (contrato de prestación de servicios profesionales o de
// apoyo a la gestión) en el catálogo de requisitos, solo para la causal CD-CPS.
//
// El catálogo vive en la base de datos y lo administra la Oficina de Contratación (GECON → Catálogo). Esta lista
// solo agrega lo que falta: no borra ni cambia nombres, y lo agregado se puede editar o desactivar después.
// Lo que ya traía el catálogo (RT, PAA, CDP, estudios previos, análisis del sector, hoja de vida SIGEP, FO86,
// invitación y anexo complementario) no se repite.

import type { CausalContratacionDirecta, EtapaContratacion, ModalidadSeleccion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { NOMBRE_REQUISITO_HOJA_DE_VIDA, ranuraPorClave } from "@/lib/gecon-solicitud";

export const CAUSAL_CPS: CausalContratacionDirecta = "SERVICIOS_PROFESIONALES_APOYO";

export type QuienAporta =
  | "Oferente"
  | "Contratación"
  | "Banco de Programas y Proyectos"
  | "Talento Humano"
  | "Contratista"
  | "Unidad Gestora"
  | "Supervisor";

export type RequisitoCps = {
  nombre: string;
  /** Número del documento en el A-BS-FO80. */
  numeroFo80: number;
  obligatorio: boolean;
  quien: QuienAporta;
  orden: number;
  etapa: EtapaContratacion;
  /** Código con el que el catálogo lo reconoce (los del pago mensual se entregan por periodos). */
  codigoFormato: string | null;
  notaOrigenExterno?: string;
};

const nombreDeRanura = (clave: string) => ranuraPorClave(clave)!.nombre;

/**
 * Lo que agrega el A-BS-FO80 al catálogo. Los nombres de los documentos del oferente son los de las casillas de la
 * solicitud, para que lo que carga la Unidad Gestora quede asociado a su requisito.
 */
/** Código con el que GECON reconoce la certificación bancaria del oferente (A-BS-FO80 n.º 42), que consulta Tesorería. */
export const CODIGO_CERTIFICACION_BANCARIA = "CERT-BANCARIA";

const BASE_CPS: (Omit<RequisitoCps, "orden" | "etapa" | "codigoFormato"> & { codigoFormato?: string })[] = [
  { numeroFo80: 3, nombre: nombreDeRanura("banco"), obligatorio: false, quien: "Banco de Programas y Proyectos" },
  { numeroFo80: 6, nombre: nombreDeRanura("cert_personal"), obligatorio: true, quien: "Talento Humano" },
  { numeroFo80: 7, nombre: "Solicitud de certificado del Plan Anual de Adquisiciones y del CDP", obligatorio: true, quien: "Contratación" },
  // El oferente la carga y la firma en GECON (paso 14); el nombre no cambia para no duplicar el requisito ya creado.
  { numeroFo80: 12, nombre: "Carta de presentación de la propuesta (sin inhabilidades ni incompatibilidades)", obligatorio: true, quien: "Oferente" },
  { numeroFo80: 14, nombre: nombreDeRanura("bienes"), obligatorio: true, quien: "Oferente" },
  // La casilla de la hoja de vida cambió de nombre (13-dic-2026); el requisito conserva el suyo para no duplicarse.
  { numeroFo80: 15, nombre: NOMBRE_REQUISITO_HOJA_DE_VIDA, obligatorio: true, quien: "Oferente" },
  // Los soportes del n.º 15 van aparte (decisión del usuario, 13-dic-2026).
  { numeroFo80: 15, nombre: nombreDeRanura("educacion_formal"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 15, nombre: nombreDeRanura("educacion_no_formal"), obligatorio: false, quien: "Oferente" },
  { numeroFo80: 15, nombre: nombreDeRanura("idiomas"), obligatorio: false, quien: "Oferente" },
  { numeroFo80: 15, nombre: nombreDeRanura("experiencia"), obligatorio: false, quien: "Oferente" },
  { numeroFo80: 16, nombre: nombreDeRanura("informe"), obligatorio: false, quien: "Oferente" },
  { numeroFo80: 17, nombre: "Verificación de antecedentes fiscales (Contraloría General de la República)", obligatorio: true, quien: "Contratación" },
  { numeroFo80: 18, nombre: "Verificación de antecedentes disciplinarios (Procuraduría General de la Nación)", obligatorio: true, quien: "Contratación" },
  { numeroFo80: 19, nombre: "Verificación de antecedentes y requerimientos judiciales (Policía Nacional)", obligatorio: true, quien: "Contratación" },
  { numeroFo80: 20, nombre: "Verificación en el Registro Nacional de Medidas Correctivas (RNMC)", obligatorio: true, quien: "Contratación" },
  { numeroFo80: 21, nombre: nombreDeRanura("redam"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 22, nombre: "Consulta de inhabilidades por delitos sexuales cometidos contra menores de 18 años", obligatorio: true, quien: "Oferente" },
  {
    numeroFo80: 23,
    nombre: "Antecedentes disciplinarios de la profesión (Rama Judicial, COPNIA u otro consejo profesional)",
    obligatorio: true,
    quien: "Oferente",
  },
  { numeroFo80: 24, nombre: nombreDeRanura("tarjeta"), obligatorio: false, quien: "Oferente" },
  { numeroFo80: 25, nombre: nombreDeRanura("identidad"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 26, nombre: nombreDeRanura("rut"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 27, nombre: nombreDeRanura("salud"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 28, nombre: nombreDeRanura("pension"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 29, nombre: "Consulta de afiliación en la ADRES (antes FOSYGA)", obligatorio: true, quien: "Contratación" },
  { numeroFo80: 30, nombre: "Verificación de la situación militar (menores de 50 años)", obligatorio: false, quien: "Contratación" },
  { numeroFo80: 31, nombre: nombreDeRanura("medico"), obligatorio: true, quien: "Oferente" },
  { numeroFo80: 32, nombre: "Acta de verificación de idoneidad y selección del contratista", obligatorio: true, quien: "Contratación" },
  // El FO80 la pide «cuando es primera vez que contrata con la CDMB»; el usuario la pidió siempre (9-dic-2026), desde la
  // solicitud, para que Tesorería tenga la cuenta donde se paga.
  { numeroFo80: 42, nombre: nombreDeRanura("bancaria"), obligatorio: true, quien: "Oferente", codigoFormato: CODIGO_CERTIFICACION_BANCARIA },
];

/**
 * Fase contractual (decisiones del usuario del 6 y 7-dic-2026): lo que se carga en GECON cada mes para el pago, aparte
 * del informe de cumplimiento (A-BS-FO132), el informe de supervisión (A-BS-FO116), el acta de pago parcial (A-BS-FO127)
 * y la planilla, que ya estaban en el catálogo. Van con el n.º 43 del A-BS-FO80 (actas de ejecución y soportes). Las
 * evidencias van solo en SECOP II («GECON prepara y firma; SECOP II radica y paga»).
 */
export const CODIGO_DOCUMENTO_EQUIVALENTE = "DOC-EQUIVALENTE";
export const CODIGO_CONTROL_PROCESOS = "E-GE-FO02";

const CONTRACTUAL_CPS: Omit<RequisitoCps, "orden" | "etapa">[] = [
  {
    numeroFo80: 43,
    nombre: "Documento equivalente a factura",
    codigoFormato: CODIGO_DOCUMENTO_EQUIVALENTE,
    obligatorio: true,
    quien: "Unidad Gestora",
    notaOrigenExterno: "Documento soporte A-RF-FO04 (consecutivo DSE de la CDMB). Lo carga la Unidad Gestora antes de que se apruebe el pago y lo firma el contratista; va en la cuenta de cobro de SECOP II.",
  },
  {
    numeroFo80: 43,
    nombre: "Control de procesos",
    codigoFormato: CODIGO_CONTROL_PROCESOS,
    obligatorio: true,
    quien: "Supervisor",
    notaOrigenExterno: "Formato E-GE-FO02. Por ahora se carga: GECON no lo genera.",
  },
];

export const REQUISITOS_CPS: readonly RequisitoCps[] = [
  ...BASE_CPS.map((r) => ({ ...r, orden: 100 + r.numeroFo80, etapa: "PRECONTRACTUAL" as const, codigoFormato: r.codigoFormato ?? null })),
  ...CONTRACTUAL_CPS.map((r) => ({ ...r, orden: 100 + r.numeroFo80, etapa: "CONTRACTUAL" as const })),
];

/** Requisitos que ya estaban en el catálogo de contratación directa y que solo aplican a CD-CPS (A-BS-PR29). */
export const CODIGOS_SOLO_CPS: readonly string[] = ["A-BS-FO86", "A-BS-FO100"];

export const ETAPA_CPS: EtapaContratacion = "PRECONTRACTUAL";
export const MODALIDAD_CPS: ModalidadSeleccion = "CONTRATACION_DIRECTA";

export function fuenteCps(r: RequisitoCps): string {
  const origen = r.etapa === "CONTRACTUAL" ? `Pago mensual (decisión del 6-dic-2026), A-BS-FO80 n.º ${r.numeroFo80}` : `A-BS-FO80, n.º ${r.numeroFo80}`;
  return `${origen} · Lo aporta: ${r.quien}`;
}

export type RequisitoExistente = {
  id: string;
  nombre: string;
  codigoFormato: string | null;
  etapa: EtapaContratacion;
  modalidadSeleccion: ModalidadSeleccion | null;
  causalContratacionDirecta: CausalContratacionDirecta | null;
};

export type PlanCatalogoCps = {
  /** Requisitos del A-BS-FO80 que todavía no están en el catálogo. */
  crear: RequisitoCps[];
  /** Requisitos de contratación directa que hoy aplican a todas las causales y deben quedar solo para CD-CPS. */
  marcar: { id: string; nombre: string; codigoFormato: string }[];
};

const normal = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Qué falta: compara por nombre (sin tildes ni mayúsculas) en la misma etapa, común o de contratación directa. */
export function planCatalogoCps(existentes: readonly RequisitoExistente[]): PlanCatalogoCps {
  const deLaModalidad = existentes.filter((e) => e.modalidadSeleccion === null || e.modalidadSeleccion === MODALIDAD_CPS);
  const precontractual = deLaModalidad.filter((e) => e.etapa === ETAPA_CPS);
  const nombres = new Set(deLaModalidad.map((e) => `${e.etapa}|${normal(e.nombre)}`));
  return {
    crear: REQUISITOS_CPS.filter((r) => !nombres.has(`${r.etapa}|${normal(r.nombre)}`)),
    marcar: precontractual
      .filter((e) => e.modalidadSeleccion === MODALIDAD_CPS && e.causalContratacionDirecta === null)
      .flatMap((e) => {
        const codigo = CODIGOS_SOLO_CPS.find((c) => e.codigoFormato?.includes(c));
        return codigo ? [{ id: e.id, nombre: e.nombre, codigoFormato: codigo }] : [];
      }),
  };
}

// ───────────────────────── Con base de datos ─────────────────────────

const SELECT_EXISTENTE = { id: true, nombre: true, codigoFormato: true, etapa: true, modalidadSeleccion: true, causalContratacionDirecta: true } as const;

export async function planCatalogoCpsActual(): Promise<PlanCatalogoCps> {
  return planCatalogoCps(await db.requisitoDocumentoContratacion.findMany({ select: SELECT_EXISTENTE }));
}

/** Agrega lo que falta y marca FO86 y FO100 como solo de CD-CPS. Repetirlo no hace nada. */
export async function aplicarCatalogoCps(): Promise<{ creados: number; marcados: number }> {
  return db.$transaction(async (tx) => {
    const plan = planCatalogoCps(await tx.requisitoDocumentoContratacion.findMany({ select: SELECT_EXISTENTE }));
    if (plan.crear.length > 0) {
      await tx.requisitoDocumentoContratacion.createMany({
        data: plan.crear.map((r) => ({
          etapa: r.etapa,
          modalidadSeleccion: MODALIDAD_CPS,
          causalContratacionDirecta: CAUSAL_CPS,
          orden: r.orden,
          nombre: r.nombre,
          codigoFormato: r.codigoFormato,
          obligatorio: r.obligatorio,
          notaOrigenExterno: r.notaOrigenExterno ?? null,
          fuente: fuenteCps(r),
        })),
      });
    }
    if (plan.marcar.length > 0) {
      await tx.requisitoDocumentoContratacion.updateMany({ where: { id: { in: plan.marcar.map((m) => m.id) } }, data: { causalContratacionDirecta: CAUSAL_CPS } });
    }
    return { creados: plan.crear.length, marcados: plan.marcar.length };
  });
}
