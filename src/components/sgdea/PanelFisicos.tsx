import { FileCheck2, MapPin, Trash2 } from "lucide-react";
import { Field, SectionHelp } from "@/components/Field";
import { SelectorUbicacion } from "@/components/sgdea/SelectorUbicacion";
import { ETIQUETA_SOPORTE, SOPORTES, textoUbicacion } from "@/lib/documentos-fisicos";
import { formatearFecha } from "@/lib/fecha";
import type { SoporteFisico } from "@/generated/prisma/client";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export type FisicoVista = {
  id: string;
  orden: number;
  titulo: string;
  descripcion: string | null;
  soporte: SoporteFisico;
  numeroFolios: number;
  fechaDocumento: Date | null;
  ubicacion: { id: string; ruta: string } | null;
  ubicacionDetalle: string | null;
  digitalizado: { nombre: string; ordenIndice: number } | null;
  retiradoEn: Date | null;
  motivoRetiro: string | null;
};

/** Parte física de un expediente híbrido: dónde está el expediente y qué documentos físicos referencia su índice. */
export function PanelFisicos({
  expedienteId,
  puedeEditar,
  ubicacion,
  ubicacionDetalle,
  fisicos,
  electronicos,
  baja = null,
  puedeDarDeBaja = false,
  tieneParteFisica = false,
}: {
  expedienteId: string;
  puedeEditar: boolean;
  ubicacion: { id: string; ruta: string } | null;
  ubicacionDetalle: string | null;
  fisicos: FisicoVista[];
  electronicos: { id: string; nombre: string; ordenIndice: number }[];
  /** Si la parte física ya se digitalizó y se dio de baja: cuándo y desde dónde. */
  baja?: { en: Date; detalle: string | null } | null;
  puedeDarDeBaja?: boolean;
  tieneParteFisica?: boolean;
}) {
  const activos = fisicos.filter((f) => !f.retiradoEn);
  const retirados = fisicos.filter((f) => f.retiradoEn);
  const accion = `/api/correspondencia/expedientes/${expedienteId}/fisicos`;
  return (
    <div className="space-y-4" id="fisicos">
      {baja && (
        <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 shadow-soft">
          <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800"><FileCheck2 className="h-3.5 w-3.5" aria-hidden /> Digitalizado: parte física dada de baja</h3>
          <p className="text-sm text-stone-800">Se dio de baja el {formatearFecha(baja.en)}{baja.detalle ? `; estaba en: ${baja.detalle}` : ""}. El expediente se consulta y se gestiona en digital; el índice conserva la referencia de los documentos que fueron físicos.</p>
        </section>
      )}
      {tieneParteFisica && puedeDarDeBaja && !baja && (
        <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-soft">
          <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500"><FileCheck2 className="h-3.5 w-3.5" aria-hidden /> Pasar a digital y dar de baja el físico</h3>
          <SectionHelp>Cuando las copias digitales de los documentos ya están en este expediente, dé de baja su parte física: deja de ocupar lugar en el armario, queda registrado quién lo hizo, cuándo y de dónde salió, y el índice se conserva.</SectionHelp>
          <form action="/api/sgdea/archivo-fisico" method="post" className="mt-2 flex flex-wrap items-center gap-3">
            <input type="hidden" name="accion" value="baja-fisico" />
            <input type="hidden" name="expedienteId" value={expedienteId} />
            <input type="hidden" name="volver" value={`/correspondencia/expedientes/${expedienteId}?pestana=fisicos`} />
            <label className="flex items-center gap-2 text-sm text-stone-700"><input type="checkbox" name="confirmo" value="1" required /> Confirmo que todo el contenido físico quedó digitalizado.</label>
            <button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Dar de baja el físico</button>
          </form>
        </section>
      )}
      {!baja && (
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <h3 className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
          <MapPin className="h-3.5 w-3.5" aria-hidden /> Dónde está el expediente físico
        </h3>
        <SectionHelp>
          Un expediente es híbrido cuando una parte está en papel u otro soporte físico. Indique el lugar del armario de archivo
          donde se guarda; los documentos físicos de abajo se referencian en el índice con su propia ubicación o, si no la tienen, con esta.
        </SectionHelp>
        <p className="text-sm text-stone-800">{textoUbicacion(ubicacion?.ruta, ubicacionDetalle) || <span className="text-stone-500">Sin ubicación física registrada.</span>}</p>
        {puedeEditar && (
          <form action={accion} method="post" className="mt-3 grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="accion" value="ubicacion" />
            <div className="sm:col-span-2">
              <Field label="Lugar del armario"><SelectorUbicacion inicial={ubicacion} /></Field>
            </div>
            <Field label="Detalle" help="Por ejemplo «carpeta 4» o «tomo 2».">
              <input name="ubicacionDetalle" defaultValue={ubicacionDetalle ?? ""} className={CAMPO} />
            </Field>
            <div className="sm:col-span-3"><button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Guardar ubicación</button></div>
          </form>
        )}
      </section>
      )}

      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Documentos físicos referenciados en el índice ({activos.length})</h3>
        {activos.length === 0 ? (
          <p className="text-sm text-stone-500">Este expediente no tiene documentos físicos referenciados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase tracking-wide text-stone-500">
                <tr><th className="py-2 pr-3">N.º</th><th className="pr-3">Documento</th><th className="pr-3">Soporte</th><th className="pr-3">Folios</th><th className="pr-3">Ubicación</th><th className="pr-3">Copia digital</th><th /></tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top">
                {activos.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2 pr-3 tabular-nums text-stone-500">F{f.orden}</td>
                    <td className="pr-3">
                      <p className="font-medium text-stone-900">{f.titulo}</p>
                      {f.descripcion && <p className="text-xs text-stone-500">{f.descripcion}</p>}
                      {f.fechaDocumento && <p className="text-xs text-stone-400">{formatearFecha(f.fechaDocumento)}</p>}
                    </td>
                    <td className="pr-3 text-stone-700">{ETIQUETA_SOPORTE[f.soporte]}</td>
                    <td className="pr-3 tabular-nums text-stone-700">{f.numeroFolios}</td>
                    <td className="pr-3 text-stone-700">{textoUbicacion(f.ubicacion?.ruta, f.ubicacionDetalle) || (ubicacion ? <span className="text-stone-400">La del expediente</span> : "—")}</td>
                    <td className="pr-3 text-stone-700">{f.digitalizado ? `Doc. ${f.digitalizado.ordenIndice} · ${f.digitalizado.nombre}` : "—"}</td>
                    <td>
                      {puedeEditar && (
                        <form action={accion} method="post" className="flex items-center gap-1">
                          <input type="hidden" name="accion" value="retirar" />
                          <input type="hidden" name="documentoId" value={f.id} />
                          <input name="motivo" required placeholder="Motivo del retiro" aria-label="Motivo del retiro" className="w-36 rounded-md border border-stone-200 px-2 py-1 text-xs" />
                          <button aria-label="Retirar del índice" className="rounded-md border border-stone-200 p-1.5 text-red-700 hover:bg-stone-50"><Trash2 className="h-3.5 w-3.5" aria-hidden /></button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {retirados.length > 0 && (
          <details className="mt-3 text-xs text-stone-500">
            <summary className="cursor-pointer">{retirados.length} retirado(s) del índice</summary>
            <ul className="mt-1 space-y-0.5">{retirados.map((f) => (<li key={f.id}>F{f.orden} · {f.titulo} — {f.motivoRetiro}</li>))}</ul>
          </details>
        )}
        {puedeEditar && (
          <form action={accion} method="post" className="mt-4 grid gap-3 rounded-lg border border-cdmb-100 bg-cdmb-50/40 p-3 sm:grid-cols-4">
            <input type="hidden" name="accion" value="agregar" />
            <p className="text-sm font-semibold text-cdmb-800 sm:col-span-4">Referenciar un documento físico</p>
            <div className="sm:col-span-2"><Field label="Título" required><input name="titulo" required className={CAMPO} /></Field></div>
            <Field label="Soporte">
              <select name="soporte" className={CAMPO} defaultValue="PAPEL">{SOPORTES.map((s) => (<option key={s} value={s}>{ETIQUETA_SOPORTE[s]}</option>))}</select>
            </Field>
            <Field label="Folios"><input name="numeroFolios" type="number" min={1} defaultValue={1} className={CAMPO} /></Field>
            <div className="sm:col-span-2"><Field label="Descripción"><input name="descripcion" className={CAMPO} /></Field></div>
            <Field label="Fecha del documento"><input name="fechaDocumento" type="date" className={CAMPO} /></Field>
            <Field label="Copia digitalizada" help="Si ya está escaneado en este expediente, enlácelo.">
              <select name="digitalizadoId" className={CAMPO} defaultValue="">
                <option value="">— Sin copia digital —</option>
                {electronicos.map((d) => (<option key={d.id} value={d.id}>{d.ordenIndice}. {d.nombre}</option>))}
              </select>
            </Field>
            <div className="sm:col-span-3"><Field label="Lugar propio (opcional)" help="Si está en un lugar distinto al del expediente."><SelectorUbicacion name="ubicacionId" /></Field></div>
            <Field label="Detalle del lugar"><input name="ubicacionDetalle" className={CAMPO} /></Field>
            <div className="sm:col-span-4"><button className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Agregar al índice</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
