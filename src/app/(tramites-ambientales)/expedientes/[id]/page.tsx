import Link from "next/link";
import { nombreFlujo } from "@/lib/flujo-nombre";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Eye, Lock, MapPin, Hand, User, FileText, Clock, AlertTriangle, Check, CheckCircle2, Inbox, Tag, Printer, Hash, ChevronDown, Footprints, ListOrdered, History, Settings2, CalendarDays, ClipboardCheck, MessageSquare, GitBranch, CheckCheck, Workflow, ExternalLink } from "lucide-react";
import { urlVitalPublico } from "@/lib/vital-links";
import { FlujoTrabajoPanel } from "@/components/FlujoTrabajoPanel";
import { usuarioFlujo, type UsuarioFlujo } from "@/lib/flujos";
import { PestanasDetalle } from "@/components/sgdea/PestanasDetalle";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { EstadoBadge } from "@/components/EstadoBadge";
import { infoEvento } from "@/components/EventoIcono";
import { Field, SectionHelp } from "@/components/Field";
import { SubirDocumentoPasoForm } from "@/components/SubirDocumentoPasoForm";
import { cargoCoincideConPaso, cargoCanonico, cargosEnTexto, puedeGestionarPaso } from "@/lib/cargos";
import { ProgresoExpediente, pasosParaAvance } from "@/components/ProgresoExpediente";
import { documentoEtapaAbierta, puedeIntentarEliminarDocumento } from "@/lib/documentos";
import {
  obtenerPermisosUsuario,
  puedeVerExpedienteTramite,
  puedeEditarTramite,
  puedeAsignarFirmantesDocumentoTramite,
  puedeValidarDocumentoTramite,
  puedePlanearVisitas,
  puedeAnularVisitas,
} from "@/lib/permisos";
import { puedeActuarSolicitud } from "@/lib/solicitudes-firma";
import { rotuloCalidadFirma } from "@/lib/calidad-firma";
import { EliminarDocumentoBoton } from "@/components/EliminarDocumentoBoton";
import { PersonalAsignadoTramiteForm } from "@/components/planeador/PersonalAsignadoTramiteForm";
import { RegistrarReciente } from "@/components/RegistrarReciente";
import { esContratista } from "@/lib/jerarquia-firma";
import { ProgramarVisitaForm } from "@/components/planeador/ProgramarVisitaForm";
import { AccionesVisita } from "@/components/planeador/AccionesVisita";
import { CLASE_ESTADO_VISITA, ETIQUETA_ESTADO_VISITA, expedienteEnEjecucion, finEfectivo, horaCorta, lugarSugerido, partesColombia } from "@/lib/planeador";
import { opcionesAnulacion } from "@/lib/anular-visita";
import { CIERRES_ANTICIPADOS, evaluarCambioManualEstado, opcionFinalizar } from "@/lib/reglas-estado";
import { CLASE_RESULTADO_VISITA, ETIQUETA_RESULTADO_VISITA, evaluarPasoParaVisita, faltaVisitaParaCompletar, visitaHabilitadaParaRegistro } from "@/lib/temas-visita";
import { EditarDocumentoBoton } from "@/components/EditarDocumentoBoton";
import { ValidarDocumentoBoton } from "@/components/ValidarDocumentoBoton";
import { BotonRecordarFirma } from "@/components/BotonRecordarFirma";
import { AsignarFirmantesModal } from "@/components/AsignarFirmantesModal";
import { ConfirmarFirmaModal } from "@/components/ConfirmarFirmaModal";
import { VistaPreviaDocumento } from "@/components/VistaPreviaDocumento";
import { MapaSoloLectura } from "@/components/MapaSoloLectura";
import { regimenTributarioLabel } from "@/lib/regimen-tributario";
import { formatearFecha, formatearFechaHora } from "@/lib/fecha";
import { PanelGestionDocumental, BotonCerrarExpediente } from "@/components/gestion-documental/PanelGestionDocumental";
import { ReclasificarTrdForm } from "@/components/trd/ReclasificarTrdForm";
import { DetallesPerezosos } from "@/components/trd/CatalogoTrd";
import { resumenRetencion, subserieBuscable } from "@/lib/trd-presentacion";
import { MENSAJE_EXPEDIENTE_CERRADO, firmasPendientesTramite, mensajeFirmasPendientes } from "@/lib/archivo-central";
import { ESTADOS_TERMINALES_EXPEDIENTE, tramiteFinalizado } from "@/lib/estados-expediente";
import { BandaTablero } from "@/components/tablero";
import { aGms } from "@/lib/coordenadas-geograficas";
import { DevolverCorreccion } from "@/components/DevolverCorreccion";
import { plazoPorDefecto } from "@/lib/correccion-solicitud";
import { CORREO_VENTANILLA_VIRTUAL } from "@/lib/solicitud-ambiental-db";

const ETIQUETA_ESTADO_VALIDACION: Record<string, string> = {
  PENDIENTE: "Pendiente de revisión",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
};
const CLASE_ESTADO_VALIDACION: Record<string, string> = {
  PENDIENTE: "bg-amber-50 text-amber-700",
  APROBADO: "bg-emerald-50 text-emerald-700",
  RECHAZADO: "bg-red-50 text-red-700",
};
const ETIQUETA_ROL_FIRMANTE: Record<string, string> = { FIRMA: "firma", VISTO_BUENO: "visto bueno", LECTURA: "lectura" };

function etiquetaFirmante(s: { rol: string; calidad?: string | null }): string {
  const rotulo = s.rol === "FIRMA" ? rotuloCalidadFirma(s.calidad) : null;
  return rotulo ? rotulo.toLowerCase() : ETIQUETA_ROL_FIRMANTE[s.rol] ?? s.rol;
}
const ETIQUETA_ESTADO_SOLICITUD: Record<string, string> = { PENDIENTE: "pendiente", COMPLETADA: "completada", RECHAZADA: "rechazada" };
const CLASE_ESTADO_SOLICITUD: Record<string, string> = {
  PENDIENTE: "bg-amber-50 text-amber-700",
  COMPLETADA: "bg-emerald-50 text-emerald-700",
  RECHAZADA: "bg-red-50 text-red-700",
};
const ETIQUETA_ACCION_AUDITORIA: Record<string, string> = { CREA: "Subió", MODIFICA: "Editó", ELIMINA: "Eliminó", VALIDA: "Validó" };
const CLASE_ACCION_AUDITORIA: Record<string, string> = {
  CREA: "bg-cdmb-50 text-cdmb-700",
  MODIFICA: "bg-amber-50 text-amber-700",
  ELIMINA: "bg-red-50 text-red-700",
  VALIDA: "bg-emerald-50 text-emerald-700",
};

const ESTADOS = [
  "RADICADO",
  "EN_TRAMITE",
  "INFORMACION_ADICIONAL_REQUERIDA",
  "SUSPENDIDO",
  "APROBADO",
  "NEGADO",
  "DESISTIDO",
  "ARCHIVADO",
  "RECHAZADO",
] as const;

type Opcion = { respuesta: string; siguientePaso: number | null; resultado?: string };

