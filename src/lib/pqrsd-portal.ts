import { createHash } from "crypto";
import ExcelJS from "exceljs";
import type { Prisma, TipoPQRSD, TipoSolicitante } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { buildStoragePath, uploadDocumentoNuevo } from "@/lib/storage";
import { anularComunicacion, radicarRecibida, RadicacionRepetidaError, type EntradaDocumento, type EntradaTercero } from "@/lib/correspondencia";

/**
 * Importación de las PQRSD recibidas en el portal web de la entidad (plataforma de sitios GOV.CO).
 *
 * La plataforma no ofrece a las entidades un servicio de consulta: lo que sí entrega es el libro de Excel
 * del botón «Descarga» de su administrador de PQRDS, con los datos del peticionario, la descripción completa
 * y el enlace del archivo adjunto. Aquí se lee ese libro, se descartan las solicitudes que ya están radicadas
 * (por su número del portal) y cada una nueva queda como radicado de entrada con su adjunto descargado.
 */

export const PROCESO_PQRSD_PORTAL = "pqrsd-portal";
/** Palabra clave que marca en el radicado su procedencia; también sirve para listarlos. */
export const ETIQUETA_PQRSD_PORTAL = "pqrsd-portal-web";
export const TAMANO_MAXIMO_LIBRO_MB = 10;
export const TAMANO_MAXIMO_ADJUNTO_MB = 25;
/** Solo se descargan adjuntos de la plataforma de sitios GOV.CO; cualquier otra dirección se rechaza. */
export const DOMINIOS_ADJUNTOS_PERMITIDOS = ["micolombiadigital.gov.co"];

export type FilaPortal = {
  numero: string;
  fecha: Date | null;
  usuario: string;
  tipo: string;
  anonima: boolean;
  tipoPersona: string;
  tipoDocumento: string;
  identificacion: string;
  pais: string;
  departamento: string;
  ciudad: string;
  direccion: string;
  barrio: string;
  telefono: string;
  celular: string;
  correo: string;
  descripcion: string;
  adjunto: string;
  correoRespuesta: string;
  departamentoRespuesta: string;
  ciudadRespuesta: string;
  direccionRespuesta: string;
  telefonoRespuesta: string;
  celularRespuesta: string;
  estado: string;
  origen: string;
};

const COLUMNAS: Record<keyof FilaPortal, string> = {
  numero: "no de solicitud",
  fecha: "fecha de creacion",
  usuario: "usuario",
  tipo: "tipo de solicitud",
  anonima: "es anonima",
  tipoPersona: "tipo de persona",
  tipoDocumento: "tipo de documento",
  identificacion: "numero de identificacion",
  pais: "pais",
  departamento: "departamento",
  ciudad: "ciudad",
  direccion: "direccion",
  barrio: "barrio / vereda",
  telefono: "telefono fijo",
  celular: "telefono movil",
  correo: "correo electronico",
  descripcion: "descripcion de la solicitud",
  adjunto: "archivo adjunto",
  correoRespuesta: "correo electronico de respuesta",
  departamentoRespuesta: "departamento de respuesta",
  ciudadRespuesta: "ciudad de respuesta",
  direccionRespuesta: "direccion de respuesta",
  telefonoRespuesta: "telefono fijo de respuesta",
  celularRespuesta: "telefono movil de respuesta",
  estado: "estado",
  origen: "origen",
};

/** Tipos del portal que son PQRSD y su término legal en el SGDEA. Los demás (p. ej. «Agenda tu cita») no se radican. */
const TIPOS_PORTAL: Record<string, TipoPQRSD> = {
  peticion: "PETICION_GENERAL",
  "solicitud de informacion": "PETICION_DOCUMENTOS",
  "solicitud de datos personales": "PETICION_GENERAL",
  consulta: "CONSULTA",
  queja: "QUEJA",
  reclamo: "RECLAMO",
  sugerencia: "SUGERENCIA",
  denuncia: "DENUNCIA",
};

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function tipoPqrsdDePortal(tipo: string): TipoPQRSD | null {
  return TIPOS_PORTAL[normalizar(tipo)] ?? null;
}

