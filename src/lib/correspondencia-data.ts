import { Prisma, type EstadoComunicacion, type MedioComunicacion, type TipoComunicacion, type TipoPQRSD } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { asegurarFechaPresentacion } from "@/lib/sgdea-fecha-presentacion";
import { parsePorPagina } from "@/lib/vista-lista";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";
import type { RangoPeriodo } from "@/lib/periodo-dashboard";

export type FiltrosCorrespondencia = {
  q?: string;
  tipo?: string;
  estado?: string;
  dependencia?: string;
  serieId?: string;
  vencimiento?: string;
  despacho?: string;
  pqrsd?: string;
  tipoPqrsd?: string;
  medio?: string;
  asignadas?: string;
  pendiente?: string;
  usuarioId?: string;
  orden?: string;
  page?: string;
  vista?: string;
};

export const ESTADOS_ABIERTOS_TERMINO: EstadoComunicacion[] = [
  "RADICADA",
  "EN_REPARTO",
  "ASIGNADA",
  "EN_TRAMITE",
  "INFORMACION_ADICIONAL_REQUERIDA",
];

const ORDEN_VALIDO = ["fecha_desc", "fecha_asc", "asunto_asc", "tercero_asc"] as const;
export type OrdenCorrespondencia = (typeof ORDEN_VALIDO)[number];
export const ETIQUETA_ORDEN: Record<OrdenCorrespondencia, string> = {
  fecha_desc: "Más reciente primero",
  fecha_asc: "Más antiguo primero",
  asunto_asc: "Asunto (A-Z)",
  tercero_asc: "Remitente/destinatario (A-Z)",
};
function esOrdenValido(v: string | undefined): v is OrdenCorrespondencia {
  return !!v && (ORDEN_VALIDO as readonly string[]).includes(v);
}
const ORDER_BY: Record<OrdenCorrespondencia, Prisma.ComunicacionOrderByWithRelationInput[]> = {
  fecha_desc: [{ fechaPresentacion: "desc" }, { radicado: "desc" }],
  fecha_asc: [{ fechaPresentacion: "asc" }, { radicado: "asc" }],
  asunto_asc: [{ asunto: "asc" }],
  tercero_asc: [{ terceroNombre: { sort: "asc", nulls: "last" } }],
};

const ESTADOS_VALIDOS: EstadoComunicacion[] = [
  "RADICADA",
  "EN_REPARTO",
  "ASIGNADA",
  "EN_TRAMITE",
  "INFORMACION_ADICIONAL_REQUERIDA",
  "RESPONDIDA",
  "ARCHIVADA",
  "ANULADA",
  "TRASLADADA_TRAMITE",
];

/**
 * Valores especiales del filtro de estado (además de los estados de la base):
 * - «abiertas»: radicados en gestión (sin respuesta ni cierre), los mismos que cuentan para el término de ley.
 * - «todas»: sin restricción de estado, anuladas incluidas.
 * Sin filtro de estado las anuladas NO se cuentan ni se listan: es el mismo criterio de todos los indicadores.
 */
export const TIPOS_PQRSD = ["PETICION_GENERAL", "PETICION_DOCUMENTOS", "CONSULTA", "QUEJA", "RECLAMO", "SUGERENCIA", "DENUNCIA"] as const satisfies readonly TipoPQRSD[];
export const MEDIOS = ["FISICO", "CORREO_ELECTRONICO", "WEB", "FAX", "PRESENCIAL", "TELEFONICO", "OTRO"] as const satisfies readonly MedioComunicacion[];

export const ESTADO_ABIERTAS = "abiertas";
export const ESTADO_TODAS = "todas";

const TIPOS_VALIDOS: TipoComunicacion[] = ["RECIBIDA", "ENVIADA"];

export function esEstadoValido(v: string | undefined): v is EstadoComunicacion {
  return !!v && (ESTADOS_VALIDOS as string[]).includes(v);
}

