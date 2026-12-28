import { randomUUID } from "crypto";
import { after } from "next/server";
import type { EstadoCorreo } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { correoConfigurado, prepararEnvio, type ResultadoEnvio } from "@/lib/correo-microsoft";
import type { ClavePlantilla, Valores } from "@/lib/plantillas-correo-base";
import { cargarPlantillas, prepararCorreo, SIN_PERSONALIZAR, type PlantillasVigentes } from "@/lib/plantillas-correo";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { aplazarHasta, type JornadaAvisos } from "@/lib/jornada-avisos";

export type ModuloAviso = "TRAMITES" | "GECON" | "SGDEA" | "MEMORANDOS" | "PLATAFORMA";

export const MODULOS_AVISO: Record<ModuloAviso, string> = {
  TRAMITES: "Trámites ambientales",
  GECON: "GECON",
  SGDEA: "SGDEA",
  MEMORANDOS: "Memorandos",
  PLATAFORMA: "Administración de la plataforma",
};

export type CategoriaAviso = "FIRMAS" | "EXPEDIENTES" | "SOLICITUDES" | "VISITAS" | "CONCEPTOS" | "VENCIMIENTOS" | "EXTERNOS" | "ADMINISTRACION";

export const CATEGORIAS_AVISO: Record<CategoriaAviso, string> = {
  FIRMAS: "Firmas y vistos buenos",
  EXPEDIENTES: "Asignación de expedientes",
  SOLICITUDES: "Solicitudes de contratación",
  VISITAS: "Visitas técnicas",
  CONCEPTOS: "Conceptos técnicos",
  VENCIMIENTOS: "Alertas de vencimiento",
  EXTERNOS: "Ciudadanos y solicitantes",
  ADMINISTRACION: "Correo institucional",
};

export const HORA_ALERTAS = "al iniciar la jornada hábil";
export const HORA_MANTENIMIENTO = "7:00 a. m.";

type DefinicionAviso = {
  categoria: CategoriaAviso;
  modulos: readonly ModuloAviso[];
  evento: string;
  destinatarios: string;
  plataforma: string;
  diario?: string;
};

const MODULOS_FIRMA = ["TRAMITES", "GECON", "SGDEA"] as const;
/** Firmas con aviso propio: Memorandos es un módulo aparte del SGDEA (sus avisos no se mezclan). */
const MODULOS_AVISO_FIRMA = [...MODULOS_FIRMA, "MEMORANDOS"] as const;

