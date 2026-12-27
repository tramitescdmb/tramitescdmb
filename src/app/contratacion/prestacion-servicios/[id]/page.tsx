import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, CircleDashed, Clock, FileSignature, History, Lock, PenLine, XCircle } from "lucide-react";
import { esSuPropioContrato, verificarSesion as getSession, obtenerPermisosUsuario, puedeEliminarExpedienteContractual } from "@/lib/permisos";
import { EliminarExpedienteBoton } from "@/components/EliminarExpedienteBoton";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { db } from "@/lib/db";
import { formatearFechaHora } from "@/lib/fecha";
import {
  documentosDeSolicitud,
  coordinadoresTalentoHumano,
  jefesQueFirmanRt,
  obtenerSolicitud,
  paraFaltantes,
  faltantesDeRegistros,
  paraPermisos,
  profesionalesLider,
  type DocumentoSolicitud,
} from "@/lib/gecon-solicitudes";
import {
  ETIQUETA_ESTADO_SOLICITUD,
  RESPONSABLE,
  esTalentoHumano,
  estadoRanura,
  faltantesDeDatos,
  faltantesParaRadicar,
  puedeCargarEnRanura,
  puedeGestionarSolicitud,
  puedeQuitarDocumentoSolicitud,
  puedeRecibirSolicitud,
  esRanuraDeRevisionServidor,
  faltanParaAceptar,
  revisionDelServidor,
  ranuraVisibleEnParcial,
  ranuraVisibleParaOferente,
  ranurasQueAplican,
  vistaDeSolicitud,
  type EstadoRanura,
  type Ranura,
} from "@/lib/gecon-solicitud";
import {
  CargarDocumentoSolicitud,
  FormularioSolicitudContrato,
  QuitarDocumentoSolicitud,
  RadicarSolicitudBoton,
  RecibirSolicitud,
  RevisarDocumentoSolicitud,
} from "@/components/gecon/SolicitudContratoAcciones";
import { CargarZipOferente, InstruccionesOferente } from "@/components/gecon/ZipOferente";
import { AlertasDocumento } from "@/components/gecon/AlertasDocumento";
import { puedeConsultarAlertas } from "@/lib/gecon-alertas-permiso";
import { archivoDeRanura } from "@/lib/gecon-archivos-oferente";
import { archivosDeCasilla, registroDe } from "@/lib/gecon-soportes";
import { RegistroHojaDeVida } from "@/components/gecon/RegistroHojaDeVida";
import { InvitarOferente } from "@/components/gecon/InvitarOferente";
import { estadoInvitacion } from "@/lib/gecon-oferente-acceso";
import { esRanuraConRegistro, textoTiempo, tiempoDeExperiencia, type DatosRegistro, type RanuraConRegistro } from "@/lib/gecon-registros-hv";
import { hoyBogota } from "@/lib/gecon-registros-hv-servidor";

const ESTADO_RANURA: Record<EstadoRanura, { texto: string; icono: typeof CheckCircle2; clase: string }> = {
  FALTA: { texto: "Falta", icono: XCircle, clase: "text-red-600" },
  POR_FIRMAR: { texto: "Falta la firma", icono: Clock, clase: "text-amber-600" },
  LISTO: { texto: "Listo", icono: CheckCircle2, clase: "text-emerald-600" },
  OPCIONAL: { texto: "Si aplica", icono: CircleDashed, clase: "text-stone-400" },
};

const CLASE_ESTADO: Record<string, string> = {
  BORRADOR: "bg-stone-100 text-stone-700",
  RADICADA: "bg-sky-50 text-sky-700",
  DEVUELTA: "bg-amber-50 text-amber-800",
  ACEPTADA: "bg-emerald-50 text-emerald-700",
};

function pesos(valor: unknown): string {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? `$ ${n.toLocaleString("es-CO")}` : "—";
}