export function esTipoValido(v: string | undefined): v is TipoComunicacion {
  return !!v && (TIPOS_VALIDOS as string[]).includes(v);
}

/** Radicados cuyos adjuntos (nombre o texto extraído) o datos sin índice de texto (correo, teléfono, dirección…) contienen cada término, resueltos antes de armar el filtro. */
export type RadicadosPorAdjunto = Map<string, string[]>;

// Tope de radicados por término. Un término tan común que lo supere sigue encontrándose por asunto, radicado, tercero y contenido.
const TOPE_RADICADOS_POR_ADJUNTO = 20000;

/**
 * Busca de antemano, con los índices de los adjuntos, qué radicados tienen el término en un archivo. Así el filtro final
 * queda como una unión de condiciones indexadas y la búsqueda no recorre la tabla completa aunque haya millones de radicados.
 */
export async function resolverBusquedaAdjuntos(q: string | undefined): Promise<RadicadosPorAdjunto> {
  const mapa: RadicadosPorAdjunto = new Map();
  if (!q?.trim()) return mapa;
  for (const { texto, excluir } of parseConsultaBusqueda(q)) {
    if (excluir || mapa.has(texto)) continue;
    const [filas, porDatosTercero] = await Promise.all([
      db.comunicacionDocumento.findMany({
        where: { OR: [{ nombre: { contains: texto, mode: "insensitive" } }, { contenidoTexto: { contains: texto, mode: "insensitive" } }] },
        select: { comunicacionId: true },
        distinct: ["comunicacionId"],
        take: TOPE_RADICADOS_POR_ADJUNTO,
      }),
      // Correo, teléfono y dirección del peticionario, descripción de anexos y destino del envío: campos sin índice de
      // texto, resueltos aparte en una sola consulta para que el filtro final siga siendo una unión de condiciones indexadas.
      db.comunicacion.findMany({
        where: { OR: camposSinIndice(texto) },
        select: { id: true },
        take: TOPE_RADICADOS_POR_ADJUNTO,
      }),
    ]);
    mapa.set(texto, [...new Set([...filas.map((f) => f.comunicacionId), ...porDatosTercero.map((c) => c.id)])]);
  }
  return mapa;
}

/** «1.098.765.432» o «900.123.456-7» → «1098765432» / «9001234567»: el documento se encuentra con o sin puntos. */
export function soloDigitosDocumento(texto: string): string | null {
  if (!/^[\d.\-\s]+$/.test(texto)) return null;
  const digitos = texto.replace(/\D/g, "");
  return digitos.length >= 4 && digitos !== texto ? digitos : null;
}

/** Datos del peticionario y del radicado que no tienen índice de texto (se resuelven aparte; ver resolverBusquedaAdjuntos). */
function camposSinIndice(texto: string): Prisma.ComunicacionWhereInput[] {
  return [
    { terceroEmail: { contains: texto, mode: "insensitive" } },
    { terceroTelefono: { contains: texto } },
    { terceroDireccion: { contains: texto, mode: "insensitive" } },
    { anexosDescripcion: { contains: texto, mode: "insensitive" } },
    { despachoDestino: { contains: texto, mode: "insensitive" } },
  ];
}

function camposBusqueda(texto: string, porAdjunto?: RadicadosPorAdjunto): Prisma.ComunicacionWhereInput[] {
  const ids = porAdjunto?.get(texto);
  const digitos = soloDigitosDocumento(texto);
  return [
    { radicado: { contains: texto, mode: "insensitive" } },
    { asunto: { contains: texto, mode: "insensitive" } },
    { terceroNombre: { contains: texto, mode: "insensitive" } },
    { terceroIdentificacion: { contains: texto } },
    ...(digitos ? [{ terceroIdentificacion: { contains: digitos } }] : []),
    ...(ids
      ? [{ id: { in: ids } }]
      : [
          { documentos: { some: { nombre: { contains: texto, mode: "insensitive" as const } } } },
          { documentos: { some: { contenidoTexto: { contains: texto, mode: "insensitive" as const } } } },
          ...camposSinIndice(texto),
        ]),
    { contenido: { contains: texto, mode: "insensitive" } },
    { respuestaTexto: { contains: texto, mode: "insensitive" } },
    { palabrasClave: { has: texto } },
  ];
}

