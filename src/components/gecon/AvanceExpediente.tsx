import { CheckCircle2, ChevronDown, CircleDot, Circle, Clock, AlertTriangle, PenLine, Search, User } from "lucide-react";
import { getCalendarioLaboral } from "@/lib/calendario-laboral";
import { formatearFechaHora, formatearFechaLarga } from "@/lib/fecha";
import { describirResponsablePaso, estadoTerminoPaso, obtenerInstanciasDeObjeto } from "@/lib/flujos";
import { anclaDelPaso, pasosDelFlujo, turnosDeFirma, type AnclasDelChecklist, type DocumentoParaTurno } from "@/lib/gecon-avance-expediente";
import { EnlaceAncla } from "@/components/EnlaceAncla";

/**
 * «Paso actual» (antes «En qué va»): arriba de la etapa en curso, el paso del flujo en el que va el expediente y de quién es el turno, las
 * firmas que esperan a alguien y lo que falta revisar (22-dic-2026).
 */
export async function AvanceExpediente({
  expedienteId,
  documentos,
  porRevisar,
  revisores,
  anclas,
}: {
  expedienteId: string;
  /** Documentos de la etapa con sus solicitudes de firma. */
  documentos: DocumentoParaTurno[];
  /** Documentos de la etapa pendientes de revisión. */
  porRevisar: number;
  /** Quién los revisa (el Profesional líder asignado). */
  revisores: string[];
  /** Dónde está en el checklist cada documento del A-BS-FO80 y cada grupo, para que los pasos lleven allí. */
  anclas: AnclasDelChecklist;
}) {
  const [{ comunicacion, instancias }, calendario] = await Promise.all([obtenerInstanciasDeObjeto("CONTRATO", expedienteId), getCalendarioLaboral()]);
  const enCurso = instancias.find((i) => i.estado === "EN_CURSO");
  const pasos = enCurso ? pasosDelFlujo(enCurso.flujo.pasos, enCurso.pasoActualId, enCurso.ejecuciones.map((e) => e.paso.id)) : [];
  const indiceActual = pasos.findIndex((p) => p.estado === "ACTUAL");
  const responsable =
    enCurso?.pasoActual && comunicacion ? describirResponsablePaso(enCurso.pasoActual, { ...comunicacion, asignadoA: enCurso.asignadoA }, "GECON") : null;
  const termino = enCurso?.pasoActual ? estadoTerminoPaso(enCurso.pasoActualDesde, enCurso.pasoActual.slaDiasHabiles, calendario) : null;
  const turnos = turnosDeFirma(documentos);
  if (!enCurso && turnos.length === 0 && porRevisar === 0) return null;

  return (
    <section className="mb-4 space-y-3 rounded-xl border border-cdmb-100 bg-cdmb-50/40 p-3" aria-label="Paso actual del expediente">
      {enCurso && (
        <div className="space-y-2">
          <p className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-stone-600">
            <span className="font-semibold uppercase tracking-wide text-stone-700">Paso actual</span>
            <span>
              {enCurso.flujo.nombre}
              {indiceActual >= 0 && ` · paso ${indiceActual + 1} de ${pasos.length}`}
            </span>
          </p>
          {/* Avance: cuántos pasos van hechos. */}
          <div className="h-1.5 overflow-hidden rounded-full bg-white ring-1 ring-inset ring-cdmb-100" aria-hidden>
            <div className="h-full rounded-full bg-cdmb-300" style={{ width: `${pasos.length ? Math.round((pasos.filter((p) => p.estado === "HECHO").length / pasos.length) * 100) : 0}%` }} />
          </div>
          {enCurso.pasoActual && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-inset ring-cdmb-100">
              <span className="flex items-center gap-1.5 text-stone-800">
                <User className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden />
                Turno de <strong>{responsable ?? "—"}</strong>: {enCurso.pasoActual.nombre}
              </span>
              {enCurso.pasoActual && anclaDelPaso(enCurso.pasoActual.nombre, anclas) && (
                <EnlaceAncla ancla={anclaDelPaso(enCurso.pasoActual.nombre, anclas)!} className="font-medium text-cdmb-700 hover:underline">
                  Ir al documento →
                </EnlaceAncla>
              )}
              <EnlaceAncla ancla="flujo-trabajo-paso-actual" className="font-medium text-cdmb-700 hover:underline">
                Completar el paso en Flujo de trabajo →
              </EnlaceAncla>
              {enCurso.pasoActualDesde && <span className="text-stone-500">desde el {formatearFechaHora(enCurso.pasoActualDesde)}</span>}
              {termino && (
                <span className={`flex items-center gap-1 font-medium ${termino.vencido ? "text-red-600" : termino.diasHabiles <= 1 ? "text-amber-700" : "text-stone-500"}`}>
                  {termino.vencido ? <AlertTriangle className="h-3 w-3 flex-none" aria-hidden /> : <Clock className="h-3 w-3 flex-none" aria-hidden />}
                  {termino.diasHabiles === 0 ? "Vence hoy" : termino.vencido ? `Vencido desde el ${formatearFechaLarga(termino.limite)}` : `Vence el ${formatearFechaLarga(termino.limite)}`}
                </span>
              )}
            </div>
          )}
          {/* El proceso completo en acordeón: un paso abierto a la vez (el actual, al entrar) (23-dic-2026). */}
          <details className="group/proceso rounded-lg bg-white ring-1 ring-inset ring-cdmb-100">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-medium text-cdmb-700 [&::-webkit-details-marker]:hidden">
              <span>
                Ver el proceso completo · {pasos.filter((p) => p.estado === "HECHO").length} de {pasos.length} pasos hechos
              </span>
              <ChevronDown className="h-3.5 w-3.5 flex-none transition-transform group-open/proceso:rotate-180" aria-hidden />
            </summary>
            <ol className="divide-y divide-stone-100 border-t border-stone-100">
              {pasos.map((p, i) => {
                const hechas = enCurso.ejecuciones.filter((e) => e.paso.id === p.id);
                const ultima = hechas[hechas.length - 1];
                const ancla = anclaDelPaso(p.nombre, anclas);
                return (
                  <li key={p.id}>
                    <details name={`proceso-${expedienteId}`} open={p.estado === "ACTUAL"} className="group/paso">
                      <summary
                        className={`flex cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-xs [&::-webkit-details-marker]:hidden ${
                          p.estado === "ACTUAL" ? "bg-cdmb-50 font-semibold text-cdmb-800" : p.estado === "HECHO" ? "text-stone-700" : "text-stone-400"
                        }`}
                      >
                        {p.estado === "HECHO" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 flex-none text-emerald-600" aria-hidden />
                        ) : p.estado === "ACTUAL" ? (
                          <CircleDot className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden />
                        ) : (
                          <Circle className="h-3.5 w-3.5 flex-none" aria-hidden />
                        )}
                        <span className="min-w-0 flex-1 truncate">
                          {i + 1}. {p.nombre}
                        </span>
                        <span
                          className={`flex-none rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                            p.estado === "ACTUAL" ? "bg-cdmb-200 text-cdmb-950" : p.estado === "HECHO" ? "bg-emerald-50 text-emerald-700" : "bg-stone-50 text-stone-400"
                          }`}
                        >
                          {p.estado === "ACTUAL" ? "En curso" : p.estado === "HECHO" ? "Hecho" : "Pendiente"}
                        </span>
                        <ChevronDown className="h-3 w-3 flex-none text-stone-400 transition-transform group-open/paso:rotate-180" aria-hidden />
                      </summary>
                      <div className="space-y-1 px-3 pb-2 pl-8 text-[11px] text-stone-600">
                        {p.estado === "HECHO" && ultima && (
                          <p>
                            Hecho por <strong>{ultima.responsable?.nombre ?? "—"}</strong> el {formatearFechaHora(ultima.completadoEn)}
                            {ultima.resultado ? <> · {ultima.resultado}</> : null}
                            {hechas.length > 1 ? ` (${hechas.length} veces)` : ""}
                          </p>
                        )}
                        {p.estado === "ACTUAL" && (
                          <p>
                            Turno de <strong>{responsable ?? "—"}</strong>
                            {enCurso.pasoActualDesde ? ` desde el ${formatearFechaHora(enCurso.pasoActualDesde)}` : ""}
                            {termino ? ` · ${termino.vencido ? "vencido desde" : "vence"} el ${formatearFechaLarga(termino.limite)}` : ""}
                          </p>
                        )}
                        {p.estado === "PENDIENTE" && <p>El expediente todavía no llega a este paso.</p>}
                        <p className="flex flex-wrap gap-x-3">
                          {ancla && (
                            <EnlaceAncla ancla={ancla} className="font-medium text-cdmb-700 hover:underline">
                              Ir al documento de este paso
                            </EnlaceAncla>
                          )}
                          <EnlaceAncla
                            ancla={p.estado === "ACTUAL" ? "flujo-trabajo-paso-actual" : p.estado === "HECHO" ? `flujo-trabajo-paso-${p.id}` : "flujo-trabajo"}
                            className="text-cdmb-700 hover:underline"
                          >
                            {p.estado === "ACTUAL" ? "Completar en Flujo de trabajo" : "Ver en Flujo de trabajo"}
                          </EnlaceAncla>
                        </p>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ol>
          </details>
        </div>
      )}

      {turnos.length > 0 && (
        <div className="space-y-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
            <PenLine className="h-3.5 w-3.5 text-cdmb-600" aria-hidden />
            Firmas pendientes ({turnos.length})
          </p>
          <ul className="space-y-0.5 text-xs text-stone-600">
            {turnos.slice(0, 8).map((t) => (
              <li key={t.documentoId}>
                <EnlaceAncla ancla={`documento-${t.documentoId}`} className="font-medium text-stone-800 hover:underline">
                  {t.documento}
                </EnlaceAncla>
                {" — turno de "}
                <strong>{t.turno.map((x) => `${x.nombre}${x.rol === "VISTO_BUENO" ? " (visto bueno)" : ""}`).join(", ")}</strong>
                {t.despues.length > 0 && <span className="text-stone-400"> · luego {t.despues.join(", ")}</span>}
              </li>
            ))}
            {turnos.length > 8 && <li className="text-stone-400">y {turnos.length - 8} más</li>}
          </ul>
        </div>
      )}

      {porRevisar > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-stone-600">
          <Search className="h-3.5 w-3.5 text-amber-600" aria-hidden />
          <strong className="text-stone-800">{porRevisar}</strong> documento{porRevisar === 1 ? "" : "s"} por revisar
          {revisores.length > 0 && <> · los revisa {revisores.join(", ")}</>}
        </p>
      )}
    </section>
  );
}
