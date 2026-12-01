import Link from "next/link";
import { redirect } from "next/navigation";
import { Search, RefreshCw, FileCheck2, Footprints } from "lucide-react";
import { getHistoricoListado, getHistoricoOpcionesFiltro, getUltimaSincronizacion, type FiltrosHistorico } from "@/lib/sinca-data";
import { sincaConfigurado } from "@/lib/sinca";
import { resolverPeriodo, type FiltrosPeriodo } from "@/lib/periodo-dashboard";
import { Paginador } from "@/components/Paginador";
import { DescargarCsvBoton } from "@/components/DescargarCsvBoton";
import { SelectorVista } from "@/components/SelectorVista";
import { SelectorPeriodo } from "@/components/SelectorPeriodo";
import { ResumenResultados } from "@/components/ResumenResultados";
import { TablaSincaSolicitudes } from "@/components/tablas/TablaSincaSolicitudes";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederSeccion } from "@/lib/permisos";
import { formatearFecha as fecha, formatearFechaHora as fechaHora } from "@/lib/fecha";
import { CabeceraTablero } from "@/components/tablero";

type Filtros = FiltrosHistorico & FiltrosPeriodo & { ok?: string; error?: string };

export default async function HistoricoSolicitudesPage({
  searchParams,
}: {
  searchParams: Promise<Filtros>;
}) {
  const session = await getSession();
  if (session) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    if (!puedeAccederSeccion(permisos, "SINCA_BASE")) redirect("/");
  }
  const esAdmin = session?.rol === "ADMIN";
  if (!sincaConfigurado()) {
    return <p className="rounded-2xl border border-stone-200 bg-white shadow-soft p-8 text-center text-sm text-stone-600">SINCA 1.0 no está configurado en este servidor.</p>;
  }

  const filtros = await searchParams;
  const { rango, etiqueta: etiquetaPeriodo } = resolverPeriodo(filtros);
  const [{ filas, total, totalConVisita, page, totalPaginas, porPagina, vista }, opciones, ultimaSync] = await Promise.all([
    getHistoricoListado(filtros, rango),
    getHistoricoOpcionesFiltro(),
    getUltimaSincronizacion(),
  ]);

  const hrefPagina = (p: number) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (k !== "page" && typeof v === "string" && v) params.set(k, v);
    }
    if (p > 1) params.set("page", String(p));
    const qs = params.toString();
    return qs ? `/historico/solicitudes?${qs}` : "/historico/solicitudes";
  };
  const hrefFiltroVisita = () => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (k !== "page" && k !== "visita" && typeof v === "string" && v) params.set(k, v);
    }
    params.set("visita", "con");
    return `/historico/solicitudes?${params.toString()}`;
  };
  const hrefDescarga = () => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(filtros)) {
      if (k !== "page" && k !== "vista" && typeof v === "string" && v) params.set(k, v);
    }
    params.set("limite", vista);
    return `/api/historico/exportar?${params.toString()}`;
  };

  const hayFiltros = Boolean(filtros.q || rango || filtros.tipo || filtros.municipio || filtros.estado || filtros.coordenadas || filtros.visita);

  const clausulasFiltro: string[] = [];
  if (filtros.tipo) {
    const tipo = opciones.tipos.find((t) => t.codigo === filtros.tipo);
    clausulasFiltro.push(`de ${tipo?.nombre ?? filtros.tipo}`);
  }
  if (rango) clausulasFiltro.push(`entre ${etiquetaPeriodo}`);
  if (filtros.municipio) clausulasFiltro.push(`en ${filtros.municipio}`);
  if (filtros.estado) clausulasFiltro.push(`en estado "${filtros.estado}"`);
  if (filtros.q) clausulasFiltro.push(`que coinciden con "${filtros.q}"`);
  if (filtros.coordenadas === "con") clausulasFiltro.push("con coordenadas");
  if (filtros.coordenadas === "sin") clausulasFiltro.push("sin coordenadas");
  if (filtros.visita === "con") clausulasFiltro.push("con coordenadas de visita");
  if (filtros.visita === "sin") clausulasFiltro.push("sin coordenadas de visita");
  const fmt = (n: number) => n.toLocaleString("es-CO");
  const detalleFiltro = clausulasFiltro.join(" ");

  return (
    <div className="space-y-4">
      {filtros.ok && <div className="rounded-xl bg-cdmb-50 px-3.5 py-2.5 text-sm text-cdmb-800">{filtros.ok}</div>}
      {filtros.error && <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">{filtros.error}</div>}

      <CabeceraTablero
        icon={FileCheck2}
        titulo="Solicitudes de SINCA 1.0"
        contador={total}
        descripcion="Resoluciones del sistema anterior; busque por número de solicitud, expediente, resolución, proyecto o representante."
        acciones={<SelectorPeriodo desdeActual={filtros.desde} hastaActual={filtros.hasta} />}
      />

      <form method="get" className="rounded-2xl border border-graphite-100 bg-white p-5 shadow-soft">
        {filtros.desde && <input type="hidden" name="desde" value={filtros.desde} />}
        {filtros.hasta && <input type="hidden" name="hasta" value={filtros.hasta} />}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
            <label className="flex-1">
              <span className="mb-1.5 block text-xs font-medium text-graphite-600">Buscar</span>
              <span className="flex items-center gap-2 rounded-xl border border-graphite-200 px-3.5 py-2.5 transition-shadow focus-within:border-vivo-500 focus-within:ring-4 focus-within:ring-vivo-500/15">
                <Search className="h-4 w-4 flex-none text-graphite-400" aria-hidden />
                <input
                  type="text"
                  name="q"
                  defaultValue={filtros.q ?? ""}
                  placeholder="Número de solicitud, expediente, número de resolución, proyecto o representante"
                  className="w-full bg-transparent text-sm outline-none placeholder:text-graphite-400"
                />
              </span>
            </label>
            <DescargarCsvBoton href={hrefDescarga()} />
          </div>

          <label>
            <span className="mb-1.5 block text-xs font-medium text-graphite-600">Tipo de trámite</span>
            <select name="tipo" defaultValue={filtros.tipo ?? ""} className="w-full rounded-xl border border-graphite-200 bg-white px-3.5 py-2.5 text-sm focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15">
              <option value="">Todos</option>
              {opciones.tipos.map((t) => (
                <option key={t.codigo} value={t.codigo}>{t.nombre} ({t.total})</option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1.5 block text-xs font-medium text-graphite-600">Municipio</span>
            <select name="municipio" defaultValue={filtros.municipio ?? ""} className="w-full rounded-xl border border-graphite-200 bg-white px-3.5 py-2.5 text-sm focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15">
              <option value="">Todos</option>
              {opciones.municipios.map((m) => (
                <option key={m.nombre} value={m.nombre}>{m.nombre} ({m.total})</option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1.5 block text-xs font-medium text-graphite-600">Estado</span>
            <select name="estado" defaultValue={filtros.estado ?? ""} className="w-full rounded-xl border border-graphite-200 bg-white px-3.5 py-2.5 text-sm focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15">
              <option value="">Todos</option>
              {opciones.estados.map((e) => (
                <option key={e.nombre} value={e.nombre}>{e.nombre} ({e.total})</option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1.5 block text-xs font-medium text-graphite-600" title="Punto registrado en la solicitud de SINCA (o tomado del texto del proyecto).">Coordenadas de la solicitud</span>
            <select name="coordenadas" defaultValue={filtros.coordenadas ?? ""} className="w-full rounded-xl border border-graphite-200 bg-white px-3.5 py-2.5 text-sm focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15">
              <option value="">Todas</option>
              <option value="con">Con coordenadas</option>
              <option value="sin">Sin coordenadas</option>
            </select>
          </label>

          <label>
            <span className="mb-1.5 block text-xs font-medium text-graphite-600" title="Punto tomado en la última visita técnica registrada en SINCA, cuando esa visita tiene coordenadas.">Coordenadas de visita</span>
            <select name="visita" defaultValue={filtros.visita ?? ""} className="w-full rounded-xl border border-graphite-200 bg-white px-3.5 py-2.5 text-sm focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15">
              <option value="">Todas</option>
              <option value="con">Con coordenadas de visita</option>
              <option value="sin">Sin coordenadas de visita</option>
            </select>
          </label>

          <div className="flex items-end gap-2">
            <button type="submit" className="rounded-xl bg-acento-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-acento-600 hover:shadow-md active:scale-[0.98]">
              Filtrar
            </button>
            {hayFiltros && (
              <Link href="/historico/solicitudes" className="rounded-xl border border-graphite-200 px-4 py-2.5 text-sm text-graphite-600 transition-colors hover:bg-graphite-50">
                Limpiar
              </Link>
            )}
          </div>
        </div>
      </form>

      <ResumenResultados total={total} detalle={detalleFiltro} />
      <p className="flex items-center gap-1.5 px-1 text-sm text-graphite-600">
        <Footprints className="h-4 w-4 flex-none text-cdmb-600" aria-hidden />
        <span>
          <span className="font-semibold text-graphite-800">{fmt(totalConVisita)}</span> de {fmt(total)}{" "}
          {total === 1 ? "solicitud tiene" : "solicitudes tienen"} coordenadas de visita
          {total > 0 && ` (${((totalConVisita / total) * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} %)`}.
          <span className="text-graphite-400"> Cuenta la última visita técnica de cada solicitud; es distinto de las coordenadas de la solicitud.</span>
        </span>
        {filtros.visita !== "con" && totalConVisita > 0 && (
          <Link href={hrefFiltroVisita()} className="ml-1 text-cdmb-700 hover:underline">
            Ver solo esas
          </Link>
        )}
      </p>

      <div className="overflow-hidden rounded-2xl border border-graphite-100 bg-white shadow-soft">
        <div className="overflow-x-auto">
          <TablaSincaSolicitudes
            filas={filas.map((r, i) => ({
              nroSolicitud: r.nroSolicitud,
              numero: (page - 1) * porPagina + i + 1,
              expediente: r.expediente,
              numeroResolucion: r.numeroResolucion,
              fecha: fecha(r.fechaResolucion),
              tipoNombre: r.tipoSolicitudNombre,
              tipoCodigo: r.tipoSolicitudCodigo,
              municipio: r.municipio,
              estado: r.estado,
              nit: r.solicitanteNit,
              conVisita: r.conVisita,
            }))}
            sinResultadosTexto="No hay resoluciones que coincidan con los filtros."
          />
        </div>
        <SelectorVista vistaActual={vista} />
        <Paginador paginaActual={page} totalPaginas={totalPaginas} total={total} porPagina={porPagina} hrefPagina={hrefPagina} />
      </div>

      {esAdmin && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-graphite-100 bg-graphite-50/60 px-4 py-3 text-xs text-graphite-500">
          <span>
            Última actualización:{" "}
            <span className="font-medium text-graphite-700">{fechaHora(ultimaSync?.terminadoEn ?? ultimaSync?.iniciadoEn)}</span>
            {ultimaSync && !ultimaSync.ok && <span className="ml-1.5 text-red-600">(falló)</span>}
            {ultimaSync?.disparadoPor === "cron" ? " · automática (cron diario)" : ultimaSync?.disparadoPor?.startsWith("manual") ? " · manual" : ""}
          </span>
          <form action="/api/sinca/sincronizar" method="post">
            <input type="hidden" name="volver" value="/historico/solicitudes" />
            <button className="flex items-center gap-1.5 rounded-lg border border-menu-500 bg-white px-3 py-1.5 text-xs font-medium text-cdmb-700 transition-colors hover:bg-cdmb-50">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              Sincronizar ahora
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
