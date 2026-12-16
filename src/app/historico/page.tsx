import { redirect } from "next/navigation";
import { Dona } from "@/components/charts/Dona";
import { PALETA_TIPOS } from "@/lib/geovisor-capas-externas";
import { hrefLista } from "@/lib/tableros";
import { MarcoDashboard, RejillaIndicadores, RejillaTarjetas } from "@/components/inicio/BarraDashboard";
import { FileCheck2, Stamp, CalendarClock, RefreshCw, Timer, Scale, Hash, BarChart3, ChartColumnStacked, Hourglass, Layers, MapPin, ScrollText, PieChart } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederSeccion } from "@/lib/permisos";
import { sincaConfigurado } from "@/lib/sinca";
import { getHistoricoDashboard, getHistoricoOpcionesFiltro } from "@/lib/sinca-data";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { AreaAnual } from "@/components/charts/AreaAnual";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { resolverPeriodo, type FiltrosPeriodo } from "@/lib/periodo-dashboard";
import { SelectorPeriodo } from "@/components/SelectorPeriodo";
import { SelectorTramites } from "@/components/SelectorTramites";
import { formatearFecha as fecha, formatearFechaHora as fechaHora } from "@/lib/fecha";
import { EnlaceTablero, FilaTablero, Indicador, ListaTablero, PieTablero, TarjetaTablero } from "@/components/tablero";

const num = (v: number) => v.toLocaleString("es-CO");

const COLOR_RESULTADO: Record<string, string> = {
  Aprobada: "#038f67",
  Negada: "#e34948",
  Desistimiento: "#eda100",
  Otros: "#2a78d6",
};

const COLOR_ESTADO_SINCA: Record<string, string> = {
  aprobada: "#038f67",
  negada: "#e34948",
  desestimiento: "#eda100",
  desistimiento: "#eda100",
  "no requiere permiso": "#2a78d6",
  estudio: "#4a3aa7",
};

