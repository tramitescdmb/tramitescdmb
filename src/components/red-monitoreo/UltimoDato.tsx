import type { Rango } from "@/lib/red-monitoreo";
import { fechaTexto } from "@/lib/red-monitoreo-formato";

/** Desde cuándo hay datos de lo consultado y cuál es el último. */
export function Alcance({ disponible }: { disponible: Rango }) {
  return (
    <p className="text-xs text-stone-600 sm:ml-auto">
      Datos del {fechaTexto(disponible.desde)} al <strong className="font-semibold text-stone-900">{fechaTexto(disponible.hasta)}</strong>
    </p>
  );
}
