import { anioColombia } from "@/lib/fecha";
import { db } from "@/lib/db";
import { SIN_MEMORANDOS, MENSAJE_MEMORANDO_FUERA_DEL_SGDEA } from "@/lib/correspondencia-alcance";
import type { MedioComunicacion, OrigenComunicacion, TipoPQRSD, TipoSolicitante, Prisma, NivelAccesoInformacion, EstadoComunicacion, CalidadFirma } from "@/generated/prisma/client";
import { generarConsecutivo, generarRadicado } from "@/lib/radicado";
import { formatearNumeroMemorando, serieConsecutivoMemorando, type DatosMemorando } from "@/lib/memorandos-formato";
import { hashContenidoFirma } from "@/lib/firma";
import { resolverFirma } from "@/lib/firma-proveedor";
import { bloquearFirma, completarSolicitudFirma, esFirmaDuplicada, puedeActuarSolicitud } from "@/lib/solicitudes-firma";
import { nivelFirma, puedeSerFirmantePrincipal } from "@/lib/jerarquia-firma";
import { calcularIdentidadAlFirmar, SELECT_IDENTIDAD_AL_FIRMAR, type IdentidadAlFirmar } from "@/lib/identidad-al-firmar";
import { solicitarSelloTiempo } from "@/lib/sello-tiempo";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { TERMINO_DIAS_HABILES, calcularVencimiento, calcularVencimientoTrasReactivar, devolucionDeReparoPermitida } from "@/lib/pqrsd";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { algunaRequiereActa } from "@/lib/disposicion-final";
import { validarPalabrasClave } from "@/lib/vocabulario";
import { generarNumeroExpediente } from "@/lib/expedientes-documentales";
import { descargarDocumento } from "@/lib/storage";
import { extraerTextoPdf } from "@/lib/texto-pdf";
import { programarOcr } from "@/lib/ocr-documentos";
import { programarPreservacion } from "@/lib/preservacion-pdfa";
import { hashFirmaComunicacion, validarComunicacionFirmable, verificarHuellasAdjuntos, SELECT_COMUNICACION_FIRMABLE } from "@/lib/firma-comunicacion";
import { nombreCompletoPersona, nulo, separarNombreCompleto, type DatosPersona } from "@/lib/datos-persona";
import { cancelarFlujosDeObjeto, iniciarFlujoAutomatico, iniciarFlujoAutomaticoEnObjeto } from "@/lib/flujos";
import { avisarRadicadoPqrsd, avisarRespuestaPqrsd } from "@/lib/avisos-externos";
import { organizarTrasRegistro } from "@/lib/organizar-archivos";

export type EntradaTercero = {
  tipo: TipoSolicitante;
  tipoIdentificacion?: string | null;
  identificacion?: string | null;
  nombre: string;
  nombres?: string | null;
  apellidos?: string | null;
  razonSocial?: string | null;
  email?: string | null;
  celular?: string | null;
  telefono?: string | null;
  direccion?: string | null;
  municipio?: string | null;
  departamento?: string | null;
};

export function entradaTerceroDesdePersona(p: DatosPersona): EntradaTercero {
  return {
    tipo: p.tipoPersona,
    tipoIdentificacion: p.tipoIdentificacion || null,
    identificacion: nulo(p.identificacion),
    nombre: nombreCompletoPersona(p),
    nombres: nulo(p.nombres),
    apellidos: nulo(p.apellidos),
    razonSocial: nulo(p.razonSocial),
    email: nulo(p.email),
    celular: nulo(p.celular),
    telefono: nulo(p.telefono),
    direccion: nulo(p.direccion),
    municipio: nulo(p.ciudad),
    departamento: nulo(p.departamento),
  };
}

function telefonosTercero(t: EntradaTercero): string | null {
  return [t.celular, t.telefono].map((v) => v?.trim()).filter(Boolean).join(" / ") || null;
}

export type EntradaDocumento = {
  path: string;
  nombre: string;
  descripcion?: string | null;
  mimeType: string;
  tamanoBytes: number;
  hashSha256?: string | null;
};

export type EntradaRadicacionRecibida = {
  asunto: string;
  contenido?: string | null;
  folios: number;
  anexosDescripcion?: string | null;
  medio?: MedioComunicacion | null;
  origen?: OrigenComunicacion | null;
  tercero: EntradaTercero;
  dependenciaDestinoId?: string | null;
  serieId?: string | null;
  subserieId?: string | null;
  tipoPqrsd?: TipoPQRSD | null;
  documentos?: EntradaDocumento[];
  radicadoPorId: string | null;
  /** Fecha en que el peticionario presentó la solicitud por otro canal (p. ej. el portal web); el término corre desde ella. */
  inicioTermino?: Date | null;
  palabrasClave?: string[];
  metadatos?: Prisma.InputJsonValue;
  /** Falso para no enviar al peticionario el aviso del número de radicado. */
  avisarPeticionario?: boolean;
  /**
   * Palabras clave que identifican la comunicación en el sistema de origen (p. ej. etiqueta + número del portal).
   * Si ya existe una comunicación recibida no anulada con todas ellas, no se radica de nuevo (lanza RadicacionRepetidaError).
   * Se comprueba con un bloqueo en la base, así que tampoco se duplica con envíos simultáneos.
   */
  unicaPor?: string[];
  /** Conserva el tipo de PQRSD pero sin término legal ni vencimiento (p. ej. ya cerrada en el sistema de origen). */
  sinTermino?: boolean;
  /** Estado con que queda al radicar (por omisión RADICADA); RESPONDIDA si ya se respondió en el sistema de origen. */
  estadoInicial?: "RADICADA" | "RESPONDIDA";
};

export class RadicacionRepetidaError extends Error {
  constructor(public radicado: string, public comunicacionId: string) {
    super(`Ya está radicada con el número ${radicado}.`);
    this.name = "RadicacionRepetidaError";
  }
}

async function resolverOCrearTercero(tx: Prisma.TransactionClient, tercero: EntradaTercero, creadoPorId: string | null): Promise<string | null> {
  const ident = tercero.identificacion?.trim() || null;
  if (!ident || !tercero.tipoIdentificacion || tercero.tipoIdentificacion === "ANONIMO") return null;
  const esJuridica = tercero.tipo === "JURIDICA";
  const separado = esJuridica || tercero.nombres || tercero.apellidos ? null : separarNombreCompleto(tercero.nombre);
  const datos = {
    tipo: tercero.tipo,
    tipoIdentificacion: tercero.tipoIdentificacion,
    nombres: esJuridica ? null : (tercero.nombres ?? separado?.nombres ?? null),
    apellidos: esJuridica ? null : (tercero.apellidos ?? separado?.apellidos ?? null),
    razonSocial: esJuridica ? (tercero.razonSocial ?? tercero.nombre) : null,
    email: tercero.email ?? null,
    celular: tercero.celular ?? null,
    telefono: tercero.telefono ?? null,
    direccion: tercero.direccion ?? null,
    departamento: tercero.departamento?.trim() || null,
    ciudad: tercero.municipio?.trim() || null,
  };
  const actualizar = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== null && v !== ""));
  const registro = await tx.tercero.upsert({
    where: { identificacion: ident },
    create: { ...datos, identificacion: ident, creadoPorId },
    update: actualizar,
  });
  return registro.id;
}

