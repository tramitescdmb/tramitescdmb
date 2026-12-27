"use client";

import { useState } from "react";
import { Field } from "@/components/Field";
import { BuscadorDependencia } from "@/components/BuscadorDependencia";
import { BuscadorSubserieTRD, type SerieBuscable } from "@/components/BuscadorSubserieTRD";
import { SelectorUbicacion } from "@/components/sgdea/SelectorUbicacion";

const CAMPO = "w-full rounded-md border border-stone-200 px-3 py-2 text-sm focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

/** Abre un expediente que existe en papel: asunto, clasificación TRD, fechas, folios y la caja donde se guarda. */
export function NuevoExpedienteFisicoForm({ dependencias, series, lugar, soportes }: { dependencias: { id: string; nombre: string }[]; series: SerieBuscable[]; lugar: { id: string; ruta: string } | null; soportes: { valor: string; etiqueta: string }[] }) {
  const [dependenciaId, setDependenciaId] = useState(dependencias.length === 1 ? dependencias[0]!.id : "");
  const [serieId, setSerieId] = useState("");
  const [subserieId, setSubserieId] = useState("");
  return (
    <form action="/api/sgdea/archivo-fisico" method="post" className="space-y-4">
      <input type="hidden" name="accion" value="crear-expediente" />
      <input type="hidden" name="volver" value="/correspondencia/archivo-fisico/expedientes/nuevo" />
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <h2 className="mb-3 text-sm font-semibold text-stone-900">1. ¿Qué expediente es?</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Field label="Asunto o nombre del expediente" required><input name="asunto" required className={CAMPO} /></Field></div>
          <Field label="Dependencia" required>
            <BuscadorDependencia dependencias={dependencias} value={dependenciaId} onChange={setDependenciaId} />
            <input type="hidden" name="dependenciaId" value={dependenciaId} required />
          </Field>
          <Field label="Serie / subserie (TRD)" help="Define el sticker de color que lleva la caja.">
            <BuscadorSubserieTRD series={series} serieId={serieId} subserieId={subserieId} dependenciaId={dependenciaId || null} dependenciaControlada onChange={(s, ss) => { setSerieId(s); setSubserieId(ss); }} nameSerie="serieId" nameSubserie="subserieId" />
          </Field>
          <Field label="Número que ya lleva rotulado" help="Opcional. Si el expediente ya tiene un número en su carpeta, escríbalo; si lo deja vacío el sistema le asigna uno.">
            <input name="numeroPropio" className={CAMPO} />
          </Field>
          <Field label="Fecha de apertura" help="La fecha en que se abrió el expediente en papel, si es anterior a hoy."><input name="fechaApertura" type="date" className={CAMPO} /></Field>
          <div className="sm:col-span-2"><Field label="Descripción"><input name="descripcion" className={CAMPO} /></Field></div>
        </div>
      </section>
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-soft">
        <h2 className="mb-3 text-sm font-semibold text-stone-900">2. ¿Qué contiene y dónde se guarda?</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Soporte"><select name="soporte" defaultValue="PAPEL" className={CAMPO}>{soportes.map((s) => (<option key={s.valor} value={s.valor}>{s.etiqueta}</option>))}</select></Field>
          <Field label="Folios" help="Cuántos folios tiene en total. Es opcional; se puede detallar después documento por documento."><input name="folios" type="number" min={0} className={CAMPO} /></Field>
          <Field label="Detalle del lugar" help="Por ejemplo «carpeta 4» o «tomo 2»."><input name="ubicacionDetalle" className={CAMPO} /></Field>
          <div className="sm:col-span-3"><Field label="Caja o lugar del armario"><SelectorUbicacion inicial={lugar} /></Field></div>
        </div>
      </section>
      <button className="rounded-md bg-cdmb-200 px-5 py-2.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Crear expediente físico</button>
    </form>
  );
}
