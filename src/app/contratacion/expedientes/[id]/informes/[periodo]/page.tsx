import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { AlertTriangle, ArrowLeft, BadgeCheck, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, Clock, Download, FileText, History, PenLine } from "lucide-react";
import { db } from "@/lib/db";
import { obtenerPermisosUsuario, puedeVerExpedienteContractual, tieneSolicitudFirmaEnExpedienteContractual, verificarSesion as getSession } from "@/lib/permisos";
import { registrarAccesoDenegadoAccion } from "@/lib/auditoria-doc";
import { Panel, TituloSeccion } from "@/components/sgdea/ui";
import { formatearFechaHora, formatearFechaSolo } from "@/lib/fecha";
import { ErrorInforme, informeDelMes, PREFIJO_PAGO_TESORERIA, subdirectorDelContrato, type InformeDelMes } from "@/lib/gecon-informe-mes-servidor";
import {
  CLASE_ESTADO_INFORME,
  contratistaPuedeEditar,
  ETIQUETA_ESTADO_INFORME,
  ETIQUETA_ROL_INFORME,
  PAQUETES_SECOP,
  firmantesDelDocumento,
  siguienteEstado,
  type PaqueteSecop,
  type RolInforme,
} from "@/lib/gecon-informe-mes";
import { calcularPeriodosInforme, etiquetaRangoPeriodo } from "@/lib/periodos-informe";
import { SubirDocumentoRequisitoForm } from "@/components/SubirDocumentoRequisitoForm";
import { AprobacionSubdirector, ConsultarSecop, EnviarInforme, PlanillaForm, RevisionSupervisor } from "@/components/gecon/InformeDelMesAcciones";
import { EditarEliminarDocumentoContrato } from "@/components/AccionesDocumentoContrato";
import { EvidenciasDelMes } from "@/components/gecon/EvidenciasDelMes";

export const metadata = { title: "Informe del mes · GECON" };


const QUIEN_FIRMA = { CONTRATISTA: "contratista", SUPERVISOR: "supervisor", SUBDIRECTOR: "Subdirector" } as const;

/** Qué hace cada uno en el informe. `acta`: el acta del mes (la de recibo y pago parcial, o la del último pago). */
const notaRol = (acta: string): Record<RolInforme, string> => ({
  CONTRATISTA:
    "Carga su informe de cumplimiento (y lo firma) y la planilla con su verificación (por ejemplo, «Planilla válida» del operador), registra el número y la fecha de pago, carga las evidencias de cada obligación (o la marca «sin actividad») y envía el informe al supervisor. GECON le arma el ZIP de evidencias para SECOP II.",
  SUPERVISOR: "Verifica la planilla, firma el informe de cumplimiento, carga y firma su informe de supervisión, carga el control de procesos y marca el informe revisado; o lo devuelve con el motivo.",
  UNIDAD_GESTORA:
    `Carga el documento equivalente (lo firma el contratista) y, con el informe revisado, ${acta}. GECON pide solo las firmas; el Subdirector firma el acta al final.`,
  SUBDIRECTOR: `Firma al final ${acta}: con su firma queda aprobado el pago. Si encuentra un problema, rechaza el pago con el motivo y el informe vuelve al contratista.`,
});

