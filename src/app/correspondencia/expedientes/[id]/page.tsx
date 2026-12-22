import Link from "next/link";
import { conformarTomos, etiquetaTomo } from "@/lib/tomos";
import { RegistrarReciente } from "@/components/RegistrarReciente";
import { whereAccesoSgdea } from "@/lib/sgdea-usuarios";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, FileText, Download, ShieldCheck, Building2, FolderOpen, Lock, Pencil, Handshake, Undo2, Printer, RotateCcw, Mail, Settings2, History, Upload, FolderTree, Workflow, Archive } from "lucide-react";
import { FlujoTrabajoPanel } from "@/components/FlujoTrabajoPanel";
import { puedeOperarFlujos, usuarioFlujo } from "@/lib/flujos";
import { ReclasificarTrdForm } from "@/components/trd/ReclasificarTrdForm";
import { PestanasDetalle } from "@/components/sgdea/PestanasDetalle";
import { PanelFisicos } from "@/components/sgdea/PanelFisicos";
import { db } from "@/lib/db";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarExpedienteDeDependencia, puedeCerrarExpediente, puedeAdministrarArchivo, puedeGestionarArchivo, puedeVerNivelAccesoExpediente, puedeAccederTramite } from "@/lib/permisos";
import { ExpedienteDeModulo } from "@/components/sgdea/ExpedienteDeModulo";
import { registrarAuditoriaDoc, datosPeticion } from "@/lib/auditoria-doc";
import { calcularHashIndice, ordenarDocumentosExpediente, ETIQUETA_CRITERIO_ORDEN, CRITERIOS_ORDEN } from "@/lib/expedientes-documentales";
import { ETIQUETA_NIVEL_ACCESO, CLASE_NIVEL_ACCESO } from "@/lib/nivel-acceso";
import { Field, SectionHelp } from "@/components/Field";
import { SubirDocumentoExpedienteForm } from "@/components/SubirDocumentoExpedienteForm";
import { VistaPreviaDocumento } from "@/components/VistaPreviaDocumento";
import { Paginador } from "@/components/Paginador";
import { formatearFecha, formatearFechaHora as fechaHora } from "@/lib/fecha";
import { headers } from "next/headers";
import { after } from "next/server";
import { puedeFirmar } from "@/lib/permisos";
import { puedeActuarSolicitud } from "@/lib/solicitudes-firma";
import { construirFilasFirmantes } from "@/lib/panel-firmas";
import { PanelFirmas } from "@/components/PanelFirmas";
import { BotonFirmarDirecto } from "@/components/BotonFirmarDirecto";
import { AsignarFirmantesModal } from "@/components/AsignarFirmantesModal";
import { ProveedorUsuariosFirma } from "@/components/UsuariosFirmaContexto";
import { ConfirmarFirmaModal } from "@/components/ConfirmarFirmaModal";
import { SIN_MEMORANDOS } from "@/lib/correspondencia-alcance";

const ETIQUETA_ACCION: Record<string, string> = {
  CREA: "Creación", LEE: "Consulta", MODIFICA: "Modificación", EXPORTA: "Exportación",
  ELIMINA: "Eliminación", DISTRIBUYE: "Distribución", FIRMA: "Firma", CLASIFICA: "Clasificación",
  ARCHIVA: "Archivo", ANULA: "Anulación", SUSPENDE: "Suspensión de término", REACTIVA: "Reactivación de término", TRASLADA_TRAMITE: "Traslado a trámite ambiental",
  TRANSFIERE: "Transferencia a archivo central", DISPONE: "Disposición final",
  PRESTA: "Préstamo", DEVUELVE: "Devolución", REABRE: "Reapertura", CARGA_FALLIDA: "Cargue rechazado",
  RETIRA_DOCUMENTO: "Retiro de archivo del índice",
};
const BITACORA_POR_PAGINA = 20;

