"use client";

import { FolderTree, Loader2 } from "lucide-react";
import { BuscadorSubserieTRD } from "@/components/BuscadorSubserieTRD";
import { Field } from "@/components/Field";
import { useCatalogoTrd } from "@/components/trd/CatalogoTrd";

export function ReclasificarTrdForm({ action, ayudaMotivo, textoBoton = "Reclasificar", campoExtra }: { action: string; ayudaMotivo?: string; textoBoton?: string; campoExtra?: { name: string; value: string } }) {
  const { series, cargando, error } = useCatalogoTrd();
  if (cargando) {
    return (
      <p className="flex items-center gap-1.5 text-xs text-stone-500">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Cargando la TRD…
      </p>
    );
  }
  if (error) return <p className="text-xs text-red-700">{error}</p>;
  return (
    <form action={action} method="post" className="space-y-3">
      {campoExtra && <input type="hidden" name={campoExtra.name} value={campoExtra.value} />}
      <BuscadorSubserieTRD series={series} nameSubserie="subserieId" requerido />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[260px] flex-1">
          <Field label="Motivo" required help={ayudaMotivo}>
            <input name="motivo" required className="w-full rounded-md border border-stone-200 px-3 py-2 text-sm" />
          </Field>
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300">
          <FolderTree className="h-3.5 w-3.5" aria-hidden />
          {textoBoton}
        </button>
      </div>
    </form>
  );
}
