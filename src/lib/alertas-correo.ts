import { db } from "@/lib/db";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { diasHabilesEntre, type CalendarioLaboral } from "@/lib/dias-habiles";
import { ESTADOS_ACTIVOS } from "@/lib/correspondencia-panel";
import { estadoTerminoPaso, objetivoDeInstancia, SELECT_OBJETIVO_FLUJO } from "@/lib/flujos";
import { responsablesDelPaso, usuariosConRolGecon } from "@/lib/flujos-responsables";
import { expedientesSinEnlaceSecop } from "@/lib/gecon-secop-enlace";
import { mesesDelContrato, resumenParaCierre } from "@/lib/gecon-cierre-cps";
import { unidadesGestorasDe } from "@/lib/gecon-informe-mes-avisos";
import { CAUSAL_CPS } from "@/lib/gecon-orden-fo80";
import { CODIGOS_FORMATO_POR_PERIODOS, calcularPeriodosInforme, etiquetaRangoPeriodo, periodosPorRadicar } from "@/lib/periodos-informe";
import { hoyColombia } from "@/lib/contratacion-panel";
import { obtenerPermisosUsuario, puedeAdministrarArchivo, puedeDistribuir } from "@/lib/permisos";
import { getPendientesArchivisticos } from "@/lib/disposicion-final-data";
import { estadoVigenciaPassword } from "@/lib/password-policy";
import { getConfiguracionSitio } from "@/lib/config-sitio";
import { areaDeFirma, BUZON_POR_MODULO, rutaDeFirma } from "@/lib/solicitudes-firma";
import { randomUUID } from "crypto";
import { claveObjetivoFirma, DIAS_ESPERA_AVISO, diasDesde, esSuTurno, interesadosEnFirma, turnoDesde, WHERE_OBJETIVO_VIGENTE } from "@/lib/firmas-en-espera";
import {
  claveMatriz,
  clavesDeEvento,
  correosPorUsuario,
  direccionesSuprimidas,
  ENCABEZADO_ENVIO,
  escaparHtml,
  esperaJornada,
  eventosActivos,
  MENSAJE_SIN_CONFIGURAR,
  MOTIVO_SUPRIMIDA,
  parametros,
  pausa,
  renderizarMensaje,
  urlBasePlataforma,
  type ClaveMatriz,
  type EventoAviso,
  type Mensaje,
  type ModuloAviso,
} from "@/lib/avisos-correo";
import { prepararEnvio } from "@/lib/correo-microsoft";
import { componerMensaje } from "@/lib/plantillas-correo-base";
import { cargarPlantillas } from "@/lib/plantillas-correo";
import { AVISOS_FUERA_DE_JORNADA } from "@/lib/jornada-avisos";
import { sinSimultaneos } from "@/lib/bloqueo-proceso";

export type Alerta = { evento: EventoAviso; modulo: ModuloAviso; clave: string; grupo: string; texto: string; ruta: string; urgente: boolean };

export type ResultadoAlertas = {
  ok: boolean;
  alertas: number;
  usuarios: number;
  correos: number;
  fallidos: number;
  omitidos?: number;
  pendientes?: number;
  motivo?: string;
  aplazadoHasta?: string;
  simulacion?: { correo: string; alertas: string[]; rutas: string[] }[];
};

const DIA = 86_400_000;
const PQRSD_DIAS_AVISO = 3;
const MEMORANDO_DIAS_AVISO = 1;
const FLUJO_DIAS_AVISO = 1;
const FIRMA_DIAS_SIN_ATENDER = [3, 10];
const FIRMA_DIAS_ESPERA_OTRO = [DIAS_ESPERA_AVISO, 10];
const INFORME_DIAS_RETRASO = [1, 10];

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function fecha(d: Date) {
  return d.toLocaleDateString("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short" });
}

function escalon(dias: number, escalones: number[]): number | null {
  return [...escalones].reverse().find((e) => dias >= e) ?? null;
}

export class Bandeja {
  porUsuario = new Map<string, Alerta[]>();
  constructor(private aplica: (alerta: Alerta) => boolean = () => true) {}
  agregar(usuarioIds: (string | null | undefined)[], alerta: Alerta) {
    if (!this.aplica(alerta)) return;
    for (const id of new Set(usuarioIds.filter((u): u is string => Boolean(u)))) {
      const lista = this.porUsuario.get(id) ?? [];
      if (!lista.some((a) => a.clave === alerta.clave)) lista.push(alerta);
      this.porUsuario.set(id, lista);
    }
  }
}

/**
 * GECON es una plataforma aparte: su resumen de alertas se arma y se envía por separado (ámbito
 * «GECON», desde la sincronización diaria de GECON). El resumen del SIC no incluye ni consulta GECON.
 */
