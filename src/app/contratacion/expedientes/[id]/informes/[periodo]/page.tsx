import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileText, History, PenLine } from "lucide-react";
import { db } from "@/lib/db";
import { obtenerPermisosUsuario, puedeVerExpedienteContractual, tieneSolicitudFirmaEnExpedienteContractual, verificarSesion as getSession } from "@/lib/permisos";
import { registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { formatearFechaHora, formatearFechaSolo } from "@/lib/fecha";
import { ErrorInforme, informeDelMes, type InformeDelMes } from "@/lib/gecon-informe-mes-servidor";
import { CLASE_ESTADO_INFORME, ETIQUETA_ESTADO_INFORME, ETIQUETA_ROL_INFORME, firmantesDelDocumento, siguienteEstado, type RolInforme } from "@/lib/gecon-informe-mes";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";
import { SubirDocumentoRequisitoForm } from "@/components/SubirDocumentoRequisitoForm";
import { EnviarInforme, PlanillaForm, RevisionSupervisor } from "@/components/gecon/InformeDelMesAcciones";

export const metadata = { title: "Informe del mes · GECON" };


const QUIEN_FIRMA = { CONTRATISTA: "contratista", SUPERVISOR: "supervisor", SUBDIRECTOR: "Subdirector" } as const;

const NOTA_ROL: Record<RolInforme, string> = {
  CONTRATISTA:
    "Carga su informe de cumplimiento (y lo firma) y la planilla con su verificación (por ejemplo, «Planilla válida» del operador), registra el número y la fecha de pago, y envía el informe al supervisor. Las evidencias no se cargan aquí: van con la cuenta de cobro en SECOP II.",
  SUPERVISOR: "Verifica la planilla, firma el informe de cumplimiento, carga y firma su informe de supervisión, carga el control de procesos y marca el informe revisado; o lo devuelve con el motivo.",
  UNIDAD_GESTORA:
    "Carga el documento equivalente (lo firma el contratista) y, con el informe revisado, el acta de recibo y pago parcial. GECON pide solo las firmas; el Subdirector firma el acta al final.",
};

const fechaIso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);

function Casilla({ i, c, usuarioId }: { i: InformeDelMes; c: InformeDelMes["casillas"][number]; usuarioId: string }) {
  const d = c.documento;
  const puedeCargar = i.abierto && i.roles[c.rol] && !c.bloqueado && Boolean(c.requisito);
  const miFirma = d?.solicitudesFirma.find((s) => s.usuarioAsignadoId === usuarioId && s.estado === "PENDIENTE");
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-stone-800">{c.requisito?.nombre ?? c.codigo}</p>
          <p className="text-[11px] text-stone-400">
            {c.codigo}
            {firmantesDelDocumento(c.codigo).length > 0 &&
              ` · lo firma${firmantesDelDocumento(c.codigo).length > 1 ? "n" : ""} ${firmantesDelDocumento(c.codigo)
                .map((f) => QUIEN_FIRMA[f])
                .join(", ")}`}
          </p>
          {!c.requisito && <p className="mt-1 text-xs text-amber-700">No está en el catálogo de este contrato: pida que lo agreguen en GECON → Catálogo.</p>}
          {d ? (
            <div className="mt-1 space-y-0.5 text-xs text-stone-600">
              <p className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5 flex-none text-stone-400" aria-hidden />
                <a href={`/api/contratacion-documentos/${d.id}`} target="_blank" rel="noreferrer" className="font-medium text-cdmb-700 hover:underline">
                  {d.nombre}
                </a>
              </p>
              <p className="text-stone-400">
                Cargado por {d.subidoPor.nombre} el {formatearFechaHora(d.createdAt)}
              </p>
              {d.firmas.map((f) => (
                <p key={f.usuarioId} className="flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" aria-hidden />
                  Firmó {f.usuario.nombre} ({formatearFechaHora(f.fechaHora)})
                </p>
              ))}
              {d.solicitudesFirma
                .filter((s) => s.estado === "PENDIENTE")
                .map((s) => (
                  <p key={s.id} className="flex items-center gap-1 text-amber-700">
                    <Clock className="h-3 w-3" aria-hidden />
                    Falta la firma de {s.usuarioAsignado.nombre}
                  </p>
                ))}
              {miFirma && (
                <Link href={`/contratacion/firmar/${miFirma.id}`} className="mt-1 inline-flex items-center gap-1 font-semibold text-cdmb-700 hover:underline">
                  <PenLine className="h-3.5 w-3.5" aria-hidden />
                  Firmar
                </Link>
              )}
            </div>
          ) : (
            <p className="mt-1 text-xs text-stone-400">Sin cargar</p>
          )}
        </div>
        {!d && puedeCargar && (
          <SubirDocumentoRequisitoForm expedienteId={i.expediente.id} etapa="CONTRACTUAL" requisitoId={c.requisito!.id} requisitoNombre={c.requisito!.nombre} periodoMes={i.periodo.clave} />
        )}
      </div>
      {d && puedeCargar && (
        <p className="mt-1 text-[11px] text-stone-400">
          Para cambiarlo, reemplácelo o elimínelo desde{" "}
          <Link href={`/contratacion/expedientes/${i.expediente.id}?periodo=${i.periodo.clave}#documento-${d.id}`} className="text-cdmb-700 hover:underline">
            el expediente
          </Link>
          .
        </p>
      )}
      {c.codigo === "PILA" && (
        <div className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
          {i.informe?.planillaNumero ? (
            <p>
              Planilla n.º <strong>{i.informe.planillaNumero}</strong>, pagada el {formatearFechaSolo(i.informe.planillaFechaPago)}.
              {i.informe.planillaVerificadaEn && ` Verificada por el supervisor el ${formatearFechaHora(i.informe.planillaVerificadaEn)}.`}
            </p>
          ) : (
            <p>Falta el número y la fecha de pago de la planilla.</p>
          )}
          {i.abierto && i.roles.CONTRATISTA && !c.bloqueado && (
            <PlanillaForm expedienteId={i.expediente.id} periodo={i.periodo.clave} numero={i.informe?.planillaNumero ?? null} fechaPago={fechaIso(i.informe?.planillaFechaPago)} />
          )}
        </div>
      )}
    </li>
  );
}