export const EVENTOS_AVISO = {
  FIRMA_SOLICITADA: {
    categoria: "FIRMAS",
    modulos: MODULOS_AVISO_FIRMA,
    evento: "Se solicita firmar o dar visto bueno a un documento",
    destinatarios: "Persona asignada",
    plataforma: "Buzón de firmas",
  },
  FIRMA_RECORDADA: {
    categoria: "FIRMAS",
    modulos: MODULOS_AVISO_FIRMA,
    evento: "Un firmante posterior recuerda una firma pendiente",
    destinatarios: "Firmante con turno anterior",
    plataforma: "Buzón de firmas · campana",
  },
  FIRMA_RECHAZADA: {
    categoria: "FIRMAS",
    modulos: MODULOS_AVISO_FIRMA,
    evento: "Se rechaza una firma o un visto bueno",
    destinatarios: "Quien cargó o proyectó el documento",
    plataforma: "Avisos de rechazo",
  },
  EXPEDIENTE_ASIGNADO: {
    categoria: "EXPEDIENTES",
    modulos: ["TRAMITES"],
    evento: "Se asigna un expediente de trámite a una persona",
    destinatarios: "Persona asignada",
    plataforma: "Campana · Mis pendientes",
  },
  SOLICITUD_RADICADA: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "La Unidad Gestora radica una solicitud de prestación de servicios, o la radica de nuevo tras una devolución",
    destinatarios: "Servidores designados de la Oficina de Contratación",
    plataforma: "Prestación de servicios · insignia del menú",
  },
  SOLICITUD_DEVUELTA: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "La Oficina de Contratación devuelve una solicitud a la Unidad Gestora",
    destinatarios: "Quien creó la solicitud",
    plataforma: "Prestación de servicios · insignia del menú",
  },
  SOLICITUD_ACEPTADA: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "La Oficina de Contratación acepta una solicitud, la numera y la reparte",
    destinatarios: "Quien creó la solicitud y el profesional líder asignado",
    plataforma: "Expedientes · A mi cargo",
  },
  INVITACION_OFERENTE: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "Al publicarse la invitación a presentar propuesta (CD-CPS), se avisa al oferente y se le dice que TI le entregará su cuenta",
    destinatarios: "Oferente (correo personal de la solicitud)",
    plataforma: "Historial del expediente",
  },
  FLUJO_PASO_ASIGNADO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "Un paso del flujo de un expediente contractual llega a alguien (Paso 4)",
    destinatarios: "Responsables del paso: personal asignado, supervisor, persona asignada a mano o, si es de un rol de GECON, quienes tienen ese rol",
    plataforma: "Pasos de flujo a su cargo",
  },
  PROPUESTA_ENVIADA: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "El oferente envía su propuesta firmada y la aceptación de sus documentos (pasos 14 y 15)",
    destinatarios: "Servidores designados de la Oficina de Contratación",
    plataforma: "Pasos de flujo a su cargo",
  },
  PROPUESTA_DEVUELTA: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "El abogado devuelve la propuesta al oferente con observaciones (paso 16)",
    destinatarios: "Oferente (correo personal) y quien creó la solicitud (Unidad Gestora)",
    plataforma: "Portal del oferente · Historial del expediente",
  },
  INFORME_MES_ENVIADO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "El contratista envía el informe del mes de un contrato de prestación de servicios (pago mensual)",
    destinatarios: "Supervisor del contrato",
    plataforma: "Informe del mes · Historial del expediente",
  },
  INFORME_MES_DEVUELTO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "El supervisor devuelve el informe del mes al contratista, con el motivo",
    destinatarios: "Contratista",
    plataforma: "Informe del mes · Historial del expediente",
  },
  INFORME_MES_REVISADO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "El supervisor revisa el informe del mes: sigue la Unidad Gestora con el acta de pago parcial y el documento equivalente",
    destinatarios: "Unidad Gestora de la dependencia y contratista",
    plataforma: "Informe del mes · Historial del expediente",
  },
  INFORME_MES_APROBADO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "El Subdirector aprueba el pago del mes al firmar el acta de recibo y pago parcial: sigue SECOP II",
    destinatarios: "Contratista, supervisor del contrato y Unidad Gestora de la dependencia",
    plataforma: "Informe del mes · Historial del expediente",
  },
  INFORME_MES_RECHAZADO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "El Subdirector rechaza el pago del mes, con el motivo: el informe vuelve al contratista",
    destinatarios: "Contratista y supervisor del contrato",
    plataforma: "Informe del mes · Historial del expediente",
  },
  INFORME_MES_PAGADO: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "La cuenta de cobro del mes queda pagada: SECOP II la marca pagada (GECON lo ve al sincronizar, cada noche) o Tesorería la marca en GECON si el contrato no está enlazado",
    destinatarios: "Contratista y supervisor del contrato",
    plataforma: "Informe del mes · Historial del expediente",
  },
  INFORME_MES_POR_PAGAR: {
    categoria: "EXPEDIENTES",
    modulos: ["GECON"],
    evento: "El Subdirector aprueba el pago del mes: la cuenta entra a «Cuentas por pagar» de Tesorería",
    destinatarios: "Personas con el rol Tesorería de GECON",
    plataforma: "Prestación de servicios → Cuentas por pagar · Informe del mes",
  },
  CUENTA_DOMINIO_SOLICITADA: {
    categoria: "SOLICITUDES",
    modulos: ["GECON"],
    evento: "Al publicarse la invitación, el SIC pide a la Mesa de Ayuda la cuenta de dominio del oferente (solo si GLPI no responde)",
    destinatarios: "Correo de la Mesa de Ayuda (MESA_AYUDA_CORREO en la VM)",
    plataforma: "Historial del expediente",
  },
  VISITA_SIN_PROGRAMAR: {
    categoria: "VISITAS",
    modulos: ["TRAMITES"],
    evento: "Un expediente llega a un paso que requiere visita técnica",
    destinatarios: "Planificadores del trámite",
    plataforma: "Campana",
  },
  VISITA_NO_REALIZADA: {
    categoria: "VISITAS",
    modulos: ["TRAMITES"],
    evento: "Una visita no se realizó y debe reprogramarse",
    destinatarios: "Planificadores del trámite",
    plataforma: "Campana",
  },
  VISITA_PROGRAMADA: {
    categoria: "VISITAS",
    modulos: ["TRAMITES"],
    evento: "Se programa una visita o se agrega a alguien al equipo",
    destinatarios: "Profesional y equipo de la visita",
    plataforma: "Campana · calendario",
  },
  VISITA_REPROGRAMADA: {
    categoria: "VISITAS",
    modulos: ["TRAMITES"],
    evento: "Se cambia la fecha, hora o lugar de una visita",
    destinatarios: "Profesional y equipo de la visita",
    plataforma: "Campana · calendario",
  },
  VISITA_CANCELADA: {
    categoria: "VISITAS",
    modulos: ["TRAMITES"],
    evento: "Se cancela una visita",
    destinatarios: "Profesional y equipo de la visita",
    plataforma: "Campana · calendario",
  },
  CONCEPTO_POR_ELABORAR: {
    categoria: "CONCEPTOS",
    modulos: ["TRAMITES"],
    evento: "El expediente llega al paso de concepto técnico",
    destinatarios: "Personal asignado al expediente",
    plataforma: "Campana",
  },
  CONCEPTO_EN_REVISION: {
    categoria: "CONCEPTOS",
    modulos: ["TRAMITES"],
    evento: "Un concepto se envía a revisión",
    destinatarios: "Planificadores del trámite",
    plataforma: "Campana",
  },
  CONCEPTO_DEVUELTO: {
    categoria: "CONCEPTOS",
    modulos: ["TRAMITES"],
    evento: "Un concepto se devuelve o se reabre para corrección",
    destinatarios: "Quienes elaboran el concepto",
    plataforma: "Campana",
  },
  CONCEPTO_FIRMADO: {
    categoria: "CONCEPTOS",
    modulos: ["TRAMITES"],
    evento: "Todo el equipo firmó el concepto",
    destinatarios: "Profesional, equipo y quien finalizó",
    plataforma: "Campana",
  },
  CONCEPTO_RECHAZADO: {
    categoria: "CONCEPTOS",
    modulos: ["TRAMITES"],
    evento: "Se rechaza la firma de un concepto",
    destinatarios: "Profesional, equipo y quien finalizó",
    plataforma: "Campana",
  },
  PQRSD_POR_VENCER: {
    categoria: "VENCIMIENTOS",
    modulos: ["SGDEA"],
    evento: "PQRSD a 3 días hábiles o menos de vencer, o vencida",
    destinatarios: "Funcionario asignado; si no hay, quienes reparten",
    plataforma: "Mi trabajo · inicio",
    diario: HORA_ALERTAS,
  },
  MEMORANDO_POR_VENCER: {
    categoria: "VENCIMIENTOS",
    modulos: ["MEMORANDOS"],
    evento: "Memorando a 1 día hábil o menos de su plazo, o vencido",
    destinatarios: "Destinatarios del memorando",
    plataforma: "Memorandos · inicio",
    diario: HORA_ALERTAS,
  },
  FLUJO_POR_VENCER: {
    categoria: "VENCIMIENTOS",
    modulos: MODULOS_FIRMA,
    evento: "Paso de flujo a 1 día hábil o menos de su término, o vencido",
    destinatarios: "Responsable personal del paso y, en GECON, las personas con el rol del paso (no dependencias ni cargos del SGDEA)",
    plataforma: "Tareas del flujo",
    diario: HORA_ALERTAS,
  },
  INFORME_ATRASADO: {
    categoria: "VENCIMIENTOS",
    modulos: ["GECON"],
    evento: "Informe o evidencias del período sin radicar (al día 1 y al día 10 de retraso)",
    destinatarios: "Contratista y supervisores",
    plataforma: "Panel GECON · inicio",
    diario: HORA_ALERTAS,
  },
  PLAZO_VENCIDO: {
    categoria: "VENCIMIENTOS",
    modulos: ["GECON"],
    evento: "Se venció el plazo de un contrato de prestación de servicios (CD-CPS): una vez, al día siguiente, con lo que falta para pasar a Postcontractual",
    destinatarios: "Supervisores, Unidad Gestora de la dependencia y Jefe de Contratación",
    plataforma: "Ficha del expediente",
    diario: HORA_ALERTAS,
  },
  SECOP_SIN_ENLACE: {
    categoria: "VENCIMIENTOS",
    modulos: ["GECON"],
    evento: "Contrato sin enlace con SECOP II: cada día, desde «Contrato aceptado y aprobado» hasta que GECON tenga el número del contrato en SECOP II",
    destinatarios: "Personal asignado del expediente y Servidores designados",
    plataforma: "Panel GECON · Pendientes",
    diario: HORA_ALERTAS,
  },
  FIRMA_SIN_ATENDER: {
    categoria: "VENCIMIENTOS",
    modulos: MODULOS_AVISO_FIRMA,
    evento: "Firma o visto bueno sin atender a los 3 y a los 10 días de llegarle el turno",
    destinatarios: "Persona asignada; también quien solicitó la firma y quienes ya firmaron el documento",
    plataforma: "Buzón de firmas",
    diario: HORA_ALERTAS,
  },
  PQRSD_RADICADO: {
    categoria: "EXTERNOS",
    modulos: ["SGDEA"],
    evento: "Se radica una PQRSD (web o ventanilla)",
    destinatarios: "Ciudadano, si dejó correo",
    plataforma: "—",
  },
  PQRSD_RESPUESTA: {
    categoria: "EXTERNOS",
    modulos: ["SGDEA"],
    evento: "Se despacha el oficio que responde una PQRSD",
    destinatarios: "Ciudadano, si dejó correo",
    plataforma: "—",
  },
  TRAMITE_RADICADO: {
    categoria: "EXTERNOS",
    modulos: ["TRAMITES"],
    evento: "Se radica un expediente de trámite",
    destinatarios: "Solicitante, si tiene correo",
    plataforma: "—",
  },
  DISPOSICION_POR_CUMPLIRSE: {
    categoria: "VENCIMIENTOS",
    modulos: ["SGDEA"],
    evento:
      "Documentos que cumplen su tiempo de retención: entran en disposición final en los próximos 90 días, ya están listos para disposición o deben transferirse al archivo central (físicos y electrónicos)",
    destinatarios: "Administradores de archivo",
    plataforma: "Disposición final",
    diario: HORA_ALERTAS,
  },
  CONTRASENA_POR_VENCER: {
    categoria: "VENCIMIENTOS",
    modulos: ["PLATAFORMA"],
    evento: "Contraseña de una cuenta local a 7 días o menos de vencer, o vencida (según la vigencia de Administración → Seguridad)",
    destinatarios: "Titular de la cuenta",
    plataforma: "Mi cuenta · ficha del usuario",
    diario: HORA_ALERTAS,
  },
  FALLA_CRITICA: {
    categoria: "ADMINISTRACION",
    modulos: ["PLATAFORMA"],
    evento: "Falla crítica: una operación del sistema falla a mitad de camino y se revierte (queda en la bitácora como error de ejecución)",
    destinatarios: "Administradores del sistema, administradores de archivo y el correo de alertas del sistema",
    plataforma: "Tablero · panel Sistema · bitácora",
  },
  CUENTA_BLOQUEADA: {
    categoria: "ADMINISTRACION",
    modulos: ["PLATAFORMA"],
    evento: "Una cuenta queda bloqueada por exceder los intentos fallidos de inicio de sesión",
    destinatarios: "Administradores del sistema y el correo de alertas del sistema",
    plataforma: "Usuarios · bitácora de seguridad",
  },
  ADMIN_CORREO: {
    categoria: "ADMINISTRACION",
    modulos: ["PLATAFORMA"],
    evento: "Direcciones inexistentes, envíos descartados y claves del correo por vencer",
    destinatarios: "Administradores del sistema",
    plataforma: "Correo institucional",
    diario: HORA_MANTENIMIENTO,
  },
} satisfies Record<string, DefinicionAviso>;