export type AmbitoAlertas = "SIC" | "GECON";

export type Contexto = { ahora: Date; cal: CalendarioLaboral; repartidores: () => Promise<string[]>; ambito: AmbitoAlertas };

export async function contextoAlertas(ambito: AmbitoAlertas = "SIC"): Promise<Contexto> {
  return { ahora: new Date(), cal: await getCalendarioLaboral(), repartidores: repartidoresPerezosos(), ambito };
}

function repartidoresPerezosos(): () => Promise<string[]> {
  let lista: Promise<string[]> | null = null;
  return () =>
    (lista ??= (async () => {
      const usuarios = await db.usuario.findMany({ where: { activo: true }, select: { id: true, rol: true } });
      const permisos = await Promise.all(usuarios.map((u) => obtenerPermisosUsuario(u.id).catch(() => null)));
      const conReparto = usuarios.filter((_, i) => permisos[i] && puedeDistribuir(permisos[i]!));
      const sinAdmin = conReparto.filter((u) => u.rol !== "ADMIN");
      return (sinAdmin.length ? sinAdmin : conReparto).map((u) => u.id);
    })());
}
async function alertasPqrsd(bandeja: Bandeja, { ahora, cal, repartidores }: Contexto) {
  const filas = await db.comunicacion.findMany({
    where: {
      tipo: "RECIBIDA",
      tipoPqrsd: { not: null },
      estado: { in: ESTADOS_ACTIVOS.filter((e) => e !== "INFORMACION_ADICIONAL_REQUERIDA") },
      fechaVencimiento: { not: null, lte: new Date(ahora.getTime() + 10 * DIA) },
    },
    take: 1000,
    select: { id: true, radicado: true, asunto: true, fechaVencimiento: true, distribuciones: { where: { activa: true, usuarioId: { not: null } }, select: { usuarioId: true } } },
  });
  for (const c of filas) {
    const vence = c.fechaVencimiento!;
    const vencida = vence < ahora;
    if (!vencida && diasHabilesEntre(ahora, vence, cal) > PQRSD_DIAS_AVISO) continue;
    const responsables = c.distribuciones.map((d) => d.usuarioId);
    bandeja.agregar(responsables.length ? responsables : await repartidores(), {
      evento: "PQRSD_POR_VENCER",
      modulo: "SGDEA",
      clave: `pqrsd-${vencida ? "vencida" : "por-vencer"}:${c.id}:${iso(vence)}`,
      grupo: "PQRSD",
      texto: `${c.radicado} — ${vencida ? "venció" : "vence"} el ${fecha(vence)}${responsables.length ? "" : " (sin funcionario asignado)"} · ${c.asunto.slice(0, 90)}`,
      ruta: `/correspondencia/${c.id}`,
      urgente: vencida,
    });
  }
}

async function alertasMemorandos(bandeja: Bandeja, { ahora, cal }: Contexto) {
  const filas = await db.comunicacion.findMany({
    where: { tipo: "INTERNA", respuestaTexto: null, estado: { in: ESTADOS_ACTIVOS }, fechaVencimiento: { not: null, lte: new Date(ahora.getTime() + 5 * DIA) } },
    take: 1000,
    select: { id: true, radicado: true, asunto: true, fechaVencimiento: true, distribuciones: { where: { activa: true, usuarioId: { not: null } }, select: { usuarioId: true } } },
  });
  for (const c of filas) {
    const vence = c.fechaVencimiento!;
    const vencido = vence < ahora;
    if (!vencido && diasHabilesEntre(ahora, vence, cal) > MEMORANDO_DIAS_AVISO) continue;
    bandeja.agregar(
      c.distribuciones.map((d) => d.usuarioId),
      {
        evento: "MEMORANDO_POR_VENCER",
        modulo: "MEMORANDOS",
        clave: `memorando-${vencido ? "vencido" : "por-vencer"}:${c.id}:${iso(vence)}`,
        grupo: "Memorandos por responder",
        texto: `${c.radicado} — plazo ${vencido ? "vencido" : "hasta"} el ${fecha(vence)} · ${c.asunto.slice(0, 90)}`,
        ruta: `/memorandos/${c.id}`,
        urgente: vencido,
      }
    );
  }
}

