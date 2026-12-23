/**
 * GECON · Registros de la hoja de vida del oferente, como en el SIGEP II (23-dic-2026).
 *
 * En las casillas de educación formal, educación no formal, idiomas y experiencia cada archivo es un registro con sus
 * datos básicos (institución, título, fechas…), no un PDF suelto. Los diligencia la Unidad Gestora y el Profesional
 * líder los verifica. Los archivos cargados antes quedan como registros por completar. Sin dependencias del servidor.
 */

export const RANURAS_CON_REGISTRO = ["educacion_formal", "educacion_no_formal", "idiomas", "experiencia"] as const;
export type RanuraConRegistro = (typeof RANURAS_CON_REGISTRO)[number];

export function esRanuraConRegistro(clave: string | null | undefined): clave is RanuraConRegistro {
  return (RANURAS_CON_REGISTRO as readonly string[]).includes(clave ?? "");
}

export type TipoRegistro = "FORMAL" | "ETDH" | "INFORMAL" | "IDIOMA" | "LABORAL" | "DOCENTE";

export const TIPOS_POR_RANURA: Record<RanuraConRegistro, readonly TipoRegistro[]> = {
  educacion_formal: ["FORMAL"],
  educacion_no_formal: ["ETDH", "INFORMAL"],
  idiomas: ["IDIOMA"],
  experiencia: ["LABORAL", "DOCENTE"],
};

export const ETIQUETA_TIPO_REGISTRO: Record<TipoRegistro, string> = {
  FORMAL: "Educación formal",
  ETDH: "Educación para el trabajo y el desarrollo humano",
  INFORMAL: "Educación no formal (curso, diplomado, seminario)",
  IDIOMA: "Idioma",
  LABORAL: "Experiencia laboral",
  DOCENTE: "Experiencia docente",
};

/** Nivel de la educación formal, de menor a mayor (como el SIGEP II: básica, media, pregrado y posgrado). */
export const NIVELES_FORMAL = ["BACHILLER", "TECNICO", "TECNOLOGO", "PROFESIONAL", "ESPECIALIZACION", "MAESTRIA", "DOCTORADO"] as const;
export type NivelFormal = (typeof NIVELES_FORMAL)[number];
export const ETIQUETA_NIVEL: Record<NivelFormal, string> = {
  BACHILLER: "Bachiller",
  TECNICO: "Técnico",
  TECNOLOGO: "Tecnólogo",
  PROFESIONAL: "Profesional",
  ESPECIALIZACION: "Especialización",
  MAESTRIA: "Maestría",
  DOCTORADO: "Doctorado",
};

export const NIVELES_IDIOMA = ["A1", "A2", "B1", "B2", "C1", "C2", "NATIVO"] as const;
export type NivelIdioma = (typeof NIVELES_IDIOMA)[number];

/** Los datos de un registro. Las fechas van como AAAA-MM-DD. */
export type DatosRegistro =
  | {
      tipo: "FORMAL";
      nivel: NivelFormal;
      institucion: string;
      titulo: string;
      enCurso: boolean;
      fechaGrado: string | null;
      /** Código DANE del colegio o código SNIES de la institución, si se eligió del catálogo del MEN. */
      codigoInstitucion?: string | null;
      /** Código SNIES del programa, si se eligió del catálogo del MEN. */
      codigoPrograma?: string | null;
    }
  | { tipo: "ETDH" | "INFORMAL"; institucion: string; titulo: string; horas: number | null; fechaFin: string }
  | { tipo: "IDIOMA"; idioma: string; nivel: NivelIdioma; institucion: string | null }
  | { tipo: "LABORAL" | "DOCENTE"; entidad: string; cargo: string; fechaIngreso: string; trabajoActual: boolean; fechaRetiro: string | null };

const texto = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

