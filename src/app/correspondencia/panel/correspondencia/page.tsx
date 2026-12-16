import { enlacePanel, rangoMesEnCurso } from "@/lib/sgdea-panel-enlaces";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FolderTree, ListChecks, PieChart, TrendingUp, Building2, Timer, BarChart3, Radio, MessageSquareText } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { obtenerPanelCorrespondenciaVista } from "@/lib/correspondencia-panel";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { BarrasPorTipo } from "@/components/charts/BarrasPorTipo";
import { EvolucionPorTipo } from "@/components/charts/EvolucionPorTipo";
import { TarjetaTablero } from "@/components/tablero";
import { IndicadoresRadicados, BarrasConEnlace } from "@/components/sgdea/IndicadoresRadicados";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { Dona } from "@/components/charts/Dona";
import { radicadosDelMesPorDia } from "@/lib/sgdea-graficas";
import { COLOR_SERIE, COLOR_TIPO_RADICADO } from "@/lib/sgdea-colores-graficas";
import { resumenRadicados } from "@/lib/sgdea-indicadores";
import { filtroNivelAccesoComunicacion } from "@/lib/correspondencia-acceso";
import { resolverPeriodo } from "@/lib/periodo-dashboard";

export default async function PanelCorrespondenciaVistaPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");

  const mes = rangoMesEnCurso();
  const { rango } = resolverPeriodo(mes);
  const acceso = filtroNivelAccesoComunicacion(permisos, session.userId);
  const [co, delMes, porDia] = await Promise.all([
    obtenerPanelCorrespondenciaVista(permisos),
    resumenRadicados(acceso, rango),
    radicadosDelMesPorDia(acceso),
  ]);
  const enlaceMes = (f: Record<string, string | undefined> = {}) => enlacePanel("/correspondencia", { ...f, ...mes });
  const nombreMes = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${mes.desde}T12:00:00Z`));

  return (
    <section className="space-y-4">
      <IndicadoresRadicados
        r={delMes}
        enlace={enlaceMes}
        titulo={`Radicados de ${nombreMes}`}
        subtitulo="Por fecha de radicación"
      />

      <TarjetaTablero icon={BarChart3} tono="acento" titulo="Radicados por día" descripcion={nombreMes}>
        <ColumnasApiladas
          datos={porDia}
          series={[
            { nombre: "Recibidas", color: COLOR_TIPO_RADICADO.RECIBIDA },
            { nombre: "Enviadas", color: COLOR_TIPO_RADICADO.ENVIADA },
          ]}
          ancho={960}
          alto={200}
          vacio="Sin radicados este mes."
        />
      </TarjetaTablero>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TarjetaTablero icon={Radio} tono="cielo" titulo="Recibidas por canal" contador={delMes.recibidas}>
          <Dona
            unidad="recibidas"
            vacio="Sin recibidas este mes."
            segmentos={delMes.porMedio.map((m, i) => ({
              etiqueta: m.etiqueta,
              valor: m.valor,
              color: COLOR_SERIE[i % COLOR_SERIE.length],
              href: enlaceMes({ tipo: "RECIBIDA", medio: m.clave }),
            }))}
          />
        </TarjetaTablero>
        <TarjetaTablero icon={MessageSquareText} tono="violeta" titulo="PQRSD por tipo" contador={delMes.pqrsd}>
          <BarrasConEnlace
            total={delMes.pqrsd}
            vacio="Sin PQRSD este mes."
            datos={delMes.porTipoPqrsd.map((t, i) => ({ etiqueta: t.etiqueta, valor: t.valor, href: enlaceMes({ pqrsd: "si", tipoPqrsd: t.clave }), color: COLOR_SERIE[i % COLOR_SERIE.length] }))}
          />
        </TarjetaTablero>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <TarjetaTablero icon={ListChecks} titulo="En gestión por estado" descripcion="Todo el histórico: radicados sin respuesta ni cierre." contador={co.activos.total}>
          <BarChartHorizontal data={co.activos.porEstado} emptyMessage="No hay radicados activos por ahora." />
        </TarjetaTablero>
        <TarjetaTablero icon={PieChart} tono="cielo" titulo="En gestión por tipo" descripcion="Todo el histórico, en porcentaje.">
          <BarrasPorTipo data={co.activos.porTipo} total={co.activos.total} mostrarPorcentaje emptyMessage="No hay radicados activos por ahora." />
        </TarjetaTablero>
      </div>

      <TarjetaTablero icon={TrendingUp} tono="acento" titulo="Evolución de los últimos 6 meses" descripcion="Radicados aún en gestión, por tipo y mes de radicación.">
        <EvolucionPorTipo data={co.evolucion} emptyMessage="Todavía no hay suficiente historial para una tendencia." />
      </TarjetaTablero>

      {co.esAdmin && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <TarjetaTablero icon={Building2} tono="cielo" titulo="Dependencias con más radicados" descripcion="Área a la que se distribuyó cada recibida.">
              <BarChartHorizontal data={co.topDependencias} emptyMessage="Todavía no hay comunicaciones distribuidas a una dependencia." />
            </TarjetaTablero>
            <TarjetaTablero
              icon={Timer}
              tono="ambar"
              titulo="Tiempo de respuesta por dependencia"
              descripcion={
                co.tiempoRespuesta.general !== null
                  ? `Días corridos hasta la respuesta formal. Promedio general: ${co.tiempoRespuesta.general.toLocaleString("es-CO")} días (${co.tiempoRespuesta.totalRespondidas.toLocaleString("es-CO")} respondidas).`
                  : "Días corridos entre la radicación de una recibida y la de su respuesta formal."
              }
            >
              <BarChartHorizontal
                data={co.tiempoRespuesta.porDependencia}
                emptyMessage="Todavía no hay recibidas con una respuesta radicada."
                formatValue={(n) => `${n.toLocaleString("es-CO")} días`}
              />
            </TarjetaTablero>
          </div>

          {co.sinClasificar > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <FolderTree className="h-4 w-4" aria-hidden />
                {co.sinClasificar === 1 ? "1 comunicación" : `${co.sinClasificar} comunicaciones`} sin clasificación TRD completa.
              </span>
              <Link href="/correspondencia/admin" className="ml-2 font-medium underline hover:no-underline">
                Revisar la TRD
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