function clausulaExcluirBusqueda(texto: string): Prisma.ComunicacionWhereInput {
  const noContiene = (contains: Prisma.ComunicacionWhereInput): Prisma.ComunicacionWhereInput => ({ NOT: contains });
  const noContieneOpcional = (
    campo:
      | "terceroNombre"
      | "terceroIdentificacion"
      | "contenido"
      | "respuestaTexto"
      | "terceroEmail"
      | "terceroTelefono"
      | "terceroDireccion"
      | "anexosDescripcion"
      | "despachoDestino",
    modo?: "insensitive"
  ): Prisma.ComunicacionWhereInput => ({
    OR: [{ [campo]: null }, { NOT: { [campo]: { contains: texto, ...(modo ? { mode: modo } : {}) } } }],
  });
  return {
    AND: [
      noContiene({ radicado: { contains: texto, mode: "insensitive" } }),
      noContiene({ asunto: { contains: texto, mode: "insensitive" } }),
      noContieneOpcional("terceroNombre", "insensitive"),
      noContieneOpcional("terceroIdentificacion"),
      noContieneOpcional("contenido", "insensitive"),
      noContieneOpcional("respuestaTexto", "insensitive"),
      noContieneOpcional("terceroEmail", "insensitive"),
      noContieneOpcional("terceroTelefono"),
      noContieneOpcional("terceroDireccion", "insensitive"),
      noContieneOpcional("anexosDescripcion", "insensitive"),
      noContieneOpcional("despachoDestino", "insensitive"),
      { documentos: { none: { nombre: { contains: texto, mode: "insensitive" } } } },
      { documentos: { none: { contenidoTexto: { contains: texto, mode: "insensitive" } } } },
      { NOT: { palabrasClave: { has: texto } } },
    ],
  };
}

export function parseConsultaBusqueda(q: string): { texto: string; excluir: boolean }[] {
  const terminos: { texto: string; excluir: boolean }[] = [];
  const re = /(-?)"([^"]+)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(q)) !== null) {
    if (m[2] !== undefined) {
      const texto = m[2].trim();
      if (texto) terminos.push({ texto, excluir: m[1] === "-" });
    } else {
      let token = m[3]!;
      const excluir = token.startsWith("-");
      if (excluir) token = token.slice(1);
      for (const parte of token.split("*")) {
        const texto = parte.trim();
        if (texto) terminos.push({ texto, excluir });
      }
    }
  }
  return terminos;
}

/** Igual que construirWhereCorrespondencia, resolviendo antes la búsqueda en adjuntos (la forma rápida con grandes volúmenes). */
export async function construirWhereCorrespondenciaRapido(
  f: FiltrosCorrespondencia,
  rango: RangoPeriodo = null,
  acceso: Prisma.ComunicacionWhereInput | null = null
): Promise<Prisma.ComunicacionWhereInput> {
  const [adjuntos] = await Promise.all([resolverBusquedaAdjuntos(f.q), asegurarFechaPresentacion()]);
  return construirWhereCorrespondencia(f, rango, acceso, adjuntos);
}

/** Las anuladas no cuentan como radicados vigentes en ninguna cifra ni lista por defecto. */
export const SIN_ANULADAS = { estado: { not: "ANULADA" } } satisfies Prisma.ComunicacionWhereInput;