function textoCelda(valor: ExcelJS.CellValue): string {
  if (valor === null || valor === undefined) return "";
  if (valor instanceof Date) return valor.toISOString();
  if (typeof valor === "object") {
    if ("richText" in valor) return valor.richText.map((t) => t.text).join("");
    if ("hyperlink" in valor) return String(valor.hyperlink ?? valor.text ?? "");
    if ("result" in valor) return valor.result === undefined || valor.result === null ? "" : String(valor.result);
    if ("text" in valor) return String(valor.text);
    return "";
  }
  return String(valor);
}

const MESES: Record<string, number> = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7, septiembre: 8, octubre: 9, noviembre: 10, diciembre: 11,
};

/**
 * Fecha de creación del portal, en hora de Colombia (UTC−5, sin horario de verano): «15 December 2026 12:57:04»,
 * «2026-12-15T12:57:04.9» o «2026/12/15 12:57:04».
 */
export function fechaDePortal(texto: string): Date | null {
  const t = texto.trim();
  if (!t) return null;
  const aUtc = (a: number, m: number, d: number, h = 0, mi = 0, s = 0) => new Date(Date.UTC(a, m, d, h + 5, mi, s));
  let r = /^(\d{1,2})\s+([A-Za-zé]+)\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  if (r) {
    const mes = MESES[normalizar(r[2])];
    if (mes === undefined) return null;
    return aUtc(Number(r[3]), mes, Number(r[1]), Number(r[4] ?? 0), Number(r[5] ?? 0), Number(r[6] ?? 0));
  }
  r = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(t);
  if (r) return aUtc(Number(r[1]), Number(r[2]) - 1, Number(r[3]), Number(r[4] ?? 0), Number(r[5] ?? 0), Number(r[6] ?? 0));
  return null;
}

export type LecturaLibro = { filas: FilaPortal[]; errores: string[] };

/** Lee el libro del botón «Descarga». Ubica la fila de encabezados por su texto, no por su posición. */
export async function leerLibroPortal(contenido: ArrayBuffer): Promise<LecturaLibro> {
  const libro = new ExcelJS.Workbook();
  try {
    await libro.xlsx.load(contenido);
  } catch {
    return { filas: [], errores: ["El archivo no es un libro de Excel (.xlsx) válido."] };
  }
  const hoja = libro.worksheets[0];
  if (!hoja) return { filas: [], errores: ["El libro no tiene hojas."] };

  let filaEncabezado = 0;
  let indices: Partial<Record<keyof FilaPortal, number>> = {};
  for (let r = 1; r <= Math.min(hoja.rowCount, 30) && !filaEncabezado; r++) {
    const fila = hoja.getRow(r);
    const mapa = new Map<string, number>();
    for (let c = 1; c <= fila.cellCount; c++) {
      const h = normalizar(textoCelda(fila.getCell(c).value));
      if (h && !mapa.has(h)) mapa.set(h, c);
    }
    if (mapa.has(COLUMNAS.numero) && mapa.has(COLUMNAS.descripcion)) {
      filaEncabezado = r;
      indices = Object.fromEntries(Object.entries(COLUMNAS).map(([k, h]) => [k, mapa.get(h)]));
    }
  }
  if (!filaEncabezado) {
    return { filas: [], errores: ["No se encontraron las columnas «No de solicitud» y «Descripción de la solicitud». Use el archivo del botón «Descarga» del administrador de PQRDS del portal."] };
  }

  const filas: FilaPortal[] = [];
  const errores: string[] = [];
  for (let r = filaEncabezado + 1; r <= hoja.rowCount; r++) {
    const fila = hoja.getRow(r);
    const celda = (k: keyof FilaPortal) => (indices[k] ? textoCelda(fila.getCell(indices[k]!).value).trim() : "");
    const numero = celda("numero");
    if (!numero) continue;
    const textoFecha = celda("fecha");
    const fecha = fechaDePortal(textoFecha);
    if (!fecha) errores.push(`${numero}: no se reconoció la fecha «${textoFecha}»; se usará la fecha de importación.`);
    filas.push({
      numero,
      fecha,
      usuario: celda("usuario"),
      tipo: celda("tipo"),
      anonima: normalizar(celda("anonima")) === "si",
      tipoPersona: celda("tipoPersona"),
      tipoDocumento: celda("tipoDocumento"),
      identificacion: celda("identificacion"),
      pais: celda("pais"),
      departamento: celda("departamento"),
      ciudad: celda("ciudad"),
      direccion: celda("direccion"),
      barrio: celda("barrio"),
      telefono: celda("telefono"),
      celular: celda("celular"),
      correo: celda("correo"),
      descripcion: celda("descripcion"),
      adjunto: celda("adjunto"),
      correoRespuesta: celda("correoRespuesta"),
      departamentoRespuesta: celda("departamentoRespuesta"),
      ciudadRespuesta: celda("ciudadRespuesta"),
      direccionRespuesta: celda("direccionRespuesta"),
      telefonoRespuesta: celda("telefonoRespuesta"),
      celularRespuesta: celda("celularRespuesta"),
      estado: celda("estado"),
      origen: celda("origen"),
    });
  }
  return { filas, errores };
}

