/**
 * GECON · Soportes de la hoja de vida ordenados como en el SIGEP II (Función Pública) y con el nombre de cada archivo.
 *
 * Cada documento del catálogo se guarda con el nombre de su requisito, y por eso diez cursos se veían como diez veces
 * «Educación no formal…». El nombre propio está en el archivo que se cargó (storagePath lo conserva) o en el que alguien
 * le puso con «Editar documento». El tipo sale de la casilla y, dentro de ella, de lo que dice el nombre: si no lo dice,
 * queda «por identificar» en lugar de suponerlo. Sin dependencias del servidor.
 */
import { archivoOferentePorNombre } from "@/lib/gecon-archivos-oferente";
import { ordenarComoFo80, type RequisitoOrdenableFo80 } from "@/lib/gecon-orden-fo80";
import { nombreSinSello } from "@/lib/carpetas-almacen";
import { RANURAS_SOLICITUD, ranuraDeDocumento } from "@/lib/gecon-solicitud";

export type TipoSoporte = "FORMAL" | "ETDH" | "INFORMAL" | "IDIOMAS" | "NO_FORMAL_POR_IDENTIFICAR" | "EXPERIENCIA";

/**
 * La educación, como la clasifica Función Pública en el SIGEP II; la experiencia, en un solo grupo al final. Los idiomas
 * solo salen si se cargó algo en su casilla, que es opcional (decisión del usuario, 23-dic-2026).
 */
export const TIPOS_SOPORTE: readonly { tipo: TipoSoporte; titulo: string; ayuda: string }[] = [
  { tipo: "FORMAL", titulo: "Educación formal", ayuda: "Formación académica: bachillerato, pregrado y posgrado." },
  { tipo: "ETDH", titulo: "Educación para el trabajo y el desarrollo humano", ayuda: "Programas de mínimo 160 horas, como los técnicos laborales." },
  { tipo: "INFORMAL", titulo: "Educación informal: cursos, diplomados y seminarios", ayuda: "Cursos, diplomados, seminarios y talleres." },
  {
    tipo: "NO_FORMAL_POR_IDENTIFICAR",
    titulo: "Educación no formal por identificar",
    ayuda: "El nombre del archivo no dice si es un curso, un diplomado o un programa de educación para el trabajo.",
  },
  { tipo: "IDIOMAS", titulo: "Idiomas", ayuda: "Certificados de idiomas." },
  { tipo: "EXPERIENCIA", titulo: "Experiencia", ayuda: "Certificaciones laborales y docentes." },
];

export type DocumentoConArchivo = {
  id: string;
  nombre: string;
  storagePath: string;
  createdAt: Date;
  /** Casilla de la solicitud, cuando su requisito todavía no está en el catálogo. */
  categoria?: string | null;
  requisito: { nombre: string; codigoFormato: string | null } | null;
};

export type DocumentoNombrado<T> = { doc: T; nombre: string; /** El archivo no traía un nombre que lo identifique. */ sinNombre: boolean; /** Soporte de educación al que hay que ponerle nombre antes de radicar o validar. */ faltaNombre: boolean };
export type GrupoSoportes<T> = { clave: string; titulo: string; ayuda: string | null; documentos: DocumentoNombrado<T>[] };

const normal = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Nombres que ponen el escáner, el teléfono o el sistema, o tan generales («diploma», «curso») que no dicen qué documento es. */
const SIN_SIGNIFICADO =
  /^(?:scan|scanned|escaneo|escaneado|escanear|escaner|camscanner|adobe|img|image|imagen|foto|doc|docs|document|documento|documentos|archivo|file|pdf|nuevo|new|copia|copy|de|wa|whatsapp|at|am|pm|sin|titulo|untitled|merged|diplomas?|actas?|grado|certificad[oa]s?|constancias?|cursos?|diplomados?|seminarios?|soportes?|estudios?|educacion|formal|no|y|compressed|comprimido)\d*$|^(?:[a-z]?\d+[a-z]?|[0-9a-f]{8,})$/;

