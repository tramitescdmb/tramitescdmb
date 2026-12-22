// GECON · Cuenta de dominio del oferente: en cada proceso de prestación de servicios (CD-CPS), el SIC pide a la Mesa de
// Ayuda que cree o reactive la cuenta de dominio del oferente, para que entre a GECON a cargar y firmar su propuesta,
// con las fechas del contrato para ponerle expiración. Primero por la API de GLPI; si GLPI no está configurado o no
// responde, por correo a la Mesa de Ayuda (aviso «Cuenta de dominio» de la matriz de Administración → Correo y
// MESA_AYUDA_CORREO en la VM).
//
// Cuándo (especificación de GECON, paso 13): al publicarse la invitación a presentar propuesta, es decir, cuando el
// profesional líder completa ese paso del flujo. También se puede pedir antes desde el expediente, o reintentar si
// falló. Las fechas son las previstas en los estudios previos (inicio y fin registrados en el expediente); si aún no
// están, se estiman desde ese día con el plazo del RT. Una vez pedida no se repite. Queda en el historial.

import { db } from "@/lib/db";
import { claveMatriz, correoValido, enviarAvisos, escaparHtml, parametros, urlBasePlataforma, type Mensaje } from "@/lib/avisos-correo";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { resumirObjeto, rutaExpedienteContractual, rutaPropuesta } from "@/lib/gecon-solicitudes-avisos";
import { configGlpi, crearCasoGlpi, ErrorGlpi, type ConfigGlpi } from "@/lib/glpi";
import { esSuPropioContrato, puedeEditarDatosContrato, type PermisosUsuario } from "@/lib/permisos";
import { esServidorDesignado, finEstimado, leerPlazo, soloFecha } from "@/lib/gecon-solicitud";
import { fechaArchivoColombia, formatearFechaLarga } from "@/lib/fecha";

/** Comienzo del título del caso: la regla de negocio de GLPI lo asigna a «1. SOPORTE TI» por este texto. */
export const PREFIJO_CASO_CUENTA = "[SIC] Cuenta de dominio";
export const EVENTO_CUENTA_PEDIDA = "CUENTA_DOMINIO_SOLICITADA";
export const EVENTO_CUENTA_NO_PEDIDA = "CUENTA_DOMINIO_NO_SOLICITADA";
const CAUSAL_CPS = "SERVICIOS_PROFESIONALES_APOYO";

export type DatosCuentaDominio = {
  nombre: string;
  documento: string;
  correo: string | null;
  dependencia: string | null;
  fechaInicio: Date | null;
  fechaFin: Date | null;
  /** true si las fechas salen del plazo del RT (aún no están las del contrato). */
  fechasEstimadas: boolean;
  plazo: string | null;
  /** Correo de la cuenta que ya tiene en el SIC, si la tiene. */
  cuentaExistente: string | null;
  expediente: string;
  codigoProceso: string | null;
  objeto: string;
  profesional: string | null;
  enlace: string | null;
};

export function tituloCasoCuenta(d: Pick<DatosCuentaDominio, "nombre" | "documento">): string {
  return `${PREFIJO_CASO_CUENTA} para contratista: ${d.nombre} (${d.documento})`;
}

/** Fecha sin hora, en letras: «06 de diciembre de 2026». */
export function fechaCaso(d: Date | null): string {
  return d ? formatearFechaLarga(d) : "por definir";
}

/** Fechas del caso: las previstas del contrato si ya están; si no, desde `desde` (el día del pedido) más el plazo del RT. */
export function fechasDelCaso(
  contrato: { fechaInicio: Date | null; fechaFinEstimada: Date | null },
  plazo: string | null,
  desde: Date = new Date()
): { fechaInicio: Date | null; fechaFin: Date | null; fechasEstimadas: boolean } {
  if (contrato.fechaInicio && contrato.fechaFinEstimada) return { fechaInicio: contrato.fechaInicio, fechaFin: contrato.fechaFinEstimada, fechasEstimadas: false };
  const [y, m, d] = fechaArchivoColombia(desde).split("-").map(Number);
  const inicio = soloFecha(y, m, d);
  const leido = leerPlazo(plazo);
  return { fechaInicio: inicio, fechaFin: leido ? finEstimado(inicio, leido) : null, fechasEstimadas: true };
}