const ES_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const TIPOS_DOCUMENTO: Record<string, string> = {
  "cedula de ciudadania": "CC",
  "cedula de extranjeria": "CE",
  "tarjeta de identidad": "TI",
  pasaporte: "PA",
  nit: "NIT",
  "registro civil": "RC",
  "permiso por proteccion temporal": "PPT",
  "permiso especial de permanencia": "PEP",
};

/** Peticionario tal como lo trae el portal. Si no dio nombre ni documento, queda como «Anónimo» con su correo, si lo dejó. */
export function terceroDeFila(f: FilaPortal): EntradaTercero {
  const correo = [f.correo, f.correoRespuesta, f.usuario].find((c) => ES_CORREO.test(c)) ?? null;
  const juridica = /juridica/.test(normalizar(f.tipoPersona));
  const nombre = f.usuario && !ES_CORREO.test(f.usuario) ? f.usuario : f.identificacion ? "Sin nombre" : correo ? correo : "Anónimo";
  const tipoDoc = f.tipoDocumento ? TIPOS_DOCUMENTO[normalizar(f.tipoDocumento)] ?? f.tipoDocumento.slice(0, 20) : null;
  return {
    tipo: (juridica ? "JURIDICA" : "NATURAL") as TipoSolicitante,
    tipoIdentificacion: f.identificacion ? tipoDoc : null,
    identificacion: f.identificacion || null,
    nombre,
    razonSocial: juridica ? nombre : null,
    email: correo,
    celular: f.celular || f.celularRespuesta || null,
    telefono: f.telefono || f.telefonoRespuesta || null,
    direccion: [f.direccion || f.direccionRespuesta, f.barrio].filter(Boolean).join(", ") || null,
    municipio: f.ciudad || f.ciudadRespuesta || null,
    departamento: f.departamento || f.departamentoRespuesta || null,
  };
}

export function asuntoDeFila(f: FilaPortal): string {
  const primera = f.descripcion.split("\n").map((l) => l.trim()).find((l) => l.length > 0) ?? "";
  const resumen = primera.length > 160 ? `${primera.slice(0, 157).trimEnd()}…` : primera;
  return `${f.tipo || "PQRSD"} ${f.numero}${resumen ? ` — ${resumen}` : ""}`;
}

/**
 * Comprueba que el enlace del adjunto sea de la plataforma GOV.CO y lo pasa a https.
 * `dominiosEntidad`: dominio propio del portal (p. ej. el de la entidad), que la plataforma también usa para servir
 * los archivos; solo se acepta el dominio o su «www.» y rutas bajo /sites/.
 */