function validarClasificacionTrd(serieId?: string | null, subserieId?: string | null) {
  if (serieId && !subserieId) {
    throw new Error("Elija también la subserie: una serie sin subserie deja la clasificación TRD incompleta.");
  }
  if (subserieId && !serieId) throw new Error("Falta la serie de la subserie elegida.");
}

export async function radicarRecibida(entrada: EntradaRadicacionRecibida) {
  validarClasificacionTrd(entrada.serieId, entrada.subserieId);
  const calendario = entrada.tipoPqrsd ? await getCalendarioLaboral() : undefined;
  return db.$transaction(async (tx) => {
    if (entrada.unicaPor?.length) {
      const claves = [...entrada.unicaPor].sort();
      // El bloqueo se libera al terminar la transacción: un segundo envío del mismo origen espera y luego ve el primero.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`radicacion-unica:${claves.join("|")}`}))::text AS ok`;
      const previa = await tx.comunicacion.findFirst({
        where: { tipo: "RECIBIDA", estado: { not: "ANULADA" }, palabrasClave: { hasEvery: claves } },
        select: { id: true, radicado: true },
      });
      if (previa) throw new RadicacionRepetidaError(previa.radicado, previa.id);
    }
    const { radicado, anio } = await generarRadicado("RECIBIDA", anioColombia(), tx);
    const ident = entrada.tercero.identificacion?.trim() || null;
    const muni = entrada.tercero.municipio?.trim() || null;
    const terceroId = await resolverOCrearTercero(tx, entrada.tercero, entrada.radicadoPorId);
    const fechaRadicacion = new Date();
    const conTermino = Boolean(entrada.tipoPqrsd) && !entrada.sinTermino;
    const terminoDiasHabiles = conTermino ? TERMINO_DIAS_HABILES[entrada.tipoPqrsd!] : null;
    const inicio = entrada.inicioTermino && entrada.inicioTermino < fechaRadicacion ? entrada.inicioTermino : fechaRadicacion;
    const fechaVencimiento = conTermino ? calcularVencimiento(inicio, entrada.tipoPqrsd!, calendario) : null;

    const comunicacion = await tx.comunicacion.create({
      data: {
        tipo: "RECIBIDA",
        radicado,
        anio,
        fechaRadicacion,
        fechaPresentacion: entrada.inicioTermino && entrada.inicioTermino < fechaRadicacion ? entrada.inicioTermino : fechaRadicacion,
        medio: entrada.medio ?? null,
        origen: entrada.origen ?? "VENTANILLA",
        estado: entrada.estadoInicial ?? "RADICADA",
        asunto: entrada.asunto,
        contenido: entrada.contenido ?? null,
        folios: entrada.folios,
        anexosDescripcion: entrada.anexosDescripcion ?? null,
        terceroId,
        terceroTipo: entrada.tercero.tipo,
        terceroTipoIdentificacion: entrada.tercero.tipoIdentificacion ?? null,
        terceroIdentificacion: ident,
        terceroNombre: entrada.tercero.nombre,
        terceroEmail: entrada.tercero.email ?? null,
        terceroTelefono: telefonosTercero(entrada.tercero),
        terceroDireccion: entrada.tercero.direccion ?? null,
        terceroMunicipio: muni,
        terceroDepartamento: entrada.tercero.departamento?.trim() || null,
        dependenciaDestinoId: entrada.dependenciaDestinoId ?? null,
        serieId: entrada.serieId ?? null,
        subserieId: entrada.subserieId ?? null,
        tipoPqrsd: entrada.tipoPqrsd ?? null,
        terminoDiasHabiles,
        fechaVencimiento,
        radicadoPorId: entrada.radicadoPorId,
        ...(entrada.palabrasClave?.length ? { palabrasClave: entrada.palabrasClave } : {}),
        ...(entrada.metadatos !== undefined ? { metadatos: entrada.metadatos } : {}),
      },
    });

    await crearDocumentos(tx, comunicacion.id, entrada.documentos, entrada.radicadoPorId);

    return comunicacion;
  }).then(async (comunicacion) => {
    await organizarTrasRegistro({ tipo: "comunicacion", id: comunicacion.id });
    await extraerTextoAdjuntosPdf(comunicacion.id).catch(() => {});
    await iniciarFlujoAutomatico(comunicacion.id, entrada.radicadoPorId).catch((e) => console.error("iniciarFlujoAutomatico falló:", e));
    if (entrada.avisarPeticionario !== false) avisarRadicadoPqrsd(comunicacion);
    return comunicacion;
  });
}

async function crearDocumentos(
  tx: Prisma.TransactionClient,
  comunicacionId: string,
  documentos: EntradaDocumento[] | undefined,
  subidoPorId: string | null,
  esRespuesta = false
) {
  if (!documentos?.length) return;
  await tx.comunicacionDocumento.createMany({
    data: documentos.map((doc) => ({
      comunicacionId,
      nombre: doc.nombre,
      descripcion: doc.descripcion ?? null,
      storagePath: doc.path,
      mimeType: doc.mimeType,
      tamanoBytes: doc.tamanoBytes,
      hashSha256: doc.hashSha256 ?? null,
      subidoPorId,
      esRespuesta,
    })),
  });
}

const SELLO_INTERNO = "Bitácora encadenada del SGDEA (SHA-256)";

async function datosFirmaPropia(
  usuarioId: string,
  cliente: Pick<Prisma.TransactionClient, "usuario"> = db
): Promise<{ calidad: CalidadFirma } & IdentidadAlFirmar> {
  const u = await cliente.usuario.findUnique({ where: { id: usuarioId }, select: SELECT_IDENTIDAD_AL_FIRMAR });
  if (!u) return { calidad: "PROYECTO", cargoAlFirmar: "Funcionario", actoAdministrativoAlFirmar: null, dependenciaAlFirmar: "" };
  return {
    calidad: puedeSerFirmantePrincipal(u, "SGDEA") ? "PRINCIPAL" : "PROYECTO",
    ...(await calcularIdentidadAlFirmar(u, "SGDEA")),
  };
}

async function firmarEnTransaccion(
  tx: Prisma.TransactionClient,
  datos: { comunicacionId: string; usuarioId: string; radicado: string; asunto: string; contenido: string | null }
) {
  const fechaHora = new Date();
  const documentos = await tx.comunicacionDocumento.findMany({ where: { comunicacionId: datos.comunicacionId }, select: { hashSha256: true }, orderBy: { createdAt: "asc" } });
  const hashContenido = hashContenidoFirma({
    radicado: datos.radicado,
    asunto: datos.asunto,
    contenido: datos.contenido,
    fechaIso: fechaHora.toISOString(),
    hashesDocumentos: documentos.map((d) => d.hashSha256),
  });
  await tx.firma.create({
    data: {
      ...(await datosFirmaPropia(datos.usuarioId, tx)),
      usuarioId: datos.usuarioId,
      comunicacionId: datos.comunicacionId,
      fechaHora,
      hashContenido,
      tipo: "ELECTRONICA_HASH",
      proveedor: "interno",
      formato: "hash-sha256",
      selloTiempoEn: fechaHora,
      selloTiempoFuente: SELLO_INTERNO,
    },
  });
}