/** Informe del mes de un contrato de prestación de servicios (CD-CPS): una pantalla por mes, con lo de cada quien. */
export default async function InformeDelMesPage({ params }: { params: Promise<{ id: string; periodo: string }> }) {
  const { id, periodo } = await params;
  const session = await getSession();
  if (!session) redirect("/login");
  const permisos = await obtenerPermisosUsuario(session.userId);
  const exp = await db.expedienteContractual.findUnique({
    where: { id },
    select: { id: true, contratistaId: true, dependenciaSolicitanteId: true, etapaActual: true, eliminado: true },
  });
  if (!exp || exp.eliminado) notFound();
  if (!puedeVerExpedienteContractual(permisos, exp) && !(await tieneSolicitudFirmaEnExpedienteContractual(session.userId, id))) {
    await registrarAccesoDenegadoAccion("ver el informe del mes de un contrato", id, session, await headers());
    redirect("/contratacion");
  }

  let i: InformeDelMes;
  try {
    i = await informeDelMes(id, periodo, permisos, session.userId);
  } catch (e) {
    if (e instanceof ErrorInforme) notFound();
    throw e;
  }
  const e = i.expediente;
  const periodos = calcularPeriodosInforme(e.fechaInicio, e.fechaFinEstimada);
  const anterior = periodos[i.numero - 2];
  const siguiente = periodos[i.numero];
  const puedeEnviar = i.abierto && i.roles.CONTRATISTA && Boolean(siguienteEstado(i.estado, "ENVIAR"));
  const puedeRevisar = i.abierto && i.roles.SUPERVISOR && i.estado === "ENVIADO";
  const roles: RolInforme[] = ["CONTRATISTA", "SUPERVISOR", "UNIDAD_GESTORA"];

  return (
    <section className="mx-auto max-w-4xl space-y-4">
      <Link href={`/contratacion/expedientes/${id}`} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Volver al expediente {e.numero}
      </Link>
      <TituloSeccion icon={CalendarRange}>
        Informe del mes {i.numero} · {etiquetaRangoPeriodo(i.periodo)}
      </TituloSeccion>

      <Panel>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-stone-500">Contrato</dt>
            <dd className="text-stone-800">{e.codigoProceso ?? e.numero}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Contratista</dt>
            <dd className="text-stone-800">{e.contratista?.nombreORazonSocial ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Supervisor</dt>
            <dd className="text-stone-800">{e.supervisores.map((s) => s.usuario.nombre).join(", ") || "Sin asignar"}</dd>
          </div>
          <div>
            <dt className="text-xs text-stone-500">Usted en este informe</dt>
            <dd className="text-stone-800">{roles.filter((r) => i.roles[r]).map((r) => ETIQUETA_ROL_INFORME[r]).join(", ") || "Consulta"}</dd>
          </div>
        </dl>
        <p className={`mt-3 rounded-lg px-3 py-2 text-sm font-medium ${CLASE_ESTADO_INFORME[i.estado]}`}>
          {ETIQUETA_ESTADO_INFORME[i.estado]}
          {i.estado === "ENVIADO" && i.informe?.enviadoEn && ` el ${formatearFechaHora(i.informe.enviadoEn)}`}
          {i.estado === "REVISADO" && i.informe?.revisadoEn && ` el ${formatearFechaHora(i.informe.revisadoEn)}`}
        </p>
        {i.estado === "DEVUELTO" && i.informe?.motivoDevolucion && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              El supervisor lo devolvió el {formatearFechaHora(i.informe.devueltoEn)}
            </p>
            <p className="mt-1 whitespace-pre-line">{i.informe.motivoDevolucion}</p>
            <p className="mt-1 text-xs">Corrija lo indicado (puede reemplazar sus documentos) y envíelo de nuevo.</p>
          </div>
        )}
        <p className="mt-3 text-xs text-stone-500">
          En GECON se preparan y firman los documentos del mes; después el contratista radica la cuenta de cobro en SECOP II (con las evidencias) y el
          supervisor la aprueba allá.
        </p>
        {!i.abierto && <p className="mt-3 text-xs text-stone-500">El informe del mes se tramita con el expediente en la etapa Contractual y sin cerrar.</p>}
        <div className="mt-3 flex items-center justify-between text-xs">
          {anterior ? (
            <Link href={`/contratacion/expedientes/${id}/informes/${anterior.clave}`} className="inline-flex items-center gap-0.5 font-medium text-cdmb-700 hover:underline">
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
              Mes {i.numero - 1}
            </Link>
          ) : (
            <span />
          )}
          {siguiente && (
            <Link href={`/contratacion/expedientes/${id}/informes/${siguiente.clave}`} className="inline-flex items-center gap-0.5 font-medium text-cdmb-700 hover:underline">
              Mes {i.numero + 1}
              <ChevronRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          )}
        </div>
      </Panel>

      {roles.map((rol, n) => (
        <Panel key={rol}>
          <TituloSeccion variante="seccion">
            {n + 1}. {ETIQUETA_ROL_INFORME[rol]}
          </TituloSeccion>
          <p className="mt-1 text-xs text-stone-500">{NOTA_ROL[rol]}</p>
          <ul className="mt-1 divide-y divide-stone-100">
            {i.casillas
              .filter((c) => c.rol === rol)
              .map((c) => (
                <Casilla key={c.codigo} i={i} c={c} usuarioId={session.userId} />
              ))}
          </ul>
          {rol === "CONTRATISTA" && puedeEnviar && (
            <div className="mt-3 border-t border-stone-100 pt-3">
              <EnviarInforme
                expedienteId={id}
                periodo={i.periodo.clave}
                faltan={i.faltanParaEnviar}
                reenvio={i.estado !== "PENDIENTE"}
                bloqueo={
                  !i.periodoIniciado
                    ? `Este mes empieza el ${formatearFechaSolo(i.periodo.desde)}: desde ese día puede enviar el informe.`
                    : e.supervisores.length === 0
                      ? "El contrato no tiene supervisor asignado: pida a Contratación que lo asigne."
                      : null
                }
              />
            </div>
          )}
          {rol === "SUPERVISOR" && puedeRevisar && (
            <div className="mt-3 border-t border-stone-100 pt-3">
              <RevisionSupervisor
                expedienteId={id}
                periodo={i.periodo.clave}
                planilla={{ numero: i.informe?.planillaNumero ?? null, fechaPago: formatearFechaSolo(i.informe?.planillaFechaPago) }}
                faltan={i.faltanParaRevisar.filter((f) => !f.startsWith("confirmar"))}
              />
            </div>
          )}
          {rol === "SUPERVISOR" && i.roles.SUPERVISOR && i.abierto && (i.estado === "PENDIENTE" || i.estado === "DEVUELTO" || i.estado === "RECHAZADO") && (
            <p className="mt-3 text-xs text-stone-500">Cuando el contratista envíe el informe, aquí podrá marcarlo revisado o devolverlo.</p>
          )}
          {rol === "UNIDAD_GESTORA" && i.roles.UNIDAD_GESTORA && i.estado !== "REVISADO" && i.estado !== "APROBADO" && (
            <p className="mt-3 text-xs text-stone-500">El acta de recibo y pago parcial se carga cuando el supervisor marque el informe revisado.</p>
          )}
        </Panel>
      ))}

      <Panel>
        <TituloSeccion variante="seccion">
          <span className="inline-flex items-center gap-1.5">
            <History className="h-4 w-4" aria-hidden />
            Historial del mes
          </span>
        </TituloSeccion>
        {i.eventos.length === 0 ? (
          <p className="mt-2 text-sm text-stone-500">Sin movimientos todavía.</p>
        ) : (
          <ul className="mt-2 space-y-2 text-xs text-stone-600">
            {i.eventos.map((ev) => (
              <li key={ev.id}>
                <span className="text-stone-400">{formatearFechaHora(ev.createdAt)}</span>
                {ev.usuario && <span className="font-medium text-stone-700"> · {ev.usuario.nombre}</span>}
                <p className="whitespace-pre-line">{ev.detalle?.replace(/\s*\[\d{4}-\d{2}\]/, "")}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </section>
  );
}