export function urlAdjuntoPermitida(url: string, dominiosEntidad: string[] = []): URL | null {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || (u.port && u.port !== "80" && u.port !== "443")) return null;
  const host = u.hostname.toLowerCase();
  const dePlataforma = DOMINIOS_ADJUNTOS_PERMITIDOS.some((d) => host === d || host.endsWith(`.${d}`));
  const deEntidad = dominiosEntidad.some((d) => host === d.toLowerCase() || host === `www.${d.toLowerCase()}`) && u.pathname.startsWith("/sites/");
  if (!dePlataforma && !deEntidad) return null;
  u.protocol = "https:";
  u.port = "";
  return u;
}

function nombreDeUrl(u: URL): string {
  const ultimo = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() ?? "adjunto");
  return ultimo.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 150) || "adjunto";
}

const MIME_POR_EXTENSION: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif",
  doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip", txt: "text/plain", mp4: "video/mp4", mp3: "audio/mpeg",
};

async function descargarAdjunto(url: URL, numero: string): Promise<EntradaDocumento> {
  const tope = TAMANO_MAXIMO_ADJUNTO_MB * 1024 * 1024;
  const resp = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60_000) });
  if (resp.status !== 200 || !resp.body) throw new Error(`el portal respondió ${resp.status} al pedir el adjunto`);
  const declarado = Number(resp.headers.get("content-length") ?? 0);
  if (declarado > tope) throw new Error(`el adjunto pesa más de ${TAMANO_MAXIMO_ADJUNTO_MB} MB`);
  const partes: Buffer[] = [];
  let total = 0;
  const lector = resp.body.getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > tope) {
      await lector.cancel().catch(() => {});
      throw new Error(`el adjunto pesa más de ${TAMANO_MAXIMO_ADJUNTO_MB} MB`);
    }
    partes.push(Buffer.from(value));
  }
  const contenido = Buffer.concat(partes);
  if (contenido.length === 0) throw new Error("el adjunto llegó vacío");
  const nombre = nombreDeUrl(url);
  const ext = nombre.includes(".") ? nombre.slice(nombre.lastIndexOf(".") + 1).toLowerCase() : "";
  const mimeType = MIME_POR_EXTENSION[ext] ?? (resp.headers.get("content-type")?.split(";")[0].trim() || "application/octet-stream");
  const carpeta = `pqrsd-portal-${numero.replace(/[^A-Za-z0-9-]/g, "")}`;
  const ruta = await uploadDocumentoNuevo(buildStoragePath(carpeta, nombre), contenido, mimeType);
  return {
    path: ruta,
    nombre,
    descripcion: `Adjunto de la solicitud ${numero} en el portal web`,
    mimeType,
    tamanoBytes: contenido.length,
    hashSha256: createHash("sha256").update(contenido).digest("hex"),
  };
}

/** Radicados ya creados a partir del portal, por número del portal. */
export async function radicadosPorNumeroPortal(numeros: string[]): Promise<Map<string, { id: string; radicado: string }>> {
  const unicos = [...new Set(numeros.filter(Boolean))];
  if (unicos.length === 0) return new Map();
  const previos = await db.comunicacion.findMany({
    where: { tipo: "RECIBIDA", estado: { not: "ANULADA" }, palabrasClave: { hasSome: unicos } },
    select: { id: true, radicado: true, palabrasClave: true },
  });
  const mapa = new Map<string, { id: string; radicado: string }>();
  for (const p of previos) for (const n of p.palabrasClave) if (unicos.includes(n) && p.palabrasClave.includes(ETIQUETA_PQRSD_PORTAL)) mapa.set(n, { id: p.id, radicado: p.radicado });
  return mapa;
}

