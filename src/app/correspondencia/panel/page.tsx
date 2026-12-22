import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, AlertTriangle, PenLine, ListChecks, Inbox, CalendarClock, MessageSquareText, Radio, Building2, TrendingUp, CalendarCheck2 } from "lucide-react";
import { ColumnasApiladas } from "@/components/charts/ColumnasApiladas";
import { Torta } from "@/components/charts/Torta";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarArchivo } from "@/lib/permisos";
import { obtenerPanelMiTrabajo, ETIQUETA_ESTADO_PANEL } from "@/lib/correspondencia-panel";
import { filtroNivelAccesoComunicacion } from "@/lib/correspondencia-acceso";
import { resumenRadicados, ETIQUETA_MEDIO } from "@/lib/sgdea-indicadores";
import { construirWhereCorrespondencia } from "@/lib/correspondencia-data";
import { resolverPeriodo } from "@/lib/periodo-dashboard";
import { db } from "@/lib/db";
import { FiltrosPanel } from "@/components/sgdea/FiltrosPanel";
import { graficasResumenSgdea, porDependenciaSgdea, SERIES_OPORTUNIDAD } from "@/lib/sgdea-graficas";
import { COLOR_TIPO_PQRSD, COLOR_TIPO_RADICADO, COLOR_OPORTUNIDAD } from "@/lib/sgdea-colores-graficas";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { estadoVencimiento, ETIQUETA_TIPO_PQRSD } from "@/lib/pqrsd";
import { formatearFecha } from "@/lib/fecha";
import { enlacePanel } from "@/lib/sgdea-panel-enlaces";
import { IndicadoresRadicados, BarrasConEnlace } from "@/components/sgdea/IndicadoresRadicados";
import { FilaTablero, ListaTablero, EnlaceTablero, Indicador, TarjetaTablero } from "@/components/tablero";

const enlace = (filtros: Record<string, string | undefined> = {}) => enlacePanel("/correspondencia", filtros);

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
      <span className="inline-flex flex-wrap items-center gap-1.5 font-medium">
        <AlertTriangle className="h-4 w-4" aria-hidden />
        {children}
      </span>
    </div>
  );
}

/**
 * Resumen del Panel de control del SGDEA.
 * - Cuentas de gestión (administrador, gestión documental): solo la vista general de la entidad; no tienen trabajo asignado.
 * - Funcionarios: primero lo asignado a la persona y luego los radicados que su nivel de acceso le permite consultar.
 */
type FiltrosPanelSp = { desde?: string; hasta?: string; tipo?: string; tipoPqrsd?: string; medio?: string; dependencia?: string };

const TIPOS_PANEL = [
  { valor: "RECIBIDA", etiqueta: "Recibidas" },
  { valor: "ENVIADA", etiqueta: "Enviadas" },
];