export async function extraerTextoAdjuntosPdf(comunicacionId: string) {
  const documentos = await db.comunicacionDocumento.findMany({
    where: { comunicacionId, mimeType: "application/pdf", contenidoTexto: null },
    select: { id: true, storagePath: true },
  });
  for (const doc of documentos) {
    try {
      const bytes = await descargarDocumento(doc.storagePath);
      const texto = await extraerTextoPdf(bytes);
      if (texto) await db.comunicacionDocumento.update({ where: { id: doc.id }, data: { contenidoTexto: texto } });
    } catch (e) {
      console.error(`extraerTextoAdjuntosPdf falló para ${doc.id}:`, e);
    }
  }
  // Los PDF escaneados y las imágenes quedan sin texto: el reconocimiento óptico los procesa en segundo plano.
  programarOcr();
  programarPreservacion();
}

export async function sellarFirmasConTsa(comunicacionId: string) {
  const config = await getConfiguracionSitio();
  const tsaUrl = config.selloTiempoTsaUrl?.trim();
  if (!tsaUrl) return;
  const firmas = await db.firma.findMany({
    where: { comunicacionId, selloTiempoToken: null },
    select: { id: true, hashContenido: true },
  });
  for (const f of firmas) {
    const sello = await solicitarSelloTiempo(f.hashContenido, tsaUrl);
    if (sello) {
      await db.firma.update({
        where: { id: f.id },
        data: { selloTiempoEn: sello.tiempo, selloTiempoFuente: tsaUrl, selloTiempoToken: sello.token },
      });
    }
  }
}

export async function agregarCofirma(
  comunicacionId: string,
  usuarioId: string,
  ip: string | null,
  userAgent: string | null = null,
  calidadElegida: CalidadFirma | null = null
) {
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: { ...SELECT_COMUNICACION_FIRMABLE, firmas: { select: { usuarioId: true } } },
  });
  if (!c) throw new Error("La comunicación no existe.");
  await validarComunicacionFirmable(c);
  if (c.firmas.some((f) => f.usuarioId === usuarioId)) throw new Error("Usted ya firmó esta comunicación.");

  const solicitudes = await db.solicitudFirma.findMany({
    where: { comunicacionId, rol: { not: "LECTURA" } },
    select: { id: true, usuarioAsignadoId: true, rol: true, orden: true, estado: true },
  });
  const propia = solicitudes.find((s) => s.usuarioAsignadoId === usuarioId && s.estado === "PENDIENTE" && s.rol === "FIRMA");
  if (propia) {
    await completarSolicitudFirma(propia.id, usuarioId, ip, userAgent);
    return db.firma.findFirst({ where: { comunicacionId, usuarioId } });
  }
  const usuario = await db.usuario.findUnique({ where: { id: usuarioId }, select: SELECT_IDENTIDAD_AL_FIRMAR });
  if (!usuario) throw new Error("El usuario no existe.");
  if (!puedeActuarSolicitud(solicitudes, { rol: "FIRMA", orden: nivelFirma(usuario) })) {
    throw new Error("Hay firmas pendientes de un cargo superior: deben firmar primero.");
  }

  await verificarHuellasAdjuntos(c);
  const fechaHora = new Date();
  const hashContenido = await hashFirmaComunicacion(c, fechaHora);
  const datos = await resolverFirma(hashContenido);
  const puedePrincipal = puedeSerFirmantePrincipal(usuario, "SGDEA");
  if (calidadElegida === "PRINCIPAL" && !puedePrincipal) throw new Error("Su cargo no le permite firmar como firmante principal.");
  const calidad: CalidadFirma = calidadElegida ?? (c.tipo === "RECIBIDA" || !puedePrincipal ? "PROYECTO" : "PRINCIPAL");
  const identidad = await calcularIdentidadAlFirmar(usuario, "SGDEA");
  return db
    .$transaction(async (tx) => {
    // Bloqueo por comunicación y firmante: un doble clic no crea dos firmas.
    await bloquearFirma(tx, `comunicacion:${comunicacionId}:${usuarioId}`);
    if (await tx.firma.findFirst({ where: { comunicacionId, usuarioId }, select: { id: true } })) throw new Error("Usted ya firmó esta comunicación.");
    return tx.firma.create({
    data: {
      calidad,
      ...identidad,
      usuarioId,
      comunicacionId,
      fechaHora,
      hashContenido,
      tipo: "ELECTRONICA_HASH",
      ip,
      userAgent,
      proveedor: datos.proveedor,
      formato: datos.formato,
      selloTiempoEn: datos.selloTiempoEn,
      selloTiempoFuente: datos.selloTiempoFuente,
      selloTiempoToken: datos.selloTiempoToken,
    },
    });
    })
    .catch((e) => {
      if (esFirmaDuplicada(e)) throw new Error("Usted ya firmó esta comunicación.");
      throw e;
    });
}

export async function firmarEnLote(comunicacionIds: string[], usuarioId: string, ip: string | null) {
  const ids = [...new Set(comunicacionIds.filter(Boolean))].slice(0, 100);
  if (ids.length === 0) throw new Error("No se seleccionó ninguna comunicación.");
  const firmadas: string[] = [];
  const omitidas: { radicado: string; motivo: string }[] = [];
  const asignadas = new Set(
    (
      await db.solicitudFirma.findMany({
        where: { comunicacionId: { in: ids }, usuarioAsignadoId: usuarioId, estado: "PENDIENTE", rol: "FIRMA" },
        select: { comunicacionId: true },
      })
    ).map((s) => s.comunicacionId)
  );
  for (const id of ids) {
    if (!asignadas.has(id)) {
      const rad = await db.comunicacion.findUnique({ where: { id }, select: { radicado: true } });
      omitidas.push({ radicado: rad?.radicado ?? id, motivo: "no tiene una solicitud de firma asignada a usted" });
      continue;
    }
    try {
      const c = await agregarCofirma(id, usuarioId, ip);
      const rad = await db.comunicacion.findUnique({ where: { id }, select: { radicado: true } });
      firmadas.push(rad?.radicado ?? id);
      void c;
    } catch (err) {
      const rad = await db.comunicacion.findUnique({ where: { id }, select: { radicado: true } });
      omitidas.push({ radicado: rad?.radicado ?? id, motivo: err instanceof Error ? err.message : "error" });
    }
  }
  return { firmadas, omitidas };
}

export async function comunicacionesFirmablesPor(usuarioId: string) {
  return db.comunicacion.findMany({
    where: {
      ...SIN_MEMORANDOS,
      estado: { notIn: ["ANULADA"] },
      firmas: { none: { usuarioId } },
      solicitudesFirma: { some: { usuarioAsignadoId: usuarioId, estado: "PENDIENTE", rol: "FIRMA" } },
    },
    orderBy: { fechaRadicacion: "desc" },
    take: 50,
    select: { id: true, radicado: true, asunto: true, tipo: true, fechaRadicacion: true },
  });
}

