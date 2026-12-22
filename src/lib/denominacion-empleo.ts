export const DENOMINACIONES_EMPLEO = {
  DIRECTOR_GENERAL: { m: "Director General", f: "Directora General" },
  SUBDIRECTOR: { m: "Subdirector", f: "Subdirectora" },
  SECRETARIO_GENERAL: { m: "Secretario General", f: "Secretaria General" },
  SECRETARIO: { m: "Secretario", f: "Secretaria" },
  JEFE_OFICINA: { m: "Jefe de Oficina", f: "Jefa de Oficina" },
  ASESOR_DIRECCION: { m: "Asesor de Dirección", f: "Asesora de Dirección" },
  REVISOR_FISCAL: { m: "Revisor Fiscal", f: "Revisora Fiscal" },
  COORDINADOR_GRUPO: { m: "Coordinador de Grupo", f: "Coordinadora de Grupo" },
  PROFESIONAL_ESPECIALIZADO: { m: "Profesional Especializado", f: "Profesional Especializada" },
  PROFESIONAL_UNIVERSITARIO: { m: "Profesional Universitario", f: "Profesional Universitaria" },
  TECNICO_ADMINISTRATIVO: { m: "Técnico Administrativo", f: "Técnica Administrativa" },
  AUXILIAR_ADMINISTRATIVO: { m: "Auxiliar Administrativo", f: "Auxiliar Administrativa" },
  OPERARIO_CALIFICADO: { m: "Operario Calificado", f: "Operaria Calificada" },
  CELADOR: { m: "Celador", f: "Celadora" },
  CONDUCTOR: { m: "Conductor", f: "Conductora" },
  CONTRATISTA: { m: "Contratista", f: "Contratista" },
  JUDICANTE: { m: "Judicante", f: "Judicante" },
  PRACTICANTE: { m: "Practicante", f: "Practicante" },
} as const;

export type DenominacionEmpleoClave = keyof typeof DENOMINACIONES_EMPLEO;

export const CLAVES_DENOMINACION_EMPLEO = Object.keys(DENOMINACIONES_EMPLEO) as DenominacionEmpleoClave[];

// Estas denominaciones no son nombramientos de carrera con los que se pueda estar "encargado":
// no ofrecemos la opción (E) para ellas.
export const DENOMINACIONES_SIN_ENCARGO: ReadonlySet<DenominacionEmpleoClave> = new Set(["CONTRATISTA", "JUDICANTE", "PRACTICANTE"]);

export function admiteEncargo(clave: string | null | undefined): boolean {
  return esClaveDenominacion(clave) && !DENOMINACIONES_SIN_ENCARGO.has(clave);
}

/**
 * Cargo de planta: cualquier denominación de la ficha salvo Contratista, Judicante y Practicante.
 * Quien tiene un cargo de planta no puede tener a la vez el rol Contratista de GECON (ver
 * quitarRolContratistaSiEsDePlanta en perfiles-usuario.ts).
 */
export function esCargoDePlanta(clave: string | null | undefined): boolean {
  return admiteEncargo(clave);
}

export const SEXOS = [
  { valor: "F", etiqueta: "Femenino" },
  { valor: "M", etiqueta: "Masculino" },
] as const;

export function esClaveDenominacion(v: unknown): v is DenominacionEmpleoClave {
  return typeof v === "string" && v in DENOMINACIONES_EMPLEO;
}

export function esSexo(v: unknown): v is "M" | "F" {
  return v === "M" || v === "F";
}

export function denominacionParaFirma(
  clave: string | null | undefined,
  sexo: string | null | undefined,
  complemento?: string | null,
  encargo?: boolean | null,
): string | null {
  if (!esClaveDenominacion(clave)) return null;
  const par = DENOMINACIONES_EMPLEO[clave];
  const base = sexo === "F" ? par.f : par.m;
  const extra = complemento?.trim();
  const texto = extra ? `${base} ${extra}` : base;
  return encargo ? `${texto} (E)` : texto;
}

export function etiquetaDenominacion(clave: DenominacionEmpleoClave): string {
  const { m, f } = DENOMINACIONES_EMPLEO[clave];
  return m === f ? m : `${m} / ${f}`;
}