async function alertasFlujos(bandeja: Bandeja, { ahora, cal, ambito }: Contexto) {
  const instancias = await db.instanciaFlujo.findMany({
    where: {
      estado: "EN_CURSO",
      pasoActualDesde: { not: null },
      pasoActual: { slaDiasHabiles: { not: null }, tipo: { not: "FIN" } },
      expedienteContractualId: ambito === "GECON" ? { not: null } : null,
    },
    take: 2000,
    select: {
      id: true,
      iniciadoPorId: true,
      asignadoAId: true,
      pasoActualId: true,
      pasoActualDesde: true,
      flujo: { select: { nombre: true } },
      pasoActual: { select: { nombre: true, slaDiasHabiles: true, asignacion: true, cargoClave: true } },
      ejecuciones: { orderBy: { completadoEn: "desc" }, take: 1, select: { responsableId: true } },
      ...SELECT_OBJETIVO_FLUJO,
    },
  });
  const porRol = new Map<string, Promise<string[]>>();
  for (const i of instancias) {
    const paso = i.pasoActual;
    if (!paso) continue;
    const termino = estadoTerminoPaso(i.pasoActualDesde, paso.slaDiasHabiles, cal, ahora);
    if (!termino || (!termino.vencido && termino.diasHabiles > FLUJO_DIAS_AVISO)) continue;
    const objetivo = objetivoDeInstancia(i);
    if (!objetivo.abierto) continue;
    // En GECON, los pasos de un rol avisan a todas las personas con ese rol (Paso 4, decisión del 6-dic).
    const responsables = await responsablesDelPaso(paso, i, objetivo, porRol);
    bandeja.agregar(responsables, {
      evento: "FLUJO_POR_VENCER",
      modulo: objetivo.modulo,
      clave: `flujo-${termino.vencido ? "vencido" : "por-vencer"}:${i.id}:${i.pasoActualId}:${iso(i.pasoActualDesde!)}`,
      grupo: "Pasos de flujo",
      texto: `${objetivo.etiqueta} — «${paso.nombre}» (${i.flujo.nombre}) ${termino.vencido ? "venció" : "vence"} el ${fecha(termino.limite)}`,
      ruta: objetivo.href,
      urgente: termino.vencido,
    });
  }
}

/**
 * Decisión del usuario (6-dic-2026): alerta permanente, cada día, mientras GECON no tenga el número del contrato en
 * SECOP II. Corre después de la sincronización diaria con SECOP II, que enlaza los que ya aparecen.
 */
async function alertasSecopSinEnlace(bandeja: Bandeja, { ahora }: Contexto) {
  const pendientes = await expedientesSinEnlaceSecop();
  if (pendientes.length === 0) return;
  const servidores = await usuariosConRolGecon("GECON:SERVIDOR_DESIGNADO");
  const hoy = iso(ahora);
  for (const e of pendientes) {
    bandeja.agregar([...e.asignadosIds, ...servidores], {
      evento: "SECOP_SIN_ENLACE",
      modulo: "GECON",
      clave: `secop-sin-enlace:${e.id}:${hoy}`,
      grupo: "Contratos sin enlace con SECOP II",
      texto: `${e.etiqueta} — sin enlace con SECOP II${e.desde ? ` desde el ${fecha(e.desde)}` : ""}${e.numeroProcesoSecop ? ` (proceso ${e.numeroProcesoSecop})` : ""}${e.cerradaSinEnlace ? " · Precontractual ya cerrada" : ""}`,
      ruta: `/contratacion/expedientes/${e.id}`,
      urgente: e.cerradaSinEnlace,
    });
  }
}

/** Días hacia atrás que mira el aviso de plazo vencido: no avisa de contratos vencidos hace tiempo al activarlo. */
const PLAZO_VENCIDO_DIAS = 30;

/**
 * Decisión del usuario (9-dic-2026, D6): al día siguiente de vencer el plazo de un CD-CPS que sigue en Contractual, un
 * aviso (una sola vez) al supervisor, a la Unidad Gestora y al Jefe de Contratación con lo que falta para pasar a
 * Postcontractual. Corre después de la sincronización diaria con SECOP II, que trae los pagos.
 */
async function alertasPlazoVencido(bandeja: Bandeja) {
  const hoy = hoyColombia();
  const contratos = await db.expedienteContractual.findMany({
    where: {
      eliminado: false,
      cerrado: false,
      etapaActual: "CONTRACTUAL",
      modalidadSeleccion: "CONTRATACION_DIRECTA",
      causalContratacionDirecta: CAUSAL_CPS,
      fechaInicio: { not: null },
      fechaFinEstimada: { lt: hoy, gte: new Date(hoy.getTime() - PLAZO_VENCIDO_DIAS * DIA) },
    },
    take: 500,
    select: {
      id: true,
      numero: true,
      numeroContrato: true,
      fechaInicio: true,
      fechaFinEstimada: true,
      idContratoSecop: true,
      dependenciaSolicitanteId: true,
      contratista: { select: { nombreORazonSocial: true } },
      supervisores: { select: { usuarioId: true } },
      informesMensuales: { select: { periodo: true, estado: true, pagoConfirmadoEn: true } },
    },
  });
  if (contratos.length === 0) return;
  const jefes = await usuariosConRolGecon("GECON:JEFE_CONTRATACION");
  for (const e of contratos) {
    const fin = e.fechaFinEstimada!;
    const resumen = resumenParaCierre(mesesDelContrato(e, e.informesMensuales), Boolean(e.idContratoSecop));
    // La fecha de terminación es un día (guardado a medianoche UTC): se muestra sin zona horaria.
    const vence = fin.toLocaleDateString("es-CO", { timeZone: "UTC", day: "numeric", month: "short" });
    bandeja.agregar([...e.supervisores.map((s) => s.usuarioId), ...(await unidadesGestorasDe(e.dependenciaSolicitanteId)), ...jefes], {
      evento: "PLAZO_VENCIDO",
      modulo: "GECON",
      clave: `plazo-vencido:${e.id}:${iso(fin)}`,
      grupo: "Contratos con el plazo vencido",
      texto: `${e.numeroContrato ? `Contrato ${e.numeroContrato}` : e.numero} — plazo vencido el ${vence}: ${resumen}${e.contratista ? ` · ${e.contratista.nombreORazonSocial}` : ""}`,
      ruta: `/contratacion/expedientes/${e.id}`,
      urgente: false,
    });
  }
}