export type EventoAviso = keyof typeof EVENTOS_AVISO;

/** Categorías que salen siempre: avisos al administrador y correos a ciudadanos y solicitantes. */
const CATEGORIAS_SIN_JORNADA: readonly CategoriaAviso[] = ["ADMINISTRACION", "EXTERNOS"];

/** Los demás avisos (a funcionarios y contratistas) salen solo en días hábiles y dentro de la jornada laboral. */
export function respetaJornada(evento: string): boolean {
  const def = (EVENTOS_AVISO as Record<string, DefinicionAviso | undefined>)[evento];
  return !def || !CATEGORIAS_SIN_JORNADA.includes(def.categoria);
}

export const EVENTOS_CON_JORNADA = (Object.keys(EVENTOS_AVISO) as EventoAviso[]).filter(respetaJornada);

/** Nota que queda en el registro de un correo que espera la siguiente jornada hábil. */
export const AVISO_APLAZADO = "En espera: se envía al comenzar la siguiente jornada hábil.";

/** Calendario laboral y jornada de Administración → Calendario laboral (la misma fuente de los términos). */
export async function cargarJornadaAvisos(): Promise<JornadaAvisos> {
  const [cal, config] = await Promise.all([getCalendarioLaboral(), getConfiguracionSitio()]);
  return { cal, inicio: config.jornadaHoraInicio, fin: config.jornadaHoraFin, inicioTarde: config.jornadaHoraInicioTarde, finTarde: config.jornadaHoraFinTarde };
}

