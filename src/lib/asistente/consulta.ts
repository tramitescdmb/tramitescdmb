/**
 * Decide si lo que escribió la persona es una pregunta de «cómo se hace» (se responde con una guía)
 * o una búsqueda de datos («busca los contratos de Juan Pérez», «1.098.765.432», «CA-0001-2026»),
 * que se resuelve en el servidor con los mismos permisos del buscador general.
 */
import { normalizar } from "@/lib/asistente/texto";
import type { ModuloAyuda } from "@/lib/asistente/guias";

/** Módulos de datos que se pueden pedir: corresponden a los grupos de la búsqueda general. */
export type ModuloDatos = "TRAMITES" | "SOLICITANTES" | "GECON" | "CONTRATISTAS" | "SGDEA" | "MEMORANDOS" | "SINCA" | "VITAL" | "RED_MONITOREO";
export const MODULOS_DATOS: ModuloDatos[] = ["TRAMITES", "SOLICITANTES", "GECON", "CONTRATISTAS", "SGDEA", "MEMORANDOS", "SINCA", "VITAL", "RED_MONITOREO"];

/**
 * Datos que se buscan desde cada módulo: el asistente solo busca en el módulo donde está la persona.
 * En el inicio (GENERAL), en Administración y en Negocios Verdes no se buscan datos.
 */
export const DATOS_DE_MODULO: Record<ModuloAyuda, ModuloDatos[]> = {
  GENERAL: [],
  TRAMITES: ["TRAMITES", "SOLICITANTES"],
  VITAL: ["VITAL"],
  SINCA: ["SINCA"],
  SGDEA: ["SGDEA"],
  GECON: ["GECON", "CONTRATISTAS"],
  MEMORANDOS: ["MEMORANDOS"],
  NEGOCIOS_VERDES: [],
  RED_MONITOREO: ["RED_MONITOREO"],
  TASA_RETRIBUTIVA: [],
  ADMIN: [],
};

/** Con qué se busca en cada módulo, para decírselo a la persona. */
export const claveDeBusqueda = (m: ModuloAyuda) => (m === "RED_MONITOREO" ? "el nombre, el código o el municipio de la estación" : "la cédula, el NIT, el número o el nombre");

export type ConsultaDatos = {
  /** Lo que se busca, tal como debe ir al buscador. */
  termino: string;
  /** Módulos que mencionó la persona (null = todos los que puede ver). */
  modulos: ModuloDatos[] | null;
  /** true si el texto trae un dato inconfundible (número de documento, expediente, radicado). */
  dato: boolean;
  /** true si pidió buscar de forma explícita («busca…», «muéstrame…»). */
  explicita: boolean;
};

/** Palabras que indican el módulo donde buscar. Van normalizadas. */
const PALABRAS_MODULO: [RegExp, ModuloDatos[]][] = [
  [/^(tramites?|expedientes?|permisos?|licencias?|concesion(es)?)$/, ["TRAMITES", "SOLICITANTES"]],
  [/^(solicitantes?|usuarios? externos?)$/, ["SOLICITANTES"]],
  [/^(contratos?|contratistas?|gecon|contratacion|supervision)$/, ["GECON", "CONTRATISTAS"]],
  [/^(radicados?|correspondencias?|oficios?|cartas?|comunicaciones?|sgdea)$/, ["SGDEA"]],
  [/^(memorandos?|memos?|memorandums?)$/, ["MEMORANDOS"]],
  [/^(sinca|historicos?|viejos?|antiguos?|resolucion(es)?)$/, ["SINCA"]],
  [/^vital$/, ["VITAL"]],
  [/^estacion(es)?$/, ["RED_MONITOREO"]],
];