export type EstadoRevision = "NUEVA" | "YA_RADICADA" | "OMITIDA";
export type FilaRevisada = {
  numero: string;
  fecha: string | null;
  tipo: string;
  peticionario: string;
  resumen: string;
  adjunto: boolean;
  estadoPortal: string;
  estado: EstadoRevision;
  radicado?: string;
  comunicacionId?: string;
  motivo?: string;
};

export type OpcionesSeleccion = {
  incluirCerradas: boolean;
  /** Radica también las solicitudes que no son PQRSD (p. ej. «Agenda tu cita»), sin término legal. */
  incluirNoPqrsd?: boolean;
  /** Dominio propio del portal desde el que también se sirven los adjuntos (ver urlAdjuntoPermitida). */
  dominiosAdjuntos?: string[];
};

/** Clasifica cada fila del libro sin radicar nada. */
export async function revisarFilas(filas: FilaPortal[], opciones: OpcionesSeleccion): Promise<FilaRevisada[]> {
  const previos = await radicadosPorNumeroPortal(filas.map((f) => f.numero));
  const vistos = new Set<string>();
  return filas.map((f) => {
    const t = terceroDeFila(f);
    const base = {
      numero: f.numero,
      fecha: f.fecha?.toISOString() ?? null,
      tipo: f.tipo,
      peticionario: t.nombre === "Anónimo" ? "Anónimo" : t.email && t.nombre !== t.email ? `${t.nombre} (${t.email})` : t.nombre,
      resumen: f.descripcion.slice(0, 240),
      adjunto: Boolean(f.adjunto),
      estadoPortal: f.estado,
    };
    const previo = previos.get(f.numero);
    if (previo) return { ...base, estado: "YA_RADICADA" as const, radicado: previo.radicado, comunicacionId: previo.id };
    if (vistos.has(f.numero)) return { ...base, estado: "OMITIDA" as const, motivo: "Repetida en el libro" };
    vistos.add(f.numero);
    if (!tipoPqrsdDePortal(f.tipo) && !opciones.incluirNoPqrsd) return { ...base, estado: "OMITIDA" as const, motivo: `«${f.tipo || "Sin tipo"}» no es una PQRSD` };
    if (!opciones.incluirCerradas && normalizar(f.estado) === "cerrada") return { ...base, estado: "OMITIDA" as const, motivo: "Cerrada en el portal" };
    if (f.adjunto && !urlAdjuntoPermitida(f.adjunto, opciones.dominiosAdjuntos)) return { ...base, estado: "OMITIDA" as const, motivo: "El enlace del adjunto no es de la plataforma GOV.CO" };
    return { ...base, estado: "NUEVA" as const };
  });
}

export type OpcionesImportacion = OpcionesSeleccion & {
  usuarioId: string;
  dependenciaId?: string | null;
  serieId?: string | null;
  subserieId?: string | null;
  avisarPeticionario: boolean;
  /** Si se indica, solo se radican estos números del portal. */
  numeros?: string[] | null;
};

export type ResultadoFila = { numero: string; estado: "RADICADA" | "YA_RADICADA" | "OMITIDA" | "ERROR"; radicado?: string; comunicacionId?: string; mensaje?: string };
export type ResultadoImportacion = { ok: boolean; radicadas: number; yaRadicadas: number; omitidas: number; errores: number; filas: ResultadoFila[] };

/**
 * Radica las filas nuevas. Cada una queda como comunicación recibida por la web, con el término legal
 * contado desde la fecha en que el ciudadano la presentó en el portal. Si el adjunto no se puede descargar,
 * la fila no se radica y queda para el siguiente intento.
 */