export function contenidoCasoCuenta(d: DatosCuentaDominio): string {
  const p = (t: string) => `<p>${t}</p>`;
  const e = escaparHtml;
  const estimada = d.fechasEstimadas ? " (estimada con el plazo del RT)" : "";
  return [
    p(`El SIC solicita ${d.cuentaExistente ? "reactivar" : "crear"} la cuenta de dominio del oferente invitado a presentar propuesta en un proceso de prestación de servicios, para que entre a GECON a cargar y firmar su propuesta.`),
    p(`<strong>Nombre completo:</strong> ${e(d.nombre)}<br><strong>Documento:</strong> ${e(d.documento)}<br><strong>Correo personal:</strong> ${d.correo ? e(d.correo) : "no registrado"}<br><strong>Dependencia:</strong> ${d.dependencia ? e(d.dependencia) : "—"}`),
    p(
      `<strong>Fecha de inicio:</strong> ${fechaCaso(d.fechaInicio)}${estimada}<br><strong>Fecha de finalización:</strong> ${fechaCaso(d.fechaFin)}${estimada}` +
        (d.fechasEstimadas && d.plazo ? `<br><strong>Plazo del RT:</strong> ${e(d.plazo)}` : "")
    ),
    p(d.fechaFin ? `Ponga a la cuenta fecha de expiración el ${fechaCaso(d.fechaFin)}.` : "Ponga a la cuenta la fecha de expiración cuando se conozca el fin del contrato."),
    d.cuentaExistente ? p(`Ya tiene cuenta en el SIC (${e(d.cuentaExistente)}): reactívela si está deshabilitada y actualice su fecha de expiración.`) : "",
    p(`Al crear la cuenta, registre el documento sin puntos (<strong>${e(d.documento)}</strong>) en el campo «ID de empleado» (employeeID) del directorio activo: con él, el SIC vincula la cuenta con el contratista.`),
    p(
      [
        `<strong>Expediente:</strong> ${e(d.expediente)}${d.codigoProceso ? ` · <strong>Proceso:</strong> ${e(d.codigoProceso)}` : ""}`,
        d.objeto.trim() ? `<strong>Objeto:</strong> ${e(resumirObjeto(d.objeto))}` : "",
        d.profesional ? `<strong>Profesional líder (Oficina de Contratación):</strong> ${e(d.profesional)}` : "",
      ]
        .filter(Boolean)
        .join("<br>")
    ),
    d.enlace ? p(`Expediente en el SIC: <a href="${e(d.enlace)}">${e(d.enlace)}</a>`) : "",
  ].join("");
}

export function mensajeCuentaDominio(d: DatosCuentaDominio, ruta: string): Mensaje {
  return componerMensaje(
    "CUENTA_DOMINIO_SOLICITADA",
    {
      NOMBRE: d.nombre,
      DOCUMENTO: d.documento,
      CORREO: d.correo ?? "no registrado",
      DEPENDENCIA: d.dependencia ?? "",
      FECHA_INICIO: fechaCaso(d.fechaInicio),
      FECHA_FIN: fechaCaso(d.fechaFin),
      ESTIMADAS: d.fechasEstimadas ? "sí" : "",
      PLAZO: d.fechasEstimadas ? (d.plazo ?? "") : "",
      CUENTA_EXISTENTE: d.cuentaExistente ?? "",
      EXPEDIENTE: d.expediente,
      CODIGO_PROCESO: d.codigoProceso ?? "",
      PROFESIONAL: d.profesional ?? "",
    },
    ruta
  );
}

export function correoMesaAyuda(env: Record<string, string | undefined> = process.env): string | null {
  const c = env.MESA_AYUDA_CORREO?.trim().toLowerCase();
  return correoValido(c) ? c : null;
}

/** Pide la cuenta quien gestiona el expediente (profesional líder, Jefe de la Oficina de Contratación) o el Servidor designado. */
export function puedePedirCuentaDominio(p: PermisosUsuario, expediente: { id: string; contratistaId?: string | null }): boolean {
  if (esSuPropioContrato(p, expediente)) return false;
  return puedeEditarDatosContrato(p, expediente) || esServidorDesignado(p);
}

export type EstadoCuentaDominio =
  | { aplica: false; motivo: string }
  | { aplica: true; pedida: { detalle: string; fecha: Date } | null; ultimoFallo: { detalle: string; fecha: Date } | null };

type ExpedienteParaCuenta = { cerrado: boolean; causalContratacionDirecta: string | null; contratistaId: string | null };

