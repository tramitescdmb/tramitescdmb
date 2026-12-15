import { db } from "@/lib/db";

/**
 * Cosecha de metadatos con OAI-PMH 2.0 (Open Archives Initiative). El SGDEA publica los metadatos de los expedientes de
 * acceso público en Dublin Core sin calificar (oai_dc), agrupados por dependencia (conjuntos). No publica el
 * contenido de los documentos ni expedientes clasificados o reservados.
 */

export const TAMANO_PAGINA_OAI = 50;
export const FORMATO_OAI = { prefijo: "oai_dc", esquema: "http://www.openarchives.org/OAI/2.0/oai_dc.xsd", espacio: "http://www.openarchives.org/OAI/2.0/oai_dc/" };
const VERBOS = ["Identify", "ListMetadataFormats", "ListSets", "ListIdentifiers", "ListRecords", "GetRecord"] as const;
type Verbo = (typeof VERBOS)[number];

export function escaparXml(texto: string): string {
  // Quita los caracteres de control que XML 1.0 no admite y escapa los reservados.
  return texto
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function fechaOai(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, "Z");
}

/** setSpec solo admite letras, números y -_.!~*'() */
export function setSpecDe(codigo: string): string {
  return codigo.trim().replace(/[^A-Za-z0-9\-_.!~*'()]/g, "_") || "sin-codigo";
}

export function identificadorOai(repositorio: string, numero: string): string {
  return `oai:${repositorio}:${numero}`;
}

export function numeroDeIdentificador(identificador: string, repositorio: string): string | null {
  const prefijo = `oai:${repositorio}:`;
  return identificador.startsWith(prefijo) && identificador.length > prefijo.length ? identificador.slice(prefijo.length) : null;
}

export type ErrorOai = { codigo: string; mensaje: string };

/** Fecha o instante en la granularidad del repositorio (segundos) o solo día; null si no es válida. */
export function leerFechaOai(texto: string, finDeDia: boolean): Date | null {
  const dia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
  const instante = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(texto);
  let d: Date;
  if (dia) d = new Date(`${texto}T${finDeDia ? "23:59:59" : "00:00:00"}Z`);
  else if (instante) d = new Date(texto);
  else return null;
  return Number.isNaN(d.getTime()) ? null : d;
}

export type FiltrosOai = { desde: Date | null; hasta: Date | null; conjunto: string | null };
type TokenOai = { o: number; d: string | null; h: string | null; s: string | null };

export function crearToken(offset: number, f: { desde: string | null; hasta: string | null; conjunto: string | null }): string {
  return Buffer.from(JSON.stringify({ o: offset, d: f.desde, h: f.hasta, s: f.conjunto } satisfies TokenOai)).toString("base64url");
}

export function leerToken(token: string): TokenOai | null {
  try {
    const t = JSON.parse(Buffer.from(token, "base64url").toString("utf8")) as TokenOai;
    return Number.isInteger(t.o) && t.o >= 0 ? t : null;
  } catch {
    return null;
  }
}

export type RegistroOai = {
  numero: string;
  asunto: string;
  descripcion: string | null;
  fechaApertura: Date;
  fechaCierre: Date | null;
  actualizadoEn: Date;
  dependenciaCodigo: string;
  dependenciaNombre: string;
  serie: string | null;
  palabrasClave: string[];
  estado: string;
};

function elemento(nombre: string, valor: string | null | undefined): string {
  return valor ? `<dc:${nombre}>${escaparXml(valor)}</dc:${nombre}>` : "";
}

export function metadatosDublinCore(r: RegistroOai, repositorio: string): string {
  const fecha = (d: Date) => d.toISOString().slice(0, 10);
  return (
    `<oai_dc:dc xmlns:oai_dc="${FORMATO_OAI.espacio}" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="${FORMATO_OAI.espacio} ${FORMATO_OAI.esquema}">` +
    elemento("title", r.asunto) +
    elemento("creator", r.dependenciaNombre) +
    [...(r.serie ? [r.serie] : []), ...r.palabrasClave].map((s) => elemento("subject", s)).join("") +
    elemento("description", r.descripcion) +
    elemento("publisher", repositorio) +
    elemento("date", fecha(r.fechaApertura)) +
    (r.fechaCierre ? elemento("date", fecha(r.fechaCierre)) : "") +
    elemento("type", "Expediente documental") +
    elemento("identifier", r.numero) +
    elemento("coverage", null) +
    elemento("rights", "Información pública") +
    `</oai_dc:dc>`
  );
}

function cabecera(r: RegistroOai, repositorio: string): string {
  return `<header><identifier>${escaparXml(identificadorOai(repositorio, r.numero))}</identifier><datestamp>${fechaOai(r.actualizadoEn)}</datestamp><setSpec>${escaparXml(setSpecDe(r.dependenciaCodigo))}</setSpec></header>`;
}

export function registroXml(r: RegistroOai, repositorio: string): string {
  return `<record>${cabecera(r, repositorio)}<metadata>${metadatosDublinCore(r, repositorio)}</metadata></record>`;
}

export function sobreOai(urlBase: string, verbo: string | null, atributos: Record<string, string>, cuerpo: string, ahora = new Date()): string {
  const attrs = Object.entries(atributos).map(([k, v]) => ` ${k}="${escaparXml(v)}"`).join("");
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<OAI-PMH xmlns="http://www.openarchives.org/OAI/2.0/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.openarchives.org/OAI/2.0/ http://www.openarchives.org/OAI/2.0/OAI-PMH.xsd">` +
    `<responseDate>${fechaOai(ahora)}</responseDate>` +
    `<request${verbo ? ` verb="${escaparXml(verbo)}"` : ""}${attrs}>${escaparXml(urlBase)}</request>` +
    cuerpo +
    `</OAI-PMH>`
  );
}

export function erroresXml(errores: ErrorOai[]): string {
  return errores.map((e) => `<error code="${e.codigo}">${escaparXml(e.mensaje)}</error>`).join("");
}

const ARGUMENTOS: Record<Verbo, { obligatorios: string[]; opcionales: string[]; exclusivo?: string }> = {
  Identify: { obligatorios: [], opcionales: [] },
  ListMetadataFormats: { obligatorios: [], opcionales: ["identifier"] },
  ListSets: { obligatorios: [], opcionales: ["resumptionToken"], exclusivo: "resumptionToken" },
  ListIdentifiers: { obligatorios: ["metadataPrefix"], opcionales: ["from", "until", "set", "resumptionToken"], exclusivo: "resumptionToken" },
  ListRecords: { obligatorios: ["metadataPrefix"], opcionales: ["from", "until", "set", "resumptionToken"], exclusivo: "resumptionToken" },
  GetRecord: { obligatorios: ["identifier", "metadataPrefix"], opcionales: [] },
};

/** Valida el verbo y los argumentos como lo exige el protocolo; devuelve los errores (vacío si es correcta). */
export function validarSolicitudOai(args: Record<string, string>, repetidos: string[]): ErrorOai[] {
  const verbo = args.verb as Verbo | undefined;
  if (!verbo || !VERBOS.includes(verbo)) return [{ codigo: "badVerb", mensaje: "El verbo no existe o falta." }];
  if (repetidos.length) return [{ codigo: "badArgument", mensaje: `Argumento repetido: ${repetidos.join(", ")}.` }];
  const regla = ARGUMENTOS[verbo];
  const dados = Object.keys(args).filter((k) => k !== "verb");
  const errores: ErrorOai[] = [];
  const ilegales = dados.filter((k) => ![...regla.obligatorios, ...regla.opcionales].includes(k));
  for (const k of ilegales) errores.push({ codigo: "badArgument", mensaje: `Argumento no admitido para ${verbo}: ${k}.` });
  if (regla.exclusivo && args[regla.exclusivo] !== undefined) {
    if (dados.length > 1) errores.push({ codigo: "badArgument", mensaje: "resumptionToken es un argumento exclusivo." });
    return errores;
  }
  for (const k of regla.obligatorios) if (args[k] === undefined) errores.push({ codigo: "badArgument", mensaje: `Falta el argumento ${k}.` });
  return errores;
}

type ResultadoPagina = { registros: RegistroOai[]; total: number };

const SELECCION = {
  numero: true,
  asunto: true,
  descripcion: true,
  fechaApertura: true,
  fechaCierre: true,
  updatedAt: true,
  estado: true,
  palabrasClave: true,
  dependencia: { select: { codigo: true, nombre: true } },
  serie: { select: { nombre: true } },
} as const;

function aRegistro(e: {
  numero: string; asunto: string; descripcion: string | null; fechaApertura: Date; fechaCierre: Date | null; updatedAt: Date; estado: string; palabrasClave: string[];
  dependencia: { codigo: string; nombre: string }; serie: { nombre: string } | null;
}): RegistroOai {
  return {
    numero: e.numero,
    asunto: e.asunto,
    descripcion: e.descripcion,
    fechaApertura: e.fechaApertura,
    fechaCierre: e.fechaCierre,
    actualizadoEn: e.updatedAt,
    dependenciaCodigo: e.dependencia.codigo,
    dependenciaNombre: e.dependencia.nombre,
    serie: e.serie?.nombre ?? null,
    palabrasClave: e.palabrasClave,
    estado: e.estado,
  };
}

/** Conjuntos (dependencias) que tienen expedientes públicos. */
export async function conjuntosOai(): Promise<{ spec: string; nombre: string; codigo: string }[]> {
  const grupos = await db.expedienteDocumental.groupBy({ by: ["dependenciaId"], where: { nivelAcceso: "PUBLICA" } });
  const deps = await db.dependencia.findMany({ where: { id: { in: grupos.map((g) => g.dependenciaId) } }, orderBy: { codigo: "asc" }, select: { codigo: true, nombre: true } });
  return deps.map((d) => ({ spec: setSpecDe(d.codigo), nombre: d.nombre, codigo: d.codigo }));
}

async function dependenciaDeConjunto(spec: string): Promise<string[]> {
  const todas = await conjuntosOai();
  return todas.filter((c) => c.spec === spec).map((c) => c.codigo);
}

export async function paginaRegistrosOai(f: FiltrosOai, offset: number): Promise<ResultadoPagina | "sin-conjunto"> {
  let codigos: string[] | null = null;
  if (f.conjunto) {
    codigos = await dependenciaDeConjunto(f.conjunto);
    if (codigos.length === 0) return "sin-conjunto";
  }
  const where = {
    nivelAcceso: "PUBLICA" as const,
    ...(codigos ? { dependencia: { codigo: { in: codigos } } } : {}),
    ...(f.desde || f.hasta ? { updatedAt: { ...(f.desde ? { gte: f.desde } : {}), ...(f.hasta ? { lte: f.hasta } : {}) } } : {}),
  };
  const [total, filas] = await Promise.all([
    db.expedienteDocumental.count({ where }),
    db.expedienteDocumental.findMany({ where, orderBy: [{ updatedAt: "asc" }, { id: "asc" }], skip: offset, take: TAMANO_PAGINA_OAI, select: SELECCION }),
  ]);
  return { total, registros: filas.map(aRegistro) };
}

export async function registroPorNumero(numero: string): Promise<RegistroOai | null> {
  const e = await db.expedienteDocumental.findFirst({ where: { numero, nivelAcceso: "PUBLICA" }, select: SELECCION });
  return e ? aRegistro(e) : null;
}

export async function resumenOai() {
  const [expedientes, primero, conjuntos] = await Promise.all([
    db.expedienteDocumental.count({ where: { nivelAcceso: "PUBLICA" } }),
    db.expedienteDocumental.findFirst({ where: { nivelAcceso: "PUBLICA" }, orderBy: { updatedAt: "asc" }, select: { updatedAt: true } }),
    conjuntosOai(),
  ]);
  return { expedientes, desde: primero?.updatedAt ?? null, conjuntos };
}

/** Atiende una solicitud OAI-PMH y devuelve el XML de respuesta. */
export async function responderOai(args: Record<string, string>, repetidos: string[], urlBase: string, repositorio: string, nombreRepositorio: string): Promise<string> {
  const errores = validarSolicitudOai(args, repetidos);
  const verbo = args.verb as Verbo | undefined;
  if (errores.length) {
    // Con verbo inválido el protocolo no repite los argumentos en la solicitud.
    const sinAtributos = errores.some((e) => e.codigo === "badVerb");
    const { verb: _v, ...resto } = args;
    void _v;
    return sobreOai(urlBase, sinAtributos ? null : (verbo ?? null), sinAtributos ? {} : resto, erroresXml(errores));
  }
  const { verb: _v, ...atributos } = args;
  void _v;
  const responder = (cuerpo: string, attrs: Record<string, string> = atributos) => sobreOai(urlBase, verbo ?? null, attrs, cuerpo);
  const fallo = (codigo: string, mensaje: string, attrs: Record<string, string> = atributos) => sobreOai(urlBase, verbo ?? null, attrs, erroresXml([{ codigo, mensaje }]));

  switch (verbo) {
    case "Identify": {
      const r = await resumenOai();
      return responder(
        `<Identify><repositoryName>${escaparXml(nombreRepositorio)}</repositoryName><baseURL>${escaparXml(urlBase)}</baseURL><protocolVersion>2.0</protocolVersion>` +
          `<adminEmail>${escaparXml(process.env.OAI_CORREO_ADMIN?.trim() || "soporte@localhost")}</adminEmail>` +
          `<earliestDatestamp>${fechaOai(r.desde ?? new Date(0))}</earliestDatestamp><deletedRecord>no</deletedRecord><granularity>YYYY-MM-DDThh:mm:ssZ</granularity>` +
          `<description><oai-identifier xmlns="http://www.openarchives.org/OAI/2.0/oai-identifier" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.openarchives.org/OAI/2.0/oai-identifier http://www.openarchives.org/OAI/2.0/oai-identifier.xsd"><scheme>oai</scheme><repositoryIdentifier>${escaparXml(repositorio)}</repositoryIdentifier><delimiter>:</delimiter><sampleIdentifier>${escaparXml(identificadorOai(repositorio, "EXP-0001"))}</sampleIdentifier></oai-identifier></description></Identify>`
      );
    }
    case "ListMetadataFormats": {
      if (args.identifier) {
        const n = numeroDeIdentificador(args.identifier, repositorio);
        if (!n || !(await registroPorNumero(n))) return fallo("idDoesNotExist", "El identificador no existe en este repositorio.");
      }
      return responder(`<ListMetadataFormats><metadataFormat><metadataPrefix>${FORMATO_OAI.prefijo}</metadataPrefix><schema>${FORMATO_OAI.esquema}</schema><metadataNamespace>${FORMATO_OAI.espacio}</metadataNamespace></metadataFormat></ListMetadataFormats>`);
    }
    case "ListSets": {
      if (args.resumptionToken !== undefined) return fallo("badResumptionToken", "El token no es válido o expiró.");
      const c = await conjuntosOai();
      if (c.length === 0) return fallo("noSetHierarchy", "Este repositorio no tiene conjuntos.");
      return responder(`<ListSets>${c.map((s) => `<set><setSpec>${escaparXml(s.spec)}</setSpec><setName>${escaparXml(s.nombre)}</setName></set>`).join("")}</ListSets>`);
    }
    case "GetRecord": {
      if (args.metadataPrefix !== FORMATO_OAI.prefijo) return fallo("cannotDisseminateFormat", "Solo se publica oai_dc.");
      const n = numeroDeIdentificador(args.identifier, repositorio);
      const r = n ? await registroPorNumero(n) : null;
      if (!r) return fallo("idDoesNotExist", "El identificador no existe en este repositorio.");
      return responder(`<GetRecord>${registroXml(r, repositorio)}</GetRecord>`);
    }
    default: {
      // ListIdentifiers y ListRecords
      let offset = 0;
      let filtros: FiltrosOai;
      let crudos: { desde: string | null; hasta: string | null; conjunto: string | null };
      if (args.resumptionToken !== undefined) {
        const t = leerToken(args.resumptionToken);
        if (!t) return fallo("badResumptionToken", "El token no es válido o expiró.");
        offset = t.o;
        crudos = { desde: t.d, hasta: t.h, conjunto: t.s };
        filtros = { desde: t.d ? new Date(t.d) : null, hasta: t.h ? new Date(t.h) : null, conjunto: t.s };
      } else {
        if (args.metadataPrefix !== FORMATO_OAI.prefijo) return fallo("cannotDisseminateFormat", "Solo se publica oai_dc.");
        const desde = args.from ? leerFechaOai(args.from, false) : null;
        const hasta = args.until ? leerFechaOai(args.until, true) : null;
        if ((args.from && !desde) || (args.until && !hasta)) return fallo("badArgument", "La fecha no tiene el formato YYYY-MM-DD o YYYY-MM-DDThh:mm:ssZ.");
        if (args.from && args.until && args.from.length !== args.until.length) return fallo("badArgument", "Las fechas from y until deben tener la misma granularidad.");
        if (desde && hasta && desde > hasta) return fallo("badArgument", "from es posterior a until.");
        filtros = { desde, hasta, conjunto: args.set ?? null };
        crudos = { desde: desde ? desde.toISOString() : null, hasta: hasta ? hasta.toISOString() : null, conjunto: args.set ?? null };
      }
      const pagina = await paginaRegistrosOai(filtros, offset);
      if (pagina === "sin-conjunto") return fallo("noRecordsMatch", "El conjunto no existe o no tiene registros.");
      if (pagina.registros.length === 0) return fallo("noRecordsMatch", "Ningún registro coincide con los criterios.");
      const lista = verbo === "ListRecords" ? pagina.registros.map((r) => registroXml(r, repositorio)).join("") : pagina.registros.map((r) => cabecera(r, repositorio)).join("");
      const siguiente = offset + pagina.registros.length;
      const token = siguiente < pagina.total ? `<resumptionToken completeListSize="${pagina.total}" cursor="${offset}">${crearToken(siguiente, crudos)}</resumptionToken>` : args.resumptionToken !== undefined ? `<resumptionToken completeListSize="${pagina.total}" cursor="${offset}"/>` : "";
      return responder(`<${verbo}>${lista}${token}</${verbo}>`);
    }
  }
}
