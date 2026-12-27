import Link from "next/link";
import { fechaEfectivaVital } from "@/lib/vital-fecha";
import { redirect } from "next/navigation";
import { Search, RefreshCw, Inbox } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeConsultarVital } from "@/lib/permisos";
import { vitalConfigurado, nombreTramiteVital, NOMBRE_TRAMITE_VITAL, tramitesVital } from "@/lib/vital";
import { getVitalListado, getVitalOpcionesFiltro, type FiltrosVital } from "@/lib/vital-data";
import { resolverPeriodo, type FiltrosPeriodo } from "@/lib/periodo-dashboard";
import { SectionHelp } from "@/components/Field";
import { Paginador } from "@/components/Paginador";
import { DescargarCsvBoton } from "@/components/DescargarCsvBoton";
import { SelectorVista } from "@/components/SelectorVista";
import { SelectorPeriodo } from "@/components/SelectorPeriodo";
import { ResumenResultados } from "@/components/ResumenResultados";
import { TablaVital } from "@/components/tablas/TablaVital";
import { conteoDocsVital } from "@/lib/vital-links";
import { formatearFecha as fecha, fechaArchivoColombia } from "@/lib/fecha";
import { CabeceraTablero } from "@/components/tablero";
import { contarSolicitudesVitalNuevas } from "@/lib/vital-gestion";

const ETIQUETA_GESTION: Record<string, string> = {
  nuevas: "nuevas",
  "sin-convertir": "sin convertir en trámite",
  convertidas: "convertidas en trámite",
  descartadas: "que no se convirtieron en trámite",
};

const AYER = fechaArchivoColombia(new Date(Date.now() - 86_400_000));

