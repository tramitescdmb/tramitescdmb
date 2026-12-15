import { randomUUID } from "crypto";
import type { Prisma, TipoNotificacion } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { prepararEnvio } from "@/lib/correo-microsoft";
import {
  CATEGORIAS_AVISO,
  definicionAviso,
  direccionesSuprimidas,
  ENCABEZADO_ENVIO,
  escaparHtml,
  MENSAJE_SIN_CONFIGURAR,
  MODULOS_AVISO,
  parametros,
  partirClave,
  urlBasePlataforma,
  type ClaveMatriz,
  type EventoAviso,
  type Mensaje,
  type ModuloAviso,
} from "@/lib/avisos-correo";
import { Bandeja, contextoAlertas, FUENTES_ALERTAS, mensajeAlertas, type Alerta } from "@/lib/alertas-correo";
import { alertasAdministrador, mensajeAdministrador } from "@/lib/mantenimiento-correo";
import { mensajeDeNotificacion } from "@/lib/notificaciones";
import { cargarPlantillas, prepararCorreo, type Borrador } from "@/lib/plantillas-correo";
import { mensajeRadicadoPqrsd, mensajeRadicadoTramite, mensajeRespuestaPqrsd } from "@/lib/avisos-externos";
import { muestraSolicitud } from "@/lib/gecon-solicitudes-avisos";
import { mensajeCuentaDominio, mensajeInvitacionOferente } from "@/lib/gecon-cuenta-dominio";
import { mensajePropuestaDevuelta, mensajePropuestaEnviada } from "@/lib/gecon-propuesta-avisos";
import { esEventoInformeMes, mensajeInformeDelMes } from "@/lib/gecon-informe-mes-avisos";
import { mensajePasoAsignado } from "@/lib/flujos-avisos";
import {
  BUZON_POR_MODULO,
  describirObjetivo,
  mensajeFirmaRechazada,
  mensajeFirmaRecordada,
  mensajeFirmaSolicitada,
  objetivoDeSolicitud,
  rutaDeFirma,
} from "@/lib/solicitudes-firma";
import { ETIQUETA_MEDIO_DESPACHO, MEDIOS_DESPACHO, type MedioDespacho } from "@/lib/correspondencia";
import type { AreaFirma } from "@/lib/jerarquia-firma";

type Muestra = { mensaje: Mensaje; referencia: string | null };

const INICIO_MODULO: Record<ModuloAviso, string> = {
  TRAMITES: "/expedientes",
  GECON: "/contratacion",
  SGDEA: "/correspondencia",
  MEMORANDOS: "/memorandos",
  PLATAFORMA: "/admin/correo",
};

const FIRMAS_DEL_MODULO: Record<AreaFirma, Prisma.SolicitudFirmaWhereInput> = {
  TRAMITES: { documentoExpedienteId: { not: null } },
  GECON: { documentoContratoId: { not: null } },
  SGDEA: { OR: [{ comunicacionId: { not: null }, comunicacion: { tipo: { not: "INTERNA" } } }, { documentoArchivoId: { not: null } }] },
  MEMORANDOS: { comunicacionId: { not: null }, comunicacion: { tipo: "INTERNA" } },
};

const DOCUMENTO_EJEMPLO: Record<AreaFirma, { nombre: string; referencia: string }> = {
  TRAMITES: { nombre: "Auto de inicio de ejemplo", referencia: "Expediente de ejemplo" },
  GECON: { nombre: "Informe de supervisión de ejemplo", referencia: "Contrato de ejemplo" },
  SGDEA: { nombre: "Oficio de respuesta de ejemplo", referencia: "ENTIDAD-E-2026-000000" },
  MEMORANDOS: { nombre: "Memorando de ejemplo", referencia: "ENTIDAD-I-2026-000000" },
};

function esModuloFirma(m: ModuloAviso): m is AreaFirma {
  return m !== "PLATAFORMA";
}