/** null si ya es jornada hábil; si no, cuándo comienza la siguiente. */
export async function esperaJornada(ahora = new Date()): Promise<Date | null> {
  return aplazarHasta(ahora, await cargarJornadaAvisos());
}

export function esEventoAviso(valor: string): valor is EventoAviso {
  return valor in EVENTOS_AVISO;
}

export function definicionAviso(evento: EventoAviso): DefinicionAviso {
  return EVENTOS_AVISO[evento];
}

export type ClaveMatriz = `${ModuloAviso}.${EventoAviso}`;

export function claveMatriz(modulo: ModuloAviso, evento: EventoAviso): ClaveMatriz {
  return `${modulo}.${evento}`;
}

const ORDEN_CATEGORIAS = Object.keys(CATEGORIAS_AVISO) as CategoriaAviso[];

export const CLAVES_MATRIZ: ClaveMatriz[] = (Object.keys(MODULOS_AVISO) as ModuloAviso[]).flatMap((modulo) =>
  (Object.keys(EVENTOS_AVISO) as EventoAviso[])
    .filter((e) => definicionAviso(e).modulos.includes(modulo))
    .sort((a, b) => ORDEN_CATEGORIAS.indexOf(definicionAviso(a).categoria) - ORDEN_CATEGORIAS.indexOf(definicionAviso(b).categoria))
    .map((evento) => claveMatriz(modulo, evento))
);