/** Por qué no se pide la cuenta en este expediente, o null si se pide (todo contrato nuevo CD-CPS con contratista). */
function motivoNoAplica(exp: ExpedienteParaCuenta): string | null {
  if (exp.causalContratacionDirecta !== CAUSAL_CPS) return "La cuenta de dominio se pide en los contratos de prestación de servicios (CD-CPS).";
  if (exp.cerrado) return "El expediente está cerrado.";
  if (!exp.contratistaId) return "El expediente no tiene contratista.";
  return null;
}

export async function estadoCuentaDominio(expedienteId: string): Promise<EstadoCuentaDominio> {
  const exp = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      cerrado: true,
      causalContratacionDirecta: true,
      contratistaId: true,
      eventos: {
        where: { tipo: { in: [EVENTO_CUENTA_PEDIDA, EVENTO_CUENTA_NO_PEDIDA] } },
        orderBy: { createdAt: "desc" },
        select: { tipo: true, detalle: true, createdAt: true },
      },
    },
  });
  if (!exp) return { aplica: false, motivo: "El expediente no existe." };
  const pedida = exp.eventos.find((e) => e.tipo === EVENTO_CUENTA_PEDIDA);
  const motivo = motivoNoAplica(exp);
  if (motivo && !pedida) return { aplica: false, motivo };
  const fallo = exp.eventos.find((e) => e.tipo === EVENTO_CUENTA_NO_PEDIDA);
  return {
    aplica: true,
    pedida: pedida ? { detalle: pedida.detalle ?? "", fecha: pedida.createdAt } : null,
    ultimoFallo: !pedida && fallo ? { detalle: fallo.detalle ?? "", fecha: fallo.createdAt } : null,
  };
}

export type ResultadoCuentaDominio =
  | { estado: "PEDIDA_GLPI"; caso: number; mensaje: string }
  | { estado: "PEDIDA_CORREO"; correo: string; mensaje: string }
  | { estado: "YA_PEDIDA" | "NO_APLICA" | "FALLIDA"; mensaje: string };

// Un pedido a la vez por expediente (la plataforma corre en un solo proceso en la VM).
const enCurso = new Set<string>();

type Dependencias = { glpi: ConfigGlpi | null; correo: string | null; crearCaso: typeof crearCasoGlpi };

/**
 * Pide la cuenta de dominio del contratista del expediente a la Mesa de Ayuda y lo deja en el historial.
 * `usuarioId` null = la pidió el SIC al aceptar la solicitud.
 */
export async function pedirCuentaDominio(
  expedienteId: string,
  usuarioId: string | null,
  dep: Dependencias = { glpi: configGlpi(), correo: correoMesaAyuda(), crearCaso: crearCasoGlpi }
): Promise<ResultadoCuentaDominio> {
  if (enCurso.has(expedienteId)) return { estado: "YA_PEDIDA", mensaje: "La cuenta de dominio se está pidiendo en este momento." };
  enCurso.add(expedienteId);
  try {
    return await pedir(expedienteId, usuarioId, dep);
  } finally {
    enCurso.delete(expedienteId);
  }
}