async function muestraFirma(evento: EventoAviso, modulo: AreaFirma, quien: string): Promise<Muestra> {
  const rechazada = evento === "FIRMA_RECHAZADA";
  const s =
    (rechazada
      ? await db.solicitudFirma.findFirst({ where: { ...FIRMAS_DEL_MODULO[modulo], rol: { not: "LECTURA" }, estado: "RECHAZADA" }, orderBy: { asignadoEn: "desc" }, select: SELECT_FIRMA })
      : null) ??
    (await db.solicitudFirma.findFirst({ where: { ...FIRMAS_DEL_MODULO[modulo], rol: { not: "LECTURA" } }, orderBy: { asignadoEn: "desc" }, select: SELECT_FIRMA }));
  const objetivo = s ? objetivoDeSolicitud(s) : null;
  const doc = objetivo
    ? await describirObjetivo(objetivo)
    : { ...DOCUMENTO_EJEMPLO[modulo], ruta: BUZON_POR_MODULO[modulo], area: modulo };
  const ruta = s && objetivo ? rutaDeFirma(s.id, doc.area, doc.ruta) : BUZON_POR_MODULO[modulo];
  const referencia = s ? doc.referencia : null;
  if (evento === "FIRMA_SOLICITADA") return { referencia, mensaje: mensajeFirmaSolicitada({ modulo, firma: s?.rol !== "VISTO_BUENO", asignador: s?.asignadoPor.nombre ?? quien, doc, ruta }) };
  if (evento === "FIRMA_RECORDADA") return { referencia, mensaje: mensajeFirmaRecordada({ modulo, quien, doc, ruta }) };
  const real = s?.estado === "RECHAZADA";
  return {
    referencia: real ? referencia : null,
    mensaje: mensajeFirmaRechazada({
      modulo,
      visto: s?.rol === "VISTO_BUENO",
      quien: real ? s.usuarioAsignado.nombre : quien,
      doc,
      motivo: (real && s.comentario) || "Revisar el número de radicado citado en el asunto.",
    }),
  };
}

const SELECT_FIRMA = {
  id: true,
  rol: true,
  estado: true,
  comentario: true,
  comunicacionId: true,
  documentoContratoId: true,
  documentoExpedienteId: true,
  documentoArchivoId: true,
  asignadoPor: { select: { nombre: true } },
  usuarioAsignado: { select: { nombre: true } },
} satisfies Prisma.SolicitudFirmaSelect;

const NOTIFICACION_EJEMPLO: Partial<Record<EventoAviso, { titulo: string; mensaje: string; enlace: string }>> = {
  FALLA_CRITICA: {
    titulo: "Falla crítica del sistema · Transferencia documental",
    mensaje: "Falló «transferir al archivo central» (Comunicación de ejemplo): la operación se revirtió y quedó en la bitácora como error de ejecución. Detalle: ejemplo.",
    enlace: "/correspondencia/reportes",
  },
  CUENTA_BLOQUEADA: {
    titulo: "Cuenta bloqueada por intentos fallidos · cuenta de ejemplo",
    mensaje: "La cuenta de ejemplo quedó bloqueada 15 minutos tras 5 intentos fallidos de inicio de sesión. Si no fue usted, revise la bitácora de seguridad.",
    enlace: "/usuarios",
  },
  EXPEDIENTE_ASIGNADO: {
    titulo: "Expediente asignado · Expediente de ejemplo",
    mensaje: "Ana Pérez le asignó el expediente del trámite Concesión de aguas superficiales, que está en el paso 4 (visita técnica).",
    enlace: "/expedientes",
  },
  VISITA_SIN_PROGRAMAR: {
    titulo: "Programar visita técnica · Expediente de ejemplo",
    mensaje: "El trámite Concesión de aguas superficiales llegó al paso 4 (visita técnica) y requiere visita técnica. Asigne el personal y programe la visita.",
    enlace: "/planeador",
  },
  VISITA_NO_REALIZADA: {
    titulo: "Reprogramar visita · Expediente de ejemplo",
    mensaje: "La última visita del trámite Concesión de aguas superficiales no se pudo realizar y está en el paso 4 (visita técnica). Debe reprogramarse.",
    enlace: "/planeador",
  },
  VISITA_PROGRAMADA: {
    titulo: "Visita técnica asignada · Expediente de ejemplo",
    mensaje: "Se le programó la visita técnica del trámite Concesión de aguas superficiales: lunes 3 de noviembre, 8:00 a. m. a 12:00 m., vereda de ejemplo.",
    enlace: "/planeador",
  },
  VISITA_REPROGRAMADA: {
    titulo: "Visita técnica reprogramada · Expediente de ejemplo",
    mensaje: "Se reprogramó su visita técnica del trámite Concesión de aguas superficiales: martes 4 de noviembre, 8:00 a. m. a 12:00 m., vereda de ejemplo.",
    enlace: "/planeador",
  },
  VISITA_CANCELADA: {
    titulo: "Visita técnica cancelada · Expediente de ejemplo",
    mensaje: "Se canceló su visita técnica del trámite Concesión de aguas superficiales: lunes 3 de noviembre, 8:00 a. m., vereda de ejemplo. Motivo: el solicitante pidió aplazarla.",
    enlace: "/planeador",
  },
  CONCEPTO_POR_ELABORAR: {
    titulo: "Elaborar concepto técnico · Expediente de ejemplo",
    mensaje: "El trámite Concesión de aguas superficiales llegó al paso 5 (concepto técnico). Le corresponde elaborar el concepto técnico.",
    enlace: "/planeador",
  },
  CONCEPTO_EN_REVISION: {
    titulo: "Concepto por revisar · Expediente de ejemplo",
    mensaje: "El profesional envió el concepto técnico a revisión. Apruébelo y envíelo a firma, o devuélvalo con observaciones.",
    enlace: "/planeador",
  },
  CONCEPTO_DEVUELTO: {
    titulo: "Concepto devuelto · Expediente de ejemplo",
    mensaje: "Quien revisa devolvió el concepto técnico: ajustar el caudal recomendado al aforo registrado en la visita.",
    enlace: "/planeador",
  },
  CONCEPTO_FIRMADO: {
    titulo: "Concepto 0001 firmado · Expediente de ejemplo",
    mensaje: "Todas las personas del equipo firmaron o dieron visto bueno al concepto técnico.",
    enlace: "/planeador",
  },
  CONCEPTO_RECHAZADO: {
    titulo: "Concepto 0001 rechazado · Expediente de ejemplo",
    mensaje: "Se rechazó la firma del concepto técnico: falta el registro fotográfico del punto de captación. Quien planea las visitas puede reabrirlo para corrección.",
    enlace: "/planeador",
  },
};

