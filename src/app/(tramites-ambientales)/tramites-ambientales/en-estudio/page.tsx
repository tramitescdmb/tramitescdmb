import Link from "next/link";
import { Search, Hourglass } from "lucide-react";
import { Paginador } from "@/components/Paginador";
import { SelectorVista } from "@/components/SelectorVista";
import { ResumenResultados } from "@/components/ResumenResultados";
import { CabeceraTablero, Chip } from "@/components/tablero";
import { formatearFecha as fecha, formatearFechaHora as fechaHora } from "@/lib/fecha";
import {
  ANIOS_EN_GESTION,
  CATEGORIAS_ESTUDIO,
  ORDEN_RANGOS,
  RANGOS_ACTIVIDAD,
  actividadFiltro,
  antiguedad,
  categoriaEstudio,
  etiquetaActividad,
  listarSolicitudesEstudio,
  resumenSolicitudesEstudio,
  type FiltroActividad,
  type FiltrosEstudio,
} from "@/lib/sinca-estudio";

export const dynamic = "force-dynamic";

const RUTA = "/tramites-ambientales/en-estudio";
const CAMPO = "w-full rounded-xl border border-graphite-200 bg-white px-3.5 py-2.5 text-sm focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15";

function hayFiltrosBase(f: FiltrosEstudio) {
  return Boolean(f.q || f.municipio || f.etapa || f.anio);
}