const TILDES: Record<string, string> = {
  tecnico: "técnico",
  tecnica: "técnica",
  tecnologo: "tecnólogo",
  tecnologia: "tecnología",
  ingenieria: "ingeniería",
  maestria: "maestría",
  magister: "magíster",
  academico: "académico",
  catedra: "cátedra",
  ingles: "inglés",
  publica: "pública",
  publico: "público",
  juridica: "jurídica",
  economia: "economía",
  basico: "básico",
  alcaldia: "alcaldía",
  giron: "Girón",
};

/** El almacén guarda el archivo sin tildes ni espacios: se devuelve un texto legible. */
function legible(texto: string): string {
  const palabras = texto.replace(/[_\s]+/g, " ").replace(/^[\s-]+|[\s-]+$/g, "").split(" ").filter(Boolean);
  const todoMayusculas = !/[a-z]/.test(texto);
  const frase = palabras
    .map((p) => {
      const baja = p.toLowerCase();
      // Una palabra corta en mayúsculas dentro de un nombre escrito normal es una sigla (SENA, CDMB): se respeta.
      if (!todoMayusculas && p === p.toUpperCase()) return p;
      const conTilde = TILDES[baja] ?? baja.replace(/([cst])ion$/, "$1ión");
      return !todoMayusculas && /^[A-Z]/.test(p) ? conTilde.charAt(0).toUpperCase() + conTilde.slice(1) : conTilde;
    })
    .join(" ");
  return frase.charAt(0).toUpperCase() + frase.slice(1);
}

/** El nombre con que se cargó el archivo, legible y sin el código fijo de la casilla ("03B_…"); null si no dice qué es. */
export function nombreDelArchivo(storagePath: string): string | null {
  const archivo = nombreSinSello(storagePath.slice(storagePath.lastIndexOf("/") + 1)).replace(/\.[a-z0-9]{1,5}$/i, "");
  const fijo = archivoOferentePorNombre(archivo);
  let resto = archivo;
  if (fijo) {
    resto = archivo.replace(/^0?\d{1,2}[a-d]?(?=[_\s-]|$)[_\s-]*/i, "");
    const texto = fijo.archivo.slice(fijo.codigo.length + 1);
    if (resto.toUpperCase().startsWith(texto)) resto = resto.slice(texto.length);
  }
  if (normal(resto).split(" ").every((p) => p === "" || SIN_SIGNIFICADO.test(p))) return null;
  return legible(resto);
}

const NOMBRES_DE_CASILLA = new Set(RANURAS_SOLICITUD.flatMap((r) => [r.nombre, r.requisitoCatalogo?.nombre ?? r.nombre]));

/** El nombre propio del documento: el que le puso una persona o, si es el genérico de la casilla, el del archivo. */
export function nombrePropio(d: Pick<DocumentoConArchivo, "nombre" | "storagePath" | "requisito">): string | null {
  const generico = d.requisito !== null && (d.nombre === d.requisito.nombre || NOMBRES_DE_CASILLA.has(d.nombre));
  if (generico) return nombreDelArchivo(d.storagePath);
  // Una casilla que aún no está en el catálogo guarda el nombre del archivo tal como se cargó, con su extensión.
  return d.requisito === null && /\.[a-z0-9]{2,5}$/i.test(d.nombre) ? nombreDelArchivo(d.nombre) : d.nombre;
}

const ETDH = /\b(tecnic[oa]s? laboral(es)?|tecnic[oa]s? por competencias|conocimientos academicos|aptitud ocupacional|etdh|educacion para el trabajo)\b/;
const INFORMAL = /\b(cursos?|diplomados?|seminarios?|talleres|taller|congresos?|simposios?|foros?|webinar|capacitacion(es)?|jornadas?|encuentros?|idiomas?|ingles|toefl|ielts|toeic)\b/;