async function muestraNotificacion(evento: EventoAviso): Promise<Muestra> {
  const tipos: TipoNotificacion[] = evento === "VISITA_PROGRAMADA" ? ["VISITA_PROGRAMADA", "EQUIPO_VISITA"] : [evento as TipoNotificacion];
  const n = await db.notificacion.findFirst({ where: { tipo: { in: tipos } }, orderBy: { updatedAt: "desc" }, select: { titulo: true, mensaje: true, enlace: true } });
  if (n) return { referencia: n.titulo.split(" · ").pop() ?? n.titulo, mensaje: mensajeDeNotificacion(evento, n) };
  return { referencia: null, mensaje: mensajeDeNotificacion(evento, NOTIFICACION_EJEMPLO[evento]!) };
}

async function muestraExterna(evento: EventoAviso): Promise<Muestra> {
  if (evento === "PQRSD_RADICADO") {
    const c = await db.comunicacion.findFirst({
      where: { tipo: "RECIBIDA", tipoPqrsd: { not: null } },
      orderBy: { fechaRadicacion: "desc" },
      select: { radicado: true, asunto: true, tipoPqrsd: true, terceroNombre: true, fechaRadicacion: true, fechaVencimiento: true },
    });
    if (c?.tipoPqrsd) return { referencia: c.radicado, mensaje: mensajeRadicadoPqrsd({ ...c, tipoPqrsd: c.tipoPqrsd }) };
    return {
      referencia: null,
      mensaje: mensajeRadicadoPqrsd({
        radicado: "CDMB-R-2026-000000",
        asunto: "Solicitud de información sobre el estado de una concesión de aguas",
        tipoPqrsd: "PETICION_GENERAL",
        terceroNombre: "Ciudadano de ejemplo",
        fechaRadicacion: new Date(),
        fechaVencimiento: new Date(Date.now() + 15 * 86_400_000),
      }),
    };
  }
  if (evento === "PQRSD_RESPUESTA") {
    const c = await db.comunicacion.findFirst({
      where: { respondeA: { tipoPqrsd: { not: null } } },
      orderBy: [{ despachadaEn: { sort: "desc", nulls: "last" } }, { fechaRadicacion: "desc" }],
      select: { radicado: true, terceroNombre: true, despachoMedio: true, respondeA: { select: { radicado: true, asunto: true, terceroNombre: true } } },
    });
    if (c?.respondeA) {
      const medio = (MEDIOS_DESPACHO as readonly string[]).includes(c.despachoMedio ?? "") ? ETIQUETA_MEDIO_DESPACHO[c.despachoMedio as MedioDespacho] : ETIQUETA_MEDIO_DESPACHO.CORREO_ELECTRONICO;
      return {
        referencia: c.radicado,
        mensaje: mensajeRespuestaPqrsd({ oficioRadicado: c.radicado, solicitudRadicado: c.respondeA.radicado, asunto: c.respondeA.asunto, nombre: c.terceroNombre ?? c.respondeA.terceroNombre, medio }),
      };
    }
    return {
      referencia: null,
      mensaje: mensajeRespuestaPqrsd({
        oficioRadicado: "CDMB-E-2026-000000",
        solicitudRadicado: "CDMB-R-2026-000000",
        asunto: "Solicitud de información sobre el estado de una concesión de aguas",
        nombre: "Ciudadano de ejemplo",
        medio: ETIQUETA_MEDIO_DESPACHO.CORREO_ELECTRONICO,
      }),
    };
  }
  const e = await db.expediente.findFirst({ orderBy: { createdAt: "desc" }, select: { numero: true, solicitanteNombre: true, createdAt: true, tramiteTipo: { select: { nombre: true } } } });
  if (e) return { referencia: e.numero, mensaje: mensajeRadicadoTramite({ numero: e.numero, tramite: e.tramiteTipo.nombre, solicitante: e.solicitanteNombre, fecha: e.createdAt }) };
  return { referencia: null, mensaje: mensajeRadicadoTramite({ numero: "Expediente de ejemplo", tramite: "Concesión de aguas superficiales", solicitante: "Solicitante de ejemplo", fecha: new Date() }) };
}

