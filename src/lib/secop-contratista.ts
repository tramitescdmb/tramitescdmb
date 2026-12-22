import { NIT_CDMB } from "@/lib/secop-datos";

/**
 * Datos básicos de una persona o empresa tomados de los datos abiertos de SECOP II (datos.gov.co),
 * para registrar al contratista sin escribirlos a mano. Fuentes, en este orden:
 *   1. sus contratos con la CDMB (SECOP II - Contratos Electrónicos, jbjy-vk9h);
 *   2. sus contratos con otras entidades públicas (mismo conjunto, otra entidad);
 *   3. el registro de proveedores de SECOP II (qmzu-gj57).
 * Solo lectura: la plataforma nunca escribe en SECOP II.
 */

const URL_CONTRATOS = "https://www.datos.gov.co/resource/jbjy-vk9h.json";
const URL_PROVEEDORES = "https://www.datos.gov.co/resource/qmzu-gj57.json";

type Fila = Record<string, unknown>;

export type FuenteDatosBasicos = "CDMB" | "OTRA_ENTIDAD" | "PROVEEDORES";

export type DatosBasicosSecop = {
  nombre: string;
  documento: string;
  tipoPersona: "NATURAL" | "JURIDICA";
  tipoIdentificacion: string;
  fuente: FuenteDatosBasicos;
  /** Entidad del contrato del que se tomaron los datos (fuentes CDMB y OTRA_ENTIDAD). */
  entidad: string | null;
  fechaFirma: string | null;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  ciudad: string | null;
  departamento: string | null;
};

export type ContratoOtraEntidad = { entidad: string; fechaFirma: string | null; objeto: string | null };

const texto = (v: unknown) => {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  return s && !/^(no definido|no provisto|n\/a|null)$/i.test(s) ? s : null;
};

const fecha = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

const sinTildes = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Solo dígitos (cédula o NIT sin dígito de verificación); null si no parece un documento. */
export function documentoValido(v: string): string | null {
  const limpio = v.trim().replace(/[.\s]/g, "").replace(/^(\d{6,})-\d$/, "$1");
  return /^\d{5,15}$/.test(limpio) ? limpio : null;
}

/** Tipo de persona y de identificación de la plataforma a partir del tipo de documento de SECOP II. */
export function identificacionDesdeSecop(tipoDocumento: unknown): { tipoPersona: "NATURAL" | "JURIDICA"; tipoIdentificacion: string } {
  const t = sinTildes(String(tipoDocumento ?? ""));
  if (t.includes("nit")) return { tipoPersona: "JURIDICA", tipoIdentificacion: "NIT" };
  if (t.includes("extranjeria")) return { tipoPersona: "NATURAL", tipoIdentificacion: "CE" };
  if (t.includes("pasaporte")) return { tipoPersona: "NATURAL", tipoIdentificacion: "PA" };
  return { tipoPersona: "NATURAL", tipoIdentificacion: "CC" };
}

/**
 * Parte un nombre completo en nombres y apellidos con la forma más común en Colombia: con dos
 * palabras, una y una; con tres, un nombre y dos apellidos; con cuatro o más, dos nombres y el resto
 * apellidos. Es una sugerencia: quien registra la revisa antes de guardar.
 */
export function partirNombreCompleto(nombre: string): { nombres: string; apellidos: string } {
  const p = nombre.trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return { nombres: p[0] ?? "", apellidos: "" };
  const cuantos = p.length === 2 || p.length === 3 ? 1 : 2;
  return { nombres: p.slice(0, cuantos).join(" "), apellidos: p.slice(cuantos).join(" ") };
}

export function basicosDesdeContrato(f: Fila, documento: string): DatosBasicosSecop | null {
  const nombre = texto(f.proveedor_adjudicado);
  if (!nombre) return null;
  const esCdmb = String(f.nit_entidad ?? "") === NIT_CDMB;
  return {
    nombre,
    documento,
    ...identificacionDesdeSecop(f.tipodocproveedor),
    fuente: esCdmb ? "CDMB" : "OTRA_ENTIDAD",
    entidad: texto(f.nombre_entidad),
    fechaFirma: fecha(f.fecha_de_firma),
    correo: null,
    telefono: null,
    direccion: null,
    ciudad: null,
    departamento: null,
  };
}

export function basicosDesdeProveedor(f: Fila, documento: string): DatosBasicosSecop | null {
  const nombre = texto(f.nombre);
  if (!nombre) return null;
  const correo = texto(f.correo);
  return {
    nombre,
    documento,
    ...identificacionDesdeSecop(f.tipo_documento ?? f.tipo_de_documento ?? (documento.length >= 9 && /^[89]/.test(documento) ? "NIT" : "")),
    fuente: "PROVEEDORES",
    entidad: null,
    fechaFirma: null,
    correo: correo && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo) ? correo.toLowerCase() : null,
    telefono: texto(f.telefono),
    direccion: texto(f.direccion),
    ciudad: texto(f.municipio),
    departamento: texto(f.departamento),
  };
}

async function consultar(url: string, consulta: Record<string, string>): Promise<Fila[]> {
  const q = new URLSearchParams(consulta);
  const token = process.env.SOCRATA_APP_TOKEN?.trim();
  const res = await fetch(`${url}?${q.toString()}`, { headers: token ? { "X-App-Token": token } : {}, cache: "no-store", signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error("SECOP II (datos.gov.co) no respondió. Intente de nuevo en unos minutos.");
  return (await res.json()) as Fila[];
}

/** Contratos más recientes del contratista con entidades públicas distintas de la CDMB. */
export async function contratosEnOtrasEntidades(documento: string, limite = 5): Promise<Fila[]> {
  const doc = documentoValido(documento);
  if (!doc) return [];
  return consultar(URL_CONTRATOS, {
    $where: `documento_proveedor='${doc}' AND nit_entidad!='${NIT_CDMB}'`,
    $order: "fecha_de_firma DESC",
    $limit: String(limite),
    $select: "nombre_entidad,nit_entidad,proveedor_adjudicado,tipodocproveedor,documento_proveedor,fecha_de_firma,objeto_del_contrato",
  });
}

/** El proveedor en el registro de proveedores de SECOP II (el NIT o la cédula con que se inscribió). */
export async function proveedorRegistrado(documento: string): Promise<Fila | null> {
  const doc = documentoValido(documento);
  if (!doc) return null;
  const filas = await consultar(URL_PROVEEDORES, { $where: `nit='${doc}'`, $limit: "1" });
  return filas[0] ?? null;
}

export function resumenOtrasEntidades(filas: Fila[]): ContratoOtraEntidad[] {
  return filas
    .map((f) => ({ entidad: texto(f.nombre_entidad) ?? "Entidad sin nombre", fechaFirma: fecha(f.fecha_de_firma), objeto: texto(f.objeto_del_contrato) }))
    .slice(0, 3);
}