/** Tipo del soporte según su casilla y su nombre; null si no es un soporte de educación o experiencia. */
export function tipoDeSoporte(clave: string | null | undefined, nombre: string | null): TipoSoporte | null {
  const n = normal(nombre ?? "");
  if (clave === "educacion_formal") return ETDH.test(n) ? "ETDH" : "FORMAL";
  if (clave === "experiencia") return "EXPERIENCIA";
  if (clave === "idiomas") return "IDIOMAS";
  if (clave !== "educacion_no_formal") return null;
  if (ETDH.test(n)) return "ETDH";
  if (INFORMAL.test(n)) return "INFORMAL";
  if (/\bauxiliar\b/.test(n)) return "ETDH";
  return "NO_FORMAL_POR_IDENTIFICAR";
}

/** De mayor a menor: doctorado, maestría, especialización, profesional, tecnólogo, técnico y bachiller. */
const NIVELES = [/\bdoctor/, /\b(maestr|magister|master)/, /\bespeciali/, /\b(profesional|pregrado|universitari|ingenier|abogad|administrador|contador|licenciad)/, /\btecnolog/, /\btecnic/, /\bbachiller/];
function nivel(nombre: string | null): number {
  const n = normal(nombre ?? "");
  // «Técnico profesional» es técnico, no profesional.
  if (/\btecnic[oa] profesional/.test(n)) return 5;
  const i = NIVELES.findIndex((r) => r.test(n));
  return i < 0 ? NIVELES.length : i;
}

const claveDe = (d: Pick<DocumentoConArchivo, "requisito" | "categoria">) => ranuraDeDocumento({ categoria: d.categoria ?? null, requisito: d.requisito })?.clave ?? null;

// ───────────────────────── Nombre obligatorio de los soportes de educación (decisión del usuario, 23-dic-2026) ─────────────────────────

export type ClaveEducacion = "educacion_formal" | "educacion_no_formal";

/** Qué es el soporte: lo elige quien pone el nombre cuando GECON no lo identifica. */
export const CLASES_EDUCACION: Record<ClaveEducacion, readonly string[]> = {
  educacion_formal: ["Doctorado", "Maestría", "Especialización", "Profesional", "Tecnólogo", "Técnico profesional", "Bachiller"],
  educacion_no_formal: ["Curso", "Diplomado", "Seminario", "Taller", "Técnico laboral", "Conocimientos académicos"],
};

/** Casilla de educación del documento, o null si es de otra. */
export function claveEducacion(d: Pick<DocumentoConArchivo, "requisito" | "categoria">): ClaveEducacion | null {
  const clave = claveDe(d);
  return clave === "educacion_formal" || clave === "educacion_no_formal" ? clave : null;
}

/** El soporte de educación no dice qué título, curso o diplomado es: hay que ponerle nombre. */
export function faltaNombre(d: Pick<DocumentoConArchivo, "nombre" | "storagePath" | "requisito" | "categoria">): boolean {
  const clave = claveEducacion(d);
  if (!clave) return false;
  const nombre = nombrePropio(d);
  return nombre === null || tipoDeSoporte(clave, nombre) === "NO_FORMAL_POR_IDENTIFICAR";
}

export const MENSAJE_FALTA_NOMBRE = "Falta decir qué título, curso o diplomado es: póngale el nombre al documento antes de continuar.";

/** «Curso: Excel avanzado». Lanza el error que ve la persona si la clase no es de la casilla o el nombre no dice nada. */
export function componerNombreSoporte(clave: ClaveEducacion, clase: string, titulo: string): string {
  if (!CLASES_EDUCACION[clave].includes(clase)) throw new Error("Elija qué es el documento.");
  const limpio = titulo.replace(/\s+/g, " ").trim();
  if (limpio.length > 150) throw new Error("El nombre es muy largo: use máximo 150 caracteres.");
  if (limpio.length < 3 || normal(limpio).split(" ").every((p) => p === "" || SIN_SIGNIFICADO.test(p))) {
    throw new Error("Escriba el nombre completo del título, curso o diplomado, como aparece en el documento.");
  }
  return ` ${normal(limpio)} `.startsWith(` ${normal(clase)} `) ? limpio : `${clase}: ${limpio}`;
}

