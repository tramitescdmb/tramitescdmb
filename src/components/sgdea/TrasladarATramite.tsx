"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRightCircle } from "lucide-react";
import { SelectorTramite } from "@/components/vital/SelectorTramite";
import type { TramiteOpcion } from "@/components/vital/tramite-opciones";

/**
 * Elegir el trámite ambiental al que se traslada una comunicación recibida y abrir su formulario de
 * radicación prellenado (/correspondencia/[id]/trasladar).
 */
export function TrasladarATramite({ tramites }: { tramites: TramiteOpcion[] }) {
  const [clave, setClave] = useState("");
  const elegido = tramites.find((t) => t.clave === clave && t.radicable) ?? null;
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 basis-64">
        <span className="mb-1 block text-xs font-medium text-stone-600">Trámite ambiental</span>
        <SelectorTramite
          tramites={tramites}
          clave={clave}
          claveSugerida={null}
          onChange={setClave}
          etiqueta="Trámite ambiental"
          textoNoRadicable="sin procedimiento en el sistema"
        />
      </div>
      {elegido ? (
        <Link
          href={elegido.href}
          className="inline-flex items-center gap-1.5 rounded-md bg-acento-200 px-4 py-2 text-sm font-medium text-acento-950 hover:bg-acento-300"
        >
          <ArrowRightCircle className="h-4 w-4" aria-hidden />
          Trasladar
        </Link>
      ) : (
        <span className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md bg-stone-200 px-4 py-2 text-sm font-medium text-stone-500">
          <ArrowRightCircle className="h-4 w-4" aria-hidden />
          Trasladar
        </span>
      )}
    </div>
  );
}