export type EntradaRadicacionEnviada = {
  asunto: string;
  contenido: string;
  folios: number;
  anexosDescripcion?: string | null;
  medio?: MedioComunicacion | null;
  destinatario: EntradaTercero;
  dependenciaOrigenId?: string | null;
  serieId?: string | null;
  subserieId?: string | null;
  respondeAId?: string | null;
  documentos?: EntradaDocumento[];
  radicadoPorId: string;
};

export async function radicarEnviada(entrada: EntradaRadicacionEnviada) {
  validarClasificacionTrd(entrada.serieId, entrada.subserieId);
  return db.$transaction(async (tx) => {
    const { radicado, anio } = await generarRadicado("ENVIADA", anioColombia(), tx);
    const ident = entrada.destinatario.identificacion?.trim() || null;
    const muni = entrada.destinatario.municipio?.trim() || null;
    const terceroId = await resolverOCrearTercero(tx, entrada.destinatario, entrada.radicadoPorId);

    let documentosRespuestaFuncionario: EntradaDocumento[] = [];
    let contenidoFirmado: string | null = null;
    if (entrada.respondeAId) {
      const original = await tx.comunicacion.findUnique({
        where: { id: entrada.respondeAId },
        select: {
          id: true,
          tipo: true,
          respuestaTexto: true,
          firmas: { select: { calidad: true } },
          solicitudesFirma: { where: { estado: "PENDIENTE", rol: { not: "LECTURA" } }, select: { usuarioAsignado: { select: { nombre: true } } } },
        },
      });
      if (!original || original.tipo !== "RECIBIDA") throw new Error("La comunicación a la que responde no existe o no es una recibida.");
      const bloqueo = motivoBloqueoRespuesta(original.firmas, original.solicitudesFirma.map((s) => s.usuarioAsignado.nombre));
      if (bloqueo) throw new Error(bloqueo);
      if ((entrada.documentos ?? []).length > 0) {
        throw new Error("La respuesta sale con los documentos que firmaron los funcionarios; no se pueden agregar archivos nuevos al radicarla.");
      }
      contenidoFirmado = original.respuestaTexto;
      const adjuntosRespuesta = await tx.comunicacionDocumento.findMany({
        where: { comunicacionId: entrada.respondeAId, esRespuesta: true },
        select: { nombre: true, descripcion: true, storagePath: true, mimeType: true, tamanoBytes: true, hashSha256: true },
      });
      documentosRespuestaFuncionario = adjuntosRespuesta.map((doc) => ({
        path: doc.storagePath,
        nombre: doc.nombre,
        descripcion: doc.descripcion,
        mimeType: doc.mimeType,
        tamanoBytes: doc.tamanoBytes,
        hashSha256: doc.hashSha256,
      }));
    }

    const comunicacion = await tx.comunicacion.create({
      data: {
        tipo: "ENVIADA",
        radicado,
        anio,
        medio: entrada.medio ?? null,
        origen: "VENTANILLA",
        estado: "RADICADA",
        asunto: entrada.asunto,
        contenido: contenidoFirmado ?? entrada.contenido,
        folios: entrada.folios,
        anexosDescripcion: entrada.anexosDescripcion ?? null,
        terceroId,
        terceroTipo: entrada.destinatario.tipo,
        terceroTipoIdentificacion: entrada.destinatario.tipoIdentificacion ?? null,
        terceroIdentificacion: ident,
        terceroNombre: entrada.destinatario.nombre,
        terceroEmail: entrada.destinatario.email ?? null,
        terceroTelefono: telefonosTercero(entrada.destinatario),
        terceroDireccion: entrada.destinatario.direccion ?? null,
        terceroMunicipio: muni,
        terceroDepartamento: entrada.destinatario.departamento?.trim() || null,
        dependenciaOrigenId: entrada.dependenciaOrigenId ?? null,
        serieId: entrada.serieId ?? null,
        subserieId: entrada.subserieId ?? null,
        respondeAId: entrada.respondeAId ?? null,
        radicadoPorId: entrada.radicadoPorId,
      },
    });

    await crearDocumentos(tx, comunicacion.id, [...(entrada.documentos ?? []), ...documentosRespuestaFuncionario], entrada.radicadoPorId);

    if (entrada.respondeAId) {
      await tx.firma.updateMany({ where: { comunicacionId: entrada.respondeAId }, data: { comunicacionId: comunicacion.id } });
      await tx.solicitudFirma.updateMany({ where: { comunicacionId: entrada.respondeAId }, data: { comunicacionId: comunicacion.id } });
      await tx.comunicacion.update({ where: { id: entrada.respondeAId }, data: { estado: "RESPONDIDA" } });
    }

    return comunicacion;
  }).then(async (comunicacion) => {
    await sellarFirmasConTsa(comunicacion.id).catch(() => {});
    await organizarTrasRegistro({ tipo: "comunicacion", id: comunicacion.id });
    await extraerTextoAdjuntosPdf(comunicacion.id).catch(() => {});
    await iniciarFlujoAutomatico(comunicacion.id, entrada.radicadoPorId).catch((e) => console.error("iniciarFlujoAutomatico falló:", e));
    return comunicacion;
  });
}

export type EntradaRadicacionInterna = {
  asunto: string;
  contenido: string;
  folios: number;
  dependenciaOrigenId: string;
  /** Null solo en los memorandos masivos (van a personas de todas las oficinas). */
  dependenciaDestinoId: string | null;
  usuarioDestinoId?: string | null;
  /** Memorando masivo: una entrega (Distribucion) por persona, con su fecha de lectura. */
  destinatariosMasivos?: { usuarioId: string; dependenciaId: string | null }[] | null;
  serieId?: string | null;
  subserieId?: string | null;
  documentos?: EntradaDocumento[];
  radicadoPorId: string;
  fechaLimiteRespuesta?: Date | null;
  respondeAId?: string | null;
  /**
   * Memorando que espera firmas de proyectó / revisó: aún no se entrega, así que el memorando al que
   * responde no se marca como respondido hasta la última firma (lo hace liberarMemorandoSiFirmado).
   */
  retenerEntrega?: boolean;
  /** Formato del memorando: se le asigna el número de la oficina dentro de la misma transacción. */
  memorando?: { codigoDependencia: string; sigla: string; datos: Omit<DatosMemorando, "version" | "consecutivo" | "numero"> } | null;
};

/**
 * Siguiente número de memorando de una oficina en el año. Si la serie aún no existe, arranca después de
 * los memorandos que esa oficina ya firmó ese año (los anteriores al módulo, numerados por orden).
 */
async function siguienteConsecutivoMemorando(tx: Prisma.TransactionClient, dependenciaId: string, codigo: string, anio: number): Promise<number> {
  const serie = serieConsecutivoMemorando(codigo);
  const existe = await tx.consecutivoRadicado.findUnique({ where: { serie_anio: { serie, anio } }, select: { id: true } });
  if (!existe) {
    const previos = await tx.comunicacion.count({ where: { tipo: "INTERNA", anio, dependenciaOrigenId: dependenciaId } });
    await tx.consecutivoRadicado.upsert({ where: { serie_anio: { serie, anio } }, create: { serie, anio, ultimoNumero: previos }, update: {} });
  }
  return (await generarConsecutivo(serie, anio, tx)).numero;
}

