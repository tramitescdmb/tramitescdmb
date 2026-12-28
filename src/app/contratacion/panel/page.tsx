import Link from "next/link";
import { RejillaIndicadores, RejillaTarjetas } from "@/components/inicio/BarraDashboard";
import { Dona } from "@/components/charts/Dona";
import { AreaTrendChart } from "@/components/charts/AreaTrendChart";
import { BarChartHorizontal } from "@/components/charts/BarChartHorizontal";
import { tableroGecon } from "@/lib/tablero-general";
import { MisContratos, SeguimientoContratos } from "@/components/inicio/MisContratos";
import { obtenerContratosLanding, obtenerSeguimientoContratos, veSeguimientoContratos } from "@/lib/contratos-landing";
import { construirWhereExpedienteContractual, vigenciaPorDefecto, aniosDeExpedientes, usaSelectorDeVigencia } from "@/lib/contratacion";
import { SelectorAnios } from "@/components/SelectorAnios";
import { hrefLista } from "@/lib/tableros";
import { COLOR_ETAPA, ETAPAS_ORDEN, ETIQUETA_ETAPA } from "@/lib/contratacion-etiquetas";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PenLine, Hourglass, CalendarClock, UserX, FileSignature, UserPlus, BadgeCheck, TrendingUp, PieChart, Layers, Building2, ListTodo, ClipboardList, FileClock, Send, Unlink } from "lucide-react";
import {
  verificarSesion as getSession,
  obtenerPermisosUsuario,
  puedeAccederContratacion,
  puedeGestionarContratistas,
  veContratosDeSuUnidad,
  veContratosPorTarea,
} from "@/lib/permisos";
import { agruparPorExpediente, obtenerTrabajoPendienteContratacion, requisitosPorCargarPropios, type DocumentoPorGestionar, type InformePorRadicar } from "@/lib/contratacion-panel";
import { identificacionContrato } from "@/lib/codigo-proceso";
import { TarjetaPasosACargo } from "@/components/flujos/TarjetaPasosACargo";
import { estadoTerminoPaso, pasosFlujoACargo, usuarioFlujo } from "@/lib/flujos";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { LeTocaHacer, type TareaPorHacer } from "@/components/gecon/LeTocaHacer";
import { db } from "@/lib/db";
import { CAUSAL_CPS } from "@/lib/gecon-orden-fo80";
import { EnlaceTablero, FilaTablero, Indicador, ListaTablero, TarjetaTablero, VacioTablero } from "@/components/tablero";
import { rotuloCalidadFirma } from "@/lib/calidad-firma";
import { textoEsperaA, textoRecordatorio } from "@/components/EsperaTurnoFirma";
import { contarPendientesSolicitudes, contarSolicitudesEnTramite } from "@/lib/gecon-solicitudes";
import { participaEnSolicitudes } from "@/lib/gecon-solicitud";
import { invitacionesPendientes } from "@/lib/gecon-propuesta";
import { organizarDocumentos } from "@/lib/gecon-soportes";
import { sinEnlaceSecopDe } from "@/lib/gecon-seguimiento";

const ETIQUETA_ROL: Record<string, string> = { FIRMA: "Debe firmar", VISTO_BUENO: "Visto bueno" };

function GrupoContrato({
  expediente,
  contratista,
  children,
}: {
  expediente: { id: string; numero: string; numeroContrato: string | null; codigoProceso: string | null };
  contratista: string | null;
  children: ReactNode;
}) {
  return (
    <li className="px-5 py-2.5 text-sm">
      <Link href={`/contratacion/expedientes/${expediente.id}`} className="block truncate font-medium text-stone-800 hover:text-cdmb-700 hover:underline">
        {identificacionContrato(expediente)}
      </Link>
      <span className="block truncate text-xs text-stone-400">{contratista ?? "Sin contratista"}</span>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{children}</div>
    </li>
  );
}