export function construirWhereCorrespondencia(
  f: FiltrosCorrespondencia,
  rango: RangoPeriodo = null,
  acceso: Prisma.ComunicacionWhereInput | null = null,
  porAdjunto?: RadicadosPorAdjunto
): Prisma.ComunicacionWhereInput {
  // Los memorandos van en su propio módulo: el SGDEA nunca los muestra.
  const and: Prisma.ComunicacionWhereInput[] = [SIN_MEMORANDOS];
  if (acceso) and.push(acceso);
  if (esTipoValido(f.tipo)) and.push({ tipo: f.tipo });
  if (f.tipo === "EXTERNA") and.push({ tipo: { in: ["RECIBIDA", "ENVIADA"] } });
  if (f.asignadas === "mi" && f.usuarioId) {
    and.push({ estado: { in: ESTADOS_ABIERTOS_TERMINO }, distribuciones: { some: { usuarioId: f.usuarioId, activa: true } } });
  }
  if (f.pendiente === "responder") {
    and.push({ OR: [{ tipo: "INTERNA", fechaVencimiento: { not: null } }, { tipo: { not: "INTERNA" }, respuestaTexto: null }] });
  }
  if (f.q?.trim()) {
    for (const { texto, excluir } of parseConsultaBusqueda(f.q)) {
      and.push(excluir ? clausulaExcluirBusqueda(texto) : { OR: camposBusqueda(texto, porAdjunto) });
    }
  }
  if (esEstadoValido(f.estado)) and.push({ estado: f.estado });
  else if (f.estado === ESTADO_ABIERTAS) and.push({ estado: { in: ESTADOS_ABIERTOS_TERMINO } });
  else if (f.estado !== ESTADO_TODAS) and.push(SIN_ANULADAS);
  if (f.dependencia) and.push({ OR: [{ dependenciaDestinoId: f.dependencia }, { dependenciaOrigenId: f.dependencia }] });
  if (f.serieId) and.push({ serieId: f.serieId });
  if (f.vencimiento === "vencidas" || f.vencimiento === "por_vencer") {
    const ahora = new Date();
    const limite =
      f.vencimiento === "vencidas"
        ? { lt: ahora }
        : { gte: ahora, lt: new Date(ahora.getTime() + 3 * 24 * 60 * 60 * 1000) };
    and.push({ estado: { in: ESTADOS_ABIERTOS_TERMINO }, fechaVencimiento: limite });
  }
  if (f.vencimiento === "a_tiempo") {
    const en3Dias = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
    and.push({ estado: { in: ESTADOS_ABIERTOS_TERMINO }, fechaVencimiento: { gte: en3Dias } });
  }
  if (f.vencimiento === "sin_termino") and.push({ estado: { in: ESTADOS_ABIERTOS_TERMINO }, fechaVencimiento: null });
  if (f.despacho === "sin_despachar") and.push({ tipo: "ENVIADA", estado: { not: "ANULADA" }, despachadaEn: null, firmas: { some: {} } });
  if (f.despacho === "despachadas") and.push({ despachadaEn: { not: null } });
  // PQRSD: comunicaciones recibidas clasificadas con un tipo de petición, queja, reclamo, sugerencia o denuncia.
  if (f.pqrsd === "si") and.push({ tipo: "RECIBIDA", tipoPqrsd: { not: null } });
  if (f.pqrsd === "no") and.push({ tipoPqrsd: null });
  if (f.tipoPqrsd && (TIPOS_PQRSD as readonly string[]).includes(f.tipoPqrsd)) and.push({ tipoPqrsd: f.tipoPqrsd as TipoPQRSD });
  if (f.medio === "sin_medio") and.push({ medio: null });
  else if (f.medio && (MEDIOS as readonly string[]).includes(f.medio)) and.push({ medio: f.medio as MedioComunicacion });
  // El período cuenta por la fecha de presentación (la del portal web en las PQRSD traídas de allí).
  if (rango) and.push({ fechaPresentacion: { gte: rango.desde, lt: rango.hasta } });
  return { AND: and };
}

export async function contarComunicacionesVencidas(): Promise<number> {
  return db.comunicacion.count({
    where: { ...SIN_MEMORANDOS, estado: { in: ESTADOS_ABIERTOS_TERMINO }, fechaVencimiento: { lt: new Date() } },
  });
}