async function pedir(expedienteId: string, usuarioId: string | null, dep: Dependencias): Promise<ResultadoCuentaDominio> {
  const exp = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      numero: true,
      codigoProceso: true,
      objeto: true,
      cerrado: true,
      eliminado: true,
      esSolicitud: true,
      causalContratacionDirecta: true,
      contratistaId: true,
      fechaInicio: true,
      fechaFinEstimada: true,
      dependenciaSolicitante: { select: { nombre: true } },
      solicitud: { select: { plazo: true, oferenteCorreo: true } },
      contratista: { select: { nombreORazonSocial: true, identificacion: true, contactoEmail: true, usuario: { select: { email: true } } } },
      asignados: { orderBy: { asignadoEn: "asc" }, select: { usuario: { select: { nombre: true } } } },
      eventos: { where: { tipo: EVENTO_CUENTA_PEDIDA }, take: 1, select: { detalle: true } },
    },
  });
  if (!exp || exp.eliminado || exp.esSolicitud) return { estado: "NO_APLICA", mensaje: "El expediente no existe." };
  if (exp.eventos.length > 0) return { estado: "YA_PEDIDA", mensaje: exp.eventos[0].detalle ?? "La cuenta de dominio ya se pidió." };
  const motivo = motivoNoAplica(exp);
  if (motivo || !exp.contratista) return { estado: "NO_APLICA", mensaje: motivo ?? "El expediente no tiene contratista." };

  const c = exp.contratista;
  const cuentaExistente =
    c.usuario?.email ?? (await db.usuario.findFirst({ where: { cedulaONit: c.identificacion, activo: true }, select: { email: true } }))?.email ?? null;
  const base = urlBasePlataforma((await parametros()).urlPlataforma);
  const ruta = rutaExpedienteContractual(expedienteId);
  const plazo = exp.solicitud?.plazo ?? null;
  const datos: DatosCuentaDominio = {
    nombre: c.nombreORazonSocial,
    documento: c.identificacion,
    correo: exp.solicitud?.oferenteCorreo ?? c.contactoEmail ?? null,
    dependencia: exp.dependenciaSolicitante?.nombre ?? null,
    ...fechasDelCaso(exp, plazo),
    plazo,
    cuentaExistente,
    expediente: exp.numero,
    codigoProceso: exp.codigoProceso,
    objeto: exp.objeto ?? "",
    profesional: exp.asignados.map((a) => a.usuario.nombre).join(", ") || null,
    enlace: base ? `${base}${ruta}` : null,
  };
  const quien = `${datos.nombre} (${datos.documento})`;
  const fallos: string[] = [];

  if (dep.glpi) {
    try {
      const { id } = await dep.crearCaso({ titulo: tituloCasoCuenta(datos), contenido: contenidoCasoCuenta(datos) }, dep.glpi);
      const mensaje = `Caso n.º ${id} abierto en la Mesa de Ayuda (GLPI) para la cuenta de dominio de ${quien}.`;
      await registrar(expedienteId, EVENTO_CUENTA_PEDIDA, mensaje, usuarioId);
      return { estado: "PEDIDA_GLPI", caso: id, mensaje };
    } catch (e) {
      fallos.push(e instanceof ErrorGlpi ? e.message : "GLPI respondió con un error inesperado.");
      if (!(e instanceof ErrorGlpi)) console.error("Caso de cuenta de dominio en GLPI falló:", e);
    }
  } else {
    fallos.push("GLPI no está configurado en la plataforma.");
  }

  if (dep.correo) {
    const { activos } = await parametros();
    if (!activos.has(claveMatriz("GECON", "CUENTA_DOMINIO_SOLICITADA"))) {
      fallos.push("El aviso «Cuenta de dominio para un contratista» está apagado en Administración → Correo.");
    } else {
      const enviados = await enviarAvisos([
        {
          ...mensajeCuentaDominio(datos, ruta),
          evento: "CUENTA_DOMINIO_SOLICITADA",
          modulo: "GECON",
          clave: `cuenta-dominio:${expedienteId}:${Date.now()}`,
          correos: [dep.correo],
        },
      ]);
      if (enviados > 0) {
        const mensaje = `Cuenta de dominio de ${quien} pedida por correo a la Mesa de Ayuda (${dep.correo}). ${fallos.join(" ")}`.trim();
        await registrar(expedienteId, EVENTO_CUENTA_PEDIDA, mensaje, usuarioId);
        return { estado: "PEDIDA_CORREO", correo: dep.correo, mensaje };
      }
      fallos.push(`El correo a ${dep.correo} no salió (ver Administración → Correo).`);
    }
  } else {
    fallos.push("No hay correo de la Mesa de Ayuda configurado.");
  }

  const mensaje = `No se pudo pedir la cuenta de dominio de ${quien}. ${fallos.join(" ")}`;
  await registrar(expedienteId, EVENTO_CUENTA_NO_PEDIDA, mensaje, usuarioId);
  return { estado: "FALLIDA", mensaje };
}

async function registrar(expedienteId: string, tipo: string, detalle: string, usuarioId: string | null) {
  await db.eventoContratacion.create({ data: { expedienteId, tipo, detalle: detalle.slice(0, 2000), usuarioId } });
}

/** Paso del flujo CD-CPS en que se publica la invitación a presentar propuesta (A-BS-PR29, act. 13 y 14). */
export function esPasoDeInvitacion(nombrePaso: string, resultado: string | null): boolean {
  const n = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  return /publicar la invitacion/.test(n(nombrePaso)) || /invitacion publicada/.test(n(resultado ?? ""));
}

export const EVENTO_INVITACION_AVISADA = "INVITACION_AVISADA";

export type DatosInvitacionOferente = {
  nombre: string;
  codigoProceso: string;
  objeto: string;
  dependencia: string | null;
  profesional: string | null;
};