/** Las secciones con documentos, en el orden del trámite. */
const ROLES_CON_DOCUMENTOS: RolInforme[] = ["CONTRATISTA", "SUPERVISOR", "UNIDAD_GESTORA"];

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
                {/* Un PDF firmado se abre con su diligencia de firma (rótulo), como en la ficha del expediente. */}
                <a
                  href={`/api/contratacion-documentos/${d.id}${d.mimeType === "application/pdf" && d.firmas.length > 0 ? "/rotulado" : ""}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-cdmb-700 hover:underline"
                >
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
          <SubirDocumentoRequisitoForm
            expedienteId={i.expediente.id}
            etapa={c.requisito!.etapa}
            requisitoId={c.requisito!.id}
            requisitoNombre={c.requisito!.nombre}
            periodoMes={i.periodo.clave}
          />
        )}
      </div>
      {d && puedeCargar && (
        <div className="mt-1 text-xs">
          <EditarEliminarDocumentoContrato documentoId={d.id} expedienteId={i.expediente.id} nombreActual={d.nombre} requiereFirmaActual={d.requiereFirma} sinTraza={false} />
        </div>
      )}
      {c.codigo === "PILA" && (
        <div className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
          {i.informe?.planillaNumero ? (
            <p>
              Planilla n.º <strong>{i.informe.planillaNumero}</strong>, pagada el {formatearFechaSolo(i.informe.planillaFechaPago)}.
              {i.informe.planillaVerificadaEn && ` Verificada por el supervisor el ${formatearFechaHora(i.informe.planillaVerificadaEn)}`}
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
  if (
    !puedeVerExpedienteContractual(permisos, exp) &&
    !(await tieneSolicitudFirmaEnExpedienteContractual(session.userId, id)) &&
    (await subdirectorDelContrato(exp)) !== session.userId
  ) {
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
  const roles: RolInforme[] = [...ROLES_CON_DOCUMENTOS, "SUBDIRECTOR"];
  const acta = i.casillas.find((c) => c.codigo === i.codigoActa)?.documento;
  // El último mes se paga con el acta de recibo definitivo y pago final (A-BS-FO126), decisión del 9-dic-2026.
  const notas = notaRol(i.ultimoMes ? "el acta de recibo definitivo y pago final" : "el acta de recibo y pago parcial");
  const nombreActa = i.ultimoMes ? "El acta de recibo definitivo y pago final" : "El acta de recibo y pago parcial";
  const miFirmaActa = acta?.solicitudesFirma.find((s) => s.usuarioAsignadoId === session.userId && s.estado === "PENDIENTE");
  const paquetes = Object.keys(PAQUETES_SECOP) as PaqueteSecop[];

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
        {i.ultimoMes && (
          <p className="mt-3 rounded-md bg-cdmb-50 px-3 py-2 text-xs text-cdmb-900">
            Último mes del contrato: el pago se hace con el acta de recibo definitivo y pago final (A-BS-FO126), en lugar del acta de pago parcial. Esa acta
            también es la de la etapa Postcontractual: no se carga dos veces.
          </p>
        )}
        <p className={`mt-3 rounded-lg px-3 py-2 text-sm font-medium ${CLASE_ESTADO_INFORME[i.estado]}`}>
          {ETIQUETA_ESTADO_INFORME[i.estado]}
          {i.estado === "ENVIADO" && i.informe?.enviadoEn && ` el ${formatearFechaHora(i.informe.enviadoEn)}`}
          {i.estado === "REVISADO" && i.informe?.revisadoEn && ` el ${formatearFechaHora(i.informe.revisadoEn)}`}
          {i.estado === "APROBADO" && i.informe?.aprobadoEn && ` el ${formatearFechaHora(i.informe.aprobadoEn)}`}
        </p>
        {(i.estado === "DEVUELTO" || i.estado === "RECHAZADO") && i.informe?.motivoDevolucion && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              {i.estado === "RECHAZADO" ? "El Subdirector rechazó el pago" : "El supervisor lo devolvió"} el {formatearFechaHora(i.informe.devueltoEn)}
            </p>
            <p className="mt-1 whitespace-pre-line">{i.informe.motivoDevolucion}</p>
            <p className="mt-1 text-xs">Corrija lo indicado (puede reemplazar sus documentos) y envíelo de nuevo.</p>
          </div>
        )}
        <p className="mt-3 text-xs text-stone-500">
          En GECON se preparan y firman los documentos del mes; después el contratista radica la cuenta de cobro en SECOP II (con el ZIP de evidencias que arma GECON) y el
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

      {ROLES_CON_DOCUMENTOS.map((rol, n) => (
        <Panel key={rol}>
          <TituloSeccion variante="seccion">
            {n + 1}. {ETIQUETA_ROL_INFORME[rol]}
          </TituloSeccion>
          <p className="mt-1 text-xs text-stone-500">{notas[rol]}</p>
          <ul className="mt-1 divide-y divide-stone-100">
            {i.casillas
              .filter((c) => c.rol === rol)
              .map((c) => (
                <Casilla key={c.codigo} i={i} c={c} usuarioId={session.userId} />
              ))}
          </ul>
          {rol === "CONTRATISTA" && (
            <EvidenciasDelMes
              expedienteId={id}
              periodo={i.periodo.clave}
              obligaciones={i.obligaciones}
              evidencias={i.evidencias}
              editable={i.abierto && i.roles.CONTRATISTA && contratistaPuedeEditar(i.estado)}
            />
          )}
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
            <p className="mt-3 text-xs text-stone-500">{nombreActa} se carga cuando el supervisor marque el informe revisado.</p>
          )}
        </Panel>
      ))}

      <Panel>
        <TituloSeccion variante="seccion">4. {ETIQUETA_ROL_INFORME.SUBDIRECTOR}</TituloSeccion>
        <p className="mt-1 text-xs text-stone-500">{notas.SUBDIRECTOR}</p>
        <p className="mt-2 text-sm text-stone-700">
          Subdirector del contrato:{" "}
          {i.subdirector ? (
            <strong>{i.subdirector.nombre}</strong>
          ) : (
            <span className="text-amber-700">sin definir (revise en GECON las dependencias que aprueban los contratos de esta dependencia)</span>
          )}
        </p>
        {i.estado === "APROBADO" && (
          <p className="mt-3 flex items-center gap-1.5 text-sm font-medium text-emerald-700">
            <BadgeCheck className="h-4 w-4" aria-hidden />
            {/* La hora termina en «a. m.» / «p. m.»: sin punto después, para no dejar «..». */}
            Pago aprobado{i.informe?.aprobadoEn ? ` el ${formatearFechaHora(i.informe.aprobadoEn)}` : ""}: sigue SECOP II con los PDF de abajo.
          </p>
        )}
        {i.estado === "REVISADO" && i.abierto && i.roles.SUBDIRECTOR && (
          <div className="mt-3 border-t border-stone-100 pt-3">
            <AprobacionSubdirector
              expedienteId={id}
              periodo={i.periodo.clave}
              firmarHref={miFirmaActa ? `/contratacion/firmar/${miFirmaActa.id}` : null}
              faltan={i.faltanParaAprobar}
            />
          </div>
        )}
        {i.estado === "REVISADO" && !i.roles.SUBDIRECTOR && i.faltanParaAprobar.length > 0 && (
          <div className="mt-3 text-xs text-stone-600">
            <p className="font-medium text-stone-700">Para que el pago quede aprobado falta:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {i.faltanParaAprobar.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          </div>
        )}
        {i.estado !== "REVISADO" && i.estado !== "APROBADO" && (
          <p className="mt-3 text-xs text-stone-500">
            El Subdirector actúa cuando el supervisor revise el informe y la Unidad Gestora cargue {nombreActa.charAt(0).toLowerCase() + nombreActa.slice(1)}.
          </p>
        )}
      </Panel>

      <Panel>
        <TituloSeccion variante="seccion">5. Para SECOP II</TituloSeccion>
        <p className="mt-1 text-xs text-stone-500">
          GECON arma con los documentos firmados los dos PDF que se cargan en SECOP II, cada uno con el rótulo de sus firmas. Las evidencias van en el ZIP que GECON
          arma con las de cada obligación (botón «ZIP para SECOP II», en la parte del contratista).
        </p>
        <ul className="mt-2 divide-y divide-stone-100">
          {paquetes.map((p) => {
            const def = PAQUETES_SECOP[p];
            const faltan = i.paquetes[p];
            const titulo = p === "CUENTA" ? `${def.nombre} n.º ${i.numeroCuenta}` : def.nombre;
            return (
              <li key={p} className="py-3">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-stone-800">{titulo}</p>
                    <p className="text-xs text-stone-500">{def.para}</p>
                    <p className="mt-0.5 text-[11px] text-stone-400">
                      Lleva: {i.codigosPaquete[p].map((c) => i.casillas.find((x) => x.codigo === c)?.requisito?.nombre ?? c).join(" · ")}
                    </p>
                    {p === "CUENTA" && (
                      <p className="mt-1 text-xs text-stone-600">
                        En SECOP II: n.º de la factura <strong>{i.numeroCuenta}</strong> (el consecutivo de la cuenta)
                        {i.informe?.planillaNumero && (
                          <>
                            ; planilla n.º <strong>{i.informe.planillaNumero}</strong>, pagada el {formatearFechaSolo(i.informe.planillaFechaPago)}
                          </>
                        )}
                        .
                      </p>
                    )}
                    {faltan.length > 0 && <p className="mt-1 text-xs text-amber-700">Falta: {faltan.join("; ")}.</p>}
                  </div>
                  {faltan.length === 0 && (
                    <a
                      href={`/api/contratacion/expedientes/${id}/informes/${i.periodo.clave}/secop?paquete=${p}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-cdmb-200 bg-cdmb-50 px-3 py-1.5 text-xs font-semibold text-cdmb-700 hover:bg-cdmb-100"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden />
                      Descargar PDF
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-1 rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
          <p className="font-medium text-stone-700">La cuenta en SECOP II</p>
          {i.informe?.pagoConfirmadoEn && i.informe.pagoReferencia?.startsWith(PREFIJO_PAGO_TESORERIA) ? (
            <p className="mt-0.5">
              <span className="font-semibold text-emerald-700">Pagada (Tesorería la marcó el {formatearFechaHora(i.informe.pagoConfirmadoEn)}, contrato sin enlace con SECOP II). </span>
              {i.informe.pagoReferencia}.
            </p>
          ) : i.informe?.pagoReferencia ? (
            <p className="mt-0.5">
              {i.informe.pagoConfirmadoEn ? (
                <span className="font-semibold text-emerald-700">Pagada (GECON lo vio el {formatearFechaHora(i.informe.pagoConfirmadoEn)}). </span>
              ) : (
                <span className="font-semibold text-sky-800">Radicada, aún sin pagar. </span>
              )}
              {i.informe.pagoReferencia}.
            </p>
          ) : i.secop.enlazado ? (
            <p className="mt-0.5">SECOP II todavía no muestra la cuenta de cobro n.º {i.numeroCuenta} de este mes.</p>
          ) : (
            <p className="mt-0.5">El contrato aún no está enlazado con SECOP II: lo enlaza Contratación en la ficha del expediente.</p>
          )}
          {i.secop.enlazado && (
            <p className="mt-0.5 text-stone-400">
              GECON consulta SECOP II cada noche y anota aquí la cuenta y su pago, sin que nadie lo marque
              {i.secop.consultadoEn ? ` (última consulta: ${formatearFechaHora(i.secop.consultadoEn)})` : ""}.
            </p>
          )}
          {i.secop.enlazado && Object.values(i.roles).some(Boolean) && <ConsultarSecop expedienteId={id} periodo={i.periodo.clave} />}
        </div>
      </Panel>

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
