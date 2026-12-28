import type { EtapaContratacion, ModalidadSeleccion, RolContratacion } from "@/generated/prisma/client";

export const ETAPAS_ORDEN: EtapaContratacion[] = ["PRECONTRACTUAL", "CONTRACTUAL", "POSTCONTRACTUAL"];

export function etapaHabilitada(etapaActual: EtapaContratacion, etapa: EtapaContratacion): boolean {
  return ETAPAS_ORDEN.indexOf(etapa) <= ETAPAS_ORDEN.indexOf(etapaActual);
}

export function mensajeEtapaNoHabilitada(etapa: EtapaContratacion): string {
  return `La etapa ${ETIQUETA_ETAPA[etapa]} aún no está habilitada: primero debe aprobarse la etapa anterior.`;
}

export const ETIQUETA_ETAPA: Record<EtapaContratacion, string> = {
  PRECONTRACTUAL: "Precontractual",
  CONTRACTUAL: "Contractual",
  POSTCONTRACTUAL: "Postcontractual",
};

/** Color de cada etapa en gráficas y mosaicos: el mismo verde del SIC, más intenso a medida que avanza el contrato. */
export const COLOR_ETAPA: Record<EtapaContratacion, string> = { PRECONTRACTUAL: "#dceee6", CONTRACTUAL: "#b6dfcd", POSTCONTRACTUAL: "#82c9ab" };

export const ETIQUETA_MODALIDAD: Record<ModalidadSeleccion, string> = {
  LICITACION_PUBLICA: "Licitación pública",
  SELECCION_ABREVIADA_MENOR_CUANTIA: "Selección abreviada — menor cuantía",
  SELECCION_ABREVIADA_SUBASTA_INVERSA: "Selección abreviada — subasta inversa",
  SELECCION_ABREVIADA_ENAJENACION_BIENES: "Selección abreviada — enajenación de bienes",
  SELECCION_ABREVIADA_LICITACION_DESIERTA: "Selección abreviada — licitación declarada desierta",
  SELECCION_ABREVIADA_ACUERDO_MARCO: "Selección abreviada — acuerdo marco de precios",
  SELECCION_ABREVIADA_BOLSA_PRODUCTOS: "Selección abreviada — bolsa de productos",
  CONCURSO_MERITOS: "Concurso de méritos",
  CONTRATACION_DIRECTA: "Contratación directa",
  MINIMA_CUANTIA: "Mínima cuantía",
  CONVENIO_ASOCIACION: "Convenio de asociación (ESAL)",
  ARRENDAMIENTO: "Arrendamiento de inmuebles",
  OTRA: "Otra modalidad",
};

export const ETIQUETA_ROL_CONTRATACION: Record<RolContratacion, string> = {
  ADMINISTRADOR_CONTRATACION: "Administrador de Contratación",
  JEFE_CONTRATACION: "Jefe de la Oficina de Contratación",
  FUNCIONARIO_CONTRATACION: "Profesional líder",
  JEFE_DEPENDENCIA: "Jefe de dependencia / Subdirector",
  SUPERVISOR_INTERVENTOR: "Supervisor / Interventor",
  CONTRATISTA: "Contratista",
  UNIDAD_GESTORA: "Unidad Gestora",
  SERVIDOR_DESIGNADO: "Servidor designado de la Oficina de Contratación",
  TALENTO_HUMANO: "Talento Humano",
  BANCO_PROYECTOS: "Banco de Programas y Proyectos",
  PRESUPUESTO: "Presupuesto",
  CONSULTA: "Consulta",
  TESORERIA: "Tesorería",
  OFERENTE: "Oferente (por contratar)",
};

export const ORDEN_MODALIDADES: ModalidadSeleccion[] = [
  "CONTRATACION_DIRECTA",
  "MINIMA_CUANTIA",
  "SELECCION_ABREVIADA_MENOR_CUANTIA",
  "SELECCION_ABREVIADA_SUBASTA_INVERSA",
  "SELECCION_ABREVIADA_ACUERDO_MARCO",
  "SELECCION_ABREVIADA_ENAJENACION_BIENES",
  "SELECCION_ABREVIADA_LICITACION_DESIERTA",
  "SELECCION_ABREVIADA_BOLSA_PRODUCTOS",
  "CONCURSO_MERITOS",
  "LICITACION_PUBLICA",
  "CONVENIO_ASOCIACION",
  "ARRENDAMIENTO",
  "OTRA",
];