export async function importarFilas(filas: FilaPortal[], opciones: OpcionesImportacion): Promise<ResultadoImportacion> {
  const revisadas = await revisarFilas(filas, opciones);
  const porNumero = new Map(filas.map((f) => [f.numero, f]));
  const elegidas = opciones.numeros?.length ? new Set(opciones.numeros) : null;
  const resultado: ResultadoImportacion = { ok: true, radicadas: 0, yaRadicadas: 0, omitidas: 0, errores: 0, filas: [] };

  for (const r of revisadas) {
    if (r.estado === "YA_RADICADA") {
      resultado.yaRadicadas++;
      resultado.filas.push({ numero: r.numero, estado: "YA_RADICADA", radicado: r.radicado, comunicacionId: r.comunicacionId });
      continue;
    }
    if (r.estado === "OMITIDA" || (elegidas && !elegidas.has(r.numero))) {
      resultado.omitidas++;
      resultado.filas.push({ numero: r.numero, estado: "OMITIDA", mensaje: r.motivo ?? "No seleccionada" });
      continue;
    }
    const f = porNumero.get(r.numero)!;
    try {
      // Otro envío pudo radicarla mientras tanto: se vuelve a mirar antes de bajar el adjunto.
      const previa = (await radicadosPorNumeroPortal([f.numero])).get(f.numero);
      if (previa) throw new RadicacionRepetidaError(previa.radicado, previa.id);
      const documentos: EntradaDocumento[] = [];
      if (f.adjunto) documentos.push(await descargarAdjunto(urlAdjuntoPermitida(f.adjunto, opciones.dominiosAdjuntos)!, f.numero));
      const metadatos: Prisma.InputJsonValue = {
        portalPqrsd: {
          numero: f.numero,
          fechaPresentacion: f.fecha?.toISOString() ?? null,
          tipoPortal: f.tipo,
          estadoPortal: f.estado,
          anonima: f.anonima,
          adjunto: f.adjunto || null,
          respuesta: {
            correo: f.correoRespuesta || null,
            departamento: f.departamentoRespuesta || null,
            ciudad: f.ciudadRespuesta || null,
            direccion: f.direccionRespuesta || null,
            telefono: f.telefonoRespuesta || null,
            celular: f.celularRespuesta || null,
          },
        },
      };
      const cerrada = normalizar(f.estado) === "cerrada";
      const tipoPqrsd = tipoPqrsdDePortal(f.tipo);
      const c = await radicarRecibida({
        asunto: asuntoDeFila(f),
        contenido: f.descripcion || null,
        folios: 1,
        anexosDescripcion: f.adjunto ? `1 adjunto del portal web (${documentos[0]?.nombre ?? "archivo"})` : null,
        medio: "WEB",
        origen: "WEB_PQRSD",
        tercero: terceroDeFila(f),
        dependenciaDestinoId: opciones.dependenciaId ?? null,
        serieId: opciones.serieId ?? null,
        subserieId: opciones.subserieId ?? null,
        tipoPqrsd,
        // Cerrada en el portal: ya se respondió allá; queda registrada sin término para no figurar como vencida.
        sinTermino: cerrada,
        estadoInicial: cerrada ? "RESPONDIDA" : "RADICADA",
        documentos,
        radicadoPorId: opciones.usuarioId,
        inicioTermino: f.fecha,
        palabrasClave: [ETIQUETA_PQRSD_PORTAL, f.numero],
        unicaPor: [ETIQUETA_PQRSD_PORTAL, f.numero],
        metadatos,
        avisarPeticionario: opciones.avisarPeticionario && !cerrada && Boolean(tipoPqrsd),
      });
      resultado.radicadas++;
      resultado.filas.push({ numero: f.numero, estado: "RADICADA", radicado: c.radicado, comunicacionId: c.id });
    } catch (e) {
      if (e instanceof RadicacionRepetidaError) {
        resultado.yaRadicadas++;
        resultado.filas.push({ numero: f.numero, estado: "YA_RADICADA", radicado: e.radicado, comunicacionId: e.comunicacionId });
        continue;
      }
      resultado.errores++;
      resultado.ok = false;
      resultado.filas.push({ numero: f.numero, estado: "ERROR", mensaje: e instanceof Error ? e.message : "No se pudo radicar." });
    }
  }
  return resultado;
}