export default async function SolicitudContratoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);

  const solicitud = await obtenerSolicitud(id);
  if (!solicitud) notFound();
  if (solicitud.estado === "ACEPTADA") redirect(`/contratacion/expedientes/${id}`);
  const sp = paraPermisos(solicitud);
  const vista = vistaDeSolicitud(permisos, sp);
  if (!vista) return <SinAccesoSolicitud estado={ETIQUETA_ESTADO_SOLICITUD[solicitud.estado]} />;

  const ranuras = ranurasQueAplican(solicitud).filter((r) =>
    vista === "COMPLETA" ? true : vista === "OFERENTE" ? ranuraVisibleParaOferente(r) : ranuraVisibleEnParcial(permisos, r)
  );
  const esOferente = vista === "OFERENTE";
  const cargaRt = ranuras.some((r) => r.firma === "JEFE" && puedeCargarEnRanura(permisos, sp, r));
  const cargaCertTh = ranuras.some((r) => r.firma === "COORDINADOR_TH" && puedeCargarEnRanura(permisos, sp, r));
  const recibe = puedeRecibirSolicitud(permisos, sp);
  const gestiona = puedeGestionarSolicitud(permisos, sp);
  // El Administrador o el Jefe de contratación puede eliminarla (queda oculta y en la auditoría), salvo si es la suya.
  const puedeEliminar = puedeEliminarExpedienteContractual(permisos) && !esSuPropioContrato(permisos, { id });
  const invitacion = puedeGestionarSolicitud(permisos, sp) ? await estadoInvitacion(id) : null;
  const [docs, rt, coordinadoresTh, profesionales, eventos] = await Promise.all([
    documentosDeSolicitud(id),
    cargaRt ? jefesQueFirmanRt(sp.dependenciaId) : null,
    cargaCertTh ? coordinadoresTalentoHumano() : null,
    recibe ? profesionalesLider() : [],
    vista === "COMPLETA"
      ? db.eventoContratacion.findMany({
          where: { expedienteId: id },
          orderBy: { createdAt: "desc" },
          take: 30,
          select: { id: true, tipo: true, detalle: true, createdAt: true, usuario: { select: { nombre: true } } },
        })
      : [],
  ]);
  const faltan = [...faltantesDeDatos(solicitud), ...faltantesParaRadicar(solicitud, paraFaltantes(docs)), ...faltantesDeRegistros(docs)];
  // Paso 8: el Servidor designado verifica 1 RT, 2 A-BS-FO86, 3 certificación de Talento Humano y 4.1 hoja de vida SIGEP II.
  const revision = revisionDelServidor(docs);
  const revisionDe = (clave: string) => revision.find((x) => x.clave === clave);
  const porRanura = (clave: string) => docs.filter((d) => d.ranura === clave);
  const sinRanura = vista === "COMPLETA" ? docs.filter((d) => d.ranura === null) : [];

  const fila = (r: Ranura) => {
    const propios = porRanura(r.clave);
    const estado = ESTADO_RANURA[estadoRanura(r, paraFaltantes(docs))];
    const Icono = estado.icono;
    return (
      <li key={r.clave} className="flex flex-col gap-2 border-b border-stone-100 py-3 last:border-0 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 gap-2">
          <Icono className={`mt-0.5 h-4 w-4 flex-none ${estado.clase}`} aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-medium text-stone-800">{r.nombre}</p>
            <p className="text-xs text-stone-500">
              <span className={estado.clase}>{estado.texto}</span> · Carga: {RESPONSABLE[r.responsable]}
              {r.ayuda ? ` · ${r.ayuda}` : ""}
            </p>
            {r.delOferente && archivoDeRanura(r.clave) && (
              <p className="text-[11px] text-stone-400">
                Nombre del archivo: <span className="font-mono">{archivoDeRanura(r.clave)}</span>
              </p>
            )}
            {/* Lo que se firma va por versiones; lo del oferente, por tipo de soporte y con el nombre de cada archivo. */}
            {(r.firma ? [{ clave: r.clave, titulo: "", documentos: propios.map((doc) => ({ doc, nombre: doc.nombre })) }] : archivosDeCasilla(propios)).map((g) => (
              <div key={g.clave} className="mt-1.5">
                {!r.firma && g.clave !== "CASILLA" && <p className="text-xs font-semibold text-stone-600">{g.titulo}</p>}
                <ul className="space-y-1">
                  {g.documentos.map(({ doc: d, nombre }, i) => (
                    <ArchivoSolicitud
                      key={d.id}
                      expedienteId={id}
                      doc={{ ...d, nombre }}
                      usuarioId={session.userId}
                      puedeQuitar={puedeQuitarDocumentoSolicitud(permisos, session.userId, sp, { subidoPorId: d.subidoPorId, firmas: d.firmas.length })}
                      versionAnterior={Boolean(r.firma) && i < propios.length - 1}
                      registro={
                        esRanuraConRegistro(r.clave) && d.estadoValidacion !== "RECHAZADO"
                          ? { ranura: r.clave, datos: registroDe(d), puedeEditar: puedeCargarEnRanura(permisos, sp, r) && d.estadoValidacion !== "APROBADO" }
                          : undefined
                      }
                    />
                  ))}
                </ul>
              </div>
            ))}
            {r.clave === "experiencia" && propios.some((d) => registroDe(d)) && (
              <p className="mt-1 text-xs text-stone-600">
                Tiempo total de experiencia:{" "}
                <strong>{textoTiempo(tiempoDeExperiencia(propios.flatMap((d) => (d.estadoValidacion === "RECHAZADO" ? [] : [registroDe(d)].filter((x): x is DatosRegistro => x !== null))), hoyBogota()))}</strong>
                <span className="text-stone-400"> (sin contar dos veces los periodos que se cruzan)</span>
              </p>
            )}
            {esRanuraDeRevisionServidor(r.clave) && revisionDe(r.clave)?.estado === "CUMPLE" && (
              <p className="mt-1 text-xs text-emerald-700">Verificado por la Oficina de Contratación: cumple.</p>
            )}
            {esRanuraDeRevisionServidor(r.clave) && revisionDe(r.clave)?.estado === "NO_CUMPLE" && (
              <p className="mt-1 rounded-md bg-red-50 px-2 py-1 text-xs text-red-700">
                No cumple (Oficina de Contratación): {revisionDe(r.clave)?.observacion ?? "sin observación"}
              </p>
            )}
            {recibe && esRanuraDeRevisionServidor(r.clave) && revisionDe(r.clave)?.documentoId && (
              <RevisarDocumentoSolicitud
                expedienteId={id}
                documentoId={revisionDe(r.clave)!.documentoId!}
                estado={revisionDe(r.clave)!.estado as "PENDIENTE" | "CUMPLE" | "NO_CUMPLE"}
              />
            )}
          </div>
        </div>
        {puedeCargarEnRanura(permisos, sp, r) && (
          <div className="sm:w-64 sm:flex-none">
            <CargarDocumentoSolicitud
              expedienteId={id}
              ranura={r.clave}
              jefes={r.firma === "JEFE" ? (rt?.jefes ?? []) : undefined}
              dependenciaQueAprueba={r.firma === "JEFE" ? rt?.dependencia : undefined}
              revisa={r.firma === "JEFE" && rt?.otraAprueba ? { oficina: rt.oficina, jefes: rt.revisores } : undefined}
              coordinador={
                r.firma === "COORDINADOR_TH" && coordinadoresTh
                  ? { lista: coordinadoresTh, esCoordinador: coordinadoresTh.some((c) => c.id === session.userId) }
                  : undefined
              }
              textoBoton={propios.length === 0 ? "Cargar archivo" : r.firma ? "Cargar nueva versión" : "Cargar otro archivo"}
            />
            {propios.length > 0 && r.firma && (
              <p className="mt-1 text-xs text-stone-500">La nueva versión se firma de nuevo; la anterior queda marcada como versión anterior.</p>
            )}
          </div>
        )}
      </li>
    );
  };

  const deAreas = ranuras.filter((r) => !r.delOferente);
  const delOferente = ranuras.filter((r) => r.delOferente);
  // Casillas en las que este usuario puede repartir el ZIP del oferente (las que no piden firma en el SIC).
  const casillasZip = gestiona
    ? delOferente.filter((r) => !r.firma && puedeCargarEnRanura(permisos, sp, r)).map((r) => ({ clave: r.clave, nombre: r.nombre, archivos: porRanura(r.clave).length }))
    : [];

  return (
    <section className="space-y-4">
      <TituloSeccion
        icon={FileSignature}
        descripcion={
          <span>
            {solicitud.expediente.numero} · {solicitud.expediente.dependenciaSolicitante.nombre}
          </span>
        }
        accion={
          <span className="flex flex-wrap items-center gap-3">
            {puedeEliminar && <EliminarExpedienteBoton expedienteId={id} numero={solicitud.expediente.numero} esSolicitud />}
            {esOferente ? (
              <Link href="/contratacion/mis-documentos" className="text-cdmb-700 hover:underline">Volver a Mis documentos</Link>
            ) : (
              <Link href="/contratacion/prestacion-servicios" className="text-cdmb-700 hover:underline">Volver a Prestación de servicios</Link>
            )}
          </span>
        }
      >
        Solicitud de prestación de servicios
      </TituloSeccion>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className={`rounded-md px-2 py-1 font-semibold ${CLASE_ESTADO[solicitud.estado]}`}>{ETIQUETA_ESTADO_SOLICITUD[solicitud.estado]}</span>
        {solicitud.radicadaEn && solicitud.estado === "RADICADA" && <span className="text-stone-500">Radicada el {formatearFechaHora(solicitud.radicadaEn)}</span>}
        {vista === "PARCIAL" && (
          <span className="text-stone-500">{esTalentoHumano(permisos) ? "Usted ve el RT, el A-BS-FO86 y lo que le toca cargar." : "Usted ve el RT y lo que le toca cargar."}</span>
        )}
      </div>

      {solicitud.estado === "DEVUELTA" && solicitud.motivoDevolucion && (
        <div className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden />
          <div>
            <p className="font-semibold">Devuelta por la Oficina de Contratación{solicitud.devueltaEn ? ` el ${formatearFechaHora(solicitud.devueltaEn)}` : ""}</p>
            <p className="mt-0.5 whitespace-pre-line">{solicitud.motivoDevolucion}</p>
          </div>
        </div>
      )}

      {esOferente && (
        <Panel>
          <p className="text-sm text-stone-700">
            <span className="text-xs text-stone-500">Objeto: </span>
            {solicitud.expediente.objeto}
          </p>
          <p className="mt-2 text-xs text-stone-600">
            Cargue en PDF cada documento en su casilla y complete los datos de cada estudio y experiencia (como en el SIGEP II).
            {solicitud.oferenteAccesoHasta ? ` Puede cargar hasta el ${formatearFechaHora(solicitud.oferenteAccesoHasta)}.` : ""} La Unidad Gestora los revisa
            antes de radicar y la Oficina de Contratación los valida.
          </p>
        </Panel>
      )}

      {!esOferente && (
      <Panel>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-xs text-stone-500">Objeto</dt>
            <dd className="whitespace-pre-line text-stone-800">{solicitud.expediente.objeto}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Valor estimado</dt>
            <dd className="text-stone-800">{pesos(solicitud.expediente.valor)}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Plazo</dt>
            <dd className="text-stone-800">{solicitud.plazo ?? "—"}</dd>
          </div>
          {vista === "COMPLETA" && (
            <div>
              <dt className="text-xs text-stone-500">Oferente</dt>
              <dd className="text-stone-800">
                {solicitud.oferenteNombre ?? "—"}
                {solicitud.oferenteDocumento ? ` · ${solicitud.oferenteDocumento}` : ""}
                {solicitud.oferenteCorreo ? ` · ${solicitud.oferenteCorreo}` : ""}
              </dd>
            </div>
          )}
          {vista === "COMPLETA" && (
            <div>
              <dt className="text-xs text-stone-500">Profesión del oferente</dt>
              <dd className="text-stone-800">
                {solicitud.oferenteProfesion ??
                  (solicitud.oferenteProfesionLeida ? `Por confirmar: GECON leyó «${solicitud.oferenteProfesionLeida}» en el diploma` : "Por confirmar")}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-xs text-stone-500">Proyecto de inversión</dt>
            <dd className="text-stone-800">{solicitud.aplicaBancoProyectos ? "Sí: requiere certificación del Banco de Proyectos" : "No"}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Creada por</dt>
            <dd className="text-stone-800">
              {solicitud.creadaPor.nombre} · {formatearFechaHora(solicitud.createdAt)}
            </dd>
          </div>
        </dl>
        {vista === "COMPLETA" && solicitud.oferenteDocumento && puedeConsultarAlertas(permisos) && (
          <div className="mt-3 border-t border-stone-100 pt-3">
            <AlertasDocumento documento={solicitud.oferenteDocumento} expedienteId={id} />
          </div>
        )}
        {gestiona && (
          <details className="mt-3 border-t border-stone-100 pt-3">
            <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-cdmb-700">
              <PenLine className="h-3.5 w-3.5" aria-hidden />
              Corregir los datos
            </summary>
            <div className="mt-3">
              <FormularioSolicitudContrato
                expedienteId={id}
                dependencia={solicitud.expediente.dependenciaSolicitante.nombre}
                inicial={{
                  objeto: solicitud.expediente.objeto,
                  valor: solicitud.expediente.valor ? String(Number(solicitud.expediente.valor)) : "",
                  plazo: solicitud.plazo ?? "",
                  aplicaBancoProyectos: solicitud.aplicaBancoProyectos,
                  oferenteNombre: solicitud.oferenteNombre ?? "",
                  oferenteDocumento: solicitud.oferenteDocumento ?? "",
                  oferenteCorreo: solicitud.oferenteCorreo ?? "",
                  oferenteProfesion: solicitud.oferenteProfesion ?? "",
                }}
                profesionLeida={solicitud.oferenteProfesionLeida}
              />
            </div>
          </details>
        )}
      </Panel>
      )}

      {!esOferente && (
        <Panel>
          <TituloSeccion variante="seccion">Documentos de la dependencia y de otras áreas</TituloSeccion>
          <ul className="mt-2">{deAreas.map(fila)}</ul>
        </Panel>
      )}

      {delOferente.length > 0 && (
        <Panel>
          <TituloSeccion variante="seccion">Documentos del oferente (A-BS-FO80)</TituloSeccion>
          <p className="mt-1 text-xs text-stone-500">
            {esOferente
              ? "Cárguelos usted (o la Unidad Gestora por usted). La Oficina de Contratación los valida después de recibir la solicitud."
              : "Los carga la Unidad Gestora o el oferente invitado. La Oficina de Contratación los valida después de recibir la solicitud."}
          </p>
          {gestiona && <InvitarOferente expedienteId={id} correo={solicitud.oferenteCorreo} estado={invitacion} />}
          {casillasZip.length > 0 && (
            <div className="mt-3 space-y-3 rounded-lg border border-cdmb-100 bg-cdmb-50 p-3">
              <InstruccionesOferente />
              <CargarZipOferente expedienteId={id} casillas={casillasZip} oferenteDocumento={solicitud.oferenteDocumento} />
            </div>
          )}
          <ul className="mt-2">{delOferente.map(fila)}</ul>
        </Panel>
      )}

      {sinRanura.length > 0 && (
        <Panel>
          <TituloSeccion variante="seccion">Otros documentos</TituloSeccion>
          <ul className="mt-2 space-y-1">
            {sinRanura.map((d) => (
              <ArchivoSolicitud key={d.id} expedienteId={id} doc={d} usuarioId={session.userId} puedeQuitar={false} />
            ))}
          </ul>
        </Panel>
      )}

      {gestiona && (
        <Panel>
          <TituloSeccion variante="seccion">Radicar a la Oficina de Contratación</TituloSeccion>
          {faltan.length > 0 ? (
            <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-stone-600">
              {faltan.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-emerald-700">Está todo cargado y firmado.</p>
          )}
          <div className="mt-3">
            <RadicarSolicitudBoton expedienteId={id} faltan={faltan.length} />
          </div>
        </Panel>
      )}

      {recibe && (
        <Panel>
          <TituloSeccion variante="seccion">Recibir en la Oficina de Contratación</TituloSeccion>
          <div className="mt-3">
            <p className="mb-3 text-xs text-stone-600">
              Paso 8: verifique 1 el RT, 2 la solicitud de personal idóneo, 3 la certificación de Talento Humano y 4.1 la hoja de vida SIGEP II.
              Si todo cumple, acéptela y asígnela al Profesional líder; si algo no cumple, devuélvala a la Oficina Gestora con las observaciones.
            </p>
            <RecibirSolicitud
              expedienteId={id}
              profesionales={profesionales}
              faltanRevision={faltanParaAceptar(revision)}
              noCumplen={revision.filter((x) => x.estado === "NO_CUMPLE").length}
            />
          </div>
        </Panel>
      )}

      {eventos.length > 0 && (
        <Panel>
          <TituloSeccion variante="seccion" icon={History}>
            Historial
          </TituloSeccion>
          <ul className="mt-2 space-y-1.5 text-xs text-stone-600">
            {eventos.map((e) => (
              <li key={e.id}>
                <span className="text-stone-400">{formatearFechaHora(e.createdAt)}</span> · {e.usuario?.nombre ?? "Sistema"} · {e.detalle ?? e.tipo}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </section>
  );
}

function SinAccesoSolicitud({ estado }: { estado: string }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-soft">
      <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-stone-100 text-stone-400">
        <Lock className="h-5 w-5" aria-hidden />
      </span>
      <h1 className="text-base font-semibold text-stone-900">Solicitud de prestación de servicios</h1>
      <p className="mt-1 text-sm font-medium text-stone-700">No tiene acceso a esta solicitud en su estado actual: {estado.toLowerCase()}.</p>
      <p className="mt-2 text-sm text-stone-500">
        La ven la Unidad Gestora y el jefe de la dependencia; Talento Humano y el Banco de Proyectos mientras está en preparación; y la Oficina de
        Contratación cuando está radicada o devuelta.
      </p>
      <Link href="/contratacion/prestacion-servicios" className="mt-5 inline-flex rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50">
        Volver a Prestación de servicios
      </Link>
    </div>
  );
}

function ArchivoSolicitud({
  expedienteId,
  doc,
  usuarioId,
  puedeQuitar,
  versionAnterior = false,
  registro,
}: {
  expedienteId: string;
  doc: DocumentoSolicitud;
  usuarioId: string;
  puedeQuitar: boolean;
  /** Educación, idiomas o experiencia: los datos del registro, como en el SIGEP II. */
  registro?: { ranura: RanuraConRegistro; datos: DatosRegistro | null; puedeEditar: boolean };
  /** En lo que se firma (RT, FO86 y certificación) cuenta la última versión cargada. */
  versionAnterior?: boolean;
}) {
  const pendienteMia = doc.solicitudesFirma.find((s) => s.estado === "PENDIENTE" && s.usuarioAsignadoId === usuarioId);
  const pendientes = doc.solicitudesFirma.filter((s) => s.estado === "PENDIENTE");
  // Con Proyectó y Revisó (cuando aprueba otra dependencia) se firma en orden: el botón sale cuando es su turno.
  const antesDeMi = pendienteMia ? pendientes.filter((s) => s.orden < pendienteMia.orden) : [];
  const calidad = (c: string | null) => (c === "PROYECTO" ? " (Proyectó)" : c === "REVISO" ? " (Revisó)" : "");
  const rechazadas = doc.solicitudesFirma.filter((s) => s.estado === "RECHAZADA");
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
      <a
        href={`/api/contratacion/solicitudes/${expedienteId}/documentos/${doc.id}`}
        target="_blank"
        rel="noreferrer"
        className={`font-medium hover:underline ${versionAnterior ? "text-stone-500" : "text-cdmb-700"}`}
      >
        {doc.nombre}
      </a>
      {versionAnterior && <span className="rounded bg-stone-100 px-1.5 py-0.5 text-stone-500">Versión anterior</span>}
      <span className="text-stone-400">
        {doc.subidoPor.nombre} · {formatearFechaHora(doc.createdAt)}
      </span>
      {doc.estadoValidacion === "RECHAZADO" && <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700">Rechazado por Contratación</span>}
      {doc.firmas.map((f) => (
        <span key={f.usuario.nombre} className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
          Firmó {f.usuario.nombre}
        </span>
      ))}
      {pendientes.map((s) => (
        <span key={s.id} className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-800">
          Falta la firma de {s.usuarioAsignado.nombre}
          {calidad(s.calidad)}
        </span>
      ))}
      {rechazadas.map((s) => (
        <span key={s.id} className="rounded bg-red-50 px-1.5 py-0.5 text-red-700">
          {s.usuarioAsignado.nombre} rechazó firmar: cargue de nuevo el documento
        </span>
      ))}
      {pendienteMia && antesDeMi.length === 0 && (
        <Link href={`/contratacion/firmar/${pendienteMia.id}`} className="rounded bg-cdmb-200 px-2 py-0.5 font-semibold text-cdmb-950 hover:bg-cdmb-300">
          Firmar ahora
        </Link>
      )}
      {pendienteMia && antesDeMi.length > 0 && (
        <span className="text-stone-500">Usted firma después de {antesDeMi.map((s) => s.usuarioAsignado.nombre).join(" y ")}.</span>
      )}
      {puedeQuitar && <QuitarDocumentoSolicitud expedienteId={expedienteId} documentoId={doc.id} nombre={doc.nombre} />}
      {registro && (
        <div className="basis-full">
          <RegistroHojaDeVida documentoId={doc.id} ranura={registro.ranura} datos={registro.datos} puedeEditar={registro.puedeEditar} />
        </div>
      )}
    </li>
  );
}
