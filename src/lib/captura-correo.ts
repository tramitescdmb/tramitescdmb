import { createHash } from "crypto";
import PostalMime from "postal-mime";
import { db } from "@/lib/db";
import { buildStoragePath, uploadDocumentoNuevo } from "@/lib/storage";
import { radicarEnviada, radicarRecibida, type EntradaDocumento, type EntradaTercero } from "@/lib/correspondencia";

/** Un correo con sus adjuntos puede pesar más que un documento común: se admite hasta este tamaño. */
export const TAMANO_MAXIMO_CORREO_MB = 25;
export const TAMANO_MAXIMO_CORREO_BYTES = TAMANO_MAXIMO_CORREO_MB * 1024 * 1024;
export const MAX_CORREOS_POR_CARGA = 20;
const MAX_CONTENIDO = 20_000;

export type DireccionCorreo = "ENTRADA" | "SALIDA";

export type DireccionPersona = { nombre: string; correo: string };

export type CorreoAnalizado = {
  idMensaje: string;
  de: DireccionPersona;
  para: DireccionPersona[];
  cc: DireccionPersona[];
  fecha: Date | null;
  asunto: string;
  texto: string;
  adjuntos: string[];
  huella: string;
};

type DireccionBruta = { name?: string; address?: string; group?: DireccionBruta[] };

function aplanar(lista: DireccionBruta[] | undefined): DireccionPersona[] {
  const salida: DireccionPersona[] = [];
  for (const d of lista ?? []) {
    if (d.group?.length) salida.push(...aplanar(d.group));
    else if (d.address) salida.push({ nombre: (d.name ?? "").trim(), correo: d.address.trim().toLowerCase() });
  }
  return salida;
}