export async function radicarInterna(entrada: EntradaRadicacionInterna) {
  validarClasificacionTrd(entrada.serieId, entrada.subserieId);
  return db.$transaction(async (tx) => {
    const { radicado, anio } = await generarRadicado("INTERNA", anioColombia(), tx);
    let datosMemorando: DatosMemorando | null = null;
    if (entrada.memorando) {
      const consecutivo = await siguienteConsecutivoMemorando(tx, entrada.dependenciaOrigenId, entrada.memorando.codigoDependencia, anio);
      datosMemorando = { version: 1, consecutivo, numero: formatearNumeroMemorando(entrada.memorando.sigla, consecutivo, anio), ...entrada.memorando.datos };
    }

    const comunicacion = await tx.comunicacion.create({
      data: {
        tipo: "INTERNA",
        radicado,
        anio,
        origen: "VENTANILLA",
        estado: entrada.usuarioDestinoId || entrada.destinatariosMasivos?.length ? "ASIGNADA" : "RADICADA",
        asunto: entrada.asunto,
        contenido: entrada.contenido,
        folios: entrada.folios,
        dependenciaOrigenId: entrada.dependenciaOrigenId,
        dependenciaDestinoId: entrada.dependenciaDestinoId,
        serieId: entrada.serieId ?? null,
        subserieId: entrada.subserieId ?? null,
        radicadoPorId: entrada.radicadoPorId,
        fechaVencimiento: entrada.fechaLimiteRespuesta ?? null,
        respondeAId: entrada.respondeAId ?? null,
        ...(datosMemorando ? { datosMemorando } : {}),
      },
    });

    if (entrada.respondeAId && !entrada.retenerEntrega) {
      await tx.comunicacion.update({ where: { id: entrada.respondeAId }, data: { estado: "RESPONDIDA" } });
    }

    if (entrada.usuarioDestinoId) {
      await tx.distribucion.create({
        data: {
          comunicacionId: comunicacion.id,
          dependenciaId: entrada.dependenciaDestinoId,
          usuarioId: entrada.usuarioDestinoId,
          asignadoPorId: entrada.radicadoPorId,
        },
      });
    }

    if (entrada.destinatariosMasivos?.length) {
      await tx.distribucion.createMany({
        data: entrada.destinatariosMasivos.map((d) => ({
          comunicacionId: comunicacion.id,
          dependenciaId: d.dependenciaId,
          usuarioId: d.usuarioId,
          asignadoPorId: entrada.radicadoPorId,
        })),
      });
    }

    await crearDocumentos(tx, comunicacion.id, entrada.documentos, entrada.radicadoPorId);
    await firmarEnTransaccion(tx, { comunicacionId: comunicacion.id, usuarioId: entrada.radicadoPorId, radicado, asunto: entrada.asunto, contenido: entrada.contenido });

    return comunicacion;
  }).then(async (comunicacion) => {
    await sellarFirmasConTsa(comunicacion.id).catch(() => {});
    await organizarTrasRegistro({ tipo: "comunicacion", id: comunicacion.id });
    await extraerTextoAdjuntosPdf(comunicacion.id).catch(() => {});
    await iniciarFlujoAutomatico(comunicacion.id, entrada.radicadoPorId).catch((e) => console.error("iniciarFlujoAutomatico falló:", e));
    return comunicacion;
  });
}

export async function anularComunicacion(comunicacionId: string, motivo: string, usuarioId: string | null = null) {
  const c = await db.comunicacion.findUnique({ where: { id: comunicacionId }, select: { id: true, estado: true } });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.estado === "ANULADA") throw new Error("Esta comunicación ya está anulada.");
  if (!motivo.trim()) throw new Error("Debe indicar el motivo de la anulación.");
  const anulada = await db.comunicacion.update({ where: { id: comunicacionId }, data: { estado: "ANULADA", motivoAnulacion: motivo.trim() } });
  await cancelarFlujosDeObjeto("COMUNICACION", comunicacionId, usuarioId, `se anuló la comunicación (${motivo.trim()}).`).catch((e) => console.error("cancelarFlujosDeObjeto falló:", e));
  return anulada;
}

export async function etiquetarComunicacion(comunicacionId: string, propuestas: string[]) {
  const c = await db.comunicacion.findUnique({ where: { id: comunicacionId }, select: { id: true } });
  if (!c) throw new Error("La comunicación no existe.");
  const { validas, rechazadas } = await validarPalabrasClave(propuestas);
  await db.comunicacion.update({ where: { id: comunicacionId }, data: { palabrasClave: validas } });
  return { validas, rechazadas };
}

export async function reclasificarComunicacion(comunicacionId: string, subserieId: string, motivo: string) {
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: {
      id: true,
      estado: true,
      serie: { select: { codigo: true } },
      subserie: { select: { codigo: true, nombre: true } },
    },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.estado === "ANULADA") throw new Error("No se puede reclasificar una comunicación anulada.");
  if (!motivo.trim()) throw new Error("Debe indicar el motivo de la reclasificación.");

  const subserie = await db.subserieDocumental.findUnique({
    where: { id: subserieId },
    select: { id: true, codigo: true, nombre: true, serieId: true, serie: { select: { codigo: true, nombre: true } } },
  });
  if (!subserie) throw new Error("La subserie seleccionada no existe.");

  const anterior = c.subserie ? `${c.subserie.codigo} — ${c.subserie.nombre}` : "sin clasificar";
  const nueva = `${subserie.codigo} — ${subserie.nombre} (${subserie.serie.nombre})`;

  await db.comunicacion.update({ where: { id: comunicacionId }, data: { serieId: subserie.serieId, subserieId: subserie.id } });
  return { anterior, nueva };
}