function EnlaceDocumento({ d, nombre = d.nombre }: { d: DocumentoPorGestionar; nombre?: string }) {
  return (
    <Link
      href={`/contratacion/expedientes/${d.expediente.id}#documento-${d.id}`}
      title={`Subido por ${d.subidoPor}`}
      className="max-w-full break-words rounded-md border border-stone-200 bg-white px-2 py-0.5 text-xs text-stone-700 hover:border-cdmb-300 hover:bg-cdmb-50"
    >
      {nombre}
    </Link>
  );
}

/** Los documentos de un contrato: los únicos en su casilla y, debajo, los soportes por tipo con el nombre de cada archivo. */
function DocumentosDelContrato({ docs }: { docs: DocumentoPorGestionar[] }) {
  const { sueltos, grupos } = organizarDocumentos(docs);
  return (
    <>
      {sueltos.length > 0 && (
        <div className="flex w-full flex-wrap gap-1.5">
          {sueltos.map((d) => (
            <EnlaceDocumento key={d.id} d={d} />
          ))}
        </div>
      )}
      {grupos.map((g) => (
        <div key={g.clave} className="w-full">
          <p className="mb-1 text-xs font-semibold text-stone-600" title={g.ayuda ?? undefined}>
            {g.titulo} <span className="font-normal text-stone-400">({g.documentos.length})</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {g.documentos.map(({ doc, nombre }) => (
              <EnlaceDocumento key={doc.id} d={doc} nombre={nombre} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}

function TarjetaDocumentos({ id, titulo, icon, descripcion, total, docs, vacio }: {
  id: string;
  titulo: string;
  icon: typeof UserPlus;
  descripcion: string;
  total: number;
  docs: DocumentoPorGestionar[];
  vacio: string;
}) {
  return (
    <TarjetaTablero id={id} className="lg:col-span-6" icon={icon} titulo={titulo} descripcion={descripcion} contador={total} sinRelleno>
      {docs.length === 0 ? (
        <VacioTablero>{vacio}</VacioTablero>
      ) : (
        <ListaTablero>
          {agruparPorExpediente(docs).map((g) => (
            <GrupoContrato key={g.expediente.id} expediente={g.expediente} contratista={g.expediente.contratista}>
              <DocumentosDelContrato docs={g.documentos} />
            </GrupoContrato>
          ))}
        </ListaTablero>
      )}
    </TarjetaTablero>
  );
}

/** Ámbar solo cuando hay algo por hacer; en cero, el mosaico queda neutro. */
const pendiente = (n: number) => (n > 0 ? "ambar" : "neutro");

function agruparInformes(informes: InformePorRadicar[]) {
  const grupos = new Map<string, InformePorRadicar[]>();
  for (const i of informes) grupos.set(i.expedienteId, [...(grupos.get(i.expedienteId) ?? []), i]);
  return [...grupos.values()].sort((a, b) => Math.max(...b.map((i) => i.diasDeRetraso)) - Math.max(...a.map((i) => i.diasDeRetraso)));
}

export default async function PanelPendientesGeconPage({ searchParams }: { searchParams: Promise<{ vigencia?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  if (!puedeAccederContratacion(permisos)) redirect("/");

  const gestiona = puedeGestionarContratistas(permisos);
  const sp = await searchParams;
  const vigencia = vigenciaPorDefecto(permisos, sp.vigencia);
  const conVigencia = usaSelectorDeVigencia(permisos) ? vigencia ?? "todas" : null;
  // Profesional líder o supervisor (sus expedientes), Unidad Gestora (los de su dependencia) o quien tiene una tarea.
  const conCargo =
    permisos.asignadoExpedientes.size + permisos.supervisaExpedientes.size > 0 ||
    veContratosDeSuUnidad(permisos) ||
    (veContratosPorTarea(permisos) && (permisos.geconTareas?.size ?? 0) > 0);
  // «Mis contratos» y el seguimiento estaban en el inicio del SIC; GECON es aparte y los muestra aquí.
  // Las solicitudes de prestación de servicios que esperan a esta persona (el inicio del SIC no muestra GECON).
  // E5: el oferente con una invitación publicada ve el acceso a su propuesta.
  // Contratos sin enlace con SECOP II que le tocan (alerta permanente, decisión del 6-dic-2026).
  const conSolicitudes = participaEnSolicitudes(permisos);
  const usuario = await usuarioFlujo(session.userId, permisos, "GECON");
  const [p, g, anios, porCargar, misContratos, seguimiento, solicitudes, enTramite, invitaciones, sinEnlaceSecop, pasosACargo, calendario] = await Promise.all([
    obtenerTrabajoPendienteContratacion(session.userId, permisos, gestiona),
    tableroGecon(construirWhereExpedienteContractual({ vigencia }, permisos)),
    conVigencia ? aniosDeExpedientes(construirWhereExpedienteContractual({}, permisos)) : Promise.resolve(null),
    conCargo ? requisitosPorCargarPropios(permisos) : Promise.resolve([]),
    obtenerContratosLanding(session.userId, permisos),
    veSeguimientoContratos(permisos) ? obtenerSeguimientoContratos(permisos) : Promise.resolve(null),
    conSolicitudes ? contarPendientesSolicitudes(permisos) : Promise.resolve(null),
    conSolicitudes ? contarSolicitudesEnTramite(permisos) : Promise.resolve(null),
    permisos.contratistaId ? invitacionesPendientes(session.userId) : Promise.resolve([]),
    sinEnlaceSecopDe(permisos, session.userId).catch(() => []),
    pasosFlujoACargo(usuario, "GECON").catch(() => []),
    getCalendarioLaboral(),
  ]);
  // CD-CPS en Contractual que supervisa y aún no tienen obligaciones registradas (28-dic-2026).
  const sinObligaciones = await db.expedienteContractual
    .findMany({
      where: {
        eliminado: false,
        cerrado: false,
        etapaActual: "CONTRACTUAL",
        modalidadSeleccion: "CONTRATACION_DIRECTA",
        causalContratacionDirecta: CAUSAL_CPS,
        supervisores: { some: { usuarioId: session.userId } },
        obligaciones: { none: {} },
      },
      select: { id: true, numero: true, codigoProceso: true, numeroContrato: true },
      take: 20,
    })
    .catch(() => []);
  const esperando = p.firmas.total - p.firmas.listos;
  const totalPorCargar = porCargar.reduce((n, r) => n + r.requisitos.length, 0);

  // «Le toca hacer» (28-dic-2026): cada pendiente dicho en palabras y con su enlace, primero lo que vence antes.
  const ahora = new Date();
  const tareas: TareaPorHacer[] = [
    ...pasosACargo.map((i) => {
      const termino = estadoTerminoPaso(i.pasoActualDesde, i.pasoActual?.slaDiasHabiles ?? null, calendario, ahora);
      return {
        clave: `paso-${i.id}`,
        texto: `${i.pasoActual?.nombre ?? "Paso del flujo"} del ${i.objetivo.etiqueta}`,
        detalle: i.objetivo.asunto,
        href: i.objetivo.href,
        termino,
      };
    }),
    ...p.firmas.lista
      .filter((s) => s.puedeActuar && s.documentoContrato)
      .map((s) => ({
        clave: `firma-${s.id}`,
        texto: `${s.rol === "FIRMA" ? "Firmar" : "Dar visto bueno a"} «${s.documentoContrato!.nombre}» del ${identificacionContrato(s.documentoContrato!.expediente)}`,
        href: `/contratacion/firmar/${s.id}`,
        termino: null,
      })),
    ...porCargar.map((r) => ({
      clave: `requisitos-${r.expediente.id}`,
      texto: `Cargar ${r.requisitos.length === 1 ? `«${r.requisitos[0]!.nombre}»` : `${r.requisitos.length} requisitos`} del ${identificacionContrato(r.expediente)}`,
      detalle: r.requisitos.length > 1 ? r.requisitos.map((q) => q.nombre).join(" · ") : undefined,
      href: `/contratacion/expedientes/${r.expediente.id}`,
      termino: null,
    })),
    ...sinObligaciones.map((e) => ({
      clave: `obligaciones-${e.id}`,
      texto: `Registrar las obligaciones del contratista del ${identificacionContrato(e)}`,
      detalle: "Sin ellas el contratista no puede cargar las evidencias del mes.",
      href: `/contratacion/expedientes/${e.id}#obligaciones-contrato`,
      termino: null,
    })),
    ...(solicitudes ? [{ clave: "solicitudes", texto: `Atender ${solicitudes} solicitud${solicitudes === 1 ? "" : "es"} de prestación de servicios`, href: "/contratacion/prestacion-servicios", termino: null }] : []),
    ...(p.informes.total > 0 ? [{ clave: "informes", texto: `Radicar ${p.informes.total} informe${p.informes.total === 1 ? "" : "s"} de supervisión`, href: "#informes", termino: null }] : []),
    ...(sinEnlaceSecop.length > 0
      ? [{ clave: "secop", texto: `Enlazar ${sinEnlaceSecop.length} contrato${sinEnlaceSecop.length === 1 ? "" : "s"} con SECOP II`, href: "#sin-enlace-secop", termino: null }]
      : []),
  ];

  return (
    <div className="space-y-3">
      <LeTocaHacer tareas={tareas} />
      {anios && conVigencia && <SelectorAnios anios={anios.anios} total={anios.total} actual={conVigencia} href={(v) => `/contratacion/panel?vigencia=${v}`} />}
      <RejillaIndicadores>
        {solicitudes !== null && <Indicador icon={ClipboardList} valor={solicitudes} etiqueta="Solicitudes por atender" tono={pendiente(solicitudes)} href="/contratacion/prestacion-servicios" />}
        {enTramite !== null && <Indicador icon={FileClock} valor={enTramite} etiqueta="Solicitudes en trámite" tono="cdmb" href="/contratacion/prestacion-servicios" />}
        <Indicador icon={PenLine} valor={p.firmas.listos} etiqueta="Por firmar ahora" tono={pendiente(p.firmas.listos)} href="/contratacion/buzon" />
        <Indicador icon={Hourglass} valor={esperando} etiqueta="Esperando turno" tono="cdmb" href="/contratacion/buzon" />
        {p.sinFirmante.aplica && <Indicador icon={UserPlus} valor={p.sinFirmante.total} etiqueta="Sin firmante" tono={pendiente(p.sinFirmante.total)} href="#sin-firmante" />}
        {p.porValidar.aplica && <Indicador icon={BadgeCheck} valor={p.porValidar.total} etiqueta="Por validar" tono="cdmb" href="#por-validar" />}
        <Indicador icon={CalendarClock} valor={p.informes.total} etiqueta="Informes por radicar" tono={pendiente(p.informes.total)} href="#informes" />
        {conCargo && <Indicador icon={ListTodo} valor={totalPorCargar} etiqueta="Requisitos por cargar" tono="cdmb" href="#requisitos" />}
        {gestiona && <Indicador icon={UserX} valor={p.sinContratista} etiqueta="Sin contratista" tono="neutro" href="/contratacion/expedientes?contratista=sin" />}
      </RejillaIndicadores>

      {invitaciones.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <Send className="h-4 w-4" aria-hidden />
            Invitaciones a presentar propuesta
          </h2>
          <ul className="mt-2 space-y-1.5">
            {invitaciones.map((i) => (
              <li key={i.id} className="text-sm">
                <Link href={`/contratacion/propuesta/${i.id}`} className="font-semibold text-cdmb-700 hover:underline">
                  {i.codigoProceso ?? "Proceso de prestación de servicios"}
                </Link>
                <span className="ml-2 text-stone-700">{i.objeto.length > 140 ? `${i.objeto.slice(0, 140)}…` : i.objeto}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {seguimiento && <SeguimientoContratos datos={seguimiento} />}

      {(misContratos.contratos.length > 0 || misContratos.terminados > 0) && <MisContratos contratos={misContratos.contratos} terminados={misContratos.terminados} />}

      <RejillaTarjetas>
        <TarjetaTablero className="lg:col-span-8" icon={TrendingUp} titulo="Expedientes creados por mes" descripcion="Últimos 12 meses.">
          <AreaTrendChart data={g.mensual} emptyMessage="Sin expedientes creados en los últimos 12 meses." />
        </TarjetaTablero>
        <TarjetaTablero
          className="lg:col-span-4"
          icon={PieChart}
          titulo="Contratos por etapa"
          descripcion={vigencia ? `Vigencia ${vigencia}.` : "Todas las vigencias."}
          contador={g.porEtapa.reduce((t, e) => t + e.valor, 0)}
        >
          <Dona
            unidad="contratos"
            vacio="Sin contratos."
            segmentos={ETAPAS_ORDEN.map((clave) => ({
              etiqueta: ETIQUETA_ETAPA[clave],
              valor: g.porEtapa.find((e) => e.clave === clave)?.valor ?? 0,
              color: COLOR_ETAPA[clave],
              href: hrefLista("/contratacion/expedientes", { etapa: clave, vigencia: conVigencia ?? undefined }),
            }))}
          />
        </TarjetaTablero>
        <TarjetaTablero className="lg:col-span-4" icon={Layers} titulo="Por modalidad" descripcion="Modalidad de selección.">
          <BarChartHorizontal data={g.porModalidad} emptyMessage="Sin expedientes." />
        </TarjetaTablero>
        <TarjetaTablero className="lg:col-span-4" icon={Building2} titulo="Por dependencia" descripcion="Dependencia solicitante.">
          <BarChartHorizontal data={g.porDependencia} emptyMessage="Sin expedientes." />
        </TarjetaTablero>
        <TarjetaTablero
          className="lg:col-span-4"
          icon={PenLine}
          titulo="Documentos por firmar o revisar"
          contador={p.firmas.total}
          accion={<EnlaceTablero href="/contratacion/buzon">Ir al buzón</EnlaceTablero>}
          sinRelleno
        >
          {p.firmas.lista.length === 0 ? (
            <VacioTablero>Sin documentos pendientes de firma.</VacioTablero>
          ) : (
            <ListaTablero>
              {p.firmas.lista.map((s) => (
                <FilaTablero
                  key={s.id}
                  icon={FileSignature}
                  tono="neutro"
                  titulo={s.documentoContrato?.nombre}
                  detalle={`${s.documentoContrato ? identificacionContrato(s.documentoContrato.expediente) : ""} · ${ETIQUETA_ROL[s.rol] ?? s.rol}${
                    s.rol === "FIRMA" && rotuloCalidadFirma(s.calidad) ? ` · ${rotuloCalidadFirma(s.calidad)}` : ""
                  }${textoRecordatorio(s.recordadoPor, s.recordadoEn) ? ` · ${textoRecordatorio(s.recordadoPor, s.recordadoEn)}` : ""}`}
                  extra={
                    s.puedeActuar ? (
                      <Link href={`/contratacion/firmar/${s.id}`} className="rounded-md bg-acento-200 px-2.5 py-1 text-xs font-medium text-acento-950 hover:bg-acento-300">
                        {s.rol === "FIRMA" ? "Firmar" : "Revisar"}
                      </Link>
                    ) : (
                      <span className="max-w-[220px] text-right text-[11px] leading-snug text-stone-500">{textoEsperaA(s.esperaA)}</span>
                    )
                  }
                />
              ))}
            </ListaTablero>
          )}
        </TarjetaTablero>


        {p.sinFirmante.aplica && (
          <TarjetaDocumentos
            id="sin-firmante"
            titulo="Sin firmante asignado"
            icon={UserPlus}
            descripcion="Marcados «Requiere firma»: asigne quién firma desde el expediente."
            total={p.sinFirmante.total}
            docs={p.sinFirmante.lista}
            vacio="Todos los documentos que requieren firma tienen firmante."
          />
        )}

        {p.porValidar.aplica && (
          <TarjetaDocumentos
            id="por-validar"
            titulo="Por validar"
            icon={BadgeCheck}
            descripcion="Documentos cargados que no van a firma."
            total={p.porValidar.total}
            docs={p.porValidar.lista}
            vacio="Sin documentos por validar."
          />
        )}

        <TarjetaPasosACargo modulo="GECON" usuario={usuario} />

        {sinEnlaceSecop.length > 0 && (
          <TarjetaTablero
            id="sin-enlace-secop"
            className="lg:col-span-12"
            icon={Unlink}
            tono="rojo"
            titulo="Contratos sin enlace con SECOP II"
            descripcion="Ya se aceptaron en SECOP II y GECON aún no tiene su número allí (CO1.PCCNTR…). GECON los busca cada día a las 3:00 a. m.; si ya aparecen, enlácelos desde el expediente. Sin el enlace no se cierra Precontractual."
            contador={sinEnlaceSecop.length}
            sinRelleno
          >
            <ListaTablero>
              {sinEnlaceSecop.map((e) => (
                <FilaTablero
                  key={e.id}
                  href={`/contratacion/expedientes/${e.id}`}
                  titulo={e.etiqueta}
                  detalle={e.objeto}
                  barra={e.cerradaSinEnlace ? "bg-red-500" : "bg-amber-400"}
                  extra={
                    <span className="text-right text-xs text-stone-500">
                      {e.numeroProcesoSecop ?? "Sin N.º de proceso"}
                      {e.cerradaSinEnlace && <span className="block text-red-700">Precontractual ya cerrada</span>}
                    </span>
                  }
                />
              ))}
            </ListaTablero>
          </TarjetaTablero>
        )}

        {conCargo && (
          <TarjetaTablero
            id="requisitos"
            className="lg:col-span-12"
            icon={ListTodo}
            titulo="Requisitos por cargar"
            descripcion="Documentos obligatorios de la etapa actual en los contratos asignados a usted o que supervisa."
            contador={totalPorCargar}
            sinRelleno
          >
            {porCargar.length === 0 ? (
              <VacioTablero>Sus contratos tienen cargados los requisitos de la etapa actual.</VacioTablero>
            ) : (
              <ListaTablero>
                {porCargar.map((r) => (
                  <GrupoContrato key={r.expediente.id} expediente={r.expediente} contratista={`${r.contratista ?? "Sin contratista"} · ${ETIQUETA_ETAPA[r.etapa]}`}>
                    {r.requisitos.map((q) => (
                      <Link
                        key={q.id}
                        href={`/contratacion/expedientes/${r.expediente.id}`}
                        title={q.rechazado ? "El documento cargado fue rechazado; requiere una versión corregida" : "Sin cargar"}
                        className={`rounded-md px-2 py-0.5 text-xs ${q.rechazado ? "bg-red-50 text-red-700 hover:bg-red-100" : "border border-stone-200 bg-white text-stone-700 hover:border-cdmb-300 hover:bg-cdmb-50"}`}
                      >
                        {q.nombre}
                      </Link>
                    ))}
                  </GrupoContrato>
                ))}
              </ListaTablero>
            )}
          </TarjetaTablero>
        )}

        <TarjetaTablero
          id="informes"
          className="lg:col-span-12"
          icon={CalendarClock}
          tono="ambar"
          titulo="Informes de supervisión por radicar"
          descripcion="Por contrato, del más atrasado al más reciente."
          contador={p.informes.total}
          sinRelleno
        >
          {p.informes.lista.length === 0 ? (
            <VacioTablero>Sin informes por radicar.</VacioTablero>
          ) : (
            <ListaTablero>
              {agruparInformes(p.informes.lista).map((g) => (
                <GrupoContrato key={g[0]!.expedienteId} expediente={{ ...g[0]!, id: g[0]!.expedienteId }} contratista={g[0]!.contratista}>
                  {g.map((i) => (
                    <Link
                      key={i.periodoClave}
                      href={`/contratacion/expedientes/${i.expedienteId}?periodo=${i.periodoClave}#periodo-${i.periodoClave}`}
                      title={`Informe ${i.numeroInforme} · ${i.rango}`}
                      className={`rounded-md px-2 py-0.5 text-xs font-medium ${i.diasDeRetraso > 15 ? "bg-red-50 text-red-700 hover:bg-red-100" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}
                    >
                      {i.mes} · {i.diasDeRetraso === 0 ? "hoy" : `${i.diasDeRetraso} d`}
                    </Link>
                  ))}
                </GrupoContrato>
              ))}
            </ListaTablero>
          )}
        </TarjetaTablero>
      </RejillaTarjetas>
    </div>
  );
}