const MAX_ALERTAS_MUESTRA = 8;

const ALERTA_EJEMPLO: Partial<Record<EventoAviso, Omit<Alerta, "evento" | "modulo" | "clave" | "ruta">>> = {
  PQRSD_POR_VENCER: { grupo: "PQRSD", texto: "CDMB-R-2026-000000 — vence el 5 nov · Solicitud de información de ejemplo", urgente: false },
  MEMORANDO_POR_VENCER: { grupo: "Memorandos por responder", texto: "CDMB-I-2026-000000 — plazo hasta el 4 nov · Memorando de ejemplo", urgente: false },
  FLUJO_POR_VENCER: { grupo: "Pasos de flujo", texto: "Objeto de ejemplo — «Revisión jurídica» (Flujo de ejemplo) vence el 4 nov", urgente: false },
  INFORME_ATRASADO: { grupo: "Informes de contratos sin radicar", texto: "Contrato de ejemplo — informe 3 (1 oct – 31 oct) con 1 día(s) de retraso", urgente: false },
  SECOP_SIN_ENLACE: { grupo: "Contratos sin enlace con SECOP II", texto: "Contrato 210-17755-8 — sin enlace con SECOP II desde el 30 nov (proceso CO1.BDOS.11256417)", urgente: false },
  PLAZO_VENCIDO: {
    grupo: "Contratos con el plazo vencido",
    texto: "Contrato 210-17017-8 — plazo vencido el 12 dic: 1 mes(es) aprobados sin pago en SECOP II · Contratista de ejemplo",
    urgente: false,
  },
  FIRMA_SIN_ATENDER: { grupo: "Firmas sin atender", texto: "Firmar: Documento de ejemplo — asignada hace 3 día(s)", urgente: false },
  DISPOSICION_POR_CUMPLIRSE: { grupo: "Entran en disposición final en los próximos 90 días", texto: "R-2026-000000 — el 5 mar · Comunicación de ejemplo", urgente: false },
  CONTRASENA_POR_VENCER: { grupo: "Su contraseña", texto: "Su contraseña de la plataforma vence en 5 día(s): cámbiela desde «Mi cuenta»", urgente: false },
};