export async function registrarRespuestaFuncionario(
  comunicacionId: string,
  usuarioId: string,
  texto: string,
  documentos?: EntradaDocumento[]
) {
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: {
      id: true,
      tipo: true,
      estado: true,
      fechaVencimiento: true,
      dependenciaDestinoId: true,
      _count: { select: { respuestas: true } },
      firmas: { select: { id: true, usuarioId: true, usuario: { select: { nombre: true } } } },
    },
  });
  if (!c) throw new Error("La comunicación no existe.");
  const esMemorando = c.tipo === "INTERNA";
  // Los memorandos masivos (sin dependencia de destino) son informativos; los dirigidos a una dependencia se responden.
  if (esMemorando && !c.dependenciaDestinoId) throw new Error("Este memorando es informativo (envío masivo): no requiere respuesta.");
  if (c.tipo === "ENVIADA") throw new Error("Solo se responde a comunicaciones recibidas o a memorandos que requieren respuesta.");
  if (esMemorando && ["RESPONDIDA", "ARCHIVADA"].includes(c.estado)) throw new Error("Este memorando ya fue respondido.");
  if (c.estado === "ANULADA") throw new Error("No se puede responder una comunicación anulada.");
  if (c._count.respuestas > 0) throw new Error("Ya se radicó una respuesta formal para esta comunicación.");
  if (!texto.trim()) throw new Error("Escriba el contenido de la respuesta.");
  const firmasRespuesta = esMemorando ? [] : c.firmas;
  const firmasAjenas = firmasRespuesta.filter((f) => f.usuarioId !== usuarioId);
  if (firmasAjenas.length > 0) {
    throw new Error(
      `La respuesta ya tiene la firma de ${firmasAjenas.map((f) => f.usuario.nombre).join(", ")}: no se puede modificar sin invalidarla. Pida que rechacen o retiren su firma antes de corregirla.`
    );
  }

  const pasaAEnTramite = c.estado === "ASIGNADA" || c.estado === "EN_REPARTO";

  return db.$transaction(async (tx) => {
    if (firmasRespuesta.length > 0) {
      const idsFirmas = firmasRespuesta.map((f) => f.id);
      await tx.solicitudFirma.updateMany({
        where: { firmaId: { in: idsFirmas } },
        data: { estado: "PENDIENTE", firmaId: null, completadoEn: null },
      });
      await tx.firma.deleteMany({ where: { id: { in: idsFirmas } } });
    }
    const actualizada = await tx.comunicacion.update({
      where: { id: comunicacionId },
      data: {
        respuestaTexto: texto.trim(),
        respuestaPorId: usuarioId,
        respuestaEn: new Date(),
        ...(pasaAEnTramite ? { estado: "EN_TRAMITE" } : {}),
      },
    });
    await crearDocumentos(tx, comunicacionId, documentos, usuarioId, true);
    return actualizada;
  }).then(async (actualizada) => {
    await organizarTrasRegistro({ tipo: "comunicacion", id: comunicacionId });
    await extraerTextoAdjuntosPdf(comunicacionId).catch(() => {});
    return actualizada;
  });
}

export async function devolverReparto(comunicacionId: string, usuarioId: string, motivo: string) {
  void usuarioId;
  if (!motivo.trim()) throw new Error("Indique por qué esta comunicación no le corresponde.");
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: {
      id: true, tipo: true, estado: true, radicado: true, fechaVencimiento: true,
      distribuciones: { where: { activa: true }, select: { id: true } },
    },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.tipo !== "RECIBIDA") throw new Error("Solo se devuelve el reparto de una comunicación recibida.");
  if (["RESPONDIDA", "ARCHIVADA", "ANULADA", "TRASLADADA_TRAMITE"].includes(c.estado)) throw new Error("El ciclo de esta comunicación ya está cerrado.");
  if (c.distribuciones.length === 0) throw new Error("Esta comunicación no tiene un reparto vigente que devolver.");
  const calendario = c.fechaVencimiento ? await getCalendarioLaboral() : undefined;
  if (!devolucionDeReparoPermitida(c.fechaVencimiento, calendario)) {
    throw new Error("No se puede devolver: faltan 3 días hábiles o menos para el vencimiento del término de ley. Atiéndala o coordínelo con la ventanilla.");
  }
  // Al devolver se borra la respuesta en borrador: las firmas y solicitudes de firma sobre ella ya no
  // tienen qué amparar y, si quedaran, bloquearían a quien reciba el nuevo reparto.
  const firmasRespuesta = await db.firma.findMany({ where: { comunicacionId }, select: { id: true, usuario: { select: { nombre: true } } } });
  await db.$transaction([
    db.distribucion.updateMany({
      where: { comunicacionId, activa: true },
      data: { activa: false, devueltaEn: new Date(), motivoDevolucion: motivo.trim() },
    }),
    db.comunicacion.update({
      where: { id: comunicacionId },
      data: { estado: "EN_REPARTO", respuestaTexto: null, respuestaPorId: null, respuestaEn: null },
    }),
    db.solicitudFirma.deleteMany({ where: { comunicacionId, rol: { not: "LECTURA" } } }),
    db.firma.deleteMany({ where: { comunicacionId } }),
  ]);
  return { radicado: c.radicado, firmasAnuladas: firmasRespuesta.map((f) => f.usuario.nombre) };
}

export async function cambiarNivelAccesoComunicacion(comunicacionId: string, nivelAcceso: NivelAccesoInformacion, fundamento: string) {
  const c = await db.comunicacion.findUnique({ where: { id: comunicacionId }, select: { id: true, estado: true, nivelAcceso: true } });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.estado === "ANULADA") throw new Error("No se puede cambiar el nivel de acceso de una comunicación anulada.");
  if (nivelAcceso !== "PUBLICA" && !fundamento.trim()) {
    throw new Error("Clasificar o reservar información exige indicar el fundamento legal (Ley 1712/2014, arts. 18-19).");
  }

  await db.comunicacion.update({
    where: { id: comunicacionId },
    data: { nivelAcceso, fundamentoNivelAcceso: nivelAcceso === "PUBLICA" ? null : fundamento.trim() },
  });
  return { anterior: c.nivelAcceso, nuevo: nivelAcceso };
}

/** Las operaciones de archivo del SGDEA (archivar, transferir, disponer) no aplican a los memorandos. */
export async function exigirQueNoSeaMemorando(comunicacionId: string) {
  const c = await db.comunicacion.findUnique({ where: { id: comunicacionId }, select: { tipo: true } });
  if (c?.tipo === "INTERNA") throw new Error(MENSAJE_MEMORANDO_FUERA_DEL_SGDEA);
}

export async function archivarEnExpediente(comunicacionId: string, expedienteId: string) {
  await exigirQueNoSeaMemorando(comunicacionId);
  const expediente = await db.expediente.findUnique({ where: { id: expedienteId }, select: { id: true, archivado: true } });
  if (!expediente) throw new Error("El expediente no existe.");
  if (expediente.archivado) throw new Error("El expediente está cerrado y archivado: no admite más comunicaciones mientras no se reabra.");
  return db.comunicacion.update({ where: { id: comunicacionId }, data: { expedienteId } });
}

const ESTADOS_DETENIBLES: EstadoComunicacion[] = ["RADICADA", "EN_REPARTO", "ASIGNADA", "EN_TRAMITE"];

export async function suspenderTermino(comunicacionId: string, motivo: string) {
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: { id: true, estado: true, tipo: true, fechaVencimiento: true },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.tipo !== "RECIBIDA") throw new Error("Solo una comunicación recibida en trámite se puede detener; una enviada o un memorando quedan definitivos al radicarse.");
  if (c.estado === "INFORMACION_ADICIONAL_REQUERIDA") throw new Error("El trámite ya está detenido.");
  if (!ESTADOS_DETENIBLES.includes(c.estado)) throw new Error("El trámite de esta comunicación ya está cerrado.");
  if (!motivo.trim()) throw new Error("Indique el motivo por el que se detiene el trámite.");
  return db.comunicacion.update({
    where: { id: comunicacionId },
    data: { estado: "INFORMACION_ADICIONAL_REQUERIDA", fechaSuspensionTermino: new Date(), motivoSuspension: motivo.trim() },
  });
}