async function alertasInformes(bandeja: Bandeja) {
  const hoy = hoyColombia();
  const contratos = await db.expedienteContractual.findMany({
    where: { eliminado: false, cerrado: false, etapaActual: "CONTRACTUAL", fechaInicio: { not: null }, fechaFinEstimada: { not: null } },
    take: 2000,
    select: {
      id: true,
      numero: true,
      numeroContrato: true,
      fechaInicio: true,
      fechaFinEstimada: true,
      contratista: { select: { usuarioId: true, nombreORazonSocial: true } },
      supervisores: { select: { usuarioId: true } },
      // Un informe devuelto o rechazado sigue pendiente: hay que reemplazarlo.
      documentos: { where: { periodoMes: { not: null }, estadoValidacion: { not: "RECHAZADO" }, requisito: { codigoFormato: { in: CODIGOS_FORMATO_POR_PERIODOS } } }, select: { periodoMes: true } },
    },
  });
  for (const e of contratos) {
    const claves = new Set(e.documentos.map((d) => d.periodoMes!));
    for (const p of periodosPorRadicar(calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada), claves, hoy)) {
      const nivel = escalon(p.diasDeRetraso, INFORME_DIAS_RETRASO);
      if (nivel === null) continue;
      bandeja.agregar([e.contratista?.usuarioId, ...e.supervisores.map((s) => s.usuarioId)], {
        evento: "INFORME_ATRASADO",
        modulo: "GECON",
        clave: `informe-atrasado:${e.id}:${p.periodo.clave}:${nivel}`,
        grupo: "Informes de contratos sin radicar",
        texto: `${e.numeroContrato ? `Contrato ${e.numeroContrato}` : e.numero} — informe ${p.numero} (${etiquetaRangoPeriodo(p.periodo)}) con ${p.diasDeRetraso} día(s) de retraso${e.contratista ? ` · ${e.contratista.nombreORazonSocial}` : ""}`,
        ruta: `/contratacion/expedientes/${e.id}?periodo=${p.periodo.clave}#periodo-${p.periodo.clave}`,
        urgente: nivel >= 10,
      });
    }
  }
}