export default async function VitalSolicitudesPage({
  searchParams,
}: {
  searchParams: Promise<FiltrosVital & FiltrosPeriodo & { sincronizado?: string; errores?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const session = await getSession();
  if (session) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    if (!puedeConsultarVital(permisos)) redirect("/");
  }
  const esAdmin = session?.rol === "ADMIN";
  const configurado = vitalConfigurado();

  if (!configurado) {
    return (
      <SectionHelp>
        La conexión con VITAL todavía no está configurada en este servidor — faltan variables{" "}
        <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">VITAL_API_URL</code>,{" "}
        <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">VITAL_XROAD_URL</code>,{" "}
        <code className="rounded bg-stone-100 px-1 py-0.5 text-xs">VITAL_XROAD_CLIENT</code> y las credenciales.
      </SectionHelp>
    );
  }

  const { rango, etiqueta: etiquetaPeriodo } = resolverPeriodo(sp);
  const [{ filas, total, page, totalPaginas, porPagina, vista }, opciones, nuevas] = await Promise.all([
    getVitalListado(sp, rango),
    getVitalOpcionesFiltro(),
    contarSolicitudesVitalNuevas(),
  ]);

  const hayFiltros = Boolean(sp.q || sp.tramite || sp.gestion || rango);
  const CAMPOS_FILTRO = ["q", "tramite", "gestion", "desde", "hasta"] as const;

  const clausulasFiltro: string[] = [];
  if (sp.tramite) {
    const tramite = opciones.tramites.find((t) => String(t.id) === sp.tramite);
    clausulasFiltro.push(`de ${tramite ? `(${tramite.id}) ${tramite.nombre}` : nombreTramiteVital(Number(sp.tramite))}`);
  }
  if (sp.gestion) clausulasFiltro.push(ETIQUETA_GESTION[sp.gestion] ?? "");
  if (rango) clausulasFiltro.push(`entre ${etiquetaPeriodo}`);
  if (sp.q) clausulasFiltro.push(`que coinciden con "${sp.q}"`);
  const detalleFiltro = clausulasFiltro.join(" ");
  const hrefPagina = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v) params.set(k, String(v));
    if (sp.vista) params.set("vista", sp.vista);
    if (p > 1) params.set("page", String(p));
    const s = params.toString();
    return s ? `/vital?${s}` : "/vital";
  };
  const hrefDescarga = () => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if ((CAMPOS_FILTRO as readonly string[]).includes(k) && v) params.set(k, String(v));
    params.set("limite", vista);
    return `/api/vital/exportar?${params.toString()}`;
  };

  return (
    <div className="space-y-4">
      {sp.sincronizado != null && (
        <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800">
          Sincronización completa: {sp.sincronizado} solicitud{sp.sincronizado === "1" ? "" : "es"} de VITAL.
          {sp.errores && <p className="mt-1 text-xs text-green-700">Con errores puntuales: {sp.errores}</p>}
        </div>
      )}
      {sp.error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{sp.error}</div>}

      {nuevas > 0 && sp.gestion !== "nuevas" && (
        <Link
          href="/vital?gestion=nuevas"
          className="block rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100"
        >
          {nuevas === 1 ? "Tiene 1 nueva solicitud de VITAL" : `Tiene ${nuevas} nuevas solicitudes de VITAL`}. Revise si es procedente {nuevas === 1 ? "convertirla" : "convertirlas"} en trámite. <span className="font-medium underline">Verlas</span>
        </Link>
      )}

      <CabeceraTablero
        icon={Inbox}
        titulo="Solicitudes de VITAL"
        contador={total}
        descripcion="Solicitudes traídas de VITAL por el bus X-Road; busque por ID, solicitante, identificación o actividad."
        acciones={<SelectorPeriodo desdeActual={sp.desde} hastaActual={sp.hasta} />}
      />

      <form method="get" className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4">
        {sp.desde && <input type="hidden" name="desde" value={sp.desde} />}
        {sp.hasta && <input type="hidden" name="hasta" value={sp.hasta} />}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
            <label className="flex-1">
              <span className="mb-1 block text-xs font-medium text-stone-600">Buscar</span>
              <span className="flex items-center gap-2 rounded-md border border-stone-200 px-3 py-2 focus-within:border-vivo-500 focus-within:ring-1 focus-within:ring-vivo-500">
                <Search className="h-4 w-4 flex-none text-stone-400" aria-hidden />
                <input type="text" name="q" defaultValue={sp.q ?? ""} placeholder="ID VITAL, solicitante, identificación o actividad" className="w-full text-sm outline-none" />
              </span>
            </label>
            <DescargarCsvBoton href={hrefDescarga()} />
          </div>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Trámite</span>
            <select name="tramite" defaultValue={sp.tramite ?? ""} className="w-full rounded-md border border-stone-200 bg-white px-3 py-2 text-sm">
              <option value="">Todos</option>
              {opciones.tramites.map((t) => (
                <option key={t.id} value={t.id}>({t.id}) {t.nombre} ({t.total})</option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1 block text-xs font-medium text-stone-600">Gestión en SIC</span>
            <select name="gestion" defaultValue={sp.gestion ?? ""} className="w-full rounded-md border border-stone-200 bg-white px-3 py-2 text-sm">
              <option value="">Todas</option>
              <option value="nuevas">Nuevas ({nuevas})</option>
              <option value="sin-convertir">Sin convertir</option>
              <option value="convertidas">Convertidas en trámite</option>
              <option value="descartadas">No convertidas</option>
            </select>
          </label>

          <div className="flex items-end gap-2">
            <button type="submit" className="rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">Filtrar</button>
            {hayFiltros && (
              <Link href="/vital" className="rounded-md border border-stone-200 px-4 py-2 text-sm text-stone-600 hover:bg-stone-50">Limpiar</Link>
            )}
          </div>
        </div>
      </form>

      <ResumenResultados total={total} detalle={detalleFiltro} />

      <div className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-soft">
        <div className="overflow-x-auto">
          <TablaVital
            filas={filas.map((s, i) => ({
              id: s.id,
              numero: (page - 1) * porPagina + i + 1,
              idVital: s.idVital,
              tramite: nombreTramiteVital(s.idTramiteVital),
              solicitante: s.solicitanteNombre,
              identificacion: s.solicitanteIdentificacion,
              radicacion: fecha(fechaEfectivaVital(s).fecha),
              radicacionEsIngreso: fechaEfectivaVital(s).deIngreso,
              actividad: s.nombreActividad,
              docs: conteoDocsVital(s._count.documentos, s.documentosReportados).total,
              docsEnVital: conteoDocsVital(s._count.documentos, s.documentosReportados).enVital,
              gestion: s.gestion,
              expediente: s.expediente,
            }))}
            sinResultadosTexto={hayFiltros ? "No hay solicitudes que coincidan." : "Todavía no se ha traído ninguna solicitud de VITAL."}
          />
        </div>
        <SelectorVista vistaActual={vista} />
        <Paginador paginaActual={page} totalPaginas={totalPaginas} total={total} porPagina={porPagina} hrefPagina={hrefPagina} />
      </div>

      {esAdmin && (
        <details className="rounded-2xl border border-stone-200 bg-white shadow-soft p-4" open={total === 0}>
          <summary className="flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-stone-900 [&::-webkit-details-marker]:hidden">
            <RefreshCw className="h-3.5 w-3.5 text-cdmb-600" aria-hidden />
            Sincronizar desde VITAL
          </summary>
          <form action="/api/admin/vital/sincronizar" method="post" className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">Trámite</label>
              <select name="idTramite" defaultValue={sp.tramite ?? tramitesVital()[0] ?? 41} className="rounded-md border border-stone-200 px-2 py-1.5 text-sm">
                <option value="todos">Todos los trámites</option>
                {Object.entries(NOMBRE_TRAMITE_VITAL).map(([id, nombre]) => (
                  <option key={id} value={id}>({id}) {nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">Desde</label>
              <input name="fechaInicio" type="date" required defaultValue="2018-01-01" className="rounded-md border border-stone-200 px-2 py-1.5 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-stone-600">Hasta</label>
              <input name="fechaFin" type="date" required defaultValue={AYER} className="rounded-md border border-stone-200 px-2 py-1.5 text-sm" />
            </div>
            <button type="submit" className="rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">
              Sincronizar
            </button>
          </form>
          <p className="mt-2 text-xs text-stone-400">El cron diario ya mantiene al día los últimos 45 días de todos los trámites; esto es para el histórico.</p>
        </details>
      )}

    </div>
  );
}