export async function reactivarTermino(comunicacionId: string) {
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: { id: true, estado: true, fechaRadicacion: true, fechaSuspensionTermino: true, terminoDiasHabiles: true },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.estado !== "INFORMACION_ADICIONAL_REQUERIDA" || !c.fechaSuspensionTermino) {
    throw new Error("Esta comunicación no tiene un trámite detenido.");
  }
  let fechaVencimiento: Date | null = null;
  if (c.terminoDiasHabiles) {
    const calendario = await getCalendarioLaboral();
    fechaVencimiento = calcularVencimientoTrasReactivar(c.fechaRadicacion, c.fechaSuspensionTermino, new Date(), c.terminoDiasHabiles, calendario);
  }
  return db.comunicacion.update({
    where: { id: comunicacionId },
    data: {
      estado: "EN_TRAMITE",
      fechaSuspensionTermino: null,
      motivoSuspension: null,
      ...(fechaVencimiento ? { fechaVencimiento } : {}),
    },
  });
}

export async function aplazarDisposicion(comunicacionId: string, hasta: Date, motivo: string) {
  await exigirQueNoSeaMemorando(comunicacionId);
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: { id: true, estado: true, fechaDisposicionFinal: true },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.estado === "ANULADA") throw new Error("No se puede aplazar la disposición de una comunicación anulada.");
  if (c.fechaDisposicionFinal) throw new Error("Esta comunicación ya tiene ejecutada su disposición final.");
  if (!motivo.trim()) throw new Error("Debe indicar el motivo del aplazamiento.");
  if (hasta.getTime() <= Date.now()) throw new Error("La fecha de aplazamiento debe ser futura.");
  return db.comunicacion.update({
    where: { id: comunicacionId },
    data: { disposicionAplazadaHasta: hasta, motivoAplazamiento: motivo.trim() },
  });
}

export async function transferirACentral(comunicacionId: string) {
  await exigirQueNoSeaMemorando(comunicacionId);
  const c = await db.comunicacion.findUnique({ where: { id: comunicacionId }, select: { id: true, transferidaCentralEn: true } });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.transferidaCentralEn) throw new Error("Ya fue transferida al archivo central.");
  return db.comunicacion.update({ where: { id: comunicacionId }, data: { transferidaCentralEn: new Date() } });
}