export default async function SincaEstudioPage({ searchParams }: { searchParams: Promise<FiltrosEstudio> }) {
  const filtros = await searchParams;
  const hoy = new Date();
  const actividad = actividadFiltro(filtros.actividad);
  const [{ filas, total, page, totalPaginas, porPagina, vista }, resumen] = await Promise.all([
    listarSolicitudesEstudio(filtros, hoy),
    resumenSolicitudesEstudio(hoy, filtros),
  ]);

  const href = (cambios: Record<string, string | undefined>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...filtros, page: undefined, ...cambios })) {
      if (typeof v === "string" && v) params.set(k, v);
    }
    const qs = params.toString();
    return qs ? `${RUTA}?${qs}` : RUTA;
  };
  const hrefPagina = (p: number) => href({ page: p > 1 ? String(p) : undefined });

  const sinDatos = resumen.total === 0 && !hayFiltrosBase(filtros);
  /** Cuántas del tipo caen en la actividad elegida (para el selector de tipo). */
  const enActividad = (t: (typeof resumen.tipos)[number]) =>
    actividad === "todas" ? t.total : actividad === "gestion" ? t.gestion : actividad === "rezago" ? t.total - t.gestion : t.porRango[actividad];
  const hayFiltros = Boolean(filtros.q || filtros.tipo || filtros.municipio || filtros.etapa || filtros.anio || filtros.actividad);
  const hrefActividad = (a: FiltroActividad, extra: Record<string, string | undefined> = {}) => href({ actividad: a === "gestion" ? undefined : a, ...extra });
  const tarjeta = (a: FiltroActividad, n: number, detalleTarjeta: string, fuerte = false) => {
    const activo = actividad === a;
    return (
      <Link
        key={a}
        href={hrefActividad(a, { etapa: undefined })}
        className={`rounded-2xl border p-3.5 shadow-soft transition ${activo ? "border-cdmb-500 bg-cdmb-50 ring-2 ring-cdmb-500/20" : "border-graphite-100 bg-white hover:border-cdmb-300"}`}
      >
        <p className={`text-xs ${fuerte ? "font-semibold text-stone-800" : "font-medium text-graphite-500"}`}>{etiquetaActividad(a)}</p>
        <p className="text-2xl font-semibold text-stone-900">{n.toLocaleString("es-CO")}</p>
        <p className="text-[11px] text-graphite-500">{detalleTarjeta}</p>
      </Link>
    );
  };
  const tipoActual = resumen.tipos.find((t) => (t.codigo ?? "-") === filtros.tipo);
  const detalle = [
    actividad === "todas" ? "en estudio" : `en «${etiquetaActividad(actividad)}»`,
    filtros.anio ? (filtros.anio === "-" ? "sin fecha de recibido" : `recibidas en ${filtros.anio}`) : "",
    tipoActual ? `de ${tipoActual.nombre}` : "",
    filtros.municipio ? `en ${filtros.municipio}` : "",
    filtros.etapa ? `en la etapa «${filtros.etapa === "-" ? "Sin etapa" : filtros.etapa}»` : "",
    filtros.q ? `que coinciden con "${filtros.q}"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-4">
      <CabeceraTablero
        icon={Hourglass}
        titulo="Solicitudes en estudio por migrar"
        contador={resumen.total}
        descripcion={`Solo consulta. Metadatos de las solicitudes que siguen en estado «Estudio» en SINCA 1.0, para revisarlas antes de importar un trámite al SIC. La actividad se mide desde el último movimiento (fecha de la última etapa o, si no hay, de recibido); «En gestión» = movimiento en los últimos ${ANIOS_EN_GESTION} años.`}
      />

      {sinDatos ? (
        <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600 shadow-soft">
          Todavía no se han cargado las solicitudes en estudio (origen: SINCA 1.0).
        </p>
      ) : (
        <>
          <form method="get" className="rounded-2xl border border-graphite-100 bg-white p-5 shadow-soft">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              <label className="sm:col-span-2 lg:col-span-4">
                <span className="mb-1.5 block text-xs font-medium text-graphite-600">Buscar</span>
                <span className="flex items-center gap-2 rounded-xl border border-graphite-200 px-3.5 py-2.5 transition-shadow focus-within:border-vivo-500 focus-within:ring-4 focus-within:ring-vivo-500/15">
                  <Search className="h-4 w-4 flex-none text-graphite-400" aria-hidden />
                  <input
                    type="text"
                    name="q"
                    defaultValue={filtros.q ?? ""}
                    placeholder="N.º de solicitud, expediente, radicado de origen, proyecto, representante o cédula/NIT"
                    className="w-full bg-transparent text-sm outline-none placeholder:text-graphite-400"
                  />
                </span>
              </label>

              <label>
                <span className="mb-1.5 block text-xs font-medium text-graphite-600">Actividad</span>
                <select name="actividad" defaultValue={actividad === "gestion" ? "" : actividad} className={CAMPO}>
                  <option value="">En gestión — últimos {ANIOS_EN_GESTION} años ({resumen.totalGestion})</option>
                  {CATEGORIAS_ESTUDIO.gestion.rangos.map((r) => (
                    <option key={r} value={r}>
                      · {RANGOS_ACTIVIDAD[r].etiqueta} ({resumen.totales[r]})
                    </option>
                  ))}
                  <option value="rezago">Sin movimiento — {ANIOS_EN_GESTION} años o más ({resumen.totalRezago})</option>
                  {CATEGORIAS_ESTUDIO.rezago.rangos.map((r) => (
                    <option key={r} value={r}>
                      · {RANGOS_ACTIVIDAD[r].etiqueta} ({resumen.totales[r]})
                    </option>
                  ))}
                  <option value="todas">Todas en estudio ({resumen.total})</option>
                </select>
              </label>

              <label>
                <span className="mb-1.5 block text-xs font-medium text-graphite-600">Tipo de trámite</span>
                <select name="tipo" defaultValue={filtros.tipo ?? ""} className={CAMPO}>
                  <option value="">Todos</option>
                  {resumen.tipos.map((t) => (
                    <option key={t.codigo ?? "-"} value={t.codigo ?? "-"}>
                      {t.nombre} ({enActividad(t)})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mb-1.5 block text-xs font-medium text-graphite-600">Municipio</span>
                <select name="municipio" defaultValue={filtros.municipio ?? ""} className={CAMPO}>
                  <option value="">Todos</option>
                  {resumen.municipios.map((m) => (
                    <option key={m.nombre} value={m.nombre}>
                      {m.nombre} ({m.total})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mb-1.5 block text-xs font-medium text-graphite-600" title="Conteo de las solicitudes en gestión">Última etapa (SINCA)</span>
                <select name="etapa" defaultValue={filtros.etapa ?? ""} className={CAMPO}>
                  <option value="">Todas</option>
                  {resumen.etapasEnGestion.map((e) => (
                    <option key={e.nombre ?? "-"} value={e.nombre ?? "-"}>
                      {e.nombre ?? "Sin etapa"} ({e.total})
                    </option>
                  ))}
                </select>
              </label>

              <label>
                <span className="mb-1.5 block text-xs font-medium text-graphite-600">Año de recibido</span>
                <select name="anio" defaultValue={filtros.anio ?? ""} className={CAMPO}>
                  <option value="">Todos</option>
                  {resumen.anios.map((a) => (
                    <option key={a.anio ?? "-"} value={a.anio ?? "-"}>
                      {a.anio ?? "Sin fecha"} ({a.total})
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-end gap-2">
                <button type="submit" className="rounded-xl bg-acento-200 px-4 py-2.5 text-sm font-semibold text-acento-950 shadow-sm transition-all hover:bg-acento-300 hover:shadow-md active:scale-[0.98]">
                  Filtrar
                </button>
                {hayFiltros && (
                  <Link href={RUTA} className="rounded-xl border border-graphite-200 px-4 py-2.5 text-sm text-graphite-600 transition-colors hover:bg-graphite-50">
                    Limpiar
                  </Link>
                )}
              </div>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3">
              {tarjeta("gestion", resumen.totalGestion, CATEGORIAS_ESTUDIO.gestion.detalle, true)}
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIAS_ESTUDIO.gestion.rangos.map((r) => tarjeta(r, resumen.totales[r], "Por último movimiento"))}
              </div>
            </div>
            <div className="space-y-2 rounded-2xl border border-graphite-200 bg-graphite-50/60 p-3">
              {tarjeta("rezago", resumen.totalRezago, CATEGORIAS_ESTUDIO.rezago.detalle, true)}
              <div className="grid grid-cols-3 gap-2">
                {CATEGORIAS_ESTUDIO.rezago.rangos.map((r) => tarjeta(r, resumen.totales[r], "Por último movimiento"))}
              </div>
            </div>
          </div>
          <p className="text-xs text-graphite-500">
            <Link href={hrefActividad("todas", { etapa: undefined })} className={`hover:underline ${actividad === "todas" ? "font-semibold text-cdmb-700" : ""}`}>
              Ver las {resumen.total.toLocaleString("es-CO")} en estudio
            </Link>
          </p>

          <details open className="rounded-2xl border border-graphite-100 bg-white shadow-soft">
            <summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-stone-800">
              Actividad × tipo de trámite <span className="font-normal text-graphite-500">— haga clic en un número para filtrar por ambos; arriba, la actividad; abajo, el tipo</span>
            </summary>
            <div className="overflow-x-auto px-5 pb-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-graphite-100 text-left text-xs text-graphite-500">
                    <th className="py-2 pr-3 font-medium">Tipo de trámite</th>
                    {ORDEN_RANGOS.map((r) => (
                      <th key={r} className={`py-2 pr-3 text-right font-medium ${CATEGORIAS_ESTUDIO.gestion.rangos.includes(r) ? "text-emerald-700" : ""}`}>
                        {RANGOS_ACTIVIDAD[r].corta}
                      </th>
                    ))}
                    <th className="py-2 pr-3 text-right font-semibold text-emerald-700">En gestión</th>
                    <th className="py-2 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.tipos.map((t) => {
                    const tipo = t.codigo ?? "-";
                    const celda = (a: FiltroActividad, n: number, clase = "") =>
                      n > 0 ? (
                        <Link href={hrefActividad(a, { tipo, etapa: undefined })} className={`hover:underline ${clase}`}>
                          {n}
                        </Link>
                      ) : (
                        <span className="text-graphite-300">0</span>
                      );
                    return (
                      <tr key={tipo} className={`border-b border-graphite-50 ${filtros.tipo === tipo ? "bg-cdmb-50" : ""}`}>
                        <td className="py-1.5 pr-3">
                          <Link href={href({ tipo: filtros.tipo === tipo ? undefined : tipo, etapa: undefined })} className="hover:text-cdmb-700 hover:underline" title="Filtrar por este tipo sin cambiar la actividad elegida">
                            {t.codigo ? `(${t.codigo}) ` : ""}
                            {t.nombre}
                          </Link>
                        </td>
                        {ORDEN_RANGOS.map((r) => (
                          <td key={r} className="py-1.5 pr-3 text-right text-graphite-600">
                            {celda(r, t.porRango[r])}
                          </td>
                        ))}
                        <td className="py-1.5 pr-3 text-right">{celda("gestion", t.gestion, "font-semibold text-emerald-700")}</td>
                        <td className="py-1.5 text-right text-graphite-600">{celda("todas", t.total)}</td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="text-sm font-semibold">
                    <td className="py-2 pr-3">Total</td>
                    {ORDEN_RANGOS.map((r) => (
                      <td key={r} className="py-2 pr-3 text-right">
                        {resumen.totales[r]}
                      </td>
                    ))}
                    <td className="py-2 pr-3 text-right text-emerald-700">{resumen.totalGestion}</td>
                    <td className="py-2 text-right">{resumen.total}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </details>


          <ResumenResultados total={total} detalle={detalle} />

          <div className="overflow-hidden rounded-2xl border border-graphite-100 bg-white shadow-soft">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-graphite-50/70 text-left text-xs text-graphite-500">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Solicitud</th>
                    <th className="px-3 py-2.5 font-medium">Recibida</th>
                    <th className="px-3 py-2.5 font-medium">Tipo</th>
                    <th className="px-3 py-2.5 font-medium">Expediente</th>
                    <th className="px-3 py-2.5 font-medium">Proyecto</th>
                    <th className="px-3 py-2.5 font-medium">Municipio</th>
                    <th className="px-3 py-2.5 font-medium">Última etapa</th>
                    <th className="px-3 py-2.5 font-medium">Sin movimiento</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-graphite-500">
                        No hay solicitudes que coincidan con los filtros.
                      </td>
                    </tr>
                  )}
                  {filas.map((r) => {
                    const cat = categoriaEstudio(r.ultimoMovimiento, hoy);
                    return (
                      <tr key={r.nroSolicitud} className="border-t border-graphite-100 align-top hover:bg-graphite-50/50">
                        <td className="px-3 py-2">
                          <Link href={`${RUTA}/${r.nroSolicitud}`} className="font-semibold text-cdmb-700 hover:underline">
                            {r.nroSolicitud}
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-graphite-600">{fecha(r.fechaRecibido)}</td>
                        <td className="px-3 py-2" title={r.tipoSolicitudNombre ?? undefined}>
                          {r.tipoSolicitudCodigo ? <Chip tono="cielo">{r.tipoSolicitudCodigo}</Chip> : "—"}
                          <span className="ml-1.5 text-xs text-graphite-600">{r.tipoSolicitudNombre}</span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">{r.expediente ?? "—"}</td>
                        <td className="max-w-xs px-3 py-2 text-graphite-700">
                          <span className="line-clamp-2">{r.proyecto || "—"}</span>
                        </td>
                        <td className="px-3 py-2">{r.municipio ?? "—"}</td>
                        <td className="max-w-[14rem] px-3 py-2">
                          <span className="line-clamp-2">{r.ultimaEtapa ?? "Sin etapa"}</span>
                          {r.fechaUltimaEtapa && <span className="block text-xs text-graphite-500">{fecha(r.fechaUltimaEtapa)}</span>}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          <Chip tono={cat === "gestion" ? "verde" : "neutro"}>{antiguedad(r.ultimoMovimiento, hoy)}</Chip>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <SelectorVista vistaActual={vista} />
            <Paginador paginaActual={page} totalPaginas={totalPaginas} total={total} porPagina={porPagina} hrefPagina={hrefPagina} />
          </div>

          <p className="text-xs text-graphite-500">
            Datos de SINCA 1.0 actualizados el {fechaHora(resumen.cargadoEn)} (se actualizan solos cada día después de las 2:00 a. m.). El tiempo sin movimiento se calcula al abrir la página. No se tramita ni se cambia nada en SINCA desde esta vista.
          </p>
        </>
      )}
    </div>
  );
}