export default async function HistoricoPanelPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string; tipo?: string } & FiltrosPeriodo>;
}) {
  const sp = await searchParams;
  const { ok, error } = sp;
  const { rango } = resolverPeriodo(sp);
  const session = await getSession();
  if (session) {
    const permisos = await obtenerPermisosUsuario(session.userId);
    if (!puedeAccederSeccion(permisos, "SINCA_DASHBOARD")) redirect("/");
  }
  const esAdmin = session?.rol === "ADMIN";

  if (!sincaConfigurado()) {
    return (
      <div className="rounded-2xl border border-stone-200 bg-white shadow-soft p-8 text-center text-sm text-stone-600">
        La conexión con SINCA 1.0 no está configurada en este servidor (variables <code>SINCA_API_URL</code>, <code>SINCA_API_USUARIO</code>, <code>SINCA_API_PASSWORD</code>).
      </div>
    );
  }

  const tipos = sp.tipo?.split(",").filter(Boolean);
  const [d, opciones] = await Promise.all([getHistoricoDashboard(rango, tipos), getHistoricoOpcionesFiltro()]);
  const sinDatos = d.total === 0;
  // SINCA repite algunas resoluciones idénticas en su listado (y su dashboard las cuenta);
  // SIC guarda una por solicitud. Se explica la diferencia solo sin filtros.
  const filasRepetidasSinca =
    !rango && !tipos?.length && d.ultimaSync?.ok && d.ultimaSync.totalApi != null ? Math.max(0, d.ultimaSync.totalApi - d.total) : 0;
  const hrefSinca = (extra: Record<string, string> = {}) => hrefLista("/historico/solicitudes", { tipo: sp.tipo, desde: sp.desde, hasta: sp.hasta, ...extra });
  const filtros = (
    <>
      <SelectorPeriodo desdeActual={sp.desde} hastaActual={sp.hasta} compacto />
      <SelectorTramites
        opciones={opciones.tipos.map((t) => ({ valor: t.codigo, etiqueta: t.nombre, total: t.total }))}
        paramName="tipo"
        titulo="Tipo de trámite"
      />
    </>
  );

  const botonSync = esAdmin ? (
    <form action="/api/sinca/sincronizar" method="post">
      <button className="flex items-center gap-1.5 rounded-md border border-menu-500 bg-white px-3 py-1.5 text-xs font-medium text-cdmb-700 hover:bg-cdmb-50">
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        Sincronizar ahora
      </button>
    </form>
  ) : null;

  return (
    <MarcoDashboard actual="/historico" filtros={filtros}>
      {ok && <div className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-700">{ok}</div>}
      {error && <div className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      {sinDatos ? (
        <div className="rounded-2xl border border-stone-200 bg-white shadow-soft p-8 text-center">
          <p className="text-sm text-stone-600">
            {rango
              ? "No hay resoluciones en el período seleccionado."
              : "Todavía no se ha traído el histórico de SINCA 1.0."}
            {!rango && (esAdmin ? " Use el botón para hacer la primera carga." : " Un administrador debe hacer la primera carga.")}
          </p>
          {!rango && esAdmin && <div className="mt-4 flex justify-center">{botonSync}</div>}
        </div>
      ) : (
        <>
          <RejillaIndicadores>
            <Indicador
              icon={FileCheck2}
              valor={num(d.total)}
              etiqueta="Solicitudes"
              detalle={filasRepetidasSinca > 0 ? `SINCA lista ${num(d.ultimaSync?.totalApi ?? 0)}: ${num(filasRepetidasSinca)} filas repetidas` : undefined}
              tono="cdmb"
              href={hrefSinca()}
            />
            <Indicador icon={Scale} valor={num(d.aprobadas)} etiqueta="Trámites aprobados" tono="verde" href={hrefSinca({ estado: "Aprobada" })} />
            <Indicador icon={Stamp} valor={`${(d.tasaAprobacion * 100).toFixed(1)} %`} etiqueta="Tasa de aprobación" tono="cielo" />
            <Indicador
              icon={Timer}
              valor={d.diasResolucionP50 != null ? `${d.diasResolucionP50} d` : "…"}
              etiqueta="Tiempo mediano"
              detalle={d.diasResolucionP50 != null ? "De radicación a resolución" : "En cálculo"}
              tono="ambar"
            />
            <Indicador
              icon={CalendarClock}
              valor={d.serieAnual.length ? `${d.serieAnual[0].label}–${d.serieAnual[d.serieAnual.length - 1].label}` : "—"}
              etiqueta="Años"
              tono="neutro"
            />
            <Indicador icon={Hash} valor={num(d.conResolucion)} etiqueta="Con N.º de resolución" tono="violeta" href={hrefSinca({ resolucion: "con" })} />
          </RejillaIndicadores>

          <RejillaTarjetas>
          <TarjetaTablero className="lg:col-span-8" icon={BarChart3} tono="acento" titulo="Solicitudes por año" descripcion="Pase el mouse para ver cualquier año.">
            <AreaAnual data={d.serieAnual.map((s) => ({ anio: Number(s.label), valor: s.value }))} emptyMessage="Sin datos por año." />
          </TarjetaTablero>
            <TarjetaTablero className="lg:col-span-4" icon={PieChart} tono="cielo" titulo="Por estado" contador={d.porEstado.reduce((t, e) => t + e.value, 0)}>
              <Dona
                unidad="resoluciones"
                vacio="Sin datos."
                segmentos={d.porEstado.map((e, i) => ({
                  etiqueta: e.label,
                  valor: e.value,
                  color: COLOR_ESTADO_SINCA[e.label.toLowerCase()] ?? PALETA_TIPOS[i % PALETA_TIPOS.length]!,
                  href: e.label === "Sin estado" ? undefined : hrefSinca({ estado: e.label }),
                }))}
              />
            </TarjetaTablero>
            <TarjetaTablero className="lg:col-span-8" icon={ChartColumnStacked} tono="verde" titulo="Resultado por año">
              <ColumnasApiladas
                datos={d.resultadoPorAnio}
                series={d.gruposResultado.map((g) => ({ nombre: g, color: COLOR_RESULTADO[g] }))}
                vacio="Sin datos por año."
              />
            </TarjetaTablero>
            <TarjetaTablero className="lg:col-span-4" icon={Hourglass} tono="ambar" titulo="Tiempo mediano por año">
              <ColumnasApiladas
                datos={d.diasPorAnio.map((a) => ({ etiqueta: String(a.anio), valores: [a.dias] }))}
                series={[{ nombre: "Días", color: "rgb(var(--marca-600))" }]}
                sufijo=" d"
                ancho={380}
                alto={250}
                vacio="Sin datos de tiempo."
              />
            </TarjetaTablero>
            <TarjetaTablero className="lg:col-span-4" icon={Layers} titulo="Por tipo de trámite" descripcion="Los 10 tipos con más resoluciones.">
              <BarChartHorizontal data={d.porTipo} emptyMessage="Sin datos." />
            </TarjetaTablero>
            <TarjetaTablero className="lg:col-span-4" icon={MapPin} tono="cielo" titulo="Por municipio" descripcion="Los 10 municipios con más resoluciones.">
              <BarChartHorizontal data={d.porMunicipio} emptyMessage="Sin datos." />
            </TarjetaTablero>
            <TarjetaTablero className="lg:col-span-4" icon={ScrollText} tono="violeta" titulo="Últimas resoluciones" accion={<EnlaceTablero href="/historico/solicitudes">Ver todas</EnlaceTablero>} sinRelleno>
              <ListaTablero>
                {d.recientes.map((r) => (
                  <FilaTablero
                    key={r.nroSolicitud}
                    href={`/historico/solicitudes/${r.nroSolicitud}`}
                    titulo={
                      <>
                        Res. {r.numeroResolucion ?? "—"}
                        <span className="ml-1.5 font-normal text-stone-400">Sol. {r.nroSolicitud}</span>
                      </>
                    }
                    detalle={`${r.tipoSolicitudNombre ?? "—"} · ${r.municipio ?? "—"}${r.expediente ? ` · ${r.expediente}` : ""}`}
                    extra={<span className="text-xs text-stone-500">{fecha(r.fechaResolucion)}</span>}
                  />
                ))}
              </ListaTablero>
            </TarjetaTablero>
          </RejillaTarjetas>

          <PieTablero>
            <span>
              Última actualización:{" "}
              <span className="font-medium text-stone-700">{fechaHora(d.ultimaSync?.terminadoEn ?? d.ultimaSync?.iniciadoEn)}</span>
              {d.ultimaSync && !d.ultimaSync.ok && <span className="ml-1.5 text-red-600">(falló)</span>}
              {d.ultimaSync?.disparadoPor === "cron" ? " · automática" : d.ultimaSync?.disparadoPor?.startsWith("manual") ? " · manual" : ""}
              {d.sinFechaValida > 0 && ` · ${num(d.sinFechaValida)} con fecha ilegible en el origen`}
            </span>
            {botonSync}
          </PieTablero>
        </>
      )}
    </MarcoDashboard>
  );
}