export default async function PanelResumenPage({ searchParams }: { searchParams: Promise<FiltrosPanelSp> }) {
  const sp = await searchParams;
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");

  const esGestion = permisos.esAdmin || puedeGestionarArchivo(permisos);
  const acceso = filtroNivelAccesoComunicacion(permisos, session.userId);

  // Filtros del panel: los mismos parámetros de la bandeja, para que cada enlace abra la lista con el mismo filtro.
  const { rango, etiqueta: etiquetaPeriodo } = resolverPeriodo(sp);
  const filtros = {
    desde: rango ? sp.desde : undefined,
    hasta: rango ? sp.hasta : undefined,
    tipo: TIPOS_PANEL.some((t) => t.valor === sp.tipo) ? sp.tipo : undefined,
    tipoPqrsd: sp.tipoPqrsd && sp.tipoPqrsd in ETIQUETA_TIPO_PQRSD ? sp.tipoPqrsd : undefined,
    medio: sp.medio && (sp.medio in ETIQUETA_MEDIO || sp.medio === "sin_medio") ? sp.medio : undefined,
    dependencia: sp.dependencia || undefined,
  };
  const enlaceFiltrado = (f: Record<string, string | undefined> = {}) => enlace({ ...filtros, ...f });
  const filtrado = construirWhereCorrespondencia({ ...filtros, estado: "todas" }, null, acceso);

  const [r, p, calendario, g, dependencias, opcionesDependencia] = await Promise.all([
    resumenRadicados(filtrado, rango),
    obtenerPanelMiTrabajo(session.userId, permisos),
    getCalendarioLaboral(),
    graficasResumenSgdea(filtrado, rango),
    porDependenciaSgdea(filtrado, rango),
    db.dependencia.findMany({ where: { activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
  ]);

  const enGestion = r.enGestion;
  const periodoGraficas = rango ? etiquetaPeriodo : "Últimos 12 meses";
  const porEscala = { dia: "por día", mes: "por mes", anio: "por año" }[g.escala];

  return (
    <div className="space-y-4">
      {!esGestion && (
        <section className="space-y-3" aria-labelledby="mi-trabajo">
          <h2 id="mi-trabajo" className="font-titulo text-base font-semibold text-stone-900">
            Asignados a usted
          </h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Indicador icon={ListChecks} valor={p.mis.total} etiqueta="Asignados en gestión" tono="cdmb" href={enlace({ asignadas: "mi" })} />
            <Indicador icon={PenLine} valor={p.mis.porResponder} etiqueta="Por responder" tono="cielo" href={enlace({ asignadas: "mi", pendiente: "responder" })} />
            <Indicador icon={Clock} valor={p.mis.porVencer} etiqueta="Vencen en 3 días" tono="ambar" href={enlace({ asignadas: "mi", vencimiento: "por_vencer" })} />
            <Indicador icon={AlertTriangle} valor={p.mis.vencidas} etiqueta="Vencidas" tono="rojo" alerta={p.mis.vencidas > 0} href={enlace({ asignadas: "mi", vencimiento: "vencidas" })} />
          </div>
          {p.mis.lista.length > 0 && (
            <TarjetaTablero
              icon={Inbox}
              titulo="Sus radicados más recientes"
              contador={p.mis.total}
              accion={<EnlaceTablero href={enlace({ asignadas: "mi" })}>Ver todos</EnlaceTablero>}
              sinRelleno
            >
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
            </TarjetaTablero>
          )}
        </section>
      )}

      <FiltrosPanel
        tipos={TIPOS_PANEL}
        tiposPqrsd={Object.entries(ETIQUETA_TIPO_PQRSD).map(([valor, etiqueta]) => ({ valor, etiqueta }))}
        medios={Object.entries(ETIQUETA_MEDIO).map(([valor, etiqueta]) => ({ valor, etiqueta }))}
        dependencias={opcionesDependencia.map((d) => ({ valor: d.id, etiqueta: d.nombre }))}
      />

      <IndicadoresRadicados
        r={r}
        enlace={enlaceFiltrado}
        titulo={esGestion ? "Comunicaciones radicadas en la ENTIDAD" : "Comunicaciones que usted puede consultar"}
        subtitulo={etiquetaPeriodo}
      />

      {p.pendientesProceso > 0 && (
        <Aviso>
          {p.pendientesProceso === 1 ? "1 recibida espera reparto" : `${p.pendientesProceso} recibidas esperan reparto`}
          {p.devueltasEsperandoReparto > 0 && ` (${p.devueltasEsperandoReparto} devuelta${p.devueltasEsperandoReparto === 1 ? "" : "s"} por el funcionario)`}.
          {p.puedeDistribuir && (
            <Link href={enlace({ tipo: "RECIBIDA", estado: "EN_REPARTO" })} className="underline hover:no-underline">
              Ir a repartir
            </Link>
          )}
        </Aviso>
      )}
      {p.oficiosSinDespachar > 0 && p.puedeDespachar && (
        <Aviso>
          {p.oficiosSinDespachar === 1 ? "1 oficio firmado sin despachar." : `${p.oficiosSinDespachar} oficios firmados sin despachar.`}
          <Link href={enlace({ tipo: "ENVIADA", despacho: "sin_despachar" })} className="underline hover:no-underline">
            Ver cuáles
          </Link>
        </Aviso>
      )}
      {p.flujosPasoVencido > 0 && (
        <Aviso>{p.flujosPasoVencido === 1 ? "1 flujo de trabajo con el paso actual vencido." : `${p.flujosPasoVencido} flujos de trabajo con el paso actual vencido.`}</Aviso>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <TarjetaTablero icon={TrendingUp} tono="acento" titulo={`Radicados ${porEscala}`} descripcion={periodoGraficas}>
          <ColumnasApiladas
            datos={g.radicadosPorMes.map((m) => ({ etiqueta: m.etiqueta, detalle: m.detalle, valores: m.valores, href: m.desde ? enlaceFiltrado({ desde: m.desde, hasta: m.hasta }) : undefined }))}
            series={[
              { nombre: "Recibidas", color: COLOR_TIPO_RADICADO.RECIBIDA },
              { nombre: "Enviadas", color: COLOR_TIPO_RADICADO.ENVIADA },
            ]}
            ancho={520}
            alto={230}
            vacio="Sin radicados en los últimos 12 meses."
          />
        </TarjetaTablero>
        <TarjetaTablero icon={MessageSquareText} tono="violeta" titulo={`PQRSD ${porEscala}`} descripcion={periodoGraficas}>
          <ColumnasApiladas
            datos={g.pqrsd.porMes.map((m) => ({ etiqueta: m.etiqueta, detalle: m.detalle, valores: m.valores, href: m.desde ? enlaceFiltrado({ pqrsd: "si", desde: m.desde, hasta: m.hasta }) : undefined }))}
            series={g.pqrsd.tipos.map((t) => ({ nombre: t.nombre, color: COLOR_TIPO_PQRSD[t.clave] }))}
            ancho={520}
            alto={230}
            vacio="Sin PQRSD en los últimos 12 meses."
          />
        </TarjetaTablero>
        <TarjetaTablero icon={CalendarCheck2} tono="verde" titulo="Oportunidad de la respuesta" descripcion={`Fecha de respuesta, ${porEscala}`}>
          <ColumnasApiladas
            datos={g.oportunidadPorMes.map((m) => ({ etiqueta: m.etiqueta, detalle: m.detalle, valores: m.valores }))}
            series={SERIES_OPORTUNIDAD.map((nombre, i) => ({ nombre, color: COLOR_OPORTUNIDAD[i] }))}
            ancho={520}
            alto={230}
            vacio="Sin respuestas en los últimos 12 meses."
          />
        </TarjetaTablero>
        <TarjetaTablero icon={CalendarClock} tono="ambar" titulo="Término de las que están en gestión" descripcion="Según el término de ley">
          <BarrasConEnlace
            total={enGestion}
            vacio="No hay radicados en gestión."
            datos={[
              { etiqueta: "Término vencido", valor: r.termino.vencidas, href: enlaceFiltrado({ vencimiento: "vencidas" }), color: "rgb(220 38 38)" },
              { etiqueta: "Vencen en 3 días o menos", valor: r.termino.porVencer, href: enlaceFiltrado({ vencimiento: "por_vencer" }), color: "rgb(217 119 6)" },
              { etiqueta: "A tiempo", valor: r.termino.aTiempo, href: enlaceFiltrado({ vencimiento: "a_tiempo" }), color: "rgb(5 150 105)" },
              { etiqueta: "Sin término de ley", valor: r.termino.sinTermino, href: enlaceFiltrado({ vencimiento: "sin_termino" }), color: "rgb(var(--neutro-400))" },
            ]}
          />
        </TarjetaTablero>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <TarjetaTablero icon={MessageSquareText} tono="violeta" titulo="PQRSD por tipo" descripcion={`${r.pqrsd.toLocaleString("es-CO")} PQRSD`}>
          <Torta
            unidad="PQRSD"
            vacio="Todavía no hay PQRSD radicadas."
            porciones={r.porTipoPqrsd.map((t) => ({ etiqueta: t.etiqueta, valor: t.valor, color: COLOR_TIPO_PQRSD[t.clave], href: enlaceFiltrado({ pqrsd: "si", tipoPqrsd: t.clave }) }))}
          />
        </TarjetaTablero>
        <TarjetaTablero icon={Radio} tono="cielo" titulo="Recibidas por canal" descripcion={`${r.recibidas.toLocaleString("es-CO")} recibidas`}>
          <BarrasConEnlace
            total={r.recibidas}
            vacio="Todavía no hay recibidas."
            datos={r.porMedio.map((m) => ({ etiqueta: m.etiqueta, valor: m.valor, href: enlaceFiltrado({ tipo: "RECIBIDA", medio: m.clave }) }))}
          />
        </TarjetaTablero>
        <TarjetaTablero icon={Building2} tono="cielo" titulo="Por dependencia" descripcion="Dependencias que más reciben">
          <BarrasConEnlace
            total={r.total}
            vacio="Sin dependencias asignadas."
            datos={dependencias.map((d) => ({ etiqueta: d.etiqueta, valor: d.valor, href: enlaceFiltrado({ dependencia: d.id }) }))}
          />
        </TarjetaTablero>
      </div>
    </div>
  );
}