/** Lo que falta por nombrar en la solicitud, para no dejarla radicar así. */
export function faltantesDeNombre(docs: readonly Pick<DocumentoConArchivo, "nombre" | "storagePath" | "requisito" | "categoria">[]): string[] {
  const n = docs.filter(faltaNombre).length;
  if (n === 0) return [];
  return [`Educación: ${n === 1 ? "falta el nombre de 1 archivo" : `falta el nombre de ${n} archivos`} (diga qué título, curso o diplomado es).`];
}

function nombrar<T extends DocumentoConArchivo>(docs: readonly T[]): DocumentoNombrado<T>[] {
  return docs.map((doc, i) => {
    const propio = nombrePropio(doc);
    return { doc, nombre: propio ?? `Archivo ${i + 1} (sin nombre)`, sinNombre: propio === null, faltaNombre: faltaNombre(doc) };
  });
}

/** Los soportes de educación y experiencia por tipo, en el orden del SIGEP II y sin grupos vacíos. */
export function agruparSoportes<T extends DocumentoConArchivo>(docs: readonly T[]): GrupoSoportes<T>[] {
  const clasificados = docs.map((d) => {
    const nombre = nombrePropio(d);
    return { d, tipo: tipoDeSoporte(claveDe(d), nombre), nivel: nivel(nombre) };
  });
  return TIPOS_SOPORTE.map(({ tipo, titulo, ayuda }) => {
    const propios = clasificados.filter((c) => c.tipo === tipo).sort((a, b) => (tipo === "FORMAL" ? a.nivel - b.nivel : 0) || a.d.createdAt.getTime() - b.d.createdAt.getTime());
    return { clave: tipo, titulo, ayuda, documentos: nombrar(propios.map((c) => c.d)) };
  }).filter((g) => g.documentos.length > 0);
}

/** Los archivos de una casilla: por tipo si es de educación o experiencia; si no, una sola lista por orden de carga. */
export function archivosDeCasilla<T extends DocumentoConArchivo>(docs: readonly T[]): GrupoSoportes<T>[] {
  const grupos = agruparSoportes(docs);
  if (grupos.length > 0 || docs.length === 0) return grupos;
  const enOrden = [...docs].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return [{ clave: "CASILLA", titulo: docs[0]!.requisito?.nombre ?? "Documentos", ayuda: null, documentos: nombrar(enOrden) }];
}

/**
 * Los documentos de un expediente para una lista corta (panel): los que son únicos en su casilla quedan sueltos, con el
 * nombre del requisito; los soportes van por tipo, y las demás casillas con varios archivos, bajo un solo título.
 */
export function organizarDocumentos<T extends DocumentoConArchivo & { requisito: RequisitoOrdenableFo80 | null }>(docs: readonly T[]): { sueltos: T[]; grupos: GrupoSoportes<T>[] } {
  const soportes = docs.filter((d) => tipoDeSoporte(claveDe(d), null) !== null);
  const porCasilla = new Map<string, T[]>();
  const resto = docs.filter((d) => !soportes.includes(d));
  const conRequisito = ordenarComoFo80(resto.flatMap((d) => (d.requisito ? [{ ...d.requisito, d }] : []))).map((x) => x.d);
  for (const d of [...conRequisito, ...resto.filter((x) => !x.requisito)]) {
    const casilla = d.requisito?.nombre ?? d.id;
    porCasilla.set(casilla, [...(porCasilla.get(casilla) ?? []), d]);
  }
  const listas = [...porCasilla.values()];
  return {
    sueltos: listas.filter((l) => l.length === 1).map((l) => l[0]!),
    grupos: [...listas.filter((l) => l.length > 1).map((l) => ({ clave: `CASILLA-${l[0]!.id}`, titulo: l[0]!.requisito?.nombre ?? l[0]!.nombre, ayuda: null, documentos: nombrar(l) })), ...agruparSoportes(soportes)],
  };
}
