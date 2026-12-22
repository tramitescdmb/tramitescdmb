/**
 * GECON · Grupos del checklist del expediente por quién aporta cada documento (CD-CPS, etapa precontractual).
 *
 * Para que cada persona encuentre lo suyo de un vistazo (22-dic-2026): lo que elabora la Unidad Gestora, los
 * documentos del oferente, lo de Talento Humano, lo del Banco de Proyectos, lo de la Oficina de Contratación, lo de
 * Presupuesto y la legalización del Servidor designado. El orden sigue el A-BS-PR29. Las reglas de quién carga y de
 * quién firma siguen en gecon-quien-carga.ts y gecon-firma-requisito.ts; aquí solo se agrupa.
 */
import type { CausalContratacionDirecta, ModalidadSeleccion } from "@/generated/prisma/client";
import { esCausalCps, numeroFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import type { Cargador } from "@/lib/gecon-quien-carga";

export type ClaveGrupo = "UNIDAD_GESTORA" | "TALENTO_HUMANO" | "BANCO_PROYECTOS" | "OFERENTE" | "CONTRATACION" | "PRESUPUESTO" | "LEGALIZACION" | "OTROS";

export type GrupoDocumentos = {
  clave: ClaveGrupo;
  titulo: string;
  descripcion: string;
  /** Papeles que cargan lo del grupo: para marcar «Le toca a usted». */
  cargadores: readonly Cargador[];
};

export const GRUPOS: readonly GrupoDocumentos[] = [
  {
    clave: "UNIDAD_GESTORA",
    titulo: "Unidad Gestora",
    descripcion: "Lo que elabora la dependencia: el RT, la solicitud de personal idóneo y la designación del supervisor.",
    cargadores: ["UNIDAD_GESTORA", "JEFE_DEPENDENCIA"],
  },
  {
    clave: "TALENTO_HUMANO",
    titulo: "Talento Humano",
    descripcion: "La certificación de personal insuficiente.",
    cargadores: ["TALENTO_HUMANO"],
  },
  {
    clave: "BANCO_PROYECTOS",
    titulo: "Banco de Programas y Proyectos",
    descripcion: "La certificación de registro del proyecto, si aplica.",
    cargadores: ["BANCO_PROYECTOS"],
  },
  {
    clave: "OFERENTE",
    titulo: "Documentos del oferente",
    descripcion: "Los entrega el oferente y los carga la Unidad Gestora; la Oficina de Contratación verifica los antecedentes.",
    cargadores: ["UNIDAD_GESTORA"],
  },
  {
    clave: "CONTRATACION",
    titulo: "Oficina de Contratación",
    descripcion: "Lo que elabora el Profesional líder: solicitudes, estudios, invitación, verificaciones, idoneidad y anexo.",
    cargadores: ["CONTRATACION"],
  },
  {
    clave: "PRESUPUESTO",
    titulo: "Presupuesto",
    descripcion: "El CDP y el registro presupuestal.",
    cargadores: ["PRESUPUESTO", "SERVIDOR_DESIGNADO"],
  },
  {
    clave: "LEGALIZACION",
    titulo: "Legalización (Servidor designado)",
    descripcion: "El acta de aprobación de garantías.",
    cargadores: ["SERVIDOR_DESIGNADO"],
  },
  { clave: "OTROS", titulo: "Otros documentos", descripcion: "Lo que no figura en el A-BS-FO80.", cargadores: [] },
];

export const GRUPO_POR_FO80: Readonly<Record<number, ClaveGrupo>> = {
  2: "UNIDAD_GESTORA",
  5: "UNIDAD_GESTORA",
  40: "UNIDAD_GESTORA",
  6: "TALENTO_HUMANO",
  3: "BANCO_PROYECTOS",
  4: "CONTRATACION",
  7: "CONTRATACION",
  8: "CONTRATACION",
  10: "CONTRATACION",
  11: "CONTRATACION",
  29: "CONTRATACION",
  32: "CONTRATACION",
  33: "CONTRATACION",
  9: "PRESUPUESTO",
  36: "PRESUPUESTO",
  37: "LEGALIZACION",
  ...Object.fromEntries([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 30, 31, 42].map((n) => [n, "OFERENTE" as const])),
};

export type ExpedienteGrupos = { modalidadSeleccion: ModalidadSeleccion; causalContratacionDirecta: CausalContratacionDirecta | null };

/** Solo el CD-CPS en la etapa precontractual se agrupa; lo demás se muestra en una sola lista, como antes. */
export function seAgrupaPorResponsable(expediente: ExpedienteGrupos, etapa: string): boolean {
  return etapa === "PRECONTRACTUAL" && expediente.modalidadSeleccion === "CONTRATACION_DIRECTA" && esCausalCps(expediente.causalContratacionDirecta);
}

export function grupoDeRequisito(requisito: RequisitoOrdenableFo80): ClaveGrupo {
  const n = numeroFo80(requisito);
  return (n !== null && GRUPO_POR_FO80[n]) || "OTROS";
}

/** Los ítems repartidos en grupos, en el orden del A-BS-PR29 y sin grupos vacíos. */
export function agruparPorResponsable<T extends RequisitoOrdenableFo80>(items: readonly T[]): { grupo: GrupoDocumentos; items: T[] }[] {
  return GRUPOS.map((grupo) => ({ grupo, items: items.filter((i) => grupoDeRequisito(i) === grupo.clave) })).filter((g) => g.items.length > 0);
}
