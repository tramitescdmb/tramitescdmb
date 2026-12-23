/**
 * Nombres fijos de los archivos que el oferente de un CPS entrega en su ZIP (lista «DOCUMENTOS CPS» de la CDMB,
 * acordada con el usuario el 13-dic-2026), y la casilla de la solicitud donde va cada uno. Sin dependencias del
 * servidor: lo usan la página de la solicitud y el panel que reparte el ZIP en el navegador.
 */

export type ArchivoOferente = {
  /** Código con que empieza el nombre del archivo: "01", "03A"… */
  codigo: string;
  /** Nombre del archivo sin extensión. */
  archivo: string;
  /** Clave de la casilla de la solicitud (RANURAS_SOLICITUD). */
  ranura: string;
  /** Cómo se lo explicamos al oferente. */
  descripcion: string;
};

export const ARCHIVOS_OFERENTE: readonly ArchivoOferente[] = [
  { codigo: "01", archivo: "01_HOJA_DE_VIDA_SIGEP", ranura: "sigep", descripcion: "Hoja de vida del SIGEP II" },
  { codigo: "02", archivo: "02_DECLARACION_BIENES_RENTAS", ranura: "bienes", descripcion: "Declaración de bienes, rentas y conflictos de interés (Ley 2013 de 2019)" },
  { codigo: "03", archivo: "03_HOJA_DE_VIDA", ranura: "soportes", descripcion: "Hoja de vida personal, actualizada, firmada y con foto" },
  { codigo: "03A", archivo: "03A_EDUCACION_FORMAL", ranura: "educacion_formal", descripcion: "Diplomas o actas de grado (pregrado y posgrados)" },
  { codigo: "03B", archivo: "03B_EDUCACION_NO_FORMAL", ranura: "educacion_no_formal", descripcion: "Cursos, diplomados y seminarios" },
  { codigo: "03C", archivo: "03C_EXPERIENCIA", ranura: "experiencia", descripcion: "Certificaciones laborales y docentes" },
  { codigo: "03D", archivo: "03D_IDIOMAS", ranura: "idiomas", descripcion: "Certificados de idiomas, si los tiene" },
  { codigo: "04", archivo: "04_ANTECEDENTES_FISCALES", ranura: "antecedentes_fiscales", descripcion: "Antecedentes fiscales (Contraloría)" },
  { codigo: "05", archivo: "05_ANTECEDENTES_DISCIPLINARIOS", ranura: "antecedentes_disciplinarios", descripcion: "Antecedentes disciplinarios (Procuraduría)" },
  { codigo: "06", archivo: "06_ANTECEDENTES_JUDICIALES", ranura: "antecedentes_judiciales", descripcion: "Antecedentes judiciales (Policía Nacional)" },
  { codigo: "07", archivo: "07_RNMC", ranura: "rnmc", descripcion: "Registro Nacional de Medidas Correctivas (Policía Nacional)" },
  { codigo: "08", archivo: "08_ANTECEDENTES_TARJETA_PROFESIONAL", ranura: "antecedentes_profesion", descripcion: "Antecedentes disciplinarios de la profesión (Rama Judicial, COPNIA u otro consejo profesional)" },
  { codigo: "09", archivo: "09_TARJETA_PROFESIONAL", ranura: "tarjeta", descripcion: "Tarjeta o matrícula profesional, si la profesión la exige" },
  { codigo: "10", archivo: "10_DOCUMENTO_IDENTIDAD", ranura: "identidad", descripcion: "Documento de identidad" },
  { codigo: "11", archivo: "11_RUT", ranura: "rut", descripcion: "RUT actualizado" },
  { codigo: "12", archivo: "12_AFILIACION_SALUD", ranura: "salud", descripcion: "Certificado de afiliación a salud" },
  { codigo: "13", archivo: "13_AFILIACION_PENSION", ranura: "pension", descripcion: "Certificado de afiliación a pensión" },
  { codigo: "14", archivo: "14_LIBRETA_MILITAR", ranura: "libreta_militar", descripcion: "Libreta militar (hombres menores de 50 años)" },
  { codigo: "15", archivo: "15_CERTIFICADO_MEDICO", ranura: "medico", descripcion: "Certificado médico preocupacional vigente" },
  { codigo: "17", archivo: "17_REDAM", ranura: "redam", descripcion: "Consulta del REDAM (Registro de Deudores Alimentarios Morosos)" },
  { codigo: "18", archivo: "18_CERTIFICACION_BANCARIA", ranura: "bancaria", descripcion: "Certificación bancaria" },
  { codigo: "19", archivo: "19_INFORME_FINAL_ULTIMO_CONTRATO", ranura: "informe", descripcion: "Informe final del último contrato con la CDMB, si lo tuvo" },
  // El 16 es el usuario de SECOP II (va en el correo, no es un archivo): la consulta nueva toma el 20 (18-dic-2026).
  { codigo: "20", archivo: "20_INHABILIDADES_DELITOS_SEXUALES", ranura: "delitos_sexuales", descripcion: "Consulta de inhabilidades por delitos sexuales contra menores de 18 años (Policía Nacional)" },
];