function fecha(v: unknown): string | null {
  const t = texto(v, 10);
  if (!FECHA.test(t)) return null;
  const d = new Date(`${t}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== t ? null : t;
}

/**
 * Revisa y limpia los datos que llegan del formulario. Devuelve el registro o el primer problema, en palabras para la
 * Unidad Gestora. `hoy` es AAAA-MM-DD (fecha de Bogotá).
 */
export function normalizarDatosRegistro(ranura: RanuraConRegistro, entrada: unknown, hoy: string): { datos: DatosRegistro } | { error: string } {
  const e = (entrada ?? {}) as Record<string, unknown>;
  const tipo = String(e.tipo ?? "") as TipoRegistro;
  if (!TIPOS_POR_RANURA[ranura].includes(tipo)) return { error: "Elija el tipo de registro." };
  const futura = (f: string | null) => f !== null && f > hoy;

  if (tipo === "FORMAL") {
    const nivel = String(e.nivel ?? "") as NivelFormal;
    if (!NIVELES_FORMAL.includes(nivel)) return { error: "Elija el nivel de formación." };
    const institucion = texto(e.institucion);
    const titulo = texto(e.titulo);
    if (!institucion) return { error: "Escriba la institución." };
    if (!titulo) return { error: "Escriba el título obtenido." };
    const enCurso = e.enCurso === true || e.enCurso === "true";
    const fechaGrado = enCurso ? null : fecha(e.fechaGrado);
    if (!enCurso && !fechaGrado) return { error: "Escriba la fecha de grado o marque «En curso»." };
    if (futura(fechaGrado)) return { error: "La fecha de grado no puede ser posterior a hoy." };
    // Los códigos del catálogo del MEN son solo números; lo escrito a mano queda sin código.
    const codigo = (v: unknown) => (/^\d{1,15}$/.test(texto(v, 15)) ? texto(v, 15) : null);
    return { datos: { tipo, nivel, institucion, titulo, enCurso, fechaGrado, codigoInstitucion: codigo(e.codigoInstitucion), codigoPrograma: nivel === "BACHILLER" ? null : codigo(e.codigoPrograma) } };
  }
  if (tipo === "ETDH" || tipo === "INFORMAL") {
    const institucion = texto(e.institucion);
    const titulo = texto(e.titulo);
    if (!titulo) return { error: "Escriba el nombre del curso o programa." };
    if (!institucion) return { error: "Escriba la institución." };
    const horasTexto = texto(e.horas, 6);
    const horas = horasTexto === "" ? null : Number(horasTexto);
    if (horas !== null && (!Number.isInteger(horas) || horas <= 0 || horas > 20000)) return { error: "Las horas deben ser un número entero mayor que cero." };
    if (tipo === "ETDH" && horas === null) return { error: "Escriba el número de horas del programa." };
    const fechaFin = fecha(e.fechaFin);
    if (!fechaFin) return { error: "Escriba la fecha de finalización." };
    if (futura(fechaFin)) return { error: "La fecha de finalización no puede ser posterior a hoy." };
    return { datos: { tipo, institucion, titulo, horas, fechaFin } };
  }
  if (tipo === "IDIOMA") {
    const idioma = texto(e.idioma, 60);
    const nivel = String(e.nivel ?? "") as NivelIdioma;
    if (!idioma) return { error: "Escriba el idioma." };
    if (!NIVELES_IDIOMA.includes(nivel)) return { error: "Elija el nivel." };
    return { datos: { tipo, idioma, nivel, institucion: texto(e.institucion) || null } };
  }
  const entidad = texto(e.entidad);
  const cargo = texto(e.cargo);
  if (!entidad) return { error: tipo === "DOCENTE" ? "Escriba la institución educativa." : "Escriba la entidad o empresa." };
  if (!cargo) return { error: tipo === "DOCENTE" ? "Escriba la materia o el cargo." : "Escriba el cargo." };
  const fechaIngreso = fecha(e.fechaIngreso);
  if (!fechaIngreso) return { error: "Escriba la fecha de ingreso." };
  if (futura(fechaIngreso)) return { error: "La fecha de ingreso no puede ser posterior a hoy." };
  const trabajoActual = e.trabajoActual === true || e.trabajoActual === "true";
  const fechaRetiro = trabajoActual ? null : fecha(e.fechaRetiro);
  if (!trabajoActual && !fechaRetiro) return { error: "Escriba la fecha de retiro o marque «Trabajo actual»." };
  if (fechaRetiro && fechaRetiro < fechaIngreso) return { error: "La fecha de retiro no puede ser anterior a la de ingreso." };
  if (futura(fechaRetiro)) return { error: "La fecha de retiro no puede ser posterior a hoy." };
  return { datos: { tipo, entidad, cargo, fechaIngreso, trabajoActual, fechaRetiro } };
}

/** Los datos guardados, si son de un registro válido de esa casilla; null si faltan (archivo cargado antes, por completar). */
export function datosDelRegistro(ranura: RanuraConRegistro, guardado: unknown): DatosRegistro | null {
  if (!guardado || typeof guardado !== "object") return null;
  const tipo = (guardado as { tipo?: unknown }).tipo;
  return typeof tipo === "string" && TIPOS_POR_RANURA[ranura].includes(tipo as TipoRegistro) ? (guardado as DatosRegistro) : null;
}

const fechaCorta = (f: string | null) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : "");

/** Una línea con lo esencial del registro, para las listas (como las filas del SIGEP II). */
export function resumenRegistro(d: DatosRegistro): string {
  switch (d.tipo) {
    case "FORMAL":
      return `${d.titulo} · ${d.institucion} · ${d.enCurso ? "en curso" : `grado ${fechaCorta(d.fechaGrado)}`}`;
    case "ETDH":
    case "INFORMAL":
      return `${d.titulo} · ${d.institucion}${d.horas ? ` · ${d.horas} h` : ""} · ${fechaCorta(d.fechaFin)}`;
    case "IDIOMA":
      return `${d.idioma} · ${d.nivel === "NATIVO" ? "lengua nativa" : `nivel ${d.nivel}`}${d.institucion ? ` · ${d.institucion}` : ""}`;
    case "LABORAL":
    case "DOCENTE":
      return `${d.cargo} · ${d.entidad} · ${fechaCorta(d.fechaIngreso)} a ${d.trabajoActual ? "hoy" : fechaCorta(d.fechaRetiro)}`;
  }
}

export type TiempoExperiencia = { anios: number; meses: number; dias: number; totalDias: number };

const DIA = 86_400_000;
const aDia = (f: string) => Math.round(new Date(`${f}T00:00:00Z`).getTime() / DIA);

/**
 * Tiempo de experiencia sin contar dos veces los periodos que se cruzan (dos trabajos a la vez cuentan una vez). Se
 * expresa en años de 360 días y meses de 30, la cuenta comercial que usan las certificaciones; `totalDias` son días
 * calendario.
 */
export function tiempoDeExperiencia(registros: readonly DatosRegistro[], hoy: string, tipos: readonly TipoRegistro[] = ["LABORAL", "DOCENTE"]): TiempoExperiencia {
  const tramos = registros
    .filter((r): r is Extract<DatosRegistro, { tipo: "LABORAL" | "DOCENTE" }> => (r.tipo === "LABORAL" || r.tipo === "DOCENTE") && tipos.includes(r.tipo))
    .map((r) => [aDia(r.fechaIngreso), aDia(r.trabajoActual || !r.fechaRetiro ? hoy : r.fechaRetiro)] as const)
    .filter(([a, b]) => b >= a)
    .sort((x, y) => x[0] - y[0]);
  let totalDias = 0;
  let inicio: number | null = null;
  let fin = 0;
  for (const [a, b] of tramos) {
    if (inicio === null || a > fin + 1) {
      if (inicio !== null) totalDias += fin - inicio + 1;
      inicio = a;
      fin = b;
    } else fin = Math.max(fin, b);
  }
  if (inicio !== null) totalDias += fin - inicio + 1;
  const comercial = Math.round((totalDias * 360) / 365);
  return { anios: Math.floor(comercial / 360), meses: Math.floor((comercial % 360) / 30), dias: comercial % 30, totalDias };
}

export function textoTiempo(t: TiempoExperiencia): string {
  const parte = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  return `${parte(t.anios, "año", "años")}, ${parte(t.meses, "mes", "meses")} y ${parte(t.dias, "día", "días")}`;
}

/** Para ordenar la educación formal del nivel más alto al más bajo, como pide la casilla. */
export function ordenNivel(d: DatosRegistro | null): number {
  return d?.tipo === "FORMAL" ? NIVELES_FORMAL.length - NIVELES_FORMAL.indexOf(d.nivel) : NIVELES_FORMAL.length + 1;
}

export const MENSAJE_REGISTRO_SIN_DATOS = "Complete los datos del registro (institución, título o cargo y fechas) antes de validarlo.";