async function muestraAlertas(evento: EventoAviso, modulo: ModuloAviso, base: string | null): Promise<Muestra> {
  const fuente = FUENTES_ALERTAS[evento];
  const bandeja = new Bandeja((a) => a.evento === evento && a.modulo === modulo);
  if (fuente) await fuente(bandeja, await contextoAlertas());
  const alertas = [...new Map([...bandeja.porUsuario.values()].flat().map((a) => [a.clave, a])).values()]
    .sort((a, b) => Number(b.urgente) - Number(a.urgente))
    .slice(0, MAX_ALERTAS_MUESTRA);
  if (alertas.length) return { referencia: `${alertas.length} alerta(s) vigentes`, mensaje: mensajeAlertas(alertas, base) };
  const ejemplo = ALERTA_EJEMPLO[evento]!;
  const ruta = evento === "FIRMA_SIN_ATENDER" && esModuloFirma(modulo) ? BUZON_POR_MODULO[modulo] : INICIO_MODULO[modulo];
  return { referencia: null, mensaje: mensajeAlertas([{ ...ejemplo, evento, modulo, clave: "ejemplo", ruta }], base) };
}

async function muestraAdministrador(base: string | null): Promise<Muestra> {
  const alertas = await alertasAdministrador();
  if (alertas.length) return { referencia: `${alertas.length} novedad(es) vigentes`, mensaje: mensajeAdministrador(alertas.slice(0, MAX_ALERTAS_MUESTRA), base) };
  return {
    referencia: null,
    mensaje: mensajeAdministrador(
      [
        { evento: "ADMIN_CORREO", modulo: "PLATAFORMA", clave: "ejemplo-1", grupo: "Direcciones inexistentes", texto: "persona.inexistente@hotmail.com — 5.1.1; se dejó de enviar a esta dirección", ruta: "/admin/correo?tab=mantenimiento", urgente: true },
        { evento: "ADMIN_CORREO", modulo: "PLATAFORMA", clave: "ejemplo-2", grupo: "Cuentas de correo", texto: "La clave vigente de la cuenta de ejemplo vence en 30 día(s); registre una nueva antes de esa fecha", ruta: "/admin/correo?tab=cuentas", urgente: false },
      ],
      base
    ),
  };
}

async function muestraCuentaDominio(): Promise<Muestra> {
  const d = {
    nombre: "Laura Rincón Gómez",
    documento: "1098765432",
    correo: "laura.rincon@gmail.com",
    dependencia: "Subdirección de Evaluación y Control Ambiental - SEYCA",
    fechaInicio: new Date(Date.UTC(2026, 11, 6)),
    fechaFin: new Date(Date.UTC(2027, 5, 6)),
    fechasEstimadas: true,
    plazo: "6 meses",
    cuentaExistente: null,
    expediente: "CDMB-CTO-2026-000006",
    codigoProceso: "CD-CPS-0006-2026",
    objeto: "Apoyo profesional en la evaluación de trámites de concesión de aguas",
    profesional: "Carlos Méndez",
    enlace: null,
  };
  return { referencia: null, mensaje: mensajeCuentaDominio(d, "/contratacion/expedientes") };
}

async function muestraInvitacionOferente(): Promise<Muestra> {
  return {
    referencia: null,
    mensaje: mensajeInvitacionOferente({
      nombre: "Laura Rincón Gómez",
      codigoProceso: "CD-CPS-0006-2026",
      objeto: "Apoyo profesional en la evaluación de trámites de concesión de aguas",
      dependencia: "Subdirección de Evaluación y Control Ambiental - SEYCA",
      profesional: "Carlos Méndez",
    }, "/contratacion/expedientes"),
  };
}