export default async function ExpedienteDetallePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string; bp?: string; pestana?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");
  const [permisos, accesoSgdea] = await Promise.all([obtenerPermisosUsuario(session.userId), whereAccesoSgdea()]);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/correspondencia");

  const expediente = await db.expedienteDocumental.findUnique({
    where: { id },
    include: {
      dependencia: { select: { nombre: true } },
      serie: { select: { id: true, codigo: true, nombre: true, criterioOrdenExpediente: true, retencionDesde: true, maxFoliosPorTomo: true } },
      subserie: { select: { codigo: true, nombre: true, tiposDocumentales: { select: { id: true, nombre: true }, orderBy: { nombre: "asc" } } } },
      creadoPor: { select: { nombre: true } },
      cerradoPor: { select: { nombre: true } },
      ubicacion: { select: { id: true, ruta: true } },
      fisicos: {
        orderBy: { orden: "asc" },
        include: { ubicacion: { select: { id: true, ruta: true } }, digitalizado: { select: { nombre: true, ordenIndice: true } } },
      },
      documentos: {
        orderBy: { ordenIndice: "asc" },
        include: {
          subidoPor: { select: { nombre: true } },
          retiradoPor: { select: { nombre: true } },
          tipoDocumental: { select: { nombre: true } },
          reemplaza: { select: { nombre: true, ordenIndice: true } },
          reemplazadoPor: { select: { nombre: true, ordenIndice: true } },
          firmas: { orderBy: { fechaHora: "asc" }, select: { id: true, calidad: true, fechaHora: true, usuario: { select: { id: true, nombre: true, denominacionEmpleo: true, denominacionComplemento: true, sexo: true, rolesContratacion: true } } } },
          solicitudesFirma: { orderBy: { orden: "asc" }, include: { usuarioAsignado: { select: { id: true, nombre: true, denominacionEmpleo: true, denominacionComplemento: true, sexo: true, rolesContratacion: true } } } },
        },
      },
      comunicaciones: { where: SIN_MEMORANDOS, orderBy: { fechaRadicacion: "desc" }, select: { id: true, radicado: true, asunto: true } },
    },
  });
  // GECON es una plataforma aparte: sus fichas antiguas no se muestran en el SGDEA.
  if (!expediente || expediente.origen === "GECON") notFound();

  const { ip, userAgent } = datosPeticion(await headers());

  if (!puedeVerNivelAccesoExpediente(permisos, expediente)) {
    await registrarAuditoriaDoc({
      entidad: "ExpedienteDocumental",
      entidadId: id,
      accion: "ACCESO_DENEGADO",
      usuarioId: session.userId,
      ip,
      userAgent,
      detalle: `${session.nombre} intentó ver ${expediente.numero} (${ETIQUETA_NIVEL_ACCESO[expediente.nivelAcceso] ?? expediente.nivelAcceso}) sin estar autorizado`,
    });
    const mensaje = `No tiene acceso a ${expediente.numero}: quedó clasificada como "${ETIQUETA_NIVEL_ACCESO[expediente.nivelAcceso] ?? expediente.nivelAcceso}".`;
    redirect(`/correspondencia/expedientes?error=${encodeURIComponent(mensaje)}`);
  }

  after(() => registrarAuditoriaDoc({ entidad: "ExpedienteDocumental", entidadId: id, accion: "LEE", usuarioId: session.userId, ip, userAgent, detalle: `Consultó ${expediente.numero}` }));

  if (expediente.origen !== "SGDEA") {
    let puedeAbrirModulo = false;
    if (expediente.origenId && expediente.origen === "TRAMITES") {
      const tramite = await db.expediente.findUnique({ where: { id: expediente.origenId }, select: { tramiteTipoId: true } });
      puedeAbrirModulo = Boolean(tramite && puedeAccederTramite(permisos, tramite.tramiteTipoId));
    }
    return <ExpedienteDeModulo expediente={expediente} puedeAbrirModulo={puedeAbrirModulo} ok={sp.ok} error={sp.error} />;
  }

  const bitacoraPage = Math.max(1, parseInt(sp.bp ?? "1", 10) || 1);
  const puedeReclasificar =
    puedeAdministrarArchivo(permisos) ||
    (expediente.estado === "ABIERTO" && puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId));
  const [totalBitacora, bitacora, prestamoVigente, historialPrestamos, usuariosParaPrestar, usuariosFirmantes] = await Promise.all([
    db.auditoriaDoc.count({ where: { entidad: "ExpedienteDocumental", entidadId: id } }),
    db.auditoriaDoc.findMany({
      where: { entidad: "ExpedienteDocumental", entidadId: id },
      orderBy: { secuencia: "desc" },
      skip: (bitacoraPage - 1) * BITACORA_POR_PAGINA,
      take: BITACORA_POR_PAGINA,
      include: { usuario: { select: { nombre: true } } },
    }),
    db.prestamoExpediente.findFirst({
      where: { expedienteDocumentalId: id, fechaDevolucionReal: null },
      include: { prestadoA: { select: { nombre: true } } },
    }),
    db.prestamoExpediente.findMany({
      where: { expedienteDocumentalId: id, fechaDevolucionReal: { not: null } },
      orderBy: { fechaPrestamo: "desc" },
      take: 5,
      include: { prestadoA: { select: { nombre: true } } },
    }),
    db.usuario.findMany({
      where: { activo: true, AND: [accesoSgdea] },
      orderBy: { nombre: "asc" },
      select: { id: true, nombre: true },
    }),
    expediente.estado === "ABIERTO" && puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId)
      ? db.usuario.findMany({ where: { activo: true }, orderBy: { nombre: "asc" }, select: { id: true, nombre: true, dependencia: { select: { nombre: true } } } })
      : Promise.resolve([]),
  ]);
  const opcionesFirmantes = usuariosFirmantes.map((u) => ({ id: u.id, nombre: u.nombre, dependenciaNombre: u.dependencia?.nombre ?? null }));
  const puedeFirmarUsuario = puedeFirmar(permisos);
  const totalPaginasBitacora = Math.max(1, Math.ceil(totalBitacora / BITACORA_POR_PAGINA));
  const hrefBitacoraPagina = (p: number) => `/correspondencia/expedientes/${id}${p > 1 ? `?bp=${p}` : ""}`;

  const documentosActivos = expediente.documentos.filter((d) => !d.retiradoEn);
  const documentosRetirados = expediente.documentos.filter((d) => d.retiradoEn);

  const criterioOrden = expediente.serie?.criterioOrdenExpediente ?? "FECHA_DOCUMENTO";
  const documentosOrdenados = ordenarDocumentosExpediente(documentosActivos, criterioOrden);

  const porOrdenIndice = documentosActivos.slice().sort((a, b) => a.ordenIndice - b.ordenIndice);
  const rangoFolios = new Map<string, { desde: number; hasta: number }>();
  let folioAcumulado = 0;
  for (const doc of porOrdenIndice) {
    const desde = folioAcumulado + 1;
    folioAcumulado += doc.numeroFolios;
    rangoFolios.set(doc.id, { desde, hasta: folioAcumulado });
  }
  const totalFolios = folioAcumulado;
  const { porDocumento: tomoDe, tomos } = conformarTomos(porOrdenIndice, expediente.serie?.maxFoliosPorTomo);

  const hashRecalculado = expediente.estado === "CERRADO" ? calcularHashIndice(expediente.documentos, expediente.fisicos) : null;
  const indiceIntegro = hashRecalculado !== null && hashRecalculado === expediente.indiceHash;

  const abierto = expediente.estado === "ABIERTO";
  const usuarioFlujoActual = await usuarioFlujo(session.userId, permisos);
  const puedeSubir = abierto && puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId);
  const puedeEditar = abierto && puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId);
  const fisicosActivos = expediente.fisicos.filter((f) => !f.retiradoEn);
  const puedeCerrarEste = abierto && puedeCerrarExpediente(permisos) && documentosActivos.length + fisicosActivos.length > 0;
  const darDeBajaHecha = Boolean(expediente.bajaFisicaEn);
  const esHibrido = !darDeBajaHecha && (fisicosActivos.length > 0 || Boolean(expediente.ubicacionId) || expediente.origenFisico);
  const soloFisico = esHibrido && expediente.origenFisico && documentosActivos.length === 0;
  const puedeReabrirEste = !abierto && puedeCerrarExpediente(permisos);
  const puedePrestar = puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId);

  return (
    <ProveedorUsuariosFirma usuarios={opcionesFirmantes}>
    <div className="space-y-4">
      <RegistrarReciente href={`/correspondencia/expedientes/${expediente.id}`} titulo={expediente.numero} detalle={expediente.asunto} modulo="SGDEA" />
      <div className="flex items-center justify-between">
        <Link href="/correspondencia/expedientes" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-800">
          <ArrowLeft className="h-4 w-4" aria-hidden />
          Volver a expedientes
        </Link>
        <div className="flex flex-wrap gap-2">
        <Link
          href={`/correspondencia/digitalizacion/hoja?numero=${encodeURIComponent(expediente.numero)}`}
          className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden />
          Hoja de digitalización
        </Link>
        <Link
          href={`/correspondencia/expedientes/${id}/ficha`}
          className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50"
        >
          <Printer className="h-3.5 w-3.5" aria-hidden />
          Ficha imprimible
        </Link>
        </div>
      </div>

      {sp.ok && <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">{sp.ok}</div>}
      {sp.error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      <div
        className={`relative mt-3 rounded-xl rounded-tl-none border p-4 ${
          abierto ? "border-amber-200/80 bg-amber-50/40" : "border-stone-200 bg-stone-50"
        }`}
      >
        <span
          className={`absolute -top-3 left-0 flex h-3 items-center rounded-t-md border border-b-0 px-3 ${
            abierto ? "border-amber-200/80 bg-amber-100" : "border-stone-200 bg-stone-100"
          }`}
          aria-hidden
        >
          <span className="h-1 w-10 rounded-full bg-black/10" />
        </span>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className={`font-mono text-lg font-semibold ${abierto ? "text-cdmb-800" : "text-stone-600"}`}>{expediente.numero}</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-stone-400">
              <Building2 className="h-3.5 w-3.5" aria-hidden />
              {expediente.dependencia.nombre}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-sm px-2.5 py-0.5 text-xs font-medium ${
              abierto ? "bg-emerald-100 text-emerald-800" : "bg-stone-200/70 text-stone-600"
            }`}
          >
            {abierto ? <FolderOpen className="h-3 w-3" aria-hidden /> : <Lock className="h-3 w-3" aria-hidden />}
            {abierto ? "Abierta" : "Cerrada"}
          </span>
        </div>
        <p className="mt-2 text-xs text-stone-500">
          {expediente.documentos.length} documento{expediente.documentos.length === 1 ? "" : "s"}
          {expediente.comunicaciones.length > 0 && ` · ${expediente.comunicaciones.length} comunicación${expediente.comunicaciones.length === 1 ? "" : "es"}`}
          {expediente.documentos.length > 0 && ` · ${totalFolios} folio${totalFolios === 1 ? "" : "s"}`}
        </p>
        {(puedeAdministrarArchivo(permisos) || puedeGestionarArchivo(permisos) || puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId)) && (
          <p className="mt-2">
            <a href={`/api/sgdea/exportar-expediente?id=${expediente.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
              <Archive className="h-3 w-3" aria-hidden /> Exportar paquete completo (ZIP)
            </a>
          </p>
        )}
        {esHibrido && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-sm bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800">
            <Archive className="h-3 w-3" aria-hidden /> {soloFisico ? "Expediente físico" : "Expediente híbrido"}
            {expediente.ubicacion ? <> · <Link href={`/correspondencia/archivo-fisico/lugar/${expediente.ubicacion.id}`} className="underline">{expediente.ubicacion.ruta}</Link></> : " · sin lugar asignado"}
          </p>
        )}
        {darDeBajaHecha && expediente.bajaFisicaEn && (
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-sm bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            <Archive className="h-3 w-3" aria-hidden /> Digitalizado · parte física dada de baja el {formatearFecha(expediente.bajaFisicaEn)}
          </p>
        )}
        {expediente.nivelAcceso !== "PUBLICA" && (
          <span className={`mt-2 inline-flex items-center gap-1 rounded-sm px-2.5 py-0.5 text-xs font-medium ${CLASE_NIVEL_ACCESO[expediente.nivelAcceso]}`}>
            {ETIQUETA_NIVEL_ACCESO[expediente.nivelAcceso]}
          </span>
        )}
        <p className="mt-3 text-sm text-stone-700">{expediente.asunto}</p>
        {expediente.descripcion && <p className="mt-1 text-sm text-stone-500">{expediente.descripcion}</p>}
        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          <div>
            <dt className="text-[11px] text-stone-400">Serie (TRD)</dt>
            <dd className="text-sm text-stone-800">{expediente.serie ? `${expediente.serie.codigo} — ${expediente.serie.nombre}` : "Sin clasificar"}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-stone-400">Subserie</dt>
            <dd className="text-sm text-stone-800">
              {expediente.subserie ? `${expediente.subserie.codigo} — ${expediente.subserie.nombre}` : "—"}
              {puedeReclasificar && (
                <a href="#clasificacion" className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
                  <FolderTree className="h-3 w-3" aria-hidden />
                  Reclasificar
                </a>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-stone-400">Abierto por</dt>
            <dd className="text-sm text-stone-800">{expediente.creadoPor.nombre}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-stone-400">Fecha de apertura</dt>
            <dd className="text-sm text-stone-800">{fechaHora(expediente.fechaApertura)}</dd>
          </div>
          <div>
            <dt className="text-[11px] text-stone-400">Nivel de acceso (Ley 1712/2014)</dt>
            <dd className="text-sm text-stone-800">{ETIQUETA_NIVEL_ACCESO[expediente.nivelAcceso]}</dd>
          </div>
          {expediente.fundamentoNivelAcceso && (
            <div className="sm:col-span-2">
              <dt className="text-[11px] text-stone-400">Fundamento</dt>
              <dd className="text-sm text-stone-800">{expediente.fundamentoNivelAcceso}</dd>
            </div>
          )}
        </dl>

        {!abierto && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-700">
            <Lock className="mt-0.5 h-4 w-4 flex-none text-stone-500" aria-hidden />
            <span>
              Cerrado por <strong>{expediente.cerradoPor?.nombre}</strong> el {fechaHora(expediente.fechaCierre)}. Índice electrónico
              firmado — SHA-256 <span className="font-mono text-xs">{expediente.indiceHash?.slice(0, 24)}…</span>. No se pueden agregar
              más documentos ni comunicaciones.
            </span>
          </div>
        )}
        {!abierto && (
          <div
            className={`mt-2 flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${
              indiceIntegro ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-300 bg-red-50 text-red-800"
            }`}
          >
            {indiceIntegro ? <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-emerald-600" aria-hidden /> : <ShieldCheck className="mt-0.5 h-4 w-4 flex-none text-red-600" aria-hidden />}
            <span>
              {indiceIntegro
                ? "Integridad verificada: el índice recalculado ahora mismo coincide exactamente con el que quedó firmado al cerrar."
                : "Alerta de integridad: el índice recalculado ahora mismo NO coincide con el firmado al cerrar — el orden, nombre o huella de algún documento cambió después del cierre."}
            </span>
          </div>
        )}
      </div>

      <PestanasDetalle
        inicial={sp.bp ? "historial" : sp.pestana === "fisicos" ? "fisicos" : undefined}
        grupos={[
          {
            id: "documentos",
            label: "Documentos",
            icono: <FileText className="h-4 w-4" aria-hidden />,
            contador: documentosActivos.length,
            contenido: (
              <>
            <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
              <h3 className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-stone-500">
                <span>Índice electrónico ({documentosActivos.length} archivo{documentosActivos.length === 1 ? "" : "s"}{documentosActivos.length > 0 ? ` · ${totalFolios} folio${totalFolios === 1 ? "" : "s"}` : ""})</span>
                {documentosActivos.length > 0 && (
                  <span className="flex items-center gap-3 normal-case tracking-normal">
                    <a
                      href={`/api/correspondencia/expedientes/${id}/indice`}
                      className="flex items-center gap-1 text-[11px] font-medium text-cdmb-700 hover:underline"
                    >
                      <Download className="h-3 w-3" aria-hidden />
                      Descargar índice (CSV)
                    </a>
                    <a
                      href={`/api/correspondencia/expedientes/${id}/indice?formato=xml`}
                      className="flex items-center gap-1 text-[11px] font-medium text-cdmb-700 hover:underline"
                    >
                      <Download className="h-3 w-3" aria-hidden />
                      XML
                    </a>
                    <a
                      href={`/api/correspondencia/expedientes/${id}/consolidado`}
                      className="flex items-center gap-1 text-[11px] font-medium text-cdmb-700 hover:underline"
                      title="Todo el expediente en un solo PDF: portada, índice y cada archivo foliado (respuestas con rótulo y firma, luego solicitudes y adjuntos)"
                    >
                      <Download className="h-3 w-3" aria-hidden />
                      PDF consolidado
                    </a>
                  </span>
                )}
              </h3>
              <SectionHelp>
                Huella (hash) se actualiza sola al agregar un documento (Art. 4.3.2.3 Acuerdo 001/2024 AGN). Al cerrar, el
                índice queda firmado con hash. La lista se ve ordenada según el criterio configurado para la serie
                (<strong>{ETIQUETA_CRITERIO_ORDEN[criterioOrden]}</strong>); el número es su orden real de incorporación al
                índice firmado, por eso puede no coincidir con el orden visual. El folio de cada documento es el número de
                hojas que declaró quien lo subió (por defecto 1); el rango mostrado es acumulado sobre el orden real del índice.
              </SectionHelp>
              {puedeSubir && (
                <div id="agregar-documento" className="mb-4 rounded-lg border border-cdmb-100 bg-cdmb-50/40 p-3">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-cdmb-800"><Upload className="h-4 w-4" aria-hidden /> Agregar documento o nueva versión</p>
                  <SubirDocumentoExpedienteForm
                    expedienteId={id}
                    tiposDocumentales={expediente.subserie?.tiposDocumentales ?? []}
                    documentosExistentes={documentosActivos.map((d) => ({ id: d.id, nombre: d.nombre }))}
                  />
                </div>
              )}
              {tomos.length > 1 && (
                <p className="mb-2 text-xs text-stone-600">
                  <span className="font-medium">{tomos.length} tomos</span> por el máximo de {expediente.serie?.maxFoliosPorTomo} folios de la serie:{" "}
                  {tomos.map((t) => `tomo ${t.tomo} (folios ${t.folioDesde}-${t.folioHasta}, ${t.documentos} documento${t.documentos === 1 ? "" : "s"})`).join(" · ")}.
                </p>
              )}
              {documentosActivos.length === 0 ? (
                <p className="text-sm text-stone-400">Todavía no se ha agregado ningún archivo.</p>
              ) : (
                <ul className="space-y-2">
                  {documentosOrdenados.map((doc) => (
                    <li key={doc.id} className="rounded-lg border border-stone-200 px-3 py-2">
                     <div className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="flex-none font-mono text-xs text-stone-400" title="Orden de incorporación al índice electrónico">{String(doc.ordenIndice).padStart(3, "0")}</span>
                        <FileText className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
                        <span className="min-w-0">
                          <span className="flex items-center gap-1.5">
                            <span className="block truncate text-sm text-stone-800" title={doc.nombre}>{doc.nombre}</span>
                            {doc.tipoDocumental && (
                              <span className="flex-none rounded-sm bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-500">{doc.tipoDocumental.nombre}</span>
                            )}
                          </span>
                          <span className="flex flex-wrap items-center gap-1 text-[10px] text-stone-400">
                            {doc.subidoPor.nombre} · {doc.fechaDocumento ? <>{formatearFecha(doc.fechaDocumento)} (doc.) · subido {fechaHora(doc.createdAt)}</> : fechaHora(doc.createdAt)}
                            {tomos.length > 1 && tomoDe.get(doc.id) && (
                              <span className="rounded-sm bg-stone-100 px-1.5 py-0.5 font-medium text-stone-600">{etiquetaTomo(tomoDe.get(doc.id)!.tomo, tomos.length)}</span>
                            )}
                            {(() => {
                              const r = rangoFolios.get(doc.id);
                              if (!r) return null;
                              return (
                                <span title="Rango de folios en el índice">
                                  · Folio{r.desde === r.hasta ? ` ${r.desde}` : `s ${r.desde}-${r.hasta}`}
                                </span>
                              );
                            })()}
                            {doc.hashSha256 && (
                              <span className="flex items-center gap-1" title={doc.hashSha256}>
                                · <ShieldCheck className="h-3 w-3" aria-hidden /> SHA-256 {doc.hashSha256.slice(0, 12)}…
                              </span>
                            )}
                            {doc.reemplaza && (
                              <span className="rounded-sm bg-cdmb-50 px-1.5 py-0.5 font-medium text-cdmb-700" title={doc.reemplaza.nombre}>
                                Versión de {String(doc.reemplaza.ordenIndice).padStart(3, "0")}
                              </span>
                            )}
                            {doc.reemplazadoPor.length > 0 && (
                              <span className="rounded-sm bg-stone-100 px-1.5 py-0.5 font-medium text-stone-500" title={doc.reemplazadoPor.map((r) => r.nombre).join(", ")}>
                                Reemplazado por {doc.reemplazadoPor.map((r) => String(r.ordenIndice).padStart(3, "0")).join(", ")}
                              </span>
                            )}
                          </span>
                        </span>
                      </span>
                      <span className="flex flex-none items-center gap-1.5">
                        <VistaPreviaDocumento url={`/api/documentos-archivo/${doc.id}${doc.firmas.length > 0 && doc.mimeType === "application/pdf" ? "/rotulado" : ""}`} nombre={doc.nombre} mimeType={doc.mimeType} miniatura />
                        <a
                          href={`/api/documentos-archivo/${doc.id}${doc.firmas.length > 0 && doc.mimeType === "application/pdf" ? "/rotulado" : ""}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-menu-500 bg-white px-2.5 py-1 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50"
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden />
                          Abrir
                        </a>
                      </span>
                     </div>

                     {(doc.firmas.length > 0 || doc.solicitudesFirma.length > 0 || (abierto && puedeEditar)) && (() => {
                      const miSolicitud = doc.solicitudesFirma.find((x) => x.usuarioAsignadoId === session.userId && x.estado === "PENDIENTE" && x.rol !== "LECTURA");
                      const miTurno = miSolicitud && puedeActuarSolicitud(doc.solicitudesFirma, miSolicitud);
                      const yaFirme = doc.firmas.some((f) => f.usuario.id === session.userId);
                      const pendientes = doc.solicitudesFirma.filter((x) => x.estado === "PENDIENTE" && x.rol !== "LECTURA").length;
                      return (
                        <details className="mt-1.5 border-t border-stone-100 pt-1.5 text-xs" open={Boolean(miTurno)}>
                          <summary className="cursor-pointer text-stone-500 hover:text-stone-800">
                            Firmas electrónicas
                            {doc.firmas.length > 0 && <span className="ml-1 text-emerald-700">· {doc.firmas.length} firmada{doc.firmas.length === 1 ? "" : "s"}</span>}
                            {pendientes > 0 && <span className="ml-1 text-amber-700">· {pendientes} pendiente{pendientes === 1 ? "" : "s"}</span>}
                          </summary>
                          <div className="mt-2">
                            <PanelFirmas
                              filas={construirFilasFirmantes(doc.solicitudesFirma, doc.firmas, "SGDEA")}
                              vacio="Este documento todavía no está firmado."
                              acciones={
                                <>
                                  {miTurno && (
                                    <ConfirmarFirmaModal
                                      rol={miSolicitud!.rol === "FIRMA" ? "FIRMA" : "VISTO_BUENO"}
                                      endpointCompletar={`/api/correspondencia/solicitudes-firma/${miSolicitud!.id}/completar`}
                                      endpointRechazar={`/api/correspondencia/solicitudes-firma/${miSolicitud!.id}/rechazar`}
                                      documentoNombre={doc.nombre}
                                      documentoUrl={`/api/documentos-archivo/${doc.id}${doc.firmas.length > 0 && doc.mimeType === "application/pdf" ? "/rotulado" : ""}`}
                                      documentoMimeType={doc.mimeType}
                                    />
                                  )}
                                  {abierto && puedeEditar && puedeFirmarUsuario && !miSolicitud && !yaFirme && (
                                    <BotonFirmarDirecto endpoint={`/api/documentos-archivo/${doc.id}/firmar`} descripcion={`Va a firmar "${doc.nombre}" del expediente ${expediente.numero}.`} />
                                  )}
                                  {abierto && puedeEditar && (
                                    <AsignarFirmantesModal
                                      endpointAsignar={`/api/documentos-archivo/${doc.id}/solicitudes-firma`}
                                      conCalidad
                                      firmantesActuales={doc.solicitudesFirma.map((x) => ({
                                        id: x.id,
                                        usuarioAsignadoId: x.usuarioAsignadoId,
                                        usuarioAsignadoNombre: x.usuarioAsignado.nombre,
                                        calidad: x.calidad,
                                        rol: x.rol,
                                        orden: x.orden,
                                        estado: x.estado,
                                        completadoEn: x.completadoEn ? fechaHora(x.completadoEn) : null,
                                      }))}
                                    />
                                  )}
                                </>
                              }
                            />
                          </div>
                        </details>
                      );
                    })()}

                     {puedeEditar && (
                      <details className="mt-1.5 border-t border-stone-100 pt-1.5 text-xs">
                        <summary className="cursor-pointer text-stone-400 hover:text-stone-700">Corregir o retirar</summary>
                        <div className="mt-2 space-y-3">
                          <form action={`/api/correspondencia/expedientes/${id}/documento/${doc.id}`} method="post" className="flex flex-wrap items-end gap-2">
                            <input type="hidden" name="accion" value="editar" />
                            <label className="text-[11px]">
                              <span className="mb-0.5 block font-medium text-stone-500">Nombre</span>
                              <input name="nombre" defaultValue={doc.nombre} className="w-56 rounded-md border border-stone-200 px-2 py-1 text-xs" />
                            </label>
                            <label className="text-[11px]">
                              <span className="mb-0.5 block font-medium text-stone-500">Folios</span>
                              <input name="numeroFolios" type="number" min={1} defaultValue={doc.numeroFolios} className="w-16 rounded-md border border-stone-200 px-2 py-1 text-xs" />
                            </label>
                            <label className="text-[11px]">
                              <span className="mb-0.5 block font-medium text-stone-500">Fecha del documento</span>
                              <input name="fechaDocumento" type="date" defaultValue={doc.fechaDocumento ? doc.fechaDocumento.toISOString().slice(0, 10) : ""} className="rounded-md border border-stone-200 px-2 py-1 text-xs" />
                            </label>
                            {(expediente.subserie?.tiposDocumentales.length ?? 0) > 0 && (
                              <label className="text-[11px]">
                                <span className="mb-0.5 block font-medium text-stone-500">Tipo documental</span>
                                <select name="tipoDocumentalId" defaultValue={doc.tipoDocumentalId ?? ""} className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs">
                                  <option value="">— Sin tipo —</option>
                                  {expediente.subserie!.tiposDocumentales.map((t) => (
                                    <option key={t.id} value={t.id}>{t.nombre}</option>
                                  ))}
                                </select>
                              </label>
                            )}
                            <button type="submit" className="rounded-md border border-stone-200 bg-white px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-50">Guardar corrección</button>
                          </form>
                          <form action={`/api/correspondencia/expedientes/${id}/documento/${doc.id}`} method="post" className="flex flex-wrap items-end gap-2">
                            <input type="hidden" name="accion" value="retirar" />
                            <label className="flex-1 text-[11px]" style={{ minWidth: 220 }}>
                              <span className="mb-0.5 block font-medium text-stone-500">Retirar del índice — motivo</span>
                              <input name="motivo" required placeholder="Ej. se subió el archivo equivocado" className="w-full rounded-md border border-stone-200 px-2 py-1 text-xs" />
                            </label>
                            <button type="submit" className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-3 py-1 text-xs font-medium text-amber-800 hover:bg-amber-50">
                              <Undo2 className="h-3 w-3" aria-hidden />
                              Retirar del índice
                            </button>
                          </form>
                        </div>
                      </details>
                     )}
                    </li>
                  ))}
                </ul>
              )}

              {documentosRetirados.length > 0 && (
                <details className="mt-3 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-medium text-stone-500">
                    {documentosRetirados.length} archivo{documentosRetirados.length === 1 ? "" : "s"} retirado{documentosRetirados.length === 1 ? "" : "s"} del índice
                  </summary>
                  <ul className="mt-2 space-y-1.5">
                    {documentosRetirados.map((doc) => (
                      <li key={doc.id} className="text-stone-500">
                        <span className="line-through">{doc.nombre}</span>
                        {" — "}retirado {fechaHora(doc.retiradoEn)}{doc.retiradoPor ? ` por ${doc.retiradoPor.nombre}` : ""}
                        {doc.motivoRetiro ? `: ${doc.motivoRetiro}` : ""}
                        {" · "}
                        <a href={`/api/documentos-archivo/${doc.id}`} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">ver archivo</a>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-[11px] text-stone-400">El archivo no se borra: queda como constancia (Ley 594/2000), fuera del índice, del hash y del FUID.</p>
                </details>
              )}

              {puedeAdministrarArchivo(permisos) && expediente.serie && (
                <details className="mt-4 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2 text-xs">
                  <summary className="cursor-pointer font-medium text-stone-500">Configuración de la serie {expediente.serie.codigo} (orden, retención y tomos)</summary>
                  <div className="mt-2">
                    {puedeAdministrarArchivo(permisos) && expediente.serie && (
                      <form action={`/api/correspondencia/series/${expediente.serie.id}/criterio-orden`} method="post" className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
                        <label className="text-xs">
                          <span className="mb-1 block font-medium text-stone-600">Orden de los documentos de la serie {expediente.serie.codigo}</span>
                          <select name="criterio" defaultValue={criterioOrden} className="rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm">
                            {CRITERIOS_ORDEN.map((c) => (<option key={c} value={c}>{ETIQUETA_CRITERIO_ORDEN[c]}</option>))}
                          </select>
                        </label>
                        <button type="submit" className="rounded-md border border-menu-500 bg-white px-3 py-1.5 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50">Guardar</button>
                        <span className="text-[11px] text-stone-400">Aplica a todos los expedientes de esta serie. No cambia el índice firmado.</span>
                      </form>
                    )}
                    {puedeAdministrarArchivo(permisos) && expediente.serie && (
                      <form action={`/api/correspondencia/series/${expediente.serie.id}/retencion`} method="post" className="mb-3 flex flex-wrap items-end gap-2 rounded-lg border border-stone-200 bg-stone-50 p-2">
                        <label className="text-xs">
                          <span className="mb-1 block font-medium text-stone-600">Retención de la serie {expediente.serie.codigo} cuenta desde</span>
                          <select name="retencionDesde" defaultValue={expediente.serie.retencionDesde} className="rounded-md border border-stone-200 bg-white px-2 py-1.5 text-sm">
                            <option value="RADICACION">La radicación / creación de cada documento</option>
                            <option value="CIERRE_EXPEDIENTE">El cierre del expediente (MoReq 2.6)</option>
                          </select>
                        </label>
                        <label className="text-xs">
                          <span className="mb-1 block font-medium text-stone-600">Máx. folios por tomo (MoReq 1.43)</span>
                          <input type="number" name="maxFoliosPorTomo" min={0} defaultValue={expediente.serie.maxFoliosPorTomo ?? ""} placeholder="sin límite" className="w-32 rounded-md border border-stone-200 px-2 py-1.5 text-sm" />
                        </label>
                        <button type="submit" className="rounded-md border border-menu-500 bg-white px-3 py-1.5 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50">Guardar</button>
                      </form>
                    )}
                  </div>
                </details>
              )}
            </section>

              </>
            ),
          },
          {
            id: "fisicos",
            label: "Documentos físicos",
            icono: <Archive className="h-4 w-4" aria-hidden />,
            contador: fisicosActivos.length,
            oculta: !esHibrido && !puedeEditar && !darDeBajaHecha,
            contenido: (
              <PanelFisicos
                expedienteId={expediente.id}
                puedeEditar={puedeEditar}
                ubicacion={expediente.ubicacion}
                ubicacionDetalle={expediente.ubicacionDetalle}
                fisicos={expediente.fisicos}
                electronicos={documentosActivos.map((d) => ({ id: d.id, nombre: d.nombre, ordenIndice: d.ordenIndice }))}
                baja={expediente.bajaFisicaEn ? { en: expediente.bajaFisicaEn, detalle: expediente.bajaFisicaDetalle } : null}
                puedeDarDeBaja={puedeGestionarArchivo(permisos) && documentosActivos.length > 0}
                tieneParteFisica={esHibrido}
              />
            ),
          },
          {
            id: "comunicaciones",
            label: "Comunicaciones",
            icono: <Mail className="h-4 w-4" aria-hidden />,
            contador: expediente.comunicaciones.length,
            oculta: expediente.comunicaciones.length === 0,
            contenido: (
              <>
            {expediente.comunicaciones.length > 0 && (
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-stone-500">Comunicaciones archivadas aquí</h3>
                <ul className="space-y-1.5">
                  {expediente.comunicaciones.map((c) => (
                    <li key={c.id}>
                      <Link href={`/correspondencia/${c.id}`} className="text-sm text-cdmb-700 hover:underline">
                        {c.radicado}
                      </Link>
                      <span className="ml-2 text-xs text-stone-400">{c.asunto}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

              </>
            ),
          },
          {
            id: "flujo-trabajo",
            label: "Flujo de trabajo",
            icono: <Workflow className="h-4 w-4" aria-hidden />,
            contenido: (
              <FlujoTrabajoPanel
                destino={{ ambito: "EXPEDIENTE", id: expediente.id, habilitado: expediente.estado === "ABIERTO" }}
                accion={`/api/correspondencia/expedientes/${expediente.id}/flujo`}
                puedeOperar={puedeOperarFlujos(permisos) || puedeGestionarExpedienteDeDependencia(permisos, expediente.dependenciaId)}
                usuario={usuarioFlujoActual}
              />
            ),
          },
          {
            id: "administracion",
            label: "Clasificación y administración",
            oculta: !(puedeReclasificar || puedePrestar || puedeEditar || puedeAdministrarArchivo(permisos) || puedeCerrarEste || puedeReabrirEste),
            icono: <Settings2 className="h-4 w-4" aria-hidden />,
            contenido: (
              <>
            {puedeReclasificar && (
              <section id="clasificacion" className="scroll-mt-4 rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
                <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <FolderTree className="h-3.5 w-3.5 text-cdmb-600" aria-hidden />
                  Clasificación TRD
                </h3>
                <p className="mb-2 text-sm text-stone-700">
                  Actual:{" "}
                  <strong>
                    {expediente.serie ? `${expediente.serie.codigo} — ${expediente.serie.nombre}` : "Sin serie"}
                    {expediente.subserie ? ` · ${expediente.subserie.codigo} — ${expediente.subserie.nombre}` : ""}
                  </strong>
                </p>
                <SectionHelp>
                  Si el expediente quedó mal clasificado, elija la dependencia, la serie y la subserie correctas. Queda en la bitácora
                  con la clasificación anterior, la nueva y el motivo; la retención se calcula con la nueva subserie.
                </SectionHelp>
                <ReclasificarTrdForm action={`/api/correspondencia/expedientes/${id}/reclasificar`} />
              </section>
            )}
            {puedePrestar && (
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <Handshake className="h-3.5 w-3.5" aria-hidden />
                  Préstamo
                </h3>
                <SectionHelp>Registra quién tiene el expediente en este momento — no bloquea subir, editar ni cerrar.</SectionHelp>
                {prestamoVigente ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
                    <span>
                      Prestado a <strong>{prestamoVigente.prestadoA.nombre}</strong> desde {formatearFecha(prestamoVigente.fechaPrestamo)}
                      {prestamoVigente.fechaDevolucionEsperada && <> · vence {formatearFecha(prestamoVigente.fechaDevolucionEsperada)}</>}
                      {prestamoVigente.motivo && <> · {prestamoVigente.motivo}</>}
                    </span>
                    <form action={`/api/correspondencia/expedientes/${id}/devolver`} method="post">
                      <input type="hidden" name="prestamoId" value={prestamoVigente.id} />
                      <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100">
                        <Undo2 className="h-3.5 w-3.5" aria-hidden />
                        Registrar devolución
                      </button>
                    </form>
                  </div>
                ) : (
                  <form action={`/api/correspondencia/expedientes/${id}/prestar`} method="post" className="flex flex-wrap items-end gap-3">
                    <div className="min-w-[180px]">
                      <Field label="Prestar a" required>
                        <select name="prestadoAId" required defaultValue="" className="w-full rounded-md border border-stone-200 bg-white px-3 py-2 text-sm">
                          <option value="" disabled>— Elegir —</option>
                          {usuariosParaPrestar.map((u) => (
                            <option key={u.id} value={u.id}>{u.nombre}</option>
                          ))}
                        </select>
                      </Field>
                    </div>
                    <div className="min-w-[160px]">
                      <Field label="Devolución esperada" help="Opcional.">
                        <input type="date" name="fechaDevolucionEsperada" className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
                      </Field>
                    </div>
                    <div className="min-w-[200px] flex-1">
                      <Field label="Motivo" help="Opcional.">
                        <input name="motivo" className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
                      </Field>
                    </div>
                    <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
                      <Handshake className="h-3.5 w-3.5" aria-hidden />
                      Prestar
                    </button>
                  </form>
                )}
                {historialPrestamos.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-stone-100 pt-3 text-xs text-stone-400">
                    {historialPrestamos.map((p) => (
                      <li key={p.id}>
                        {p.prestadoA.nombre}: {formatearFecha(p.fechaPrestamo)} → {formatearFecha(p.fechaDevolucionReal)}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {puedeEditar && (
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  Asunto y descripción
                </h3>
                <SectionHelp>Lo que identifica a este expediente en el listado — se puede corregir mientras siga abierto.</SectionHelp>
                <form action={`/api/correspondencia/expedientes/${id}/editar`} method="post" className="space-y-3">
                  <Field label="Asunto" required>
                    <input name="asunto" required defaultValue={expediente.asunto} className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
                  </Field>
                  <Field label="Descripción">
                    <input name="descripcion" defaultValue={expediente.descripcion ?? ""} className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
                  </Field>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
                    <Pencil className="h-3.5 w-3.5" aria-hidden />
                    Guardar
                  </button>
                </form>
              </section>
            )}

            {puedeAdministrarArchivo(permisos) && (
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Nivel de acceso a la información (Ley 1712/2014)</h3>
                <SectionHelp>
                  Pública por defecto (Ley 1712/2014). <strong>Clasificado</strong>: protege un derecho particular.{" "}
                  <strong>Reservado</strong>: protege un interés público. Ambos exigen fundamento escrito.
                </SectionHelp>
                <form action={`/api/correspondencia/expedientes/${id}/nivel-acceso`} method="post" className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[200px]">
                    <Field label="Nivel de acceso" required>
                      <select name="nivelAcceso" required defaultValue={expediente.nivelAcceso} className="w-full rounded-md border border-stone-200 bg-white px-3 py-2 text-sm">
                        {(["PUBLICA", "CLASIFICADA", "RESERVADA"] as const).map((n) => (
                          <option key={n} value={n}>{ETIQUETA_NIVEL_ACCESO[n]}</option>
                        ))}
                      </select>
                    </Field>
                  </div>
                  <div className="min-w-[260px] flex-1">
                    <Field label="Fundamento" help="Obligatorio si elige clasificado o reservado.">
                      <input name="fundamento" defaultValue={expediente.fundamentoNivelAcceso ?? ""} className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
                    </Field>
                  </div>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
                    <Lock className="h-3.5 w-3.5" aria-hidden />
                    Guardar
                  </button>
                </form>
              </section>
            )}

            {puedeCerrarEste && (
              <section className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Cierre del expediente</h3>
                <SectionHelp>
                  Al cerrar (Art. 4.3.2.4 Acuerdo 001/2024 AGN) se firma el índice con hash y deja de admitir documentos —
                  definitivo, aunque el expediente nunca se borra.
                </SectionHelp>
                <form action={`/api/correspondencia/expedientes/${id}/cerrar`} method="post">
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">
                    <Lock className="h-3.5 w-3.5" aria-hidden />
                    Cerrar expediente y firmar índice
                  </button>
                </form>
              </section>
            )}

            {puedeReabrirEste && (
              <section className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
                <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                  Reabrir expediente
                </h3>
                <SectionHelp>
                  Deja de estar cerrado y vuelve a admitir documentos y comunicaciones — el índice firmado (hash) se
                  descarta; al cerrarlo de nuevo se firma uno nuevo. Exige motivo y queda en la bitácora inalterable.
                </SectionHelp>
                <form action={`/api/correspondencia/expedientes/${id}/reabrir`} method="post" className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[260px] flex-1">
                    <Field label="Motivo" required>
                      <input name="motivo" required className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
                    </Field>
                  </div>
                  <button type="submit" className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100">
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    Reabrir
                  </button>
                </form>
              </section>
            )}

              </>
            ),
          },
          {
            id: "historial",
            label: "Historial",
            icono: <History className="h-4 w-4" aria-hidden />,
            contenido: (
              <>
            <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft">
              <div className="p-4">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Bitácora de auditoría (inalterable)</h3>
                <SectionHelp>Quién y cuándo actuó sobre este expediente — inalterable.</SectionHelp>
                <ul className="divide-y divide-stone-100">
                  {bitacora.map((b) => (
                    <li key={b.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2 text-sm">
                      <span className="text-stone-700">
                        <span className="font-medium">{ETIQUETA_ACCION[b.accion] ?? b.accion}</span>
                        {b.detalle ? ` — ${b.detalle}` : ""}
                      </span>
                      <span className="text-xs text-stone-400">{b.usuario?.nombre ?? "—"} · {fechaHora(b.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Paginador
                paginaActual={bitacoraPage}
                totalPaginas={totalPaginasBitacora}
                total={totalBitacora}
                porPagina={BITACORA_POR_PAGINA}
                hrefPagina={hrefBitacoraPagina}
              />
            </section>
              </>
            ),
          },
        ]}
      />
    </div>
    </ProveedorUsuariosFirma>
  );
}