async function alertasFirmas(bandeja: Bandeja, { ahora, ambito }: Contexto) {
  const pendientes = await db.solicitudFirma.findMany({
    where: {
      estado: "PENDIENTE",
      rol: { not: "LECTURA" },
      AND: [...WHERE_OBJETIVO_VIGENTE, ambito === "GECON" ? { documentoContratoId: { not: null } } : { documentoContratoId: null }],
    },
    take: 3000,
    select: {
      id: true,
      rol: true,
      orden: true,
      asignadoEn: true,
      usuarioAsignadoId: true,
      asignadoPorId: true,
      comunicacionId: true,
      documentoContratoId: true,
      documentoExpedienteId: true,
      documentoArchivoId: true,
      usuarioAsignado: { select: { nombre: true } },
      comunicacion: { select: { radicado: true, tipo: true } },
      documentoContrato: { select: { nombre: true, expedienteId: true, expediente: { select: { numero: true } } } },
      documentoExpediente: { select: { nombre: true, expedienteId: true, expediente: { select: { numero: true } } } },
      documentoArchivo: { select: { nombre: true, expedienteDocumentalId: true, expediente: { select: { numero: true } } } },
    },
  });
  if (pendientes.length === 0) return;
  // Todas las solicitudes de esos documentos: para saber cuándo empezó cada turno y quién ya firmó.
  const ids = (campo: "comunicacionId" | "documentoContratoId" | "documentoExpedienteId" | "documentoArchivoId") => [
    ...new Set(pendientes.map((p) => p[campo]).filter((x): x is string => Boolean(x))),
  ];
  const hermanas = await db.solicitudFirma.findMany({
    where: {
      OR: [
        { comunicacionId: { in: ids("comunicacionId") } },
        { documentoContratoId: { in: ids("documentoContratoId") } },
        { documentoExpedienteId: { in: ids("documentoExpedienteId") } },
        { documentoArchivoId: { in: ids("documentoArchivoId") } },
      ],
    },
    select: { rol: true, orden: true, estado: true, completadoEn: true, usuarioAsignadoId: true, comunicacionId: true, documentoContratoId: true, documentoExpedienteId: true, documentoArchivoId: true },
  });
  const porObjetivo = new Map<string, typeof hermanas>();
  for (const h of hermanas) porObjetivo.set(claveObjetivoFirma(h), [...(porObjetivo.get(claveObjetivoFirma(h)) ?? []), h]);

  for (const s of pendientes) {
    const del = porObjetivo.get(claveObjetivoFirma(s)) ?? [];
    if (!esSuTurno(s, del)) continue;
    const dias = diasDesde(turnoDesde(s, del), ahora);
    const tipo = s.comunicacionId ? "comunicacion" : s.documentoContratoId ? "documentoContrato" : s.documentoArchivoId ? "documentoArchivo" : "documentoExpediente";
    const doc = s.documentoContrato ?? s.documentoExpediente ?? s.documentoArchivo;
    const nombre = s.comunicacion ? s.comunicacion.radicado : doc ? `${doc.nombre} (${doc.expediente.numero})` : "Documento";
    const modulo = areaDeFirma(tipo, s.comunicacion?.tipo);
    const rutaDocumento = s.comunicacionId
      ? `${s.comunicacion?.tipo === "INTERNA" ? "/memorandos" : "/correspondencia"}/${s.comunicacionId}`
      : s.documentoArchivo
        ? `/correspondencia/expedientes/${s.documentoArchivo.expedienteDocumentalId}`
        : s.documentoContrato
          ? `/contratacion/expedientes/${s.documentoContrato.expedienteId}`
          : s.documentoExpediente
            ? `/expedientes/${s.documentoExpediente.expedienteId}`
            : BUZON_POR_MODULO[modulo];

    // Al firmante pendiente: a los 3 y a los 10 días de llegarle el turno.
    const nivel = escalon(dias, FIRMA_DIAS_SIN_ATENDER);
    if (nivel !== null) {
      bandeja.agregar([s.usuarioAsignadoId], {
        evento: "FIRMA_SIN_ATENDER",
        modulo,
        clave: `firma-sin-atender:${s.id}:${nivel}`,
        grupo: "Firmas sin atender",
        texto: `${s.rol === "FIRMA" ? "Firmar" : "Visto bueno"}: ${nombre} — pendiente hace ${dias} día(s)`,
        ruta: rutaDeFirma(s.id, modulo, rutaDocumento),
        urgente: nivel >= 10,
      });
    }

    // A quien solicitó la firma y a quienes ya firmaron: que sepan a quién se espera.
    const nivelEspera = escalon(dias, FIRMA_DIAS_ESPERA_OTRO);
    if (nivelEspera !== null) {
      bandeja.agregar(interesadosEnFirma(s, del), {
        evento: "FIRMA_SIN_ATENDER",
        modulo,
        clave: `firma-espera-otro:${s.id}:${nivelEspera}`,
        grupo: "Documentos que esperan la firma de otra persona",
        texto: `${nombre}: ${s.usuarioAsignado.nombre} no ha ${s.rol === "FIRMA" ? "firmado" : "dado el visto bueno"} — pendiente hace ${dias} día(s)`,
        ruta: "/firmas-en-espera",
        urgente: nivelEspera >= 10,
      });
    }
  }
}

async function administradoresDeArchivo(): Promise<string[]> {
  const usuarios = await db.usuario.findMany({ where: { activo: true }, select: { id: true, rol: true } });
  const permisos = await Promise.all(usuarios.map((u) => obtenerPermisosUsuario(u.id).catch(() => null)));
  const conArchivo = usuarios.filter((_, i) => permisos[i] && puedeAdministrarArchivo(permisos[i]!));
  const sinAdmin = conArchivo.filter((u) => u.rol !== "ADMIN");
  return (sinAdmin.length ? sinAdmin : conArchivo).map((u) => u.id);
}

