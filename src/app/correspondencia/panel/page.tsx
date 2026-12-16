import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, AlertTriangle, PenLine, ListChecks, Inbox, CalendarClock, MessageSquareText, Radio, Building2, BarChart3 } from "lucide-react";
import { verificarSesion as getSession } from "@/lib/permisos";
import { obtenerPermisosUsuario, puedeAccederCorrespondencia, puedeGestionarArchivo } from "@/lib/permisos";
import { obtenerPanelMiTrabajo, ETIQUETA_ESTADO_PANEL } from "@/lib/correspondencia-panel";
import { filtroNivelAccesoComunicacion } from "@/lib/correspondencia-acceso";
import { resumenRadicados, serieRadicados } from "@/lib/sgdea-indicadores";
import { tableroCorrespondencia } from "@/lib/tablero-general";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { estadoVencimiento } from "@/lib/pqrsd";
import { formatearFecha } from "@/lib/fecha";
import { enlacePanel } from "@/lib/sgdea-panel-enlaces";
import { IndicadoresRadicados, BarrasConEnlace, ColumnasTiempo } from "@/components/sgdea/IndicadoresRadicados";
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
export default async function PanelResumenPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederCorrespondencia(permisos)) redirect("/");

  const esGestion = permisos.esAdmin || puedeGestionarArchivo(permisos);
  const acceso = filtroNivelAccesoComunicacion(permisos, session.userId);

  const [r, p, calendario, serie, tablero] = await Promise.all([
    resumenRadicados(acceso),
    obtenerPanelMiTrabajo(session.userId, permisos),
    getCalendarioLaboral(),
    serieRadicados(),
    esGestion ? tableroCorrespondencia() : Promise.resolve(null),
  ]);

  const enGestion = r.enGestion;
  const dependencias = tablero?.porDependencia ?? [];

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

      <IndicadoresRadicados
        r={r}
        enlace={enlace}
        titulo={esGestion ? "Comunicaciones radicadas en la ENTIDAD" : "Comunicaciones que usted puede consultar"}
        subtitulo="Todo el histórico. Cada cifra abre la lista que cuenta."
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

      <div className="grid gap-3 lg:grid-cols-3">
        <TarjetaTablero icon={CalendarClock} tono="ambar" titulo="Término de las que están en gestión" descripcion={`${enGestion.toLocaleString("es-CO")} radicados sin respuesta, según su término de ley.`}>
          <BarrasConEnlace
            total={enGestion}
            vacio="No hay radicados en gestión."
            datos={[
              { etiqueta: "Término vencido", valor: r.termino.vencidas, href: enlace({ vencimiento: "vencidas" }), color: "rgb(220 38 38)" },
              { etiqueta: "Vencen en 3 días o menos", valor: r.termino.porVencer, href: enlace({ vencimiento: "por_vencer" }), color: "rgb(217 119 6)" },
              { etiqueta: "A tiempo", valor: r.termino.aTiempo, href: enlace({ vencimiento: "a_tiempo" }), color: "rgb(5 150 105)" },
              { etiqueta: "Sin término de ley", valor: r.termino.sinTermino, href: enlace({ vencimiento: "sin_termino" }), color: "rgb(var(--neutro-400))" },
            ]}
          />
        </TarjetaTablero>
        <TarjetaTablero icon={MessageSquareText} tono="violeta" titulo="PQRSD por tipo" descripcion={`${r.pqrsd.toLocaleString("es-CO")} PQRSD radicadas.`}>
          <BarrasConEnlace
            total={r.pqrsd}
            vacio="Todavía no hay PQRSD radicadas."
            datos={r.porTipoPqrsd.map((t) => ({ etiqueta: t.etiqueta, valor: t.valor, href: enlace({ pqrsd: "si", tipoPqrsd: t.clave }) }))}
          />
        </TarjetaTablero>
        <TarjetaTablero icon={Radio} tono="cielo" titulo="Recibidas por canal" descripcion={`${r.recibidas.toLocaleString("es-CO")} recibidas, según el medio por el que llegaron.`}>
          <BarrasConEnlace
            total={r.recibidas}
            vacio="Todavía no hay recibidas."
            datos={r.porMedio.map((m) => ({ etiqueta: m.etiqueta, valor: m.valor, href: enlace({ tipo: "RECIBIDA", medio: m.clave }) }))}
          />
        </TarjetaTablero>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <TarjetaTablero
          className={dependencias.length > 0 ? "lg:col-span-8" : "lg:col-span-12"}
          icon={BarChart3}
          tono="acento"
          titulo={serie.escala === "dia" ? "Radicados por día" : "Radicados por mes"}
          descripcion={serie.escala === "dia" ? "Últimos 30 días, por fecha de radicación (toda la ENTIDAD)." : "Últimos 12 meses, por fecha de radicación (toda la ENTIDAD)."}
        >
          <ColumnasTiempo puntos={serie.puntos} vacio="Sin radicados en el periodo." />
        </TarjetaTablero>
        {dependencias.length > 0 && (
          <TarjetaTablero className="lg:col-span-4" icon={Building2} tono="cielo" titulo="Dependencias que más reciben" descripcion="Recibidas repartidas a cada dependencia.">
            <BarrasConEnlace
              total={r.total}
              vacio="Sin dependencias asignadas."
              datos={dependencias.map((d) => ({ etiqueta: d.label, valor: d.value, href: enlace({ dependencia: d.id }) }))}
            />
          </TarjetaTablero>
        )}
      </div>
    </div>
  );
}