/** Verbos con los que se pide buscar algo. Se comparan normalizados al comienzo del texto. */
const INTENCION =
  /^(por favor |porfa |hola |oye )?(me (puede|podria)s? )?(busca(r|me|rme)?|buscame|encuentra(me)?|encontrar|consulta(r|me)?|muestra(me)?|mostrar|mostrame|dame|traeme|trae|necesito (ver|buscar|encontrar|consultar|los datos de|la informacion de|informacion de)|quiero (ver|buscar|encontrar|consultar)|ver|datos de|informacion de|que (tramites|contratos|expedientes|memorandos|radicados|solicitudes) tiene|tiene|hay)\b/;

/** Palabras de relleno que se quitan del término buscado. */
const RELLENO = new Set(
  (
    "a al de del la las el los lo un una unos unas en con por para que y o mi mis su sus me le les se " +
    "todo todos toda todas favor porfa hola oye puede puedes podria podrias necesito quiero ver buscar busca buscame buscarme " +
    "encuentra encuentrame encontrar consulta consultar consultame muestra muestrame mostrar mostrame dame traeme trae tiene tienen hay " +
    "datos informacion info cedula cc ce nit documento identificacion numero nro no n nombre nombres senor senora sr sra don dona " +
    "persona empresa sobre registrado registrados registrada existe existen alguno alguna cual cuales que esta estan donde"
  ).split(" ")
);

/** Número de documento, NIT, radicado o contrato: 5 o más dígitos, con o sin puntos y guiones. */
const NUMERO = /\b\d[\d.\-]{3,}\d\b/;
/** Códigos con letras y números: CA-0001-2026, CD-CPS-0012-2026, M-DA-PR21-2026-0001, SA-2026-0001. */
const CODIGO = /\b[A-Za-z]{1,6}(?:-[A-Za-z]{1,4}\d{0,3})*-\d{2,6}(?:-\d{2,6})*\b/;

export function detectarConsulta(pregunta: string): ConsultaDatos | null {
  const texto = pregunta.trim();
  if (!texto) return null;
  const norm = normalizar(texto);
  const explicita = INTENCION.test(norm);

  const modulos = new Set<ModuloDatos>();
  for (const p of norm.split(" ")) for (const [re, ms] of PALABRAS_MODULO) if (re.test(p)) ms.forEach((m) => modulos.add(m));
  const listaModulos = modulos.size ? [...modulos] : null;

  const codigo = texto.match(CODIGO)?.[0];
  if (codigo) return { termino: codigo.toUpperCase(), modulos: listaModulos, dato: true, explicita };
  const numero = texto.match(NUMERO)?.[0];
  if (numero) {
    // Cédulas y NIT se guardan sin puntos: se busca solo con los dígitos (sin el dígito de verificación
    // si viene separado por guion al final, como 890.210.581-8).
    const sinDv = /^\d[\d.]*-\d$/.test(numero) ? numero.slice(0, -2) : numero;
    const digitos = sinDv.replace(/\D/g, "");
    if (digitos.length >= 5) return { termino: digitos, modulos: listaModulos, dato: true, explicita };
  }

  // Término libre (un nombre): lo que queda al quitar el pedido, los módulos y el relleno, con las
  // mayúsculas y tildes que escribió la persona.
  const palabras = texto
    .replace(/[¿?¡!.,;:"«»()]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((p) => {
      const n = normalizar(p);
      return n && !RELLENO.has(n) && !PALABRAS_MODULO.some(([re]) => re.test(n));
    });
  const termino = palabras.join(" ").trim();
  if (normalizar(termino).replace(/\s/g, "").length < 3) return null;
  return { termino: termino.slice(0, 80), modulos: listaModulos, dato: false, explicita };
}

/** Oculta un número de documento dejando los últimos 4 dígitos: 1098765432 → ••••••5432. */
export function enmascararDocumento(texto: string): string {
  return texto.replace(/\d[\d.\-]{4,}\d/g, (m) => {
    const d = m.replace(/\D/g, "");
    return d.length <= 4 ? m : "•".repeat(d.length - 4) + d.slice(-4);
  });
}