/**
 * Hasta el número de contrato (paso 19 del levantamiento) todo el proceso va en GECON y en SECOP II aún no hay nada: el
 * correo invita a ver la invitación en GECON, con la cuenta que entrega TI.
 */
export function mensajeInvitacionOferente(d: DatosInvitacionOferente, ruta: string): Mensaje {
  return componerMensaje(
    "INVITACION_OFERENTE",
    {
      NOMBRE: d.nombre,
      CODIGO_PROCESO: d.codigoProceso,
      OBJETO: d.objeto.trim() ? resumirObjeto(d.objeto) : "",
      DEPENDENCIA: d.dependencia ?? "",
      PROFESIONAL: d.profesional ?? "",
    },
    ruta
  );
}

/**
 * Especificación de GECON, paso 13: publicada la invitación, se avisa al oferente por correo y se le dice que TI le
 * entregará su cuenta. Sale si el aviso «Invitación al oferente» está activo en Administración → Correo; una sola vez.
 */
export async function avisarInvitacionAlOferente(expedienteId: string, usuarioId: string): Promise<string | null> {
  const exp = await db.expedienteContractual.findUnique({
    where: { id: expedienteId },
    select: {
      codigoProceso: true,
      numero: true,
      objeto: true,
      causalContratacionDirecta: true,
      dependenciaSolicitante: { select: { nombre: true } },
      solicitud: { select: { oferenteCorreo: true, oferenteNombre: true } },
      contratista: { select: { nombreORazonSocial: true, contactoEmail: true } },
      asignados: { orderBy: { asignadoEn: "asc" }, select: { usuario: { select: { nombre: true } } } },
      eventos: { where: { tipo: EVENTO_INVITACION_AVISADA }, take: 1, select: { id: true } },
    },
  });
  if (!exp || exp.causalContratacionDirecta !== CAUSAL_CPS || exp.eventos.length > 0) return null;
  const correo = exp.solicitud?.oferenteCorreo ?? exp.contratista?.contactoEmail ?? null;
  const nombre = exp.contratista?.nombreORazonSocial ?? exp.solicitud?.oferenteNombre ?? null;
  if (!correo || !correoValido(correo) || !nombre) return null;
  const { activos } = await parametros();
  if (!activos.has(claveMatriz("GECON", "INVITACION_OFERENTE"))) return null;
  const enviados = await enviarAvisos([
    {
      ...mensajeInvitacionOferente({
        nombre,
        codigoProceso: exp.codigoProceso ?? exp.numero,
        objeto: exp.objeto ?? "",
        dependencia: exp.dependenciaSolicitante?.nombre ?? null,
        profesional: exp.asignados.map((a) => a.usuario.nombre).join(", ") || null,
      }, rutaPropuesta(expedienteId)),
      evento: "INVITACION_OFERENTE",
      modulo: "GECON",
      clave: `invitacion-oferente:${expedienteId}`,
      correos: [correo],
    },
  ]);
  if (enviados === 0) return null;
  const detalle = `Invitación avisada por correo al oferente (${correo}), con el aviso de que TI le entregará su cuenta.`;
  await registrar(expedienteId, EVENTO_INVITACION_AVISADA, detalle, usuarioId);
  return detalle;
}

/**
 * Tras completar un paso del flujo de un contrato: si fue la publicación de la invitación, pide la cuenta de dominio del
 * oferente a la Mesa de Ayuda y le avisa la invitación (cada cosa una sola vez). No falla el avance del flujo.
 */
export async function alPublicarInvitacion(
  expedienteId: string,
  usuarioId: string
): Promise<{ cuenta: ResultadoCuentaDominio; aviso: string | null } | null> {
  const ultimo = await db.pasoEjecutado.findFirst({
    where: { instancia: { expedienteContractualId: expedienteId } },
    orderBy: { completadoEn: "desc" },
    select: { resultado: true, paso: { select: { nombre: true } } },
  });
  if (!ultimo || !esPasoDeInvitacion(ultimo.paso.nombre, ultimo.resultado)) return null;
  const cuenta = await pedirCuentaDominio(expedienteId, usuarioId);
  const aviso = await avisarInvitacionAlOferente(expedienteId, usuarioId).catch((e) => {
    console.error("Aviso de la invitación al oferente falló:", e);
    return null;
  });
  return { cuenta, aviso };
}
