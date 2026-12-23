import { CheckCircle2, CircleDot, Circle, Clock, AlertTriangle, PenLine, Search, User } from "lucide-react";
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
          <ol className="flex flex-wrap gap-1">
            {pasos.map((p, i) => (
              <li key={p.id}>
                <EnlaceAncla
                  // Primero el documento o grupo que se trabaja en el paso; si no tiene, el flujo de trabajo.
                  ancla={
                    anclaDelPaso(p.nombre, anclas) ??
                    (p.estado === "ACTUAL" ? "flujo-trabajo-paso-actual" : p.estado === "HECHO" ? `flujo-trabajo-paso-${p.id}` : "flujo-trabajo")
                  }
                  title={`${p.nombre}: ${anclaDelPaso(p.nombre, anclas) ? "ir al documento de este paso" : p.estado === "ACTUAL" ? "ir al paso en curso" : p.estado === "HECHO" ? "ver cuándo se hizo" : "ver el flujo de trabajo"}`}
                  className={`inline-flex max-w-[15rem] items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ring-1 ring-inset hover:underline ${
                    p.estado === "ACTUAL"
                      ? "bg-cdmb-600 font-semibold text-white ring-cdmb-600"
                      : p.estado === "HECHO"
                        ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                        : "bg-white text-stone-400 ring-stone-200"
                  }`}
                >
                  {p.estado === "HECHO" ? (
                    <CheckCircle2 className="h-3 w-3 flex-none" aria-hidden />
                  ) : p.estado === "ACTUAL" ? (
                    <CircleDot className="h-3 w-3 flex-none" aria-hidden />
                  ) : (
                    <Circle className="h-3 w-3 flex-none" aria-hidden />
                  )}
                  <span className="truncate">
                    {i + 1}. {p.nombre}
                  </span>
                </EnlaceAncla>
              </li>
            ))}
          </ol>
          {enCurso.pasoActual && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-inset ring-cdmb-100">
              <span className="flex items-center gap-1.5 text-stone-800">
                <User className="h-3.5 w-3.5 flex-none text-cdmb-600" aria-hidden />
                Turno de <strong>{responsable ?? "—"}</strong>: {enCurso.pasoActual.nombre}
              </span>
              <EnlaceAncla ancla="flujo-trabajo-paso-actual" className="font-medium text-cdmb-700 hover:underline">
                Completar el paso en Flujo de trabajo →
              </EnlaceAncla>
              {enCurso.pasoActualDesde && <span className="text-stone-500">desde el {formatearFechaHora(enCurso.pasoActualDesde)}</span>}
              {termino && (
                <span className={`flex items-center gap-1 font-medium ${termino.vencido ? "text-red-600" : termino.diasHabiles <= 1 ? "text-amber-700" : "text-stone-500"}`}>
                  {termino.vencido ? <AlertTriangle className="h-3 w-3 flex-none" aria-hidden /> : <Clock className="h-3 w-3 flex-none" aria-hidden />}
                  {termino.vencido ? `Vencido desde el ${formatearFechaLarga(termino.limite)}` : `Vence el ${formatearFechaLarga(termino.limite)}`}
                </span>
              )}
            </div>
          )}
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
