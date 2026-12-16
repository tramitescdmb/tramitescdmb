import Link from "next/link";
import { RejillaIndicadores, RejillaTarjetas } from "@/components/inicio/BarraDashboard";
import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { Dona } from "@/components/charts/Dona";
import { tableroCorrespondencia } from "@/lib/tablero-general";
import { redirect } from "next/navigation";
import { Clock, AlertTriangle, PenLine, ListChecks, Inbox, Archive, TrendingUp, PieChart, Layers, Building2 } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia } from "@/lib/permisos";
import { obtenerPanelMiTrabajo, ETIQUETA_ESTADO_PANEL } from "@/lib/correspondencia-panel";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { estadoVencimiento } from "@/lib/pqrsd";
import { formatearFecha } from "@/lib/fecha";
import { enlacePanel } from "@/lib/sgdea-panel-enlaces";
import { FilaTablero, ListaTablero, EnlaceTablero, Indicador, TarjetaTablero, VacioTablero } from "@/components/tablero";

const COLOR_ESTADO: Record<string, string> = {
  RADICADA: "#8a9bbd",
  EN_REPARTO: "#7c5cc4",
  ASIGNADA: "#1f9e8f",
  EN_TRAMITE: "#d08a26",
  INFORMACION_ADICIONAL_REQUERIDA: "#c2410c",
  RESPONDIDA: "rgb(var(--marca-600))",
  ARCHIVADA: "#9aa2b0",
  TRASLADADA_TRAMITE: "#5f8f6b",
};