export async function confirmarTransferenciaCentral(comunicacionId: string, usuarioId: string) {
  await exigirQueNoSeaMemorando(comunicacionId);
  const c = await db.comunicacion.findUnique({
    where: { id: comunicacionId },
    select: { id: true, transferidaCentralEn: true, transferenciaConfirmadaEn: true },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (!c.transferidaCentralEn) throw new Error("Todavía no se ha registrado la transferencia al archivo central.");
  if (c.transferenciaConfirmadaEn) throw new Error("La recepción en archivo central ya fue confirmada.");
  return db.comunicacion.update({
    where: { id: comunicacionId },
    data: { transferenciaConfirmadaEn: new Date(), transferenciaConfirmadaPorId: usuarioId },
  });
}

export const MEDIOS_DESPACHO = ["CORREO_ELECTRONICO", "FISICO", "MENSAJERIA", "PERSONAL"] as const;
export type MedioDespacho = (typeof MEDIOS_DESPACHO)[number];

export const ETIQUETA_MEDIO_DESPACHO: Record<MedioDespacho, string> = {
  CORREO_ELECTRONICO: "Correo electrónico",
  FISICO: "Físico (correo postal / entrega)",
  MENSAJERIA: "Mensajería / correo certificado",
  PERSONAL: "Entrega personal",
};

export type EntradaDespacho = {
  comunicacionId: string;
  usuarioId: string;
  medio: string;
  destino?: string | null;
  observacion?: string | null;
  archivarEnExpediente: boolean;
};

export type ResultadoDespacho = {
  radicado: string;
  expedienteId: string | null;
  expedienteNumero: string | null;
  avisoExpediente: string | null;
};

export function motivoBloqueoRespuesta(firmas: { calidad: string | null }[], pendientes: string[]): string | null {
  if (!firmas.some((f) => f.calidad === null || f.calidad === "PRINCIPAL")) {
    return "La respuesta todavía no tiene la firma del firmante principal: el funcionario que la proyectó debe firmarla y solicitar la firma principal antes de que gestión documental la radique como salida.";
  }
  if (pendientes.length > 0) {
    return `La respuesta tiene firmas o vistos buenos pendientes (${pendientes.join(", ")}): no se puede radicar como salida todavía.`;
  }
  return null;
}

export function motivoBloqueoDespacho(firmas: { calidad: string | null }[], pendientes: string[]): string | null {
  if (!firmas.some((f) => f.calidad === null || f.calidad === "PRINCIPAL")) {
    return "El oficio debe tener la firma del firmante principal antes de despacharlo.";
  }
  if (pendientes.length > 0) {
    return `Faltan firmas o vistos buenos por resolver (${pendientes.join(", ")}): el oficio no se puede despachar todavía.`;
  }
  return null;
}

export async function despacharComunicacion(entrada: EntradaDespacho): Promise<ResultadoDespacho> {
  const c = await db.comunicacion.findUnique({
    where: { id: entrada.comunicacionId },
    select: {
      id: true, tipo: true, estado: true, radicado: true, despachadaEn: true, asunto: true,
      serieId: true, subserieId: true, dependenciaOrigenId: true, expedienteDocumentalId: true,
      respondeAId: true,
      terceroNombre: true,
      terceroEmail: true,
      respondeA: { select: { id: true, asunto: true, dependenciaDestinoId: true, expedienteDocumentalId: true, radicado: true, tipoPqrsd: true, terceroNombre: true, terceroEmail: true } },
      firmas: { select: { calidad: true } },
      solicitudesFirma: { where: { estado: "PENDIENTE", rol: { not: "LECTURA" } }, select: { usuarioAsignado: { select: { nombre: true } } } },
    },
  });
  if (!c) throw new Error("La comunicación no existe.");
  if (c.tipo !== "ENVIADA") throw new Error("Solo se despacha un oficio de salida (comunicación enviada).");
  if (c.estado === "ANULADA") throw new Error("No se puede despachar una comunicación anulada.");
  if (c.despachadaEn) throw new Error("Este oficio ya fue despachado.");
  const bloqueo = motivoBloqueoDespacho(c.firmas, c.solicitudesFirma.map((x) => x.usuarioAsignado.nombre));
  if (bloqueo) throw new Error(bloqueo);
  if (!(MEDIOS_DESPACHO as readonly string[]).includes(entrada.medio)) throw new Error("El medio de despacho no es válido.");

  const idsAArchivar = [c.id, ...(c.respondeAId ? [c.respondeAId] : [])];
  const expedienteExistente = c.expedienteDocumentalId ?? c.respondeA?.expedienteDocumentalId ?? null;
  const dependenciaExpediente = c.dependenciaOrigenId ?? c.respondeA?.dependenciaDestinoId ?? null;

  let avisoExpediente: string | null = null;
  let numeroNuevoExpediente: string | null = null;
  if (entrada.archivarEnExpediente && !expedienteExistente) {
    if (!dependenciaExpediente) {
      avisoExpediente = "No se creó expediente: el oficio no tiene dependencia de origen. Archívelo a mano desde el detalle.";
    } else {
      numeroNuevoExpediente = await generarNumeroExpediente();
    }
  }

  let expedienteId: string | null = null;
  let expedienteNumero: string | null = null;
  let expedienteNuevo = false;

  await db.$transaction(async (tx) => {
    await tx.comunicacion.update({
      where: { id: c.id },
      data: {
        despachadaEn: new Date(),
        despachadaPorId: entrada.usuarioId,
        despachoMedio: entrada.medio,
        despachoDestino: entrada.destino?.trim() || null,
        despachoObservacion: entrada.observacion?.trim() || null,
      },
    });

    if (!entrada.archivarEnExpediente) return;

    if (expedienteExistente) {
      const exp = await tx.expedienteDocumental.findUnique({
        where: { id: expedienteExistente },
        select: { id: true, numero: true, estado: true },
      });
      if (exp && exp.estado === "ABIERTO") {
        await tx.comunicacion.updateMany({
          where: { id: { in: idsAArchivar }, expedienteDocumentalId: null },
          data: { expedienteDocumentalId: exp.id },
        });
        expedienteId = exp.id;
        expedienteNumero = exp.numero;
      } else {
        avisoExpediente = "El expediente donde ya estaba archivada está cerrado — no se archivó la respuesta ahí.";
      }
    } else if (numeroNuevoExpediente && dependenciaExpediente) {
      const nuevo = await tx.expedienteDocumental.create({
        data: {
          numero: numeroNuevoExpediente,
          asunto: (c.respondeA?.asunto ?? c.asunto).slice(0, 500),
          dependenciaId: dependenciaExpediente,
          serieId: c.serieId,
          subserieId: c.subserieId,
          creadoPorId: entrada.usuarioId,
        },
      });
      await tx.comunicacion.updateMany({
        where: { id: { in: idsAArchivar } },
        data: { expedienteDocumentalId: nuevo.id },
      });
      expedienteId = nuevo.id;
      expedienteNumero = nuevo.numero;
      expedienteNuevo = true;
    }
  });

  if (expedienteNuevo && expedienteId) {
    await iniciarFlujoAutomaticoEnObjeto("EXPEDIENTE", expedienteId, entrada.usuarioId).catch((e) => console.error("iniciarFlujoAutomaticoEnObjeto falló:", e));
  }

  if (c.respondeA?.tipoPqrsd) {
    const destino = entrada.destino?.trim() ?? "";
    avisarRespuestaPqrsd({
      oficioId: c.id,
      oficioRadicado: c.radicado,
      solicitudRadicado: c.respondeA.radicado,
      asunto: c.respondeA.asunto,
      nombre: c.terceroNombre ?? c.respondeA.terceroNombre,
      correos: [entrada.medio === "CORREO_ELECTRONICO" && destino.includes("@") ? destino : null, c.terceroEmail ?? c.respondeA.terceroEmail],
      medio: ETIQUETA_MEDIO_DESPACHO[entrada.medio as MedioDespacho],
    });
  }

  return { radicado: c.radicado, expedienteId, expedienteNumero, avisoExpediente };
}

export type EntradaDisposicionFinalLote = {
  comunicacionIds: string[];
  responsable: string;
  motivacion?: string | null;
  aprobadaPorId?: string | null;
};

export type ResultadoDisposicionFinalLote = {
  dispuestas: { id: string; radicado: string; requirioActa: boolean }[];
  omitidas: { id: string; motivo: string }[];
  actaId: string | null;
};

export async function ejecutarDisposicionFinalLote(entrada: EntradaDisposicionFinalLote): Promise<ResultadoDisposicionFinalLote> {
  const comunicaciones = await db.comunicacion.findMany({
    where: { id: { in: entrada.comunicacionIds } },
    select: {
      id: true, radicado: true, tipo: true, fechaDisposicionFinal: true, subserie: { select: { disposicionesFinal: true } },
      expedienteId: true, expedienteDocumentalId: true,
      transferidaCentralEn: true, transferenciaConfirmadaEn: true,
      expediente: { select: { numero: true } },
      expedienteDocumental: { select: { numero: true } },
    },
  });
  const porId = new Map(comunicaciones.map((c) => [c.id, c]));

  const idsSinActa: string[] = [];
  const idsConActa: string[] = [];
  const omitidas: { id: string; motivo: string }[] = [];

  for (const id of entrada.comunicacionIds) {
    const c = porId.get(id);
    if (!c) { omitidas.push({ id, motivo: "No existe." }); continue; }
    if (c.tipo === "INTERNA") { omitidas.push({ id, motivo: `${c.radicado}: ${MENSAJE_MEMORANDO_FUERA_DEL_SGDEA}` }); continue; }
    if (c.fechaDisposicionFinal) { omitidas.push({ id, motivo: `${c.radicado}: ya tiene disposición final ejecutada.` }); continue; }
    const disposiciones = c.subserie?.disposicionesFinal ?? [];
    if (disposiciones.length === 0) { omitidas.push({ id, motivo: `${c.radicado}: su subserie no tiene disposición final definida en la TRD.` }); continue; }
    if (c.transferidaCentralEn && !c.transferenciaConfirmadaEn) {
      omitidas.push({ id, motivo: `${c.radicado}: transferida al archivo central pero sin confirmar la recepción — se conserva hasta confirmar que el proceso concluyó.` });
      continue;
    }
    if (algunaRequiereActa(disposiciones)) {
      const numeroExpediente = c.expediente?.numero ?? c.expedienteDocumental?.numero;
      if (numeroExpediente) {
        omitidas.push({ id, motivo: `${c.radicado}: está archivada en el expediente ${numeroExpediente} — no se puede eliminar/seleccionar mientras siga ahí.` });
        continue;
      }
      idsConActa.push(id);
    } else {
      idsSinActa.push(id);
    }
  }

  if (idsConActa.length > 0 && !entrada.responsable.trim()) {
    throw new Error("Hay comunicaciones seleccionadas cuya disposición (eliminación/selección) exige indicar quién la aprueba.");
  }

  let actaId: string | null = null;
  await db.$transaction(async (tx) => {
    if (idsSinActa.length > 0) {
      await tx.comunicacion.updateMany({ where: { id: { in: idsSinActa } }, data: { fechaDisposicionFinal: new Date() } });
    }
    if (idsConActa.length > 0) {
      const acta = await tx.actaEliminacion.create({
        data: {
          responsable: entrada.responsable.trim(),
          motivacion: entrada.motivacion?.trim() || null,
          aprobadaPorId: entrada.aprobadaPorId ?? null,
          comunicaciones: { connect: idsConActa.map((id) => ({ id })) },
        },
      });
      actaId = acta.id;
      await tx.comunicacion.updateMany({ where: { id: { in: idsConActa } }, data: { fechaDisposicionFinal: new Date() } });
    }
  });

  const dispuestas = [
    ...idsSinActa.map((id) => ({ id, radicado: porId.get(id)!.radicado, requirioActa: false })),
    ...idsConActa.map((id) => ({ id, radicado: porId.get(id)!.radicado, requirioActa: true })),
  ];
  return { dispuestas, omitidas, actaId };
}