export async function contarOficiosSinDespachar(): Promise<number> {
  return db.comunicacion.count({
    where: { tipo: "ENVIADA", estado: { not: "ANULADA" }, despachadaEn: null, firmas: { some: {} } },
  });
}

export async function getComunicacionesSinClasificar(limite = 100) {
  const where = { ...SIN_MEMORANDOS, estado: { not: "ANULADA" as EstadoComunicacion }, OR: [{ serieId: null }, { subserieId: null }] };
  const [total, filas] = await Promise.all([
    db.comunicacion.count({ where }),
    db.comunicacion.findMany({
      where,
      orderBy: { fechaRadicacion: "desc" },
      take: limite,
      select: { id: true, radicado: true, asunto: true, fechaRadicacion: true },
    }),
  ]);
  return { total, filas };
}

// Con pocas coincidencias, ordenar por fecha recorriendo el índice de fechas puede leer toda la tabla antes de encontrarlas.
// Si el total es pequeño se fijan primero los identificadores (consulta por los índices de texto) y se ordena solo ese grupo.
const MAX_COINCIDENCIAS_ACOTADAS = 2000;

export async function acotarSiHayPocas(where: Prisma.ComunicacionWhereInput): Promise<Prisma.ComunicacionWhereInput> {
  const ids = await db.comunicacion.findMany({ where, select: { id: true }, take: MAX_COINCIDENCIAS_ACOTADAS + 1 });
  return ids.length > MAX_COINCIDENCIAS_ACOTADAS ? where : { id: { in: ids.map((i) => i.id) } };
}

export async function getCorrespondenciaListado(filtros: FiltrosCorrespondencia, rango: RangoPeriodo = null, acceso: Prisma.ComunicacionWhereInput | null = null) {
  const page = Math.max(1, parseInt(filtros.page ?? "1", 10) || 1);
  const { porPagina, vista } = parsePorPagina(filtros.vista);
  const where = await construirWhereCorrespondenciaRapido(filtros, rango, acceso);
  const q = filtros.q?.trim();

  const orden = esOrdenValido(filtros.orden) ? filtros.orden : "fecha_desc";

  const total = await db.comunicacion.count({ where });
  const dondeListado = q ? await acotarSiHayPocas(where) : where;
  const [filas] = await Promise.all([
    db.comunicacion.findMany({
      where: dondeListado,
      orderBy: ORDER_BY[orden],
      skip: (page - 1) * porPagina,
      take: porPagina,
      include: {
        dependenciaDestino: { select: { nombre: true } },
        dependenciaOrigen: { select: { nombre: true } },
        _count: { select: { documentos: true } },
        respondeA: { select: { id: true, radicado: true } },
        respuestas: { select: { id: true, radicado: true, despachadaEn: true }, orderBy: { fechaRadicacion: "desc" }, take: 1 },
        documentos: { where: q ? { nombre: { contains: q, mode: "insensitive" } } : { id: "" }, select: { nombre: true }, take: 3 },
      },
    }),
  ]);

  return { filas, total, page, totalPaginas: Math.max(1, Math.ceil(total / porPagina)), porPagina, vista, orden };
}

export async function getCorrespondenciaOpcionesFiltro(serieId?: string) {
  const [dependencias, serieSeleccionada] = await Promise.all([
    db.dependencia.findMany({
      where: { activo: true },
      orderBy: [{ nivel: "asc" }, { orden: "asc" }, { nombre: "asc" }],
      select: { id: true, nombre: true },
    }),
    serieId
      ? db.serieDocumental.findUnique({
          where: { id: serieId },
          select: { id: true, codigo: true, nombre: true, dependencia: { select: { nombre: true } } },
        })
      : null,
  ]);
  return { dependencias, serieSeleccionada, estados: ESTADOS_VALIDOS, tipos: TIPOS_VALIDOS };
}