function textoDesdeHtml(html: string): string {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

/** Lee un mensaje de correo (.eml): remitente, destinatarios, fecha, asunto, texto y nombres de adjuntos. */
export async function analizarCorreo(contenido: Buffer): Promise<CorreoAnalizado> {
  const huella = createHash("sha256").update(contenido).digest("hex");
  const m = await PostalMime.parse(contenido);
  const de = aplanar(m.from ? [m.from as DireccionBruta] : [])[0];
  if (!de) throw new Error("El archivo no es un correo válido: no tiene remitente.");
  const fecha = m.date ? new Date(m.date) : null;
  const texto = (m.text?.trim() || (m.html ? textoDesdeHtml(m.html) : "")).slice(0, MAX_CONTENIDO);
  const adjuntos = (m.attachments ?? [])
    .filter((a) => a.disposition !== "inline" || a.filename)
    .map((a) => a.filename?.trim() || "(sin nombre)");
  const id = m.messageId?.trim().replace(/^<|>$/g, "");
  return {
    idMensaje: id ? id.toLowerCase() : `sha256:${huella}`,
    de,
    para: aplanar(m.to as DireccionBruta[] | undefined),
    cc: aplanar(m.cc as DireccionBruta[] | undefined),
    fecha: fecha && !Number.isNaN(fecha.getTime()) ? fecha : null,
    asunto: (m.subject ?? "").trim(),
    texto,
    adjuntos,
    huella,
  };
}

export function textoPersonas(lista: DireccionPersona[]): string {
  return lista.map((p) => (p.nombre && p.nombre.toLowerCase() !== p.correo ? `${p.nombre} <${p.correo}>` : p.correo)).join(", ");
}

function nombreArchivoCorreo(asunto: string): string {
  const base = asunto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  return `${base || "correo"}.eml`;
}

function tercero(p: DireccionPersona): EntradaTercero {
  return { tipo: "NATURAL", nombre: p.nombre || p.correo, email: p.correo };
}

export type OpcionesCaptura = {
  contenido: Buffer;
  nombreArchivo: string;
  direccion: DireccionCorreo;
  usuarioId: string | null;
  dependenciaId?: string | null;
  serieId?: string | null;
  subserieId?: string | null;
  expedienteDocumentalId?: string | null;
  cuentaId?: string | null;
};

export type ResultadoCaptura =
  | { estado: "CAPTURADO"; comunicacionId: string; radicado: string; asunto: string; adjuntos: number }
  | { estado: "REPETIDO"; comunicacionId: string; radicado: string; asunto: string };

/**
 * Registra un correo como radicado: el mensaje completo (con sus adjuntos) queda como un solo documento,
 * sus datos de cabecera se guardan aparte y, si se indica, se archiva en la serie, subserie o expediente.
 * Un mismo mensaje no se registra dos veces en la misma dirección.
 */
export async function capturarCorreo(opciones: OpcionesCaptura): Promise<ResultadoCaptura> {
  if (opciones.contenido.length === 0) throw new Error("El archivo está vacío.");
  if (opciones.contenido.length > TAMANO_MAXIMO_CORREO_BYTES) {
    throw new Error(`El correo pesa más de ${TAMANO_MAXIMO_CORREO_MB} MB, el máximo por mensaje.`);
  }
  const correo = await analizarCorreo(opciones.contenido);

  const previo = await db.correoCapturado.findUnique({
    where: { idMensaje_direccion: { idMensaje: correo.idMensaje, direccion: opciones.direccion } },
    select: { comunicacion: { select: { id: true, radicado: true, asunto: true } } },
  });
  if (previo) return { estado: "REPETIDO", comunicacionId: previo.comunicacion.id, radicado: previo.comunicacion.radicado, asunto: previo.comunicacion.asunto };

  if (opciones.expedienteDocumentalId) {
    const exp = await db.expedienteDocumental.findUnique({ where: { id: opciones.expedienteDocumentalId }, select: { estado: true } });
    if (!exp) throw new Error("El expediente elegido no existe.");
    if (exp.estado === "CERRADO") throw new Error("El expediente elegido está cerrado: no admite más documentos.");
  }

  const asunto = correo.asunto || "(Sin asunto)";
  const nombre = nombreArchivoCorreo(correo.asunto);
  const carpeta = `correo-${correo.huella.slice(0, 24)}`;
  const ruta = await uploadDocumentoNuevo(buildStoragePath(carpeta, nombre), opciones.contenido, "message/rfc822");
  const documento: EntradaDocumento = {
    path: ruta,
    nombre,
    descripcion: `Mensaje de correo electrónico completo${correo.adjuntos.length ? ` con ${correo.adjuntos.length} adjunto(s)` : ""}`,
    mimeType: "message/rfc822",
    tamanoBytes: opciones.contenido.length,
    hashSha256: correo.huella,
  };
  const anexos = correo.adjuntos.length ? `${correo.adjuntos.length} adjunto(s) dentro del correo: ${correo.adjuntos.join(", ")}`.slice(0, 1000) : null;

  const comunicacion =
    opciones.direccion === "ENTRADA"
      ? await radicarRecibida({
          asunto,
          contenido: correo.texto || null,
          folios: 1,
          anexosDescripcion: anexos,
          medio: "CORREO_ELECTRONICO",
          origen: "CORREO_ELECTRONICO",
          tercero: tercero(correo.de),
          dependenciaDestinoId: opciones.dependenciaId ?? null,
          serieId: opciones.serieId ?? null,
          subserieId: opciones.subserieId ?? null,
          documentos: [documento],
          radicadoPorId: opciones.usuarioId,
        })
      : await radicarEnviada({
          asunto,
          contenido: correo.texto || asunto,
          folios: 1,
          anexosDescripcion: anexos,
          medio: "CORREO_ELECTRONICO",
          destinatario: tercero(correo.para[0] ?? correo.de),
          dependenciaOrigenId: opciones.dependenciaId ?? null,
          serieId: opciones.serieId ?? null,
          subserieId: opciones.subserieId ?? null,
          documentos: [documento],
          radicadoPorId: opciones.usuarioId ?? (await usuarioResponsable()),
        });

  await db.correoCapturado.create({
    data: {
      comunicacionId: comunicacion.id,
      idMensaje: correo.idMensaje,
      direccion: opciones.direccion,
      remitente: textoPersonas([correo.de]),
      destinatarios: textoPersonas(correo.para),
      copia: correo.cc.length ? textoPersonas(correo.cc) : null,
      fechaCorreo: correo.fecha,
      asuntoOriginal: correo.asunto,
      adjuntos: correo.adjuntos.length,
      nombreArchivo: opciones.nombreArchivo.slice(0, 200),
      cuentaId: opciones.cuentaId ?? null,
      capturadoPorId: opciones.usuarioId,
    },
  });
  if (opciones.expedienteDocumentalId) {
    await db.comunicacion.update({ where: { id: comunicacion.id }, data: { expedienteDocumentalId: opciones.expedienteDocumentalId } });
  }
  return { estado: "CAPTURADO", comunicacionId: comunicacion.id, radicado: comunicacion.radicado, asunto, adjuntos: correo.adjuntos.length };
}

/** Quien figura como responsable cuando la captura es automática y el radicado de salida exige un usuario. */
async function usuarioResponsable(): Promise<string> {
  const u = await db.usuario.findFirst({ where: { rol: "ADMIN", activo: true }, orderBy: { createdAt: "asc" }, select: { id: true } });
  if (!u) throw new Error("No hay un administrador activo para registrar la captura automática.");
  return u.id;
}