const POR_CODIGO = new Map(ARCHIVOS_OFERENTE.map((a) => [a.codigo, a]));
const POR_TEXTO = new Map(ARCHIVOS_OFERENTE.map((a) => [a.archivo.slice(a.codigo.length + 1), a]));
const POR_RANURA = new Map(ARCHIVOS_OFERENTE.map((a) => [a.ranura, a]));

/** Nombre fijo del archivo de una casilla ("03A_EDUCACION_FORMAL.pdf"), o null si la casilla no es del oferente. */
export function archivoDeRanura(ranura: string): string | null {
  const a = POR_RANURA.get(ranura);
  return a ? `${a.archivo}.pdf` : null;
}

/** Mayúsculas, sin tildes, sin carpetas ni extensión, y con "_" en vez de espacios, guiones y puntos. */
export function normalizarNombreArchivo(nombre: string): string {
  const base = nombre.slice(Math.max(nombre.lastIndexOf("/"), nombre.lastIndexOf("\\")) + 1).replace(/\.[a-z0-9]{1,5}$/i, "");
  return base
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/**
 * Casilla a la que va un archivo del ZIP por su nombre: primero por el código con que empieza ("3a_…", "04 …",
 * "17-REDAM"); si no trae código, por el nombre completo sin él ("RUT", "REDAM"), admitiendo un sufijo de número
 * ("…_2"). Null si no se reconoce: la Unidad Gestora la elige a mano.
 */
export function archivoOferentePorNombre(nombre: string): ArchivoOferente | null {
  const n = normalizarNombreArchivo(nombre);
  const conCodigo = /^0?(\d{1,2})([A-D])?(?:_|$)/.exec(n);
  if (conCodigo) {
    const codigo = conCodigo[1]!.padStart(2, "0") + (conCodigo[2] ?? "");
    return POR_CODIGO.get(codigo) ?? null;
  }
  return POR_TEXTO.get(n.replace(/_\d{1,2}$/, "")) ?? null;
}

/** Cédula que trae el nombre del ZIP ("CC1098765432.zip" → "1098765432"), o null. */
export function cedulaDelZip(nombreZip: string): string | null {
  const m = /^C\.?C\.?[_\s-]*(\d{5,12})$/i.exec(normalizarNombreArchivo(nombreZip).replace(/_/g, "") || "");
  return m ? m[1]! : null;
}

/** Los dígitos de un número de documento, para compararlo con el del nombre del ZIP. */
export function soloDigitos(texto: string | null | undefined): string {
  return (texto ?? "").replace(/\D/g, "");
}

/** Texto para copiar y enviar al oferente con los nombres que deben llevar sus archivos. */
export function instruccionesParaOferente(): string {
  return [
    "Por favor envíe sus documentos en un solo archivo ZIP con el nombre CC seguido de su número de cédula (por ejemplo: CC1098765432.zip).",
    "Dentro del ZIP, un PDF por documento, con estos nombres:",
    "",
    ...ARCHIVOS_OFERENTE.map((a) => `${a.archivo}.pdf — ${a.descripcion}`),
    "",
    "Si un documento no le aplica, no lo incluya.",
    "Si tiene varios diplomas, cursos o certificaciones, envíe un PDF por cada uno y agregue al nombre de qué es: 03A_EDUCACION_FORMAL_Ingenieria_ambiental.pdf, 03B_EDUCACION_NO_FORMAL_Curso_Excel.pdf, 03C_EXPERIENCIA_Alcaldia_de_Giron.pdf.",
    "Su usuario de SECOP II no es un archivo: escríbalo en el correo.",
    "Procure que cada PDF pese menos de 2 MB.",
  ].join("\n");
}