/** Últimos radicados creados desde el portal, para la pantalla de administración. */
export async function ultimosRadicadosPortal(limite = 15) {
  const [total, recientes] = await Promise.all([
    db.comunicacion.count({ where: { estado: { not: "ANULADA" }, palabrasClave: { has: ETIQUETA_PQRSD_PORTAL } } }),
    db.comunicacion.findMany({
      where: { palabrasClave: { has: ETIQUETA_PQRSD_PORTAL } },
      orderBy: { fechaRadicacion: "desc" },
      take: limite,
      select: { id: true, radicado: true, fechaRadicacion: true, asunto: true, estado: true, fechaVencimiento: true, palabrasClave: true },
    }),
  ]);
  return {
    total,
    recientes: recientes.map((r) => ({ ...r, numeroPortal: r.palabrasClave.find((p) => p !== ETIQUETA_PQRSD_PORTAL) ?? "" })),
  };
}

export type GrupoRepetido = {
  numero: string;
  conserva: { id: string; radicado: string; fechaRadicacion: Date };
  repetidos: { id: string; radicado: string; fechaRadicacion: Date }[];
};

/** Solicitudes del portal radicadas más de una vez (sin contar las anuladas). Se conserva la primera. */
export async function radicadosRepetidosPortal(): Promise<GrupoRepetido[]> {
  const filas = await db.comunicacion.findMany({
    where: { tipo: "RECIBIDA", estado: { not: "ANULADA" }, palabrasClave: { has: ETIQUETA_PQRSD_PORTAL } },
    orderBy: [{ fechaRadicacion: "asc" }, { radicado: "asc" }],
    select: { id: true, radicado: true, fechaRadicacion: true, palabrasClave: true },
  });
  const porNumero = new Map<string, { id: string; radicado: string; fechaRadicacion: Date }[]>();
  for (const f of filas) {
    const numero = f.palabrasClave.find((p) => p !== ETIQUETA_PQRSD_PORTAL);
    if (!numero) continue;
    const lista = porNumero.get(numero) ?? [];
    lista.push({ id: f.id, radicado: f.radicado, fechaRadicacion: f.fechaRadicacion });
    porNumero.set(numero, lista);
  }
  return [...porNumero.entries()]
    .filter(([, l]) => l.length > 1)
    .map(([numero, [conserva, ...repetidos]]) => ({ numero, conserva, repetidos }));
}

/** Anula los radicados repetidos de una misma solicitud del portal; conserva el primero. */
export async function anularRepetidosPortal(usuarioId: string): Promise<{ anulados: { id: string; radicado: string; numero: string; conserva: string }[] }> {
  const anulados: { id: string; radicado: string; numero: string; conserva: string }[] = [];
  for (const g of await radicadosRepetidosPortal()) {
    for (const r of g.repetidos) {
      await anularComunicacion(r.id, `Radicado repetido de la solicitud ${g.numero} del portal web; se conserva ${g.conserva.radicado}.`, usuarioId);
      anulados.push({ id: r.id, radicado: r.radicado, numero: g.numero, conserva: g.conserva.radicado });
    }
  }
  return { anulados };
}

/**
 * Solicitudes ya radicadas que el portal reporta cerradas: quedan como respondidas en el SGDEA para que las
 * cifras coincidan. No toca las anuladas, archivadas o ya respondidas.
 */
export async function cerrarSegunPortal(numerosCerrados: string[]): Promise<{ id: string; radicado: string; numero: string }[]> {
  const previos = await radicadosPorNumeroPortal(numerosCerrados);
  const cambiadas: { id: string; radicado: string; numero: string }[] = [];
  for (const [numero, p] of previos) {
    const r = await db.comunicacion.updateMany({
      where: { id: p.id, estado: { notIn: ["RESPONDIDA", "ARCHIVADA", "ANULADA", "TRASLADADA_TRAMITE"] } },
      data: { estado: "RESPONDIDA" },
    });
    if (r.count > 0) cambiadas.push({ id: p.id, radicado: p.radicado, numero });
  }
  return cambiadas;
}