const formatoFechaHistoria = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export default async function ExpedienteDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; ok?: string; asignar?: string }>;
}) {
  const { id } = await params;
  const { error, ok, asignar } = await searchParams;

  const [expediente, usuariosActivos, cargos] = await Promise.all([
    db.expediente.findUnique({
      where: { id },
      include: {
        tramiteTipo: true,
        flujo: { include: { pasos: { orderBy: { numero: "asc" } } } },
        solicitudesVital: {
          take: 1,
          select: { id: true, idVital: true, documentosReportados: true, documentos: { orderBy: { createdAt: "asc" }, select: { id: true, nombre: true } } },
        },
        documentos: {
          orderBy: { createdAt: "desc" },
          include: {
            subidoPor: true,
            firmas: true,
            solicitudesFirma: { include: { usuarioAsignado: { select: { nombre: true } } }, orderBy: { orden: "asc" } },
          },
        },
        eventos: { orderBy: { createdAt: "asc" }, include: { usuario: true } },
        visitasTecnicas: { orderBy: { createdAt: "desc" }, include: { capturadoPor: true } },
        visitasProgramadas: {
          orderBy: { fechaHora: "asc" },
          include: {
            profesional: { select: { nombre: true } },
            programadaPor: { select: { nombre: true } },
            visitaTecnica: { select: { id: true, resultado: true, finalizadaEn: true, conceptoNumero: true, documentoConceptoId: true } },
          },
        },
        creadoPor: true,
        responsableActual: true,
        usuariosAsignados: true,
        cargosAsignados: true,
        solicitante: true,
        archivadoPor: { select: { nombre: true } },
        subserie: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
            retencionGestionAnios: true,
            retencionCentralAnios: true,
            disposicionesFinal: true,
            serie: { select: { codigo: true, nombre: true, dependencia: { select: { nombre: true } } } },
          },
        },
        comunicaciones: { orderBy: { fechaRadicacion: "desc" }, select: { id: true, tipo: true, radicado: true, asunto: true, fechaRadicacion: true, estado: true } },
      },
    }),
    db.usuario.findMany({
      where: { activo: true },
      orderBy: { nombre: "asc" },
      select: {
        id: true,
        nombre: true,
        cargoAsignaciones: { select: { encargo: true, cargo: { select: { nombre: true } } } },
        dependencia: { select: { nombre: true } },
        rolesContratacion: true,
        denominacionEmpleo: true,
      },
    }),
    db.cargo.findMany({ orderBy: { orden: "asc" } }),
  ]);

  if (!expediente) notFound();

  const session = await getSession();
  const cerrado = expediente.archivado;
  let puedeEditarPorRol = true;
  let puedeAsignarFirmantes = false;
  let puedeValidar = false;
  let planificador = false;
  let anulador = false;
  let usuarioFlujoActual: UsuarioFlujo | null = null;
  if (session) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    if (!puedeVerExpedienteTramite(permisos, expediente)) notFound();
    puedeEditarPorRol = puedeEditarTramite(permisos, expediente.tramiteTipoId);
    puedeAsignarFirmantes = !cerrado && puedeAsignarFirmantesDocumentoTramite(permisos);
    puedeValidar = !cerrado && puedeValidarDocumentoTramite(permisos);
    planificador = puedePlanearVisitas(permisos);
    anulador = puedeAnularVisitas(permisos);
    usuarioFlujoActual = await usuarioFlujo(session.userId, permisos, "TRAMITES");
  }
  const enEjecucion = expedienteEnEjecucion(expediente);
  const visitasVigentes = expediente.visitasProgramadas.filter((v) => v.estado !== "CANCELADA").length;
  const profesionalesAsignados = expediente.usuariosAsignados.map((u) => ({ id: u.id, nombre: u.nombre }));
  const manana = partesColombia(new Date(Date.now() + 24 * 60 * 60 * 1000)).fecha;
  const hoyColombia = partesColombia(new Date()).fecha;
  const pasoVisita = evaluarPasoParaVisita(expediente.flujo.pasos, expediente.pasoActualNumero);
  const visitasVigentesLista = expediente.visitasProgramadas.filter((v) => v.estado !== "CANCELADA");
  const requiereVisita = enEjecucion && pasoVisita.permite;
  const motivoBloqueoAprobacion = evaluarCambioManualEstado(expediente.flujo.pasos, expediente.pasoActualNumero, "APROBADO").motivo;
  const puedeEditar = puedeEditarPorRol && !cerrado;
  const firmasPendientes = cerrado ? 0 : await firmasPendientesTramite(expediente.id);

  const idsDocumentos = expediente.documentos.map((d) => d.id);
  const trazabilidad =
    idsDocumentos.length > 0
      ? await db.auditoriaDoc.findMany({
          where: { entidad: "ExpedienteDocumento", entidadId: { in: idsDocumentos } },
          orderBy: { secuencia: "asc" },
          include: { usuario: { select: { nombre: true } } },
        })
      : [];
  const usuariosOpciones = usuariosActivos.map((u) => ({ id: u.id, nombre: u.nombre, dependenciaNombre: u.dependencia?.nombre ?? null }));
  const pasos = expediente.flujo.pasos;
  const currentIndex = pasos.findIndex((p) => p.numero === expediente.pasoActualNumero);
  const pasoActual = currentIndex >= 0 ? pasos[currentIndex] : null;
  const siguientePaso = currentIndex >= 0 ? pasos[currentIndex + 1] : null;
  const esTerminal = ["APROBADO", "NEGADO", "DESISTIDO", "ARCHIVADO", "RECHAZADO"].includes(expediente.estado);
  const esMiPaso = pasoActual ? cargoCoincideConPaso(session?.cargos, pasoActual.responsables) : false;
  // Finalizado: estado final + último paso cumplido. Resuelto: ya hay decisión (aprobado/negado)
  // pero faltan pasos del procedimiento (notificar…), que se siguen gestionando normalmente.
  const finalizado = tramiteFinalizado(expediente);
  // Solicitudes en línea: devolución al solicitante para corrección en el mismo expediente.
  const datosCorreccion = expediente.codigoSolicitudPublica
    ? await db.expediente.findUnique({
        where: { id: expediente.id },
        select: {
          cuentaCiudadanaId: true,
          requerimientosCorreccion: {
            where: { estado: "PENDIENTE" },
            take: 1,
            select: { plazoHasta: true, mensaje: true, items: { select: { titulo: true, motivo: true, reemplazoId: true } } },
          },
          documentos: {
            where: { subidoPor: { email: CORREO_VENTANILLA_VIRTUAL }, estadoValidacion: { not: "RECHAZADO" } },
            select: { id: true, nombre: true, requisito: { select: { nombre: true } } },
            orderBy: { createdAt: "asc" },
          },
          tramiteTipo: { select: { documentosRequeridos: { select: { id: true, nombre: true }, orderBy: { nombre: "asc" } } } },
        },
      })
    : null;
  const resuelto = esTerminal && !finalizado;
  // Desistido/archivado/rechazado sin finalizar: ese paso es el último de su rama.
  const cierrePendiente = resuelto && (CIERRES_ANTICIPADOS as readonly string[]).includes(expediente.estado);
  const finalizable = opcionFinalizar(pasos, expediente.pasoActualNumero, expediente.estado);
  const ETIQUETA_FINAL: Record<string, string> = { APROBADO: "aprobado", NEGADO: "negado" };
  // Asignar / reasignar el expediente: quien planea las visitas (administrador, Subdirector(a) SEYCA,
  // Coordinador(a) de Evaluación o perfil con el permiso), mientras el trámite no haya finalizado.
  const puedeAsignarPersonal = planificador && !cerrado && !finalizado;
  const personasAsignables = usuariosActivos.map((u) => ({
    id: u.id,
    nombre: u.nombre,
    cargos: u.cargoAsignaciones.map((uc) => ({ nombre: uc.cargo.nombre, encargo: uc.encargo })),
    dependenciaNombre: u.dependencia?.nombre ?? null,
    contratista: esContratista(u),
  }));
  const sugeridosPaso = pasoActual
    ? {
        numero: pasoActual.numero,
        titulo: pasoActual.titulo,
        usuarioIds: usuariosActivos
          .filter((u) => cargoCoincideConPaso(u.cargoAsignaciones.map((uc) => uc.cargo.nombre), pasoActual.responsables))
          .map((u) => u.id),
      }
    : null;
  const formAsignar = (variante: "principal" | "discreto", abrirAlCargar = false) => (
    <PersonalAsignadoTramiteForm
      expedienteId={expediente.id}
      usuarios={personasAsignables}
      cargos={cargos.map((c) => ({ id: c.id, nombre: c.nombre }))}
      usuariosIniciales={expediente.usuariosAsignados.map((u) => u.id)}
      cargosIniciales={expediente.cargosAsignados.map((c) => c.id)}
      variante={variante}
      sugeridos={sugeridosPaso}
      responsableActual={expediente.responsableActual?.nombre ?? null}
      abrirAlCargar={abrirAlCargar}
    />
  );
  const formFinalizar = pasoActual ? (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        {(finalizable.resultados.length > 0 ? finalizable.resultados : [null]).map((r) => (
          <form key={r ?? "actual"} action={`/api/expedientes/${expediente.id}/avanzar`} method="post">
            <input type="hidden" name="pasoDesde" value={expediente.pasoActualNumero} />
            <input type="hidden" name="finalizar" value="1" />
            {r && <input type="hidden" name="resultadoFinal" value={r} />}
            <button
              type="submit"
              className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium text-white ${
                r === "NEGADO" ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              {finalizable.resultados.length > 1 && r
                ? `Completar el paso ${pasoActual.numero} y finalizar: ${ETIQUETA_FINAL[r] ?? r.toLowerCase()}`
                : `Completar el paso ${pasoActual.numero} y finalizar el trámite`}
            </button>
          </form>
        ))}
      </div>
      <p className="text-xs text-stone-500">
        {cierrePendiente
          ? "El trámite ya tiene estado final en esta rama del procedimiento: al completar este paso queda finalizado (100 %) con la fecha de hoy."
          : "Es el último paso del procedimiento: el trámite queda finalizado (100 %) con la fecha de hoy."}
      </p>
    </div>
  ) : null;
  const puedeAvanzar = puedeEditar && !finalizado && pasoActual ? puedeGestionarPaso(session, pasoActual.responsables) : false;
  const cargosDelPasoActual = pasoActual ? cargosEnTexto(pasoActual.responsables.join(" | ")) : [];
  // Paso de «realizar visita» sin hoja de visita: no se completa (salvo el administrador) y se avisa arriba.
  const faltaVisita =
    !cerrado && !finalizado && !cierrePendiente && enEjecucion && faltaVisitaParaCompletar(pasos, pasoActual, expediente.visitasTecnicas);
  const bloqueadoPorVisita = faltaVisita && session?.rol !== "ADMIN";
  const visitaPorRegistrar = faltaVisita ? visitasVigentesLista.find((v) => v.estado === "PROGRAMADA" && !v.visitaTecnica) ?? null : null;
  const visitaPorRegistrarHabilitada = visitaPorRegistrar
    ? visitaHabilitadaParaRegistro(partesColombia(visitaPorRegistrar.fechaHora).fecha, hoyColombia)
    : false;
  const puedeRegistrarVisitaPendiente =
    Boolean(visitaPorRegistrar) && visitaPorRegistrarHabilitada && puedeEditar && (planificador || session?.userId === visitaPorRegistrar?.profesionalId);
  const avisoVisita =
    faltaVisita && pasoActual ? (
      <div id="aviso-visita" className="scroll-mt-28 rounded-xl border-2 border-amber-400 bg-amber-50 p-4 text-amber-950">
        <div className="flex items-start gap-3">
          <MapPin className="mt-0.5 h-6 w-6 flex-none text-amber-600" aria-hidden />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-base font-semibold">Falta registrar la visita técnica</p>
            <p className="text-sm">
              El paso {pasoActual.numero} exige la hoja de visita. Mientras no se registre, el paso no se puede completar.
            </p>
            {visitaPorRegistrar ? (
              <p className="text-sm">
                Visita programada para el <strong>{formatearFecha(visitaPorRegistrar.fechaHora)}</strong> a las{" "}
                {horaCorta(visitaPorRegistrar.fechaHora)}, a cargo de <strong>{visitaPorRegistrar.profesional.nombre}</strong>.
                {!visitaPorRegistrarHabilitada && " La hoja se registra a partir de ese día."}
                {visitaPorRegistrarHabilitada && !puedeRegistrarVisitaPendiente && " La registra el profesional a cargo o quien planea las visitas."}
              </p>
            ) : (
              <p className="text-sm">
                {visitasVigentesLista.some((v) => v.estado === "NO_REALIZADA")
                  ? "La última visita no se realizó y no hay otra programada."
                  : "La visita no está programada."}{" "}
                {planificador
                  ? "Prográmela en el Planeador."
                  : "La programa el Coordinador(a) de Evaluación o el Subdirector(a) en el Planeador."}
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              {puedeRegistrarVisitaPendiente && visitaPorRegistrar && (
                <Link
                  href={`/expedientes/${expediente.id}/visitas/${visitaPorRegistrar.id}`}
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden />
                  Registrar la visita
                </Link>
              )}
              {!visitaPorRegistrar && planificador && (
                <a
                  href="#planeador"
                  className="inline-flex items-center gap-1.5 rounded-md bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                >
                  <CalendarDays className="h-4 w-4" aria-hidden />
                  Programar la visita
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    ) : null;
  const misCargosConEncargo = (session?.cargos ?? []).map((c) => (session?.cargosEncargo.includes(c) ? `${c} (E)` : c));
  const visitasDelPasoActual = pasoActual
    ? expediente.visitasTecnicas.filter((v) => v.pasoNumero === pasoActual.numero)
    : [];

  const gruposDocumentos: Array<[number | null, typeof expediente.documentos]> = [];
  for (const doc of expediente.documentos) {
    let grupo = gruposDocumentos.find(([num]) => num === doc.pasoNumero);
    if (!grupo) {
      grupo = [doc.pasoNumero, []];
      gruposDocumentos.push(grupo);
    }
    grupo[1].push(doc);
  }
  gruposDocumentos.sort(([a], [b]) => (a ?? -1) - (b ?? -1));

  const documentosPasoActual = pasoActual ? expediente.documentos.filter((d) => d.pasoNumero === pasoActual.numero) : [];

  const filaDocumento = (doc:(typeof expediente.documentos)[number]) => {
    const abierta = documentoEtapaAbierta(doc.pasoNumero, expediente.pasoActualNumero);
    const puede =
      puedeEditar &&
      puedeIntentarEliminarDocumento({
        esAdmin: session?.rol === "ADMIN",
        esQuienLoSubio: session?.userId === doc.subidoPorId,
        etapaAbierta: abierta,
      });
    const solicitudes = doc.solicitudesFirma.map((s) => ({
      id: s.id,
      usuarioAsignadoId: s.usuarioAsignadoId,
      usuarioAsignadoNombre: s.usuarioAsignado.nombre,
      rol: s.rol,
      orden: s.orden,
      calidad: s.calidad,
      estado: s.estado,
      completadoEn: s.completadoEn ? formatearFechaHora(s.completadoEn) : null,
    }));
    // Quien solicitó la firma o ya firmó puede recordarle al firmante pendiente cuyo turno ya llegó.
    const puedoRecordar = (s: (typeof solicitudes)[number]) =>
      !cerrado &&
      !!session &&
      s.estado === "PENDIENTE" &&
      s.rol !== "LECTURA" &&
      s.usuarioAsignadoId !== session.userId &&
      puedeActuarSolicitud(solicitudes, s) &&
      (session.rol === "ADMIN" ||
        doc.solicitudesFirma.some((o) => o.id === s.id && o.asignadoPorId === session.userId) ||
        solicitudes.some((o) => o.usuarioAsignadoId === session.userId && o.estado === "COMPLETADA" && o.rol !== "LECTURA"));
    const miSolicitud = session
      ? solicitudes.find((s) => s.usuarioAsignadoId === session.userId && s.estado === "PENDIENTE" && s.rol !== "LECTURA")
      : undefined;
    const puedeActuarYo = !cerrado && miSolicitud && puedeActuarSolicitud(solicitudes, miSolicitud);
    const firmado = doc.mimeType === "application/pdf" && (doc.firmas.length > 0 || doc.solicitudesFirma.some((s) => s.rol === "VISTO_BUENO" && s.estado === "COMPLETADA"));
    return (
      <li key={doc.id} className="flex flex-col gap-2 px-4 py-2.5 text-sm lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 lg:flex-1">
          <a
            href={`/api/documentos/${doc.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-cdmb-700 hover:underline"
          >
            <FileText className="h-3.5 w-3.5 flex-none" aria-hidden />
            {doc.nombre}
          </a>
          {doc.descripcion && <p className="text-xs text-stone-500">{doc.descripcion}</p>}
          <p className="text-xs text-stone-400">
            {doc.subidoPor.nombre} · {formatearFecha(doc.createdAt)}
          </p>
          {solicitudes.some((s) => s.estado !== "RECHAZADA") && (
            <div className="mt-1 flex flex-wrap gap-1">
              {solicitudes
                .filter((s) => s.estado !== "RECHAZADA")
                .map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1">
                    <span className={`rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${CLASE_ESTADO_SOLICITUD[s.estado]}`}>
                      {s.usuarioAsignadoNombre} · {etiquetaFirmante(s)} · {ETIQUETA_ESTADO_SOLICITUD[s.estado]}
                    </span>
                    {puedoRecordar(s) && <BotonRecordarFirma solicitudId={s.id} nombre={s.usuarioAsignadoNombre} />}
                  </span>
                ))}
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 lg:max-w-[60%] lg:justify-end">
          <span className={`rounded-sm px-2 py-0.5 text-[11px] font-medium ${CLASE_ESTADO_VALIDACION[doc.estadoValidacion]}`}>
            {ETIQUETA_ESTADO_VALIDACION[doc.estadoValidacion]}
          </span>
          {doc.requiereFirma && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                solicitudes.some((s) => s.rol === "FIRMA") ? "bg-emerald-50 text-emerald-700" : "animate-pulse bg-amber-100 text-amber-800"
              }`}
            >
              {solicitudes.some((s) => s.rol === "FIRMA") ? "Firmante asignado" : "Requiere asignar firmante"}
            </span>
          )}
          <VistaPreviaDocumento
            url={`/api/documentos/${doc.id}${firmado ? "/rotulado" : ""}`}
            nombre={doc.nombre}
            mimeType={doc.mimeType}
          />
          {puedeValidar && doc.estadoValidacion !== "APROBADO" && (
            <ValidarDocumentoBoton documentoId={doc.id} nombre={doc.nombre} endpoint={`/api/documentos/${doc.id}/validar`} />
          )}
          {firmado && (
            <a
              href={`/api/documentos/${doc.id}/rotulado`}
              target="_blank"
              rel="noreferrer"
              title="PDF con el sello de firma electrónica y el QR de verificación estampados"
              className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden />
              Con firma
            </a>
          )}
          {miSolicitud && puedeActuarYo && (
            <ConfirmarFirmaModal
              rol={miSolicitud.rol === "FIRMA" ? "FIRMA" : "VISTO_BUENO"}
              endpointCompletar={`/api/solicitudes-firma/${miSolicitud.id}/completar`}
              endpointRechazar={`/api/solicitudes-firma/${miSolicitud.id}/rechazar`}
              documentoUrl={`/api/documentos/${doc.id}${firmado ? "/rotulado" : ""}`}
              documentoNombre={doc.nombre}
              documentoMimeType={doc.mimeType}
            />
          )}
          {miSolicitud && !cerrado && !puedeActuarYo && (
            <Link
              href={`/firmas/firmar/${miSolicitud.id}`}
              title="Primero debe firmar quien tiene un turno anterior. Ver quién falta."
              className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              Su {miSolicitud.rol === "FIRMA" ? "firma" : "visto bueno"} espera turno
            </Link>
          )}
          {puedeAsignarFirmantes && (
            <AsignarFirmantesModal conCalidad
              permiteQuitar endpointAsignar={`/api/documentos/${doc.id}/solicitudes-firma`}
              usuarios={usuariosOpciones}
              firmantesActuales={solicitudes}
            />
          )}
          <EditarDocumentoBoton
            documentoId={doc.id}
            expedienteId={expediente.id}
            nombreActual={doc.nombre}
            requiereFirmaActual={doc.requiereFirma}
            etapaAbierta={abierta}
            puedeEditar={puede}
          />
          <EliminarDocumentoBoton documentoId={doc.id} nombre={doc.nombre} etapaAbierta={abierta} puedeEliminar={puede} />
        </div>
      </li>
    );
  };

  const solicitudVital = expediente.solicitudesVital[0] ?? null;

  return (
    <div className="space-y-4">
      <RegistrarReciente href={`/expedientes/${expediente.id}`} titulo={expediente.numero} detalle={[expediente.tramiteTipo.nombre, expediente.solicitanteNombre].filter(Boolean).join(" · ")} modulo="Trámites 2.0" />
      <BandaTablero>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/expedientes"
            title="Volver al listado de expedientes"
            aria-label="Volver al listado de expedientes"
            className="flex h-8 w-8 flex-none items-center justify-center rounded border border-stone-200 text-stone-500 hover:bg-stone-50 hover:text-stone-800"
          >
            <ListOrdered className="h-4 w-4" aria-hidden />
          </Link>
          <h1 className="text-xl font-semibold text-stone-900">{expediente.numero}</h1>
          <EstadoBadge estado={expediente.estado} />
          {finalizado && (
            <span
              className="inline-flex items-center gap-1 rounded-sm bg-emerald-600 px-2 py-0.5 text-xs font-medium text-white"
              title="Se completó el último paso del procedimiento"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden />
              Finalizado{expediente.fechaCierre && <> el {formatearFecha(expediente.fechaCierre)}</>}
            </span>
          )}
          {cerrado && (
            <a
              href="#gestion-documental"
              className="inline-flex items-center gap-1 rounded-sm bg-stone-800 px-2 py-0.5 text-xs font-medium text-white hover:bg-stone-700"
            >
              <Lock className="h-3 w-3" aria-hidden />
              Cerrado y archivado
            </a>
          )}
          <Link
            href={`/expedientes/${expediente.id}/ficha-firma`}
            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden />
            Ficha técnica de firmas
          </Link>
        </div>
        <p className="text-sm text-stone-500">
          <Link href={`/tramites/${expediente.tramiteTipo.slug}`} className="hover:text-cdmb-700">
            {expediente.tramiteTipo.nombre}
          </Link>{" "}
          · {nombreFlujo(expediente.flujo.nombre)}
        </p>
        {solicitudVital && (
          <details className="mt-2 text-sm">
            <summary className="cursor-pointer text-cdmb-800">
              Radicado desde la solicitud{" "}
              <Link href={`/vital/${solicitudVital.id}`} className="font-medium text-cdmb-700 hover:underline">
                VITAL {solicitudVital.idVital}
              </Link>{" "}
              · Anexos en VITAL ({Math.max(solicitudVital.documentos.length, solicitudVital.documentosReportados ?? 0)})
            </summary>
            <p className="mt-1 text-xs">
              <a href={urlVitalPublico(solicitudVital.idVital)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-cdmb-700 hover:underline">
                Ver anexos en VITAL <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </p>
            {solicitudVital.documentos.length === 0 ? (
              <p className="mt-1 text-xs text-stone-500">
                La lista de anexos se consulta en la{" "}
                <Link href={`/vital/${solicitudVital.id}`} className="text-cdmb-700 hover:underline">ficha de la solicitud</Link>.
              </p>
            ) : (
              <ul className="mt-1 space-y-0.5">
                {solicitudVital.documentos.map((a) => (
                  <li key={a.id} className="flex items-center gap-1.5 text-xs">
                    <FileText className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden />
                    <a href={`/api/vital-documentos/${a.id}`} target="_blank" rel="noreferrer" className="truncate text-cdmb-700 hover:underline">
                      {a.nombre}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
        {datosCorreccion && (
          <div className="mt-2 text-sm">
            <p className="text-xs text-stone-500">
              Radicada en línea · solicitud <span className="font-mono">{expediente.codigoSolicitudPublica}</span>
              {datosCorreccion.cuentaCiudadanaId ? " · el solicitante la sigue en «Mis solicitudes»" : ""}
            </p>
            <DevolverCorreccion
              expedienteId={expediente.id}
              documentos={datosCorreccion.documentos.map((d) => ({ id: d.id, nombre: d.nombre, titulo: d.requisito?.nombre ?? d.nombre }))}
              requisitos={datosCorreccion.tramiteTipo.documentosRequeridos}
              plazoSugerido={plazoPorDefecto(new Date())}
              pendiente={
                datosCorreccion.requerimientosCorreccion[0]
                  ? {
                      plazoHasta: formatearFecha(datosCorreccion.requerimientosCorreccion[0].plazoHasta),
                      mensaje: datosCorreccion.requerimientosCorreccion[0].mensaje,
                      items: datosCorreccion.requerimientosCorreccion[0].items.map((i) => ({ titulo: i.titulo, motivo: i.motivo, respondido: Boolean(i.reemplazoId) })),
                    }
                  : null
              }
              puedeGestionar={puedeEditar && !finalizado}
              tieneCorreo={Boolean(expediente.solicitanteEmail || datosCorreccion.cuentaCiudadanaId)}
            />
          </div>
        )}
        <div className="mt-3 max-w-md">
          <ProgresoExpediente
            pasoActualNumero={expediente.pasoActualNumero}
            totalPasos={pasos.length}
            pasosAvance={pasosParaAvance(pasos.map((p) => p.titulo))}
            estado={expediente.estado}
            finalizado={finalizado}
            tamaño="grande"
          />
        </div>
      </BandaTablero>

      {ok && <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{ok}</div>}
      {error && !["sin-permiso-paso", "sin-permiso-estado"].includes(error) && (
        <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error === "cerrado" ? MENSAJE_EXPEDIENTE_CERRADO : error}</div>
      )}
      {!puedeEditarPorRol && (
        <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <Eye className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
          Solo lectura.
        </div>
      )}
      {error === "sin-permiso-paso" && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
          No pudo avanzarse el paso: según el procedimiento, este paso le corresponde a{" "}
          <strong>{cargosDelPasoActual.join(", ") || "otro cargo"}</strong>, y su cargo actual no coincide. Solo un
          administrador o un funcionario con ese cargo puede completarlo.
        </div>
      )}
      {error === "sin-permiso-estado" && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
          Solo un administrador puede cambiar el estado del expediente manualmente.
        </div>
      )}

      <PestanasDetalle
        etiqueta="Secciones del expediente"
        inicial="paso"
        grupos={[
          {
            id: "paso",
            label: "Paso actual",
            icono: <Footprints className="h-4 w-4" aria-hidden />,
            contenido: (
              <>
              {cerrado ? (
                <div className="flex items-start gap-2 rounded-xl border border-stone-300 bg-stone-50 p-4 text-sm text-stone-700">
                  <Lock className="mt-0.5 h-4 w-4 flex-none text-stone-500" aria-hidden />
                  <span>
                    Expediente cerrado
                    {expediente.archivadoEn && <> el {formatearFechaHora(expediente.archivadoEn)}</>}
                    {expediente.archivadoPor && <> por {expediente.archivadoPor.nombre}</>} y archivado como expediente digital. Se
                    consulta en modo lectura; para modificarlo debe reabrirse desde Administración.{" "}
                    <Link href={`/expediente-electronico/${expediente.id}`} className="font-medium text-cdmb-700 hover:underline">
                      Ver el expediente electrónico
                    </Link>
                  </span>
                </div>
              ) : (
                finalizado ? (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none text-emerald-600" aria-hidden />
                    <span>
                      <strong>Trámite finalizado</strong>
                      {expediente.fechaCierre && <> el {formatearFechaHora(expediente.fechaCierre)}</>} con resultado{" "}
                      <EstadoBadge estado={expediente.estado} />. Para archivarlo como expediente digital, ciérrelo desde la pestaña Administración.
                    </span>
                  </div>
                ) : (
                  resuelto && (
                    <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 flex-none text-sky-600" aria-hidden />
                      <span>
                        Decisión registrada: <EstadoBadge estado={expediente.estado} />. El trámite aún no termina:{" "}
                        {cierrePendiente
                          ? "complete este paso y use «Finalizar el trámite»."
                          : "complete los pasos que faltan del procedimiento (notificación, registro…) y, en el último, use «Finalizar el trámite»."}
                      </span>
                    </div>
                  )
                )
              )}
              {avisoVisita}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-start">
                <div className="rounded-xl md:col-span-1 border border-stone-200 bg-white shadow-soft p-4 text-xs text-stone-500">
                  <p>
                    <span className="font-medium text-stone-700">Radicado:</span>{" "}
                    {formatearFecha(expediente.fechaRadicacion)}
                  </p>
                  <p>
                    <span className="font-medium text-stone-700">Creado por:</span> {expediente.creadoPor.nombre}
                  </p>
                  {expediente.responsableActual && (
                    <p>
                      <span className="font-medium text-stone-700">A cargo de:</span> {expediente.responsableActual.nombre}
                    </p>
                  )}
                </div>
                <div className="rounded-xl md:col-span-2 border border-stone-200 bg-white shadow-soft p-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-stone-900">Personal asignado</h3>
                    <div className="flex items-center gap-3">
                      <a href="#planeador" className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                        Planeador
                      </a>
                      {puedeAsignarPersonal && formAsignar("principal", asignar === "1")}
                    </div>
                  </div>
                  {expediente.usuariosAsignados.length === 0 && expediente.cargosAsignados.length === 0 ? (
                    <p className="text-sm text-stone-400">Sin asignar todavía.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {expediente.usuariosAsignados.map((u) => (
                        <span key={u.id} className="inline-flex items-center gap-1 rounded-sm bg-cdmb-50 px-2.5 py-1 text-xs font-medium text-cdmb-800">
                          <User className="h-3 w-3" aria-hidden />
                          {u.nombre}
                        </span>
                      ))}
                      {expediente.cargosAsignados.map((c) => (
                        <span key={c.id} className="inline-flex items-center gap-1 rounded-sm bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                          <Tag className="h-3 w-3" aria-hidden />
                          {c.nombre}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {pasoActual ? (
                <section className="rounded-xl border border-cdmb-300 bg-white p-5">
                  <div className="mb-1 flex items-center justify-between">
                    <p className="text-xs font-medium uppercase tracking-wide text-cdmb-600">
                      Paso actual ({pasoActual.numero} de {pasos.length})
                    </p>
                    {esMiPaso && (
                      <span className="inline-flex items-center gap-1 rounded-sm bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                        <Hand className="h-3 w-3" aria-hidden />
                        Corresponde a su cargo ({misCargosConEncargo.join(", ")})
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-semibold text-stone-900">{pasoActual.titulo}</h2>
                  <p className="mt-2 whitespace-pre-line text-sm text-stone-600">{pasoActual.descripcion}</p>

                  <dl className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                    {pasoActual.responsables.length > 0 && (
                      <div>
                        <dt className="flex items-center gap-1 font-medium text-stone-500">
                          <User className="h-3 w-3" aria-hidden />
                          Responsable
                        </dt>
                        <dd className="text-stone-700">
                          {Array.from(new Set(pasoActual.responsables.map(cargoCanonico))).join(", ")}
                        </dd>
                      </div>
                    )}
                    {pasoActual.documentos.length > 0 && (
                      <div>
                        <dt className="flex items-center gap-1 font-medium text-stone-500">
                          <FileText className="h-3 w-3" aria-hidden />
                          Documentos/registros de este paso
                        </dt>
                        <dd className="text-stone-700">{pasoActual.documentos.join(", ")}</dd>
                      </div>
                    )}
                    {pasoActual.tiempo && (
                      <div>
                        <dt className="flex items-center gap-1 font-medium text-stone-500">
                          <Clock className="h-3 w-3" aria-hidden />
                          Tiempo estimado
                        </dt>
                        <dd className="text-stone-700">{pasoActual.tiempo}</dd>
                      </div>
                    )}
                  </dl>

                  {puedeEditar && (
                    <div id="adjuntar" className="mt-4 scroll-mt-28 border-t border-stone-100 pt-4">
                      <SubirDocumentoPasoForm
                        expedienteId={expediente.id}
                        pasoNumero={pasoActual.numero}
                        documentosDelPaso={pasoActual.documentos}
                        documentosCargados={documentosPasoActual.map((d) => d.descripcion ?? "")}
                      />
                    </div>
                  )}

                  {documentosPasoActual.length > 0 && (
                    <div className="mt-4 border-t border-stone-100 pt-4">
                      <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
                        Documentos cargados en este paso ({documentosPasoActual.length})
                      </h3>
                      <p className="mb-2 text-xs text-stone-500">
                        Desde aquí se asignan firmantes, se firma, se da visto bueno o se valida cada archivo.
                      </p>
                      <ul className="divide-y divide-stone-100 rounded-lg border border-stone-100">
                        {documentosPasoActual.map((doc) => filaDocumento(doc))}
                      </ul>
                    </div>
                  )}

                  {(requiereVisita || visitasDelPasoActual.length > 0) && (
                  <div className="mt-4 border-t border-stone-100 pt-4">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-stone-500">Visita técnica</h3>
                      <a href="#planeador" className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden />
                        Ver en el Planeador
                      </a>
                    </div>
                    {requiereVisita &&
                      (visitasVigentesLista.length === 0 ? (
                        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden />
                          Visita técnica sin programar.
                        </p>
                      ) : (
                        <ul className="space-y-1.5">
                          {visitasVigentesLista.map((v) => {
                            const habilitada = visitaHabilitadaParaRegistro(partesColombia(v.fechaHora).fecha, hoyColombia);
                            const puedeRegistrarla =
                              v.estado === "PROGRAMADA" && !v.visitaTecnica && habilitada && puedeEditar && (planificador || session?.userId === v.profesionalId);
                            return (
                              <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2 text-xs">
                                <span className="min-w-0 text-stone-700">
                                  <span className="font-medium text-stone-900">
                                    {formatearFecha(v.fechaHora)} · {horaCorta(v.fechaHora)} – {horaCorta(finEfectivo(v))}
                                  </span>{" "}
                                  · {v.profesional.nombre}
                                  <span className={`ml-2 rounded-sm px-2 py-0.5 text-[11px] font-medium ${CLASE_ESTADO_VISITA[v.estado]}`}>
                                    {ETIQUETA_ESTADO_VISITA[v.estado]}
                                  </span>
                                </span>
                                {v.visitaTecnica ? (
                                  <Link href={`/expedientes/${expediente.id}/visitas/${v.id}`} className="font-medium text-cdmb-700 hover:underline">
                                    Ver hoja de visita
                                  </Link>
                                ) : (
                                  puedeRegistrarla && (
                                    <Link
                                      href={`/expedientes/${expediente.id}/visitas/${v.id}`}
                                      className="rounded-md bg-acento-500 px-2 py-1 font-medium text-white hover:bg-acento-600"
                                    >
                                      Registrar visita
                                    </Link>
                                  )
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      ))}
                    {!requiereVisita && visitasDelPasoActual.some((v) => v.visitaProgramadaId) && (
                      <ul className="space-y-1.5">
                        {visitasDelPasoActual
                          .filter((v) => v.visitaProgramadaId)
                          .map((v) => (
                            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 px-3 py-2 text-xs">
                              <span className="text-stone-700">
                                Visita registrada el {formatearFecha(v.inicioReal ?? v.capturadoEn)} · {v.capturadoPor.nombre}
                              </span>
                              <Link href={`/expedientes/${expediente.id}/visitas/${v.visitaProgramadaId}`} className="font-medium text-cdmb-700 hover:underline">
                                Ver hoja de visita
                              </Link>
                            </li>
                          ))}
                      </ul>
                    )}
                    {visitasDelPasoActual.some((v) => !v.visitaProgramadaId) && (
                      <ul className="mt-3 space-y-3">
                        {visitasDelPasoActual.filter((v) => !v.visitaProgramadaId).map((v) => (
                          <li key={v.id} className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
                            <MapaSoloLectura lat={v.lat} lon={v.lon} />
                            <p className="mt-2 text-xs text-stone-600">
                              Coordenadas geográficas: {aGms(v.lat, true)}, {aGms(v.lon, false)} ({v.lat.toFixed(6)}, {v.lon.toFixed(6)})
                              {v.precisionM != null && <> · Precisión reportada: ±{Math.round(v.precisionM)} m</>}
                            </p>
                            {v.nota && <p className="text-xs text-stone-600">Nota: {v.nota}</p>}
                            <p className="mt-0.5 text-xs text-stone-400">
                              Registro de ubicación anterior al Planeador · {v.capturadoPor.nombre} · {formatoFechaHistoria.format(v.createdAt)}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  )}

                  <div id="avanzar" className="mt-4 scroll-mt-28 border-t border-stone-100 pt-4">
                    {faltaVisita && !bloqueadoPorVisita && puedeAvanzar && (
                      <p className="mb-2 flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden />
                        No hay hoja de visita registrada en este paso. Como administrador puede completarlo igual (por ejemplo, si la visita se registró por fuera del sistema).
                      </p>
                    )}
                    {cerrado ? (
                      <p className="flex items-start gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-500">
                        <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                        Expediente cerrado: no admite cambios.
                      </p>
                    ) : !puedeEditar ? (
                      <p className="flex items-start gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-500">
                        <Eye className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                        Su acceso a este trámite es de solo lectura — no puede avanzar este paso.
                      </p>
                    ) : finalizado ? (
                      <p className="flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                        Trámite finalizado: todos los pasos del procedimiento están cumplidos.
                      </p>
                    ) : !puedeAvanzar ? (
                      <p className="flex items-start gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-500">
                        <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                        Este paso solo puede avanzarlo{" "}
                        <strong className="text-stone-700">{cargosDelPasoActual.join(", ")}</strong>
                        {session && session.cargos.length > 0 ? (
                          <> — su(s) cargo(s) actual(es): &quot;{misCargosConEncargo.join(", ")}&quot;.</>
                        ) : (
                          " — no tiene un cargo asignado."
                        )}{" "}
                        Puede seguir adjuntando documentos y registrando la visita técnica; para avanzar el paso, pídale
                        a la persona con ese cargo (o a un administrador) que lo haga.
                      </p>
                    ) : bloqueadoPorVisita ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled
                          className="cursor-not-allowed rounded-md bg-stone-200 px-4 py-2 text-sm font-medium text-stone-500"
                        >
                          Completar paso {pasoActual.numero}
                        </button>
                        <p className="flex items-start gap-2 text-sm font-medium text-amber-800">
                          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                          Registre primero la hoja de visita.{" "}
                          <a href="#aviso-visita" className="underline">
                            Ver qué falta
                          </a>
                        </p>
                      </div>
                    ) : cierrePendiente ? (
                      formFinalizar
                    ) : pasoActual.esDecision ? (
                      <div className="space-y-2">
                        <p className="flex items-start gap-1.5 text-xs font-medium text-stone-500">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden />
                          Seleccione la decisión:
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {Array.isArray(pasoActual.opciones) &&
                            (pasoActual.opciones as unknown as Opcion[]).map((op, idx) => (
                              <form key={idx} action={`/api/expedientes/${expediente.id}/avanzar`} method="post">
                                <input type="hidden" name="pasoDesde" value={expediente.pasoActualNumero} />
                                {op.siguientePaso != null && (
                                  <input type="hidden" name="siguientePasoNumero" value={op.siguientePaso} />
                                )}
                                {op.resultado && <input type="hidden" name="resultado" value={op.resultado} />}
                                <button
                                  type="submit"
                                  className="rounded-md border border-cdmb-300 bg-cdmb-50 px-3 py-1.5 text-sm font-medium text-cdmb-800 hover:bg-cdmb-100"
                                >
                                  {op.respuesta}
                                </button>
                              </form>
                            ))}
                          {!Array.isArray(pasoActual.opciones) && siguientePaso && (
                            <form action={`/api/expedientes/${expediente.id}/avanzar`} method="post">
                              <input type="hidden" name="pasoDesde" value={expediente.pasoActualNumero} />
                              <input type="hidden" name="siguientePasoNumero" value={siguientePaso.numero} />
                              <button
                                type="submit"
                                className="rounded-md bg-acento-500 px-4 py-2 text-sm font-medium text-white hover:bg-acento-600"
                              >
                                Continuar al paso {siguientePaso.numero}
                              </button>
                            </form>
                          )}
                        </div>
                        <p className="text-xs text-stone-400">
                          Si ninguna opción corresponde, utilice &quot;Cambiar estado manualmente&quot; en la pestaña Administración.
                        </p>
                      </div>
                    ) : siguientePaso ? (
                      <form action={`/api/expedientes/${expediente.id}/avanzar`} method="post">
                        <input type="hidden" name="pasoDesde" value={expediente.pasoActualNumero} />
                        <input type="hidden" name="siguientePasoNumero" value={siguientePaso.numero} />
                        <button
                          type="submit"
                          className="rounded-md bg-acento-500 px-4 py-2 text-sm font-medium text-white hover:bg-acento-600"
                        >
                          Marcar paso {pasoActual.numero} como completado → continuar al paso {siguientePaso.numero}
                        </button>
                      </form>
                    ) : (
                      formFinalizar
                    )}
                    {session?.rol === "ADMIN" && !cerrado && !finalizado && pasoActual.numero > (expediente.flujo.pasos[0]?.numero ?? 1) && (
                      <details className="mt-3 rounded-md border border-stone-200 bg-stone-50/60 px-3 py-2">
                        <summary className="cursor-pointer text-xs font-medium text-stone-600">Devolver a un paso anterior (administrador)</summary>
                        <form action={`/api/expedientes/${expediente.id}/retroceder`} method="post" className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,16rem)_1fr_auto] sm:items-end">
                          <label className="text-xs text-stone-600">
                            Paso
                            <select name="pasoNumero" defaultValue={expediente.flujo.pasos.filter((p) => p.numero < pasoActual.numero).at(-1)?.numero} className="mt-0.5 w-full rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm">
                              {expediente.flujo.pasos
                                .filter((p) => p.numero < pasoActual.numero)
                                .map((p) => (
                                  <option key={p.numero} value={p.numero}>
                                    {p.numero}. {p.titulo}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="text-xs text-stone-600">
                            Motivo
                            <input name="motivo" required maxLength={500} placeholder="Por qué se devuelve" className="mt-0.5 w-full rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm" />
                          </label>
                          <button type="submit" className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50">
                            Devolver
                          </button>
                        </form>
                      </details>
                    )}
                  </div>
                </section>
              ) : (
                <SectionHelp>Este expediente no tiene un paso activo (el flujo no tiene pasos definidos).</SectionHelp>
              )}
              </>
            ),
          },
          {
            id: "planeador",
            label: "Planeador",
            icono: <CalendarDays className="h-4 w-4" aria-hidden />,
            contador: visitasVigentes,
            contenido: (
              <div id="planeador" className="space-y-4 scroll-mt-20">
                <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-stone-900">Personal asignado</h2>
                    {puedeAsignarPersonal && formAsignar("discreto")}
                  </div>
                  {expediente.usuariosAsignados.length === 0 && expediente.cargosAsignados.length === 0 ? (
                    <p className="text-sm text-stone-400">Sin personal asignado.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {expediente.usuariosAsignados.map((u) => (
                        <span key={u.id} className="inline-flex items-center gap-1 rounded-sm bg-cdmb-50 px-2.5 py-1 text-xs font-medium text-cdmb-800">
                          <User className="h-3 w-3" aria-hidden />
                          {u.nombre}
                        </span>
                      ))}
                      {expediente.cargosAsignados.map((c) => (
                        <span key={c.id} className="inline-flex items-center gap-1 rounded-sm bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-800">
                          <Tag className="h-3 w-3" aria-hidden />
                          {c.nombre}
                        </span>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-stone-900">Visitas técnicas programadas</h2>
                    {planificador && enEjecucion && pasoVisita.permite && profesionalesAsignados.length > 0 && (
                      <ProgramarVisitaForm
                        modo="nueva"
                        metodo="POST"
                        endpoint={`/api/expedientes/${expediente.id}/visitas-programadas`}
                        profesionales={profesionalesAsignados}
                        iniciales={{
                          fecha: manana,
                          hora: "08:00",
                          horaFin: "10:00",
                          lugar: lugarSugerido(expediente),
                          profesionalId: profesionalesAsignados.length === 1 ? profesionalesAsignados[0]!.id : "",
                          observaciones: "",
                        }}
                      />
                    )}
                  </div>
                  {enEjecucion && !pasoVisita.permite && (
                    <p className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-none" aria-hidden />
                      <span>No se pueden programar visitas en este momento. {pasoVisita.motivo}</span>
                    </p>
                  )}
                  {planificador && enEjecucion && pasoVisita.permite && profesionalesAsignados.length === 0 && (
                    <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                      Asigne personal al trámite para poder programar la visita.
                    </p>
                  )}
                  {!enEjecucion && (
                    <p className="mb-3 rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-500">
                      El trámite no está en ejecución: no admite nuevas visitas.
                    </p>
                  )}
                  {expediente.visitasProgramadas.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-400">
                      Sin visitas programadas.
                    </p>
                  ) : (
                    <ul className="divide-y divide-stone-100 rounded-lg border border-stone-100">
                      {expediente.visitasProgramadas.map((v) => {
                        const editable = enEjecucion && v.estado === "PROGRAMADA";
                        const partes = partesColombia(v.fechaHora);
                        const llegoElDia = visitaHabilitadaParaRegistro(partes.fecha, hoyColombia);
                        const esResponsable = planificador || session?.userId === v.profesionalId;
                        const puedeRegistrar = editable && llegoElDia && esResponsable && puedeEditar;
                        const anulacion = anulador
                          ? opcionesAnulacion({ estado: v.estado, expedienteArchivado: expediente.archivado, hoja: v.visitaTecnica })
                          : null;
                        return (
                          <li key={v.id} className="flex flex-col gap-2 px-4 py-2.5 text-sm lg:flex-row lg:items-start lg:justify-between">
                            <div className="min-w-0">
                              <p className="font-medium text-stone-800">
                                {formatearFecha(v.fechaHora)} · {horaCorta(v.fechaHora)} – {horaCorta(finEfectivo(v))}
                                <span className={`ml-2 rounded-sm px-2 py-0.5 text-[11px] font-medium ${CLASE_ESTADO_VISITA[v.estado]}`}>
                                  {ETIQUETA_ESTADO_VISITA[v.estado]}
                                </span>
                                {v.visitaTecnica?.resultado && (
                                  <span className={`ml-1 rounded-sm px-2 py-0.5 text-[11px] font-medium ${CLASE_RESULTADO_VISITA[v.visitaTecnica.resultado]}`}>
                                    {ETIQUETA_RESULTADO_VISITA[v.visitaTecnica.resultado]}
                                  </span>
                                )}
                              </p>
                              <p className="flex items-center gap-1 text-xs text-stone-600">
                                <MapPin className="h-3 w-3 flex-none" aria-hidden />
                                {v.lugar}
                              </p>
                              <p className="flex items-center gap-1 text-xs text-stone-600">
                                <User className="h-3 w-3 flex-none" aria-hidden />
                                {v.profesional.nombre}
                              </p>
                              {v.observaciones && <p className="text-xs text-stone-500">{v.observaciones}</p>}
                              {v.motivoCambio && <p className="text-xs text-stone-500">Motivo: {v.motivoCambio}</p>}
                              <p className="text-[11px] text-stone-400">Programó: {v.programadaPor.nombre}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 lg:max-w-[55%] lg:justify-end">
                              {v.visitaTecnica ? (
                                <Link
                                  href={`/expedientes/${expediente.id}/visitas/${v.id}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-cdmb-700 hover:bg-stone-50"
                                >
                                  <ClipboardCheck className="h-3 w-3" aria-hidden />
                                  Ver hoja de visita
                                </Link>
                              ) : (
                                puedeRegistrar && (
                                  <Link
                                    href={`/expedientes/${expediente.id}/visitas/${v.id}`}
                                    className="inline-flex items-center gap-1 rounded-md bg-acento-500 px-2 py-1 text-[11px] font-medium text-white hover:bg-acento-600"
                                  >
                                    <ClipboardCheck className="h-3 w-3" aria-hidden />
                                    Registrar visita
                                  </Link>
                                )
                              )}
                              {editable && planificador && (
                                <ProgramarVisitaForm
                                  modo="reprogramar"
                                  metodo="PATCH"
                                  endpoint={`/api/visitas-programadas/${v.id}`}
                                  profesionales={profesionalesAsignados}
                                  iniciales={{
                                    fecha: partes.fecha,
                                    hora: partes.hora,
                                    horaFin: partesColombia(finEfectivo(v)).hora,
                                    lugar: v.lugar,
                                    profesionalId: v.profesionalId,
                                    observaciones: v.observaciones ?? "",
                                  }}
                                />
                              )}
                              {(editable || anulacion) && (
                                <AccionesVisita
                                  visitaId={v.id}
                                  puedeNoRealizada={editable && llegoElDia && esResponsable}
                                  puedeCancelar={(editable && planificador) || Boolean(anulacion?.cancelar)}
                                  puedeEliminar={Boolean(anulacion?.eliminar)}
                                  bloqueoEliminar={anulacion?.bloqueoEliminar ?? null}
                                />
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>
            ),
          },
          {
            id: "solicitante",
            label: "Solicitante y predio",
            icono: <User className="h-4 w-4" aria-hidden />,
            contenido: (
              <>
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h2 className="mb-2 text-sm font-semibold text-stone-900">Solicitante</h2>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">
                      {expediente.solicitanteTipo === "JURIDICA" ? "NIT" : "Cédula de ciudadanía"}
                    </dt>
                    <dd className="break-words text-stone-800">{expediente.solicitanteIdentificacion}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Nombre / razón social</dt>
                    <dd className="break-words text-stone-800">{expediente.solicitanteNombre}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Correo</dt>
                    <dd className="break-all text-stone-800">{expediente.solicitanteEmail ?? "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Teléfono</dt>
                    <dd className="break-words text-stone-800">{expediente.solicitanteTelefono ?? "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Municipio</dt>
                    <dd className="break-words text-stone-800">{expediente.municipio}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Dirección del solicitante</dt>
                    <dd className="break-words text-stone-800">{expediente.solicitanteDireccion ?? "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Dirección donde se adelanta el trámite</dt>
                    <dd className="break-words text-stone-800">{expediente.predioDireccion ?? "—"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Régimen tributario</dt>
                    <dd className="break-words text-stone-800">{regimenTributarioLabel(expediente.solicitante?.regimenTributario)}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-stone-400">Gran contribuyente</dt>
                    <dd className="text-stone-800">{expediente.solicitante?.granContribuyente ? "Sí" : "No"}</dd>
                  </div>
                </dl>

                <BloqueDatosPredio
                  claseSolicitud={expediente.claseSolicitud}
                  nombre={expediente.predioNombre}
                  catastral={expediente.predioCatastral}
                  matricula={expediente.predioMatricula}
                  areaM2={expediente.predioAreaM2}
                  areaCultivosM2={expediente.predioAreaCultivosM2}
                  areaBosqueM2={expediente.predioAreaBosqueM2}
                  viviendas={expediente.predioViviendas}
                />

                <BloqueUbicacion
                  titulo={
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      Ubicación del lugar del trámite
                    </span>
                  }
                  lat={expediente.ubicacionLat}
                  lon={expediente.ubicacionLon}
                  planaX={expediente.ubicacionPlanaX}
                  planaY={expediente.ubicacionPlanaY}
                  cartX={expediente.ubicacionCartesianaX}
                  cartY={expediente.ubicacionCartesianaY}
                  cartZ={expediente.ubicacionCartesianaZ}
                />
                <BloqueUbicacion
                  titulo={
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden />
                      Ubicación del solicitante
                    </span>
                  }
                  lat={expediente.solicitanteUbicacionLat}
                  lon={expediente.solicitanteUbicacionLon}
                  planaX={expediente.solicitanteUbicacionPlanaX}
                  planaY={expediente.solicitanteUbicacionPlanaY}
                  cartX={expediente.solicitanteUbicacionCartesianaX}
                  cartY={expediente.solicitanteUbicacionCartesianaY}
                  cartZ={expediente.solicitanteUbicacionCartesianaZ}
                />
              </section>
              </>
            ),
          },
          {
            id: "documentos",
            label: "Documentos",
            icono: <FileText className="h-4 w-4" aria-hidden />,
            contador: expediente.documentos.length,
            contenido: (
              <>
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-stone-900">Documentos del expediente</h2>
                    <p className="text-xs text-stone-500">Agrupados por etapa, de la radicación en adelante. Haga clic en una etapa para desplegarla.</p>
                  </div>
                  <span className="text-xs text-stone-400">
                    {expediente.documentos.length} documento{expediente.documentos.length === 1 ? "" : "s"}
                  </span>
                </div>
                {expediente.documentos.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-stone-200 px-4 py-6 text-center text-sm text-stone-400">Sin documentos todavía.</p>
                ) : (
                  <div className="space-y-2">
                    {gruposDocumentos.map(([numeroPaso, docs]) => {
                      const tituloPaso = numeroPaso == null ? null : pasos.find((p) => p.numero === numeroPaso)?.titulo;
                      const esActual = numeroPaso === expediente.pasoActualNumero;
                      const sinFirmante = docs.filter((d) => d.requiereFirma && !d.solicitudesFirma.some((s) => s.rol === "FIRMA")).length;
                      return (
                        <details key={numeroPaso ?? "radicacion"} open={esActual} className="group rounded-lg border border-stone-200">
                          <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                            <span className="flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-cdmb-700">
                              {numeroPaso == null ? (
                                <>
                                  <Inbox className="h-3.5 w-3.5 flex-none" aria-hidden />
                                  Documentos de radicación
                                </>
                              ) : (
                                `Paso ${numeroPaso}${tituloPaso ? ` · ${tituloPaso}` : ""}`
                              )}
                              {esActual && (
                                <span className="rounded-sm bg-cdmb-600 px-2 py-0.5 text-[10px] font-medium normal-case tracking-normal text-white">Paso actual</span>
                              )}
                            </span>
                            <span className="flex flex-none items-center gap-2 text-xs text-stone-400">
                              {sinFirmante > 0 && (
                                <span className="rounded-sm bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                                  {sinFirmante} sin firmante
                                </span>
                              )}
                              {docs.length} documento{docs.length === 1 ? "" : "s"}
                              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
                            </span>
                          </summary>
                          <ul className="divide-y divide-stone-100">{docs.map((doc) => filaDocumento(doc))}</ul>
                        </details>
                      );
                    })}
                  </div>
                )}
              </section>
              </>
            ),
          },
          {
            id: "flujo",
            label: "Flujo",
            icono: <ListOrdered className="h-4 w-4" aria-hidden />,
            contenido: (
              <>
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-stone-500">
                  Todos los pasos del flujo
                </h2>
                <ol className="space-y-1.5">
                  {pasos.map((p) => {
                    const estadoPaso =
                      p.numero < expediente.pasoActualNumero
                        ? "completado"
                        : p.numero === expediente.pasoActualNumero
                          ? "actual"
                          : "pendiente";
                    return (
                      <li
                        key={p.id}
                        className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${
                          estadoPaso === "actual"
                            ? "bg-cdmb-50 text-cdmb-900"
                            : estadoPaso === "completado"
                              ? "text-stone-400"
                              : "text-stone-400"
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 flex-none items-center justify-center rounded-full text-[10px] font-semibold ${
                            estadoPaso === "completado"
                              ? "bg-green-100 text-green-700"
                              : estadoPaso === "actual"
                                ? "bg-menu-500 text-stone-900"
                                : "bg-stone-100 text-stone-400"
                          }`}
                        >
                          {estadoPaso === "completado" ? <Check className="h-3 w-3" aria-hidden /> : p.numero}
                        </span>
                        <span className={estadoPaso === "completado" ? "line-through decoration-stone-300" : ""}>
                          {p.titulo}
                        </span>
                        {expediente.visitasTecnicas
                          .filter((v) => v.pasoNumero === p.numero && v.visitaProgramadaId)
                          .map((v) => (
                            <Link
                              key={v.id}
                              href={`/expedientes/${expediente.id}/visitas/${v.visitaProgramadaId}`}
                              className="ml-auto inline-flex flex-none items-center gap-1 rounded-sm bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
                            >
                              <ClipboardCheck className="h-3 w-3" aria-hidden />
                              Hoja de visita · {formatearFecha(v.inicioReal ?? v.capturadoEn)}
                            </Link>
                          ))}
                      </li>
                    );
                  })}
                </ol>
              </section>
              </>
            ),
          },
          {
            id: "flujo-trabajo-pestana",
            label: "Flujo de trabajo",
            icono: <Workflow className="h-4 w-4" aria-hidden />,
            oculta: !usuarioFlujoActual,
            contenido: usuarioFlujoActual ? (
              <FlujoTrabajoPanel
                destino={{ ambito: "TRAMITE", id: expediente.id, habilitado: !expediente.archivado }}
                accion={`/api/expedientes/${expediente.id}/flujo`}
                puedeOperar={puedeEditarPorRol}
                usuario={usuarioFlujoActual}
                ancla="flujo-trabajo"
              />
            ) : null,
          },
          {
            id: "historia",
            label: "Historia",
            icono: <History className="h-4 w-4" aria-hidden />,
            contador: expediente.eventos.length,
            contenido: (
              <>
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h2 className="text-sm font-semibold text-stone-900">Historia del expediente</h2>
                <p className="mb-3 text-xs text-stone-500">
                  La hoja de vida completa: qué pasó, cuándo y quién lo hizo — desde que se radicó hasta hoy.
                </p>
                {puedeEditar && (
                  <form id="comentar" action={`/api/expedientes/${expediente.id}/comentario`} method="post" className="mb-4 scroll-mt-28">
                    <label htmlFor="texto-nota" className="mb-1 block text-xs font-medium text-stone-700">
                      Nota interna
                    </label>
                    <p className="mb-2 text-xs text-stone-500">
                      Queda en esta historia con su nombre y la fecha, a la vista de quienes consultan el trámite. No se puede editar ni borrar.
                      Para cargar archivos use los espacios de documentos del paso.
                    </p>
                    <div className="flex gap-2">
                    <input
                      id="texto-nota"
                      name="texto"
                      required
                      maxLength={2000}
                      placeholder="Ej.: se llamó al usuario para pedir el recibo de pago…"
                      className="flex-1 rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
                    />
                    <button type="submit" className="rounded-md border border-stone-200 px-3 py-2 text-sm text-stone-700 hover:bg-stone-50">
                      Agregar nota
                    </button>
                    </div>
                  </form>
                )}

                <ol>
                  {expediente.eventos.map((ev, idx) => {
                    const info = infoEvento(ev.tipo);
                    const Icono = info.icono;
                    const esUltimo = idx === expediente.eventos.length - 1;
                    return (
                      <li key={ev.id} className="relative flex gap-3 pb-5">
                        {!esUltimo && (
                          <span className="absolute left-[15px] top-8 bottom-0 w-px bg-stone-200" aria-hidden />
                        )}
                        <span
                          className={`relative z-10 flex h-8 w-8 flex-none items-center justify-center rounded-full ${info.clase}`}
                          aria-hidden
                        >
                          <Icono className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1 pt-1">
                          <p className="text-sm text-stone-700">{ev.descripcion}</p>
                          <p className="mt-0.5 text-xs text-stone-400">
                            <span className="font-medium text-stone-500">{ev.usuario.nombre}</span>
                            {" · "}
                            {formatoFechaHistoria.format(ev.createdAt)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>

              {expediente.comunicaciones.length > 0 && (
                <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                  <h2 className="text-sm font-semibold text-stone-900">Correspondencia asociada ({expediente.comunicaciones.length})</h2>
                  <p className="mb-3 text-xs text-stone-500">Comunicaciones del módulo de Correspondencia archivadas en este expediente.</p>
                  <ul className="space-y-1.5">
                    {expediente.comunicaciones.map((com) => (
                      <li key={com.id}>
                        <Link href={`/correspondencia/${com.id}`} className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2 text-sm hover:bg-stone-50">
                          <span className="min-w-0 truncate">
                            <span className="font-medium text-cdmb-700">{com.radicado}</span>
                            <span className="ml-2 text-stone-500">{com.asunto}</span>
                            {com.estado === "TRASLADADA_TRAMITE" && (
                              <span className="ml-2 rounded-sm bg-cdmb-50 px-1.5 py-0.5 text-[11px] font-medium text-cdmb-800">Origen del trámite</span>
                            )}
                          </span>
                          <span className="flex-none text-xs text-stone-400">{formatoFechaHistoria.format(com.fechaRadicacion)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

            {trazabilidad.length > 0 && (
              <details className="group rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
                <summary className="mb-2 flex cursor-pointer list-none items-center justify-between [&::-webkit-details-marker]:hidden">
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
                    <Hash className="h-4 w-4 text-stone-400" aria-hidden />
                    Trazabilidad de los documentos
                  </h3>
                  <span className="flex items-center gap-1.5 text-xs text-stone-400">
                    {trazabilidad.length} movimiento{trazabilidad.length === 1 ? "" : "s"}
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
                  </span>
                </summary>
                <p className="mb-3 text-xs text-stone-500">
                  Registro encadenado por hash.
                </p>
                <ul className="divide-y divide-stone-100 text-xs">
                  {[...trazabilidad].reverse().map((mov) => (
                    <li key={mov.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                      <span className={`flex-none rounded-sm px-2 py-0.5 font-medium ${CLASE_ACCION_AUDITORIA[mov.accion] ?? "bg-stone-100 text-stone-600"}`}>
                        {ETIQUETA_ACCION_AUDITORIA[mov.accion] ?? mov.accion}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-stone-700" title={mov.detalle ?? undefined}>{mov.detalle}</span>
                      <span className="flex-none text-stone-400">{mov.usuario?.nombre ?? "—"}</span>
                      <span className="flex-none text-stone-400">{formatearFechaHora(mov.createdAt)}</span>
                      <span className="flex-none font-mono text-[10px] text-stone-300" title={`Hash: ${mov.hash}\nHash anterior: ${mov.hashAnterior ?? "(primer eslabón)"}`}>
                        {mov.hash.slice(0, 10)}…
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
              </>
            ),
          },
          {
            id: "administracion",
            label: "Administración",
            icono: <Settings2 className="h-4 w-4" aria-hidden />,
            contenido: (
              <>
              <PanelGestionDocumental
                accion={`/api/expedientes/${expediente.id}/gestion-documental`}
                clasificacion={
                  expediente.subserie
                    ? {
                        dependencia: expediente.subserie.serie.dependencia?.nombre ?? null,
                        serie: `${expediente.subserie.serie.codigo} — ${expediente.subserie.serie.nombre}`,
                        subserie: `${expediente.subserie.codigo} — ${expediente.subserie.nombre}`,
                        retencion: resumenRetencion(subserieBuscable(expediente.subserie)),
                      }
                    : null
                }
                formularioTrd={
                  <DetallesPerezosos className="text-xs" abiertoInicial={!expediente.subserie} resumen={expediente.subserie ? "Cambiar clasificación" : "Clasificar este expediente"}>
                    <ReclasificarTrdForm
                      action={`/api/expedientes/${expediente.id}/gestion-documental?accion=trd`}
                      ayudaMotivo="Queda en la historia del expediente."
                    />
                  </DetallesPerezosos>
                }
                nivelAcceso={expediente.nivelAcceso}
                fundamentoNivelAcceso={expediente.fundamentoNivelAcceso}
                puedeEditar={puedeEditarPorRol}
                cerrado={cerrado}
                cerradoEn={expediente.archivadoEn}
                cerradoPor={expediente.archivadoPor?.nombre ?? null}
                fichaSgdea={null}
                archivoEn="el expediente digital"
                puedeReabrir={session?.rol === "ADMIN"}
                cierre={{
                  descripcion:
                    "Queda en solo lectura y se archiva como expediente digital (menú «Expediente electrónico»). Requiere trámite finalizado, TRD y firmas completas.",
                  bloqueo: !esTerminal
                    ? `El trámite aún no tiene un estado final (${(ESTADOS_TERMINALES_EXPEDIENTE as readonly string[]).map((e) => e.toLowerCase()).join(", ")}).`
                    : !finalizado
                      ? "El trámite tiene decisión pero no ha finalizado: complete los pasos que faltan y use «Finalizar trámite» en el último."
                    : !expediente.subserieId
                      ? "Asigne la clasificación TRD."
                      : firmasPendientes > 0
                        ? mensajeFirmasPendientes(firmasPendientes)
                        : null,
                  control: puedeEditarPorRol ? (
                    <BotonCerrarExpediente
                      accion={`/api/expedientes/${expediente.id}/gestion-documental`}
                      deshabilitado={!finalizado || !expediente.subserieId || firmasPendientes > 0}
                      etiqueta="Cerrar y archivar el expediente digital"
                    />
                  ) : null,
                }}
              />
              {!cerrado && (
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h2 className="text-sm font-semibold text-stone-900">Cambiar estado manualmente</h2>
                <p className="mb-3 text-xs text-stone-500">
                  Cambio de estado fuera del flujo.
                </p>
                {session?.rol !== "ADMIN" ? (
                  <p className="flex items-start gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2.5 text-sm text-stone-500">
                    <Lock className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
                    Solo el administrador cambia el estado a mano.
                  </p>
                ) : (
                <form action={`/api/expedientes/${expediente.id}/estado`} method="post" className="flex flex-wrap items-end gap-3">
                  <Field label="Nuevo estado" required>
                    <select
                      name="estado"
                      defaultValue={expediente.estado}
                      className="rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
                    >
                      {ESTADOS.map((e) => {
                        const bloqueado = !evaluarCambioManualEstado(pasos, expediente.pasoActualNumero, e).permitido;
                        return (
                          <option key={e} value={e} disabled={bloqueado}>
                            {e.replaceAll("_", " ")}
                            {bloqueado ? " (no disponible en este paso)" : ""}
                          </option>
                        );
                      })}
                    </select>
                  </Field>
                  <Field label="Motivo (opcional)" help="Queda registrado en la bitácora del expediente.">
                    <input
                      name="motivo"
                      className="w-64 rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500"
                    />
                  </Field>
                  <button
                    type="submit"
                    className="rounded-md border border-stone-200 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                  >
                    Guardar estado
                  </button>
                  {motivoBloqueoAprobacion && <p className="w-full text-xs text-stone-500">{motivoBloqueoAprobacion}</p>}
                </form>
                )}
              </section>
              )}
              </>
            ),
          },
        ]}
      />
      {!cerrado && puedeEditar && (
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-md border border-stone-200 bg-white px-4 py-2.5 shadow-soft-lg print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#comentar"
              title="Escribe una nota interna que queda en la Historia del expediente con su nombre y la fecha. No es un documento: los archivos se cargan en el paso."
              className="inline-flex items-center gap-1.5 rounded border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              <MessageSquare className="h-4 w-4" aria-hidden />
              Agregar nota
            </a>
            <span className="text-xs text-stone-500">Nota interna en la Historia del expediente.</span>
          </div>
          {pasoActual && puedeAvanzar && (
            bloqueadoPorVisita ? (
              <a href="#aviso-visita" className="inline-flex items-center gap-1.5 rounded bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
                <MapPin className="h-4 w-4" aria-hidden />
                Falta la hoja de visita
              </a>
            ) : cierrePendiente || (!pasoActual.esDecision && !siguientePaso) ? (
              <a href="#avanzar" className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                <CheckCircle2 className="h-4 w-4" aria-hidden />
                Finalizar trámite
              </a>
            ) : pasoActual.esDecision ? (
              <a href="#avanzar" className="inline-flex items-center gap-1.5 rounded bg-acento-500 px-4 py-2 text-sm font-semibold text-white hover:bg-acento-600">
                <GitBranch className="h-4 w-4" aria-hidden />
                Decidir paso {pasoActual.numero}
              </a>
            ) : siguientePaso ? (
              <form action={`/api/expedientes/${expediente.id}/avanzar`} method="post">
                <input type="hidden" name="pasoDesde" value={expediente.pasoActualNumero} />
                <input type="hidden" name="siguientePasoNumero" value={siguientePaso.numero} />
                <button type="submit" className="inline-flex items-center gap-1.5 rounded bg-acento-500 px-4 py-2 text-sm font-semibold text-white hover:bg-acento-600">
                  <CheckCheck className="h-4 w-4" aria-hidden />
                  Completar paso {pasoActual.numero}
                </button>
              </form>
            ) : null
          )}
        </div>
      )}
    </div>
  );
}

function BloqueDatosPredio({
  claseSolicitud,
  nombre,
  catastral,
  matricula,
  areaM2,
  areaCultivosM2,
  areaBosqueM2,
  viviendas,
}: {
  claseSolicitud: string | null;
  nombre: string | null;
  catastral: string | null;
  matricula: string | null;
  areaM2: number | null;
  areaCultivosM2: number | null;
  areaBosqueM2: number | null;
  viviendas: number | null;
}) {
  const hayDatos =
    claseSolicitud || nombre || catastral || matricula || areaM2 != null || areaCultivosM2 != null || areaBosqueM2 != null || viviendas != null;
  if (!hayDatos) return null;

  return (
    <div className="mt-3 border-t border-stone-100 pt-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">Datos adicionales del predio</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
        {claseSolicitud && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Clase de solicitud</dt>
            <dd className="text-stone-800">{claseSolicitud === "RENOVACION" ? "Renovación" : "Nueva"}</dd>
          </div>
        )}
        {nombre && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Nombre del predio</dt>
            <dd className="break-words text-stone-800">{nombre}</dd>
          </div>
        )}
        {catastral && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Nro. Catastral</dt>
            <dd className="break-words text-stone-800">{catastral}</dd>
          </div>
        )}
        {matricula && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Matrícula inmobiliaria</dt>
            <dd className="break-words text-stone-800">{matricula}</dd>
          </div>
        )}
        {areaM2 != null && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Área predial</dt>
            <dd className="text-stone-800">{areaM2.toLocaleString("es-CO")} m²</dd>
          </div>
        )}
        {areaCultivosM2 != null && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Área en cultivos</dt>
            <dd className="text-stone-800">{areaCultivosM2.toLocaleString("es-CO")} m²</dd>
          </div>
        )}
        {areaBosqueM2 != null && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Área en bosque</dt>
            <dd className="text-stone-800">{areaBosqueM2.toLocaleString("es-CO")} m²</dd>
          </div>
        )}
        {viviendas != null && (
          <div className="min-w-0">
            <dt className="text-xs text-stone-400">Nro. de viviendas</dt>
            <dd className="text-stone-800">{viviendas.toLocaleString("es-CO")}</dd>
          </div>
        )}
      </dl>
    </div>
  );
}

function BloqueUbicacion({
  titulo,
  lat,
  lon,
  planaX,
  planaY,
  cartX,
  cartY,
  cartZ,
}: {
  titulo: ReactNode;
  lat: number | null;
  lon: number | null;
  planaX: number | null;
  planaY: number | null;
  cartX: number | null;
  cartY: number | null;
  cartZ: number | null;
}) {
  if (lat == null || lon == null) return null;
  return (
    <details className="mt-3 border-t border-stone-100 pt-3 text-sm">
      <summary className="cursor-pointer text-xs font-medium text-stone-500 [&::-webkit-details-marker]:hidden">
        {titulo} — {aGms(lat, true)}, {aGms(lon, false)} <span className="text-cdmb-700">(ver mapa y coordenadas)</span>
      </summary>
      <div className="mt-2 space-y-2">
        <MapaSoloLectura lat={lat} lon={lon} />
        <div className="space-y-0.5 text-stone-700">
          <p>
            Coordenadas geográficas: {aGms(lat, true)}, {aGms(lon, false)}{" "}
            <span className="text-stone-500">
              (decimales {lat.toFixed(6)}, {lon.toFixed(6)})
            </span>
          </p>
          {planaX != null && planaY != null && (
            <p>
              Planas (MAGNA-SIRGAS Origen-Nacional): X {planaX.toLocaleString("es-CO")} m, Y{" "}
              {planaY.toLocaleString("es-CO")} m
            </p>
          )}
          {cartX != null && cartY != null && cartZ != null && (
            <p>
              Cartesianas (ECEF): X {cartX.toLocaleString("es-CO")} m, Y {cartY.toLocaleString("es-CO")} m, Z{" "}
              {cartZ.toLocaleString("es-CO")} m
            </p>
          )}
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`}
            target="_blank"
            rel="noreferrer"
            className="inline-block text-cdmb-700 hover:underline"
          >
            Abrir en OpenStreetMap ↗
          </a>
        </div>
      </div>
    </details>
  );
}