export default async function PanelMiTrabajoPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");

  const [p, calendario, resumen] = await Promise.all([
    obtenerPanelMiTrabajo(session.userId, permisos),
    getCalendarioLaboral(),
    tableroCorrespondencia(),
  ]);

  return (
    <div className="space-y-3">
      <RejillaIndicadores>
        <Indicador icon={ListChecks} valor={p.mis.total} etiqueta="Asignados" tono="cdmb" href={enlacePanel("/correspondencia", { asignadas: "mi" })} />
        <Indicador icon={PenLine} valor={p.mis.porResponder} etiqueta="Por responder" tono="cielo" href={enlacePanel("/correspondencia", { asignadas: "mi", pendiente: "responder" })} />
        <Indicador icon={Clock} valor={p.mis.porVencer} etiqueta="Por vencer (3 días)" tono="ambar" href={enlacePanel("/correspondencia", { asignadas: "mi", vencimiento: "por_vencer" })} />
        <Indicador icon={AlertTriangle} valor={p.mis.vencidas} etiqueta="Vencidas" tono="rojo" alerta={p.mis.vencidas > 0} href={enlacePanel("/correspondencia", { asignadas: "mi", vencimiento: "vencidas" })} />
        <Indicador icon={Archive} valor={p.global.porVencer} etiqueta="Por vencer en la entidad" tono="neutro" href={enlacePanel("/correspondencia", { vencimiento: "por_vencer" })} />
        <Indicador icon={AlertTriangle} valor={p.global.vencidas} etiqueta="Vencidas en la entidad" tono="violeta" href={enlacePanel("/correspondencia", { vencimiento: "vencidas" })} />
      </RejillaIndicadores>

      <RejillaTarjetas>
      <TarjetaTablero className="lg:col-span-8" icon={TrendingUp} tono="acento" titulo="Radicados por mes" descripcion="Últimos 12 meses, por fecha de radicación.">
        <AreaTrendChart data={resumen.mensual} emptyMessage="Sin radicados en los últimos 12 meses." />
      </TarjetaTablero>
      <TarjetaTablero className="lg:col-span-4" icon={PieChart} tono="cielo" titulo="Correspondencia por estado" descripcion="Recibidas y enviadas." contador={resumen.porEstado.reduce((t, e) => t + e.valor, 0)}>
        <Dona
          unidad="radicados"
          vacio="Sin comunicaciones."
          segmentos={resumen.porEstado.map((e) => ({
            etiqueta: ETIQUETA_ESTADO_PANEL[e.clave as keyof typeof ETIQUETA_ESTADO_PANEL] ?? e.clave,
            valor: e.valor,
            color: COLOR_ESTADO[e.clave] ?? "#76847a",
            href: enlacePanel("/correspondencia", { tipo: "EXTERNA", estado: e.clave }),
          }))}
        />
      </TarjetaTablero>

      <TarjetaTablero className="lg:col-span-4" icon={Layers} titulo="Por tipo" descripcion="Recibidas y enviadas.">
        <BarChartHorizontal data={resumen.porTipo} emptyMessage="Sin comunicaciones." />
      </TarjetaTablero>
      <TarjetaTablero className="lg:col-span-4" icon={Building2} tono="cielo" titulo="Por dependencia" descripcion="Dependencias que más reciben.">
        <BarChartHorizontal data={resumen.porDependencia} emptyMessage="Sin dependencias asignadas." />
      </TarjetaTablero>
      <TarjetaTablero
        className="lg:col-span-4"
        icon={Inbox}
        tono="cielo"
        titulo="Radicados asignados"
        contador={p.mis.lista.length}
        accion={<EnlaceTablero href={enlacePanel("/correspondencia", { asignadas: "mi" })}>Ver todos</EnlaceTablero>}
        sinRelleno
      >
        {p.mis.lista.length > 0 ? (
          <ListaTablero>
            {p.mis.lista.map((c) => {
              const v = estadoVencimiento(c.fechaVencimiento, undefined, calendario);
              return (
                <FilaTablero
                  key={c.id}
                  href={`/correspondencia/${c.id}`}
                  titulo={c.radicado}
                  detalle={`${ETIQUETA_ESTADO_PANEL[c.estado]} · ${c.asunto}`}
                  extra={
                    c.fechaVencimiento ? (
                      <span className={`rounded-sm px-2 py-0.5 text-[11px] font-medium ${v?.clase ?? "text-stone-500"}`}>{formatearFecha(c.fechaVencimiento)}</span>
                    ) : undefined
                  }
                />
              );
            })}
          </ListaTablero>
        ) : (
          <VacioTablero>Sin radicados asignados pendientes.</VacioTablero>
        )}
      </TarjetaTablero>
      </RejillaTarjetas>

      {p.pendientesProceso > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            {p.pendientesProceso === 1
              ? "1 comunicación recibida está a la espera de que la ventanilla la reparta"
              : `${p.pendientesProceso} comunicaciones recibidas están a la espera de que la ventanilla las reparta`}
            {p.devueltasEsperandoReparto > 0 && (
              <> ({p.devueltasEsperandoReparto} {p.devueltasEsperandoReparto === 1 ? "fue devuelta" : "fueron devueltas"} por el funcionario)</>
            )}
            .
          </span>
          {p.puedeDistribuir && (
            <Link
              href={enlacePanel("/correspondencia", { tipo: "RECIBIDA", estado: "EN_REPARTO" })}
              className="ml-2 font-medium underline hover:no-underline"
            >
              Ir a repartir
            </Link>
          )}
        </div>
      )}

      {p.oficiosSinDespachar > 0 && p.puedeDespachar && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            {p.oficiosSinDespachar === 1
              ? "1 oficio de salida está radicado y firmado pero sin despachar al destinatario."
              : `${p.oficiosSinDespachar} oficios de salida están radicados y firmados pero sin despachar al destinatario.`}
          </span>
          <Link
            href={enlacePanel("/correspondencia", { tipo: "ENVIADA", despacho: "sin_despachar" })}
            className="ml-2 font-medium underline hover:no-underline"
          >
            Ver cuáles
          </Link>
        </div>
      )}

      {p.flujosPasoVencido > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            {p.flujosPasoVencido === 1
              ? "1 flujo de trabajo tiene el término de su paso actual vencido."
              : `${p.flujosPasoVencido} flujos de trabajo tienen el término de su paso actual vencido.`}
          </span>
        </div>
      )}

    </div>
  );
}