export async function muestraAviso(clave: ClaveMatriz, quien: string, base: string | null): Promise<Muestra> {
  const { modulo, evento } = partirClave(clave);
  const def = definicionAviso(evento);
  if (evento === "ADMIN_CORREO") return muestraAdministrador(base);
  if (def.diario) return muestraAlertas(evento, modulo, base);
  if (def.categoria === "FIRMAS" && esModuloFirma(modulo)) return muestraFirma(evento, modulo, quien);
  if (def.categoria === "EXTERNOS") return muestraExterna(evento);
  if (evento === "SOLICITUD_RADICADA" || evento === "SOLICITUD_DEVUELTA" || evento === "SOLICITUD_ACEPTADA") return muestraSolicitud(evento, quien);
  if (evento === "CUENTA_DOMINIO_SOLICITADA") return muestraCuentaDominio();
  if (evento === "INVITACION_OFERENTE") return muestraInvitacionOferente();
  if (evento === "PROPUESTA_ENVIADA") {
    return { referencia: null, mensaje: mensajePropuestaEnviada({ oferente: "Laura Rincón Gómez", codigoProceso: "CD-CPS-0006-2026", objeto: "Apoyo profesional en la evaluación de trámites de concesión de aguas", observaciones: 1 }, "/contratacion/expedientes") };
  }
  if (evento === "PROPUESTA_DEVUELTA") {
    return { referencia: null, mensaje: mensajePropuestaDevuelta({ oferente: "Laura Rincón Gómez", codigoProceso: "CD-CPS-0006-2026", motivo: "La carta de presentación no está firmada por el oferente." }, "/contratacion/expedientes") };
  }
  if (esEventoInformeMes(evento)) {
    return {
      referencia: null,
      mensaje: mensajeInformeDelMes(
        evento,
        {
          contratista: "Laura Rincón Gómez",
          codigoProceso: "CD-CPS-0006-2026",
          mes: "mes 1 (14 dic – 31 dic 2026)",
          motivo: "Las evidencias no muestran la actividad 3 del contrato.",
          numeroCuenta: "001",
        },
        "/contratacion/expedientes"
      ),
    };
  }
  if (evento === "FLUJO_PASO_ASIGNADO") {
    return {
      referencia: null,
      mensaje: mensajePasoAsignado(
        {
          paso: "Verificar la propuesta del oferente",
          flujo: "Contratación directa CD-CPS con propuesta en GECON (A-BS-PR29)",
          expediente: "CD-CPS-0006-2026",
          objeto: "Apoyo profesional en la evaluación de trámites de concesión de aguas",
          vence: "jueves, 10 de diciembre de 2026",
          quien: "Carlos Méndez",
        },
        "/contratacion/expedientes"
      ),
    };
  }
  return muestraNotificacion(evento);
}

function notaPrueba(clave: ClaveMatriz, referencia: string | null, borrador?: Borrador): string {
  const { modulo, evento } = partirClave(clave);
  const def = definicionAviso(evento);
  const origen = referencia ? `datos de ${escaparHtml(referencia)}` : "datos de ejemplo";
  const version = borrador ? " · borrador sin guardar" : "";
  return `<p style="margin:0 0 14px;padding:6px 10px;border-left:3px solid #FF8623;background:#fff7ed;font-size:12px;color:#7c2d12">Prueba · ${escaparHtml(MODULOS_AVISO[modulo])} · ${escaparHtml(CATEGORIAS_AVISO[def.categoria])}: ${escaparHtml(def.evento)} · ${origen}${version}</p>`;
}

export type ResultadoPrueba = { ok: boolean; mensaje: string };

export async function enviarPruebaAviso(clave: ClaveMatriz, destino: string, solicitante: string, cuentaId?: string, borrador?: Borrador): Promise<ResultadoPrueba> {
  const { modulo, evento } = partirClave(clave);
  if ((await direccionesSuprimidas([destino])).has(destino)) return { ok: false, mensaje: `${destino} está en la lista de supresión por rebote.` };
  const base = urlBasePlataforma((await parametros()).urlPlataforma);
  const [{ mensaje: muestra, referencia }, vigentes] = await Promise.all([muestraAviso(clave, solicitante, base), cargarPlantillas()]);
  const mensaje = prepararCorreo(muestra, vigentes, base, notaPrueba(clave, referencia, borrador), borrador);
  const envio = await prepararEnvio(cuentaId);
  const lote = randomUUID();
  const fila = await db.correoEnviado.create({
    data: { clave: `prueba:${clave}:${Date.now()}`, destinatario: destino, categoria: evento, modulo, asunto: mensaje.asunto.slice(0, 300), envio: lote, intentos: 1, intentadoEn: new Date() },
    select: { id: true },
  });
  const r = envio
    ? await envio.enviar({ para: [destino], asunto: mensaje.asunto, html: mensaje.html, encabezados: { [ENCABEZADO_ENVIO]: lote } })
    : ({ ok: false, mensaje: MENSAJE_SIN_CONFIGURAR } as const);
  await db.correoEnviado.update({
    where: { id: fila.id },
    data: r.ok ? { estado: "ENVIADO", enviadoEn: new Date() } : { estado: "FALLIDO", error: r.mensaje.slice(0, 1000) },
  });
  return r.ok ? { ok: true, mensaje: `Enviada · ${referencia ? `datos de ${referencia}` : "datos de ejemplo"}` } : { ok: false, mensaje: r.mensaje };
}