/** MoReq 1.57 y 2.10: documentos (físicos y electrónicos) que cumplen su tiempo de retención. */
async function alertasDisposicion(bandeja: Bandeja, { ambito }: Contexto) {
  if (ambito !== "SIC") return;
  const { pendientesTransferencia, pendientesDisposicion, proximasADisponer } = await getPendientesArchivisticos();
  if (!pendientesTransferencia.length && !pendientesDisposicion.length && !proximasADisponer.length) return;
  const destino = await administradoresDeArchivo();
  for (const c of pendientesDisposicion.slice(0, 200)) {
    bandeja.agregar(destino, {
      evento: "DISPOSICION_POR_CUMPLIRSE",
      modulo: "SGDEA",
      clave: `disposicion-pendiente:${c.id}:${iso(c.fechaFinCentral)}`,
      grupo: "Listos para disposición final",
      texto: `${c.radicado} — cumplió su retención el ${fecha(c.fechaFinCentral)} · ${c.asunto.slice(0, 90)}`,
      ruta: "/correspondencia/disposicion",
      urgente: true,
    });
  }
  for (const c of proximasADisponer.slice(0, 200)) {
    bandeja.agregar(destino, {
      evento: "DISPOSICION_POR_CUMPLIRSE",
      modulo: "SGDEA",
      clave: `disposicion-proxima:${c.id}:${iso(c.fechaFinCentral)}`,
      grupo: "Entran en disposición final en los próximos 90 días",
      texto: `${c.radicado} — el ${fecha(c.fechaFinCentral)} · ${c.asunto.slice(0, 90)}`,
      ruta: `/correspondencia/${c.id}`,
      urgente: false,
    });
  }
  for (const c of pendientesTransferencia.slice(0, 200)) {
    bandeja.agregar(destino, {
      evento: "DISPOSICION_POR_CUMPLIRSE",
      modulo: "SGDEA",
      clave: `transferencia-pendiente:${c.id}:${iso(c.fechaFinGestion)}`,
      grupo: "Por transferir al archivo central",
      texto: `${c.radicado} — terminó su retención en gestión el ${fecha(c.fechaFinGestion)} · ${c.asunto.slice(0, 90)}`,
      ruta: "/correspondencia/disposicion",
      urgente: false,
    });
  }
}

const CONTRASENA_DIAS_AVISO = 7;

/** MoReq 6.35: aviso de vencimiento de la contraseña de las cuentas locales (no de directorio activo). */
async function alertasContrasenas(bandeja: Bandeja, { ambito }: Contexto) {
  if (ambito !== "SIC") return;
  const config = await getConfiguracionSitio();
  if (!config.passwordVigenciaDias) return;
  const usuarios = await db.usuario.findMany({
    where: { activo: true, directorioActivo: false, passwordCambiadaEn: { not: null } },
    select: { id: true, passwordCambiadaEn: true },
  });
  for (const u of usuarios) {
    const { vencida, diasRestantes } = estadoVigenciaPassword(u.passwordCambiadaEn, config.passwordVigenciaDias);
    if (diasRestantes === null || (!vencida && diasRestantes > CONTRASENA_DIAS_AVISO)) continue;
    bandeja.agregar([u.id], {
      evento: "CONTRASENA_POR_VENCER",
      modulo: "PLATAFORMA",
      clave: `contrasena-${vencida ? "vencida" : "por-vencer"}:${u.id}:${iso(u.passwordCambiadaEn!)}`,
      grupo: "Su contraseña",
      texto: vencida
        ? "Su contraseña de la plataforma venció: cámbiela desde «Mi cuenta»"
        : `Su contraseña de la plataforma vence en ${diasRestantes} día(s): cámbiela desde «Mi cuenta»`,
      ruta: "/mi-cuenta",
      urgente: vencida,
    });
  }
}