const CONJUNTO_CLAVES = new Set<string>(CLAVES_MATRIZ);

export function esClaveMatriz(valor: string): valor is ClaveMatriz {
  return CONJUNTO_CLAVES.has(valor);
}

export function partirClave(clave: ClaveMatriz): { modulo: ModuloAviso; evento: EventoAviso } {
  const [modulo, evento] = clave.split(".") as [ModuloAviso, EventoAviso];
  return { modulo, evento };
}

export function clavesDeEvento(evento: EventoAviso): ClaveMatriz[] {
  return definicionAviso(evento).modulos.map((m) => claveMatriz(m, evento));
}

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function correoValido(valor: string | null | undefined): valor is string {
  return Boolean(valor && CORREO.test(valor));
}

export function escaparHtml(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Marca que se guarda con la matriz cuando el administrador ya decidió la columna de Memorandos. Antes de
 * separar Memorandos del SGDEA sus avisos iban en la columna del SGDEA: mientras no exista la marca, la
 * columna de Memorandos hereda lo que esté encendido en el SGDEA para esos mismos eventos.
 */
export const MARCA_MATRIZ_MEMORANDOS = "MEMORANDOS.CONFIGURADA";

export function activosConMemorandos(guardados: readonly string[]): Set<ClaveMatriz> {
  const activos = new Set<ClaveMatriz>(guardados.filter(esClaveMatriz));
  if (guardados.includes(MARCA_MATRIZ_MEMORANDOS) || guardados.some((c) => c.startsWith("MEMORANDOS.") && esClaveMatriz(c))) return activos;
  for (const clave of CLAVES_MATRIZ) {
    const { modulo, evento } = partirClave(clave);
    if (modulo === "MEMORANDOS" && guardados.includes(`SGDEA.${evento}`)) activos.add(clave);
  }
  return activos;
}

export async function parametros() {
  const c = await db.configuracionSitio.findUnique({
    where: { id: "singleton" },
    select: { avisosCorreoActivos: true, urlPlataforma: true, correoPruebaAvisos: true, alertasSistemaCorreo: true, nombrePlataforma: true },
  });
  return {
    activos: activosConMemorandos(c?.avisosCorreoActivos ?? []),
    urlPlataforma: c?.urlPlataforma ?? null,
    correoPrueba: c?.correoPruebaAvisos ?? null,
    alertasSistemaCorreo: c?.alertasSistemaCorreo ?? null,
    nombrePlataforma: c?.nombrePlataforma?.trim() || null,
  };
}

export function urlBasePlataforma(configurada: string | null): string | null {
  const base =
    configurada?.trim() ||
    process.env.URL_PLATAFORMA?.trim() ||
    "";
  return base ? base.replace(/\/+$/, "") : null;
}

export function enSegundoPlano(tarea: () => Promise<unknown>) {
  const segura = () => tarea().catch((e) => console.error("Aviso por correo falló:", e));
  try {
    after(segura);
  } catch {
    void segura();
  }
}

export function correoDeUsuario(u: { email: string; correoNotificacion: string | null }): string | null {
  const c = (u.correoNotificacion?.trim() || u.email).toLowerCase();
  return CORREO.test(c) ? c : null;
}

export async function correosPorUsuario(usuarioIds: string[]): Promise<Map<string, string>> {
  const ids = [...new Set(usuarioIds)];
  if (ids.length === 0) return new Map();
  const usuarios = await db.usuario.findMany({ where: { id: { in: ids }, activo: true }, select: { id: true, email: true, correoNotificacion: true } });
  return new Map(
    usuarios.flatMap((u) => {
      const c = correoDeUsuario(u);
      return c ? [[u.id, c] as const] : [];
    })
  );
}

export async function direccionesSuprimidas(correos: string[]): Promise<Set<string>> {
  const unicos = [...new Set(correos)];
  if (unicos.length === 0) return new Set();
  const filas = await db.correoSuprimido.findMany({ where: { correo: { in: unicos } }, select: { correo: true } });
  return new Set(filas.map((f) => f.correo));
}

export type Mensaje = {
  asunto: string;
  titulo: string;
  cuerpoHtml: string;
  enlace?: { texto: string; ruta: string };
  plantilla?: { clave: ClavePlantilla; valores: Valores; ruta?: string };
};

export type Aviso = Mensaje & {
  evento: EventoAviso;
  modulo: ModuloAviso;
  clave: string;
  usuarioIds?: string[];
  correos?: (string | null | undefined)[];
};

export function renderizarMensaje(m: Mensaje, base: string | null, vigentes: PlantillasVigentes = SIN_PERSONALIZAR, nota = ""): { asunto: string; html: string } {
  return prepararCorreo(m, vigentes, base, nota);
}

export const ENCABEZADO_ENVIO = "X-CDMB-Envio";
export const MOTIVO_SUPRIMIDA = "Dirección en la lista de supresión por rebote.";
export const MENSAJE_SIN_CONFIGURAR = "El correo institucional no está configurado o no tiene claves vigentes.";
export const SIN_CONFIGURAR: ResultadoEnvio = { ok: false, mensaje: MENSAJE_SIN_CONFIGURAR };
export const PAUSA_ENTRE_CORREOS_MS = 2_100;

const ESPERAS_REINTENTO_MIN = [10, 60, 360];
export const MAX_INTENTOS = ESPERAS_REINTENTO_MIN.length + 1;
export const CADUCIDAD_COLA_MS = 3 * 86_400_000;
const EN_CURSO_ATASCADO_MS = 15 * 60_000;

export function pausa(ms = PAUSA_ENTRE_CORREOS_MS) {
  return new Promise((listo) => setTimeout(listo, ms));
}

export function estadoTrasEnvio(r: ResultadoEnvio, intentos: number) {
  if (r.ok) return { estado: "ENVIADO" as EstadoCorreo, error: null, html: null, enviadoEn: new Date(), proximoIntento: null };
  const espera = r.permanente ? undefined : ESPERAS_REINTENTO_MIN[intentos - 1];
  return {
    estado: (espera === undefined ? "FALLIDO" : "REINTENTO") as EstadoCorreo,
    error: r.mensaje.slice(0, 1000),
    proximoIntento: espera === undefined ? null : new Date(Date.now() + espera * 60_000),
  };
}

async function reservarEnvio(aviso: Aviso, destinatario: string, asunto: string, html: string, aplazadoHasta: Date | null = null): Promise<{ id: string; envio: string } | null> {
  const envio = randomUUID();
  const datos = {
    destinatario,
    categoria: aviso.evento,
    modulo: aviso.modulo,
    asunto: asunto.slice(0, 300),
    html,
    envio,
    // Fuera de la jornada hábil el correo queda en la cola (sin intentos) y sale al comenzar la siguiente jornada.
    estado: (aplazadoHasta ? "REINTENTO" : "EN_CURSO") as EstadoCorreo,
    intentos: aplazadoHasta ? 0 : 1,
    intentadoEn: aplazadoHasta ? null : new Date(),
    error: aplazadoHasta ? AVISO_APLAZADO : null,
    proximoIntento: aplazadoHasta,
  };
  const nuevo = await db.correoEnviado.create({ data: { clave: aviso.clave, ...datos }, select: { id: true } }).catch(() => null);
  if (nuevo) return { id: nuevo.id, envio };
  const reabierto = await db.correoEnviado.updateMany({ where: { clave: aviso.clave, destinatario, estado: "FALLIDO" }, data: datos });
  if (reabierto.count === 0) return null;
  const fila = await db.correoEnviado.findUnique({ where: { clave_destinatario: { clave: aviso.clave, destinatario } }, select: { id: true } });
  return fila ? { id: fila.id, envio } : null;
}

export async function eventosActivos(): Promise<Set<ClaveMatriz>> {
  const { activos } = await parametros();
  if (activos.size === 0 || !(await correoConfigurado())) return new Set();
  return activos;
}

function destinatariosDe(aviso: Aviso, correos: Map<string, string>): string[] {
  return [
    ...new Set([
      ...(aviso.usuarioIds ?? []).flatMap((id) => correos.get(id) ?? []),
      ...(aviso.correos ?? []).map((c) => c?.trim().toLowerCase() ?? "").filter((c) => CORREO.test(c)),
    ]),
  ];
}

export async function enviarAvisos(avisos: Aviso[]): Promise<number> {
  if (avisos.length === 0) return 0;
  const { activos, urlPlataforma } = await parametros();
  const aplican = avisos.filter((a) => activos.has(claveMatriz(a.modulo, a.evento)));
  if (aplican.length === 0) return 0;
  const correos = await correosPorUsuario(aplican.flatMap((a) => a.usuarioIds ?? []));
  const lista = aplican.map((aviso) => ({ aviso, destinatarios: destinatariosDe(aviso, correos) })).filter((x) => x.destinatarios.length > 0);
  if (lista.length === 0) return 0;
  const [envio, suprimidas, vigentes] = await Promise.all([prepararEnvio(), direccionesSuprimidas(lista.flatMap((x) => x.destinatarios)), cargarPlantillas()]);
  const base = urlBasePlataforma(urlPlataforma);
  const espera = lista.some((x) => respetaJornada(x.aviso.evento)) ? await esperaJornada() : null;
  let enviados = 0;
  for (const { aviso, destinatarios } of lista) {
    const { asunto, html } = renderizarMensaje(aviso, base, vigentes);
    const aplazadoHasta = respetaJornada(aviso.evento) ? espera : null;
    for (const destinatario of destinatarios) {
      try {
        const fila = await reservarEnvio(aviso, destinatario, asunto, html, aplazadoHasta);
        if (!fila || aplazadoHasta) continue;
        if (suprimidas.has(destinatario)) {
          await db.correoEnviado.update({ where: { id: fila.id }, data: { estado: "OMITIDO", error: MOTIVO_SUPRIMIDA, html: null } });
          continue;
        }
        const r = envio ? await envio.enviar({ para: [destinatario], asunto, html, encabezados: { [ENCABEZADO_ENVIO]: fila.envio } }) : SIN_CONFIGURAR;
        await db.correoEnviado.update({ where: { id: fila.id }, data: estadoTrasEnvio(r, 1) });
        if (r.ok) enviados++;
      } catch (err) {
        console.error(`Aviso ${aviso.evento} a ${destinatario} no procesado:`, err);
      }
    }
  }
  if (envio && !espera) {
    const enCola = await db.correoEnviado.count({ where: { estado: "REINTENTO", proximoIntento: { lte: new Date() } } });
    if (enCola > 0) await procesarColaCorreo({ limite: 5, presupuestoMs: 30_000 });
  }
  return enviados;
}

export function enviarAviso(aviso: Aviso): Promise<number> {
  return enviarAvisos([aviso]);
}

export function programarAvisos(claves: ClaveMatriz[], construir: () => Promise<Aviso | Aviso[] | null>) {
  enSegundoPlano(async () => {
    const { activos } = await parametros();
    if (!claves.some((c) => activos.has(c))) return;
    const avisos = await construir();
    if (avisos) await enviarAvisos(Array.isArray(avisos) ? avisos : [avisos]);
  });
}

export function avisarEnSegundoPlano(aviso: Aviso) {
  programarAvisos([claveMatriz(aviso.modulo, aviso.evento)], async () => aviso);
}

export type ResultadoCola = { aplazados?: number; liberados: number; caducados: number; procesados: number; enviados: number; reprogramados: number; fallidos: number; omitidos: number; motivo?: string };

export async function procesarColaCorreo(opciones: { limite?: number; presupuestoMs?: number } = {}): Promise<ResultadoCola> {
  const inicio = Date.now();
  const ahora = new Date(inicio);
  const atascado = new Date(inicio - EN_CURSO_ATASCADO_MS);
  const enCursoAtascado = { estado: "EN_CURSO" as EstadoCorreo, OR: [{ intentadoEn: { lt: atascado } }, { intentadoEn: null, createdAt: { lt: atascado } }] };
  const sinCuerpo = await db.correoEnviado.updateMany({
    where: { OR: [{ ...enCursoAtascado, html: null }, { estado: "REINTENTO", html: null }] },
    data: { estado: "FALLIDO", error: "El envío no terminó y no puede reintentarse; el proceso diario lo vuelve a generar si sigue vigente.", proximoIntento: null },
  });
  const liberados = await db.correoEnviado.updateMany({
    where: { ...enCursoAtascado, html: { not: null } },
    data: { estado: "REINTENTO", proximoIntento: ahora, error: "El envío anterior no terminó." },
  });
  const caducados = await db.correoEnviado.updateMany({
    where: { estado: "REINTENTO", intentos: { gte: 1 }, createdAt: { lt: new Date(inicio - CADUCIDAD_COLA_MS) } },
    data: { estado: "FALLIDO", error: "Caducó en la cola sin poder enviarse.", proximoIntento: null },
  });
  const r: ResultadoCola = { liberados: liberados.count + sinCuerpo.count, caducados: caducados.count, procesados: 0, enviados: 0, reprogramados: 0, fallidos: 0, omitidos: 0 };
  // Fuera de la jornada hábil, los avisos a funcionarios y contratistas esperan a la siguiente jornada.
  const espera = await esperaJornada(ahora);
  if (espera) {
    const aplazados = await db.correoEnviado.updateMany({
      where: { estado: "REINTENTO", proximoIntento: { lte: ahora }, categoria: { in: EVENTOS_CON_JORNADA } },
      data: { proximoIntento: espera },
    });
    r.aplazados = aplazados.count;
  }
  const pendientes = await db.correoEnviado.findMany({
    where: { estado: "REINTENTO", proximoIntento: { lte: ahora } },
    orderBy: { proximoIntento: "asc" },
    take: opciones.limite ?? 60,
    select: { id: true, destinatario: true, asunto: true, html: true, envio: true, intentos: true },
  });
  if (pendientes.length === 0) return r;
  const envio = await prepararEnvio();
  if (!envio) return { ...r, motivo: MENSAJE_SIN_CONFIGURAR };
  const suprimidas = await direccionesSuprimidas(pendientes.map((p) => p.destinatario));
  for (const p of pendientes) {
    if (Date.now() - inicio > (opciones.presupuestoMs ?? 120_000)) break;
    const tomado = await db.correoEnviado.updateMany({
      where: { id: p.id, estado: "REINTENTO" },
      data: { estado: "EN_CURSO", intentadoEn: new Date(), intentos: { increment: 1 } },
    });
    if (tomado.count === 0) continue;
    try {
      if (suprimidas.has(p.destinatario)) {
        await db.correoEnviado.update({ where: { id: p.id }, data: { estado: "OMITIDO", error: MOTIVO_SUPRIMIDA, html: null, proximoIntento: null } });
        r.omitidos++;
        continue;
      }
      if (r.procesados > 0) await pausa();
      r.procesados++;
      const resultado = await envio.enviar({ para: [p.destinatario], asunto: p.asunto, html: p.html!, encabezados: { [ENCABEZADO_ENVIO]: p.envio ?? p.id } });
      const estado = estadoTrasEnvio(resultado, p.intentos + 1);
      await db.correoEnviado.update({ where: { id: p.id }, data: estado });
      if (estado.estado === "ENVIADO") r.enviados++;
      else if (estado.estado === "REINTENTO") r.reprogramados++;
      else r.fallidos++;
    } catch (err) {
      console.error(`Reintento del correo ${p.id} no procesado:`, err);
    }
  }
  return r;
}

export function parrafos(...lineas: (string | null | undefined | false)[]): string {
  return lineas
    .filter((l): l is string => Boolean(l))
    .map((l) => `<p style="margin:0 0 10px">${l}</p>`)
    .join("");
}

export function negrita(texto: string): string {
  return `<strong>${escaparHtml(texto)}</strong>`;
}