export function cuerpoAlertas(alertas: Alerta[], base: string | null): string {
  const grupos = new Map<string, Alerta[]>();
  for (const a of alertas) grupos.set(a.grupo, [...(grupos.get(a.grupo) ?? []), a]);
  return [...grupos.entries()]
    .map(
      ([grupo, lista]) =>
        `<p style="margin:16px 0 6px;font-weight:600">${escaparHtml(grupo)}</p><ul style="margin:0;padding-left:18px">${lista
          .map((a) => {
            const texto = escaparHtml(a.texto);
            const contenido = base ? `<a href="${base}${a.ruta}" style="color:#038F67">${texto}</a>` : texto;
            return `<li style="margin:0 0 6px${a.urgente ? ";color:#b91c1c" : ""}">${contenido}</li>`;
          })
          .join("")}</ul>`
    )
    .join("");
}

export function mensajeAlertas(alertas: Alerta[], base: string | null): Mensaje {
  const urgentes = alertas.filter((a) => a.urgente).length;
  const contar = (evento: EventoAviso) => alertas.filter((a) => a.evento === evento).length || "";
  return componerMensaje(
    "RESUMEN_VENCIMIENTOS",
    {
      LISTA_ALERTAS: cuerpoAlertas(alertas, base),
      CANTIDAD: String(alertas.length),
      VENCIDAS: urgentes ? String(urgentes) : "",
      PQRSD: String(contar("PQRSD_POR_VENCER")),
      FIRMAS: String(contar("FIRMA_SIN_ATENDER")),
    },
    "/"
  );
}

const PRESUPUESTO_MS = 240_000;

export const FUENTES_ALERTAS: Partial<Record<EventoAviso, (b: Bandeja, ctx: Contexto) => Promise<void>>> = {
  PQRSD_POR_VENCER: alertasPqrsd,
  MEMORANDO_POR_VENCER: alertasMemorandos,
  FLUJO_POR_VENCER: alertasFlujos,
  INFORME_ATRASADO: alertasInformes,
  SECOP_SIN_ENLACE: alertasSecopSinEnlace,
  PLAZO_VENCIDO: alertasPlazoVencido,
  FIRMA_SIN_ATENDER: alertasFirmas,
  DISPOSICION_POR_CUMPLIRSE: alertasDisposicion,
  CONTRASENA_POR_VENCER: alertasContrasenas,
};

async function clavesYaEnviadas(claves: string[]): Promise<Set<string>> {
  const enviadas = new Set<string>();
  for (let i = 0; i < claves.length; i += 1000) {
    const filas = await db.correoEnviado.findMany({ where: { estado: "ENVIADO", clave: { in: claves.slice(i, i + 1000) } }, select: { clave: true, destinatario: true } });
    for (const f of filas) enviadas.add(`${f.clave}|${f.destinatario}`);
  }
  return enviadas;
}

export async function registrarLote(correo: string, alertas: Alerta[], asunto: string, datos: { estado: "ENVIADO" | "FALLIDO" | "OMITIDO"; error?: string | null; envio?: string }) {
  const estado = {
    estado: datos.estado,
    error: datos.error?.slice(0, 1000) ?? null,
    envio: datos.envio ?? null,
    asunto: asunto.slice(0, 300),
    intentadoEn: new Date(),
    enviadoEn: datos.estado === "ENVIADO" ? new Date() : null,
  };
  await db.correoEnviado.createMany({
    data: alertas.map((a) => ({ clave: a.clave, destinatario: correo, categoria: a.evento, modulo: a.modulo, intentos: 1, ...estado })),
    skipDuplicates: true,
  });
  await db.correoEnviado.updateMany({ where: { destinatario: correo, clave: { in: alertas.map((a) => a.clave) } }, data: estado });
}

/** Fuentes de cada resumen: el del SIC no consulta GECON; el de GECON solo trae lo de GECON. */
const FUENTES_POR_AMBITO: Record<AmbitoAlertas, readonly EventoAviso[]> = {
  SIC: ["PQRSD_POR_VENCER", "MEMORANDO_POR_VENCER", "FLUJO_POR_VENCER", "FIRMA_SIN_ATENDER", "DISPOSICION_POR_CUMPLIRSE", "CONTRASENA_POR_VENCER"],
  GECON: ["INFORME_ATRASADO", "FLUJO_POR_VENCER", "SECOP_SIN_ENLACE", "PLAZO_VENCIDO", "FIRMA_SIN_ATENDER"],
};

export const esDelAmbito = (ambito: AmbitoAlertas, modulo: string) => (ambito === "GECON") === (modulo === "GECON");

/** Un lote por dirección: si dos usuarios comparten correo, reciben un solo mensaje, sin alertas repetidas. */
export function lotesPorCorreo(porUsuario: Map<string, Alerta[]>, correos: Map<string, string>, enviadas: Set<string>): { correo: string; nuevas: Alerta[] }[] {
  const lotes = new Map<string, Map<string, Alerta>>();
  for (const [usuarioId, alertas] of porUsuario) {
    const correo = correos.get(usuarioId);
    if (!correo) continue;
    for (const a of alertas) {
      if (enviadas.has(`${a.clave}|${correo}`)) continue;
      const lote = lotes.get(correo) ?? new Map<string, Alerta>();
      if (!lote.has(a.clave)) lote.set(a.clave, a);
      lotes.set(correo, lote);
    }
  }
  return [...lotes].map(([correo, lote]) => ({ correo, nuevas: [...lote.values()].sort((a, b) => Number(b.urgente) - Number(a.urgente)) }));
}

export const RESUMEN_EN_CURSO = "Ya se está enviando este resumen: no se repite.";

/**
 * El primer día hábil después de un descanso, el resumen diario de las 7:30 y el que quedó aplazado salen a la misma
 * hora. Solo uno arma y envía el resumen de cada ámbito a la vez; el que llegue después ya ve lo enviado.
 */
export async function procesarAlertasCorreo(opciones: { simular?: boolean; ambito?: AmbitoAlertas } = {}): Promise<ResultadoAlertas> {
  if (opciones.simular) return armarYEnviarAlertas(opciones);
  const r = await sinSimultaneos(`alertas-correo:${opciones.ambito ?? "SIC"}`, () => armarYEnviarAlertas(opciones));
  return r ?? { ok: true, alertas: 0, usuarios: 0, correos: 0, fallidos: 0, motivo: RESUMEN_EN_CURSO };
}

async function armarYEnviarAlertas(opciones: { simular?: boolean; ambito?: AmbitoAlertas }): Promise<ResultadoAlertas> {
  const ambito = opciones.ambito ?? "SIC";
  const inicio = Date.now();
  const activos: Set<ClaveMatriz> = opciones.simular
    ? new Set(Object.keys(FUENTES_ALERTAS).flatMap((e) => clavesDeEvento(e as EventoAviso)))
    : await eventosActivos();
  const aplican = (Object.entries(FUENTES_ALERTAS) as [EventoAviso, (b: Bandeja, ctx: Contexto) => Promise<void>][]).filter(
    ([evento]) => FUENTES_POR_AMBITO[ambito].includes(evento) && clavesDeEvento(evento).some((c) => activos.has(c))
  );
  if (aplican.length === 0) return { ok: true, alertas: 0, usuarios: 0, correos: 0, fallidos: 0, motivo: "Correo sin configurar o alertas desactivadas." };
  // Solo en días hábiles y dentro de la jornada: si no, el resumen sale al comenzar la siguiente jornada hábil
  // (lo despacha despacharAvisosAplazados). Lo que para entonces ya no aplique no se envía.
  if (!opciones.simular) {
    const espera = await esperaJornada();
    if (espera) return { ok: true, alertas: 0, usuarios: 0, correos: 0, fallidos: 0, motivo: AVISOS_FUERA_DE_JORNADA, aplazadoHasta: espera.toISOString() };
  }

  const ctx = await contextoAlertas(ambito);
  const bandeja = new Bandeja((a) => esDelAmbito(ambito, a.modulo) && activos.has(claveMatriz(a.modulo, a.evento)));
  for (const [, fuente] of aplican) await fuente(bandeja, ctx);

  const correos = await correosPorUsuario([...bandeja.porUsuario.keys()]);
  const enviadas = await clavesYaEnviadas([...new Set([...bandeja.porUsuario.values()].flat().map((a) => a.clave))]);
  const lotes = lotesPorCorreo(bandeja.porUsuario, correos, enviadas);

  const r: ResultadoAlertas = { ok: true, alertas: 0, usuarios: 0, correos: 0, fallidos: 0, omitidos: 0 };
  if (opciones.simular) {
    r.usuarios = lotes.length;
    r.alertas = lotes.reduce((n, l) => n + l.nuevas.length, 0);
    r.simulacion = lotes.map((l) => ({ correo: l.correo, alertas: l.nuevas.map((a) => `[${a.modulo}.${a.evento}] ${a.texto}`), rutas: l.nuevas.map((a) => a.ruta) }));
    return r;
  }
  if (lotes.length === 0) return r;
  const [envio, suprimidas, vigentes] = await Promise.all([prepararEnvio(), direccionesSuprimidas(lotes.map((l) => l.correo)), cargarPlantillas()]);
  if (!envio) return { ...r, ok: false, motivo: MENSAJE_SIN_CONFIGURAR };
  const base = urlBasePlataforma((await parametros()).urlPlataforma);

  let enviadosEnLote = 0;
  for (const [i, { correo, nuevas }] of lotes.entries()) {
    if (Date.now() - inicio > PRESUPUESTO_MS) {
      r.pendientes = lotes.length - i;
      break;
    }
    try {
      const { asunto, html } = renderizarMensaje(mensajeAlertas(nuevas, base), base, vigentes);
      if (suprimidas.has(correo)) {
        await registrarLote(correo, nuevas, asunto, { estado: "OMITIDO", error: MOTIVO_SUPRIMIDA });
        r.omitidos!++;
        continue;
      }
      if (enviadosEnLote > 0) await pausa();
      enviadosEnLote++;
      const lote = randomUUID();
      const resultado = await envio.enviar({ para: [correo], asunto, html, encabezados: { [ENCABEZADO_ENVIO]: lote } });
      r.usuarios++;
      r.alertas += nuevas.length;
      if (resultado.ok) r.correos++;
      else r.fallidos++;
      await registrarLote(correo, nuevas, asunto, { estado: resultado.ok ? "ENVIADO" : "FALLIDO", error: resultado.ok ? null : resultado.mensaje, envio: lote });
    } catch (err) {
      r.fallidos++;
      console.error(`Alertas para ${correo} no procesadas:`, err);
    }
  }
  r.ok = r.fallidos === 0;
  return r;
}
