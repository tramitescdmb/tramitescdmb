import { REDES, type Rango } from "@/lib/red-monitoreo";
import type { UltimoDato } from "@/lib/red-monitoreo-datos";
import { fechaTexto } from "@/lib/red-monitoreo-lecturas";

/** Desde cuándo hay datos de lo consultado y cuál es el último. */
export function Alcance({ disponible }: { disponible: Rango }) {
  return (
    <p className="text-xs text-stone-600 sm:ml-auto">
      Datos desde el {fechaTexto(disponible.desde)}. Último dato: <strong className="font-semibold text-stone-900">{fechaTexto(disponible.hasta)}</strong>
    </p>
  );
}

/** Franja con el último dato de cada red, igual en todas las pantallas del módulo. */
export function UltimosDatos({ ultimos, className }: { ultimos: UltimoDato[]; className: string }) {
  if (ultimos.length === 0) return null;
  return (
    <div className="border-b border-stone-200 bg-white">
      <dl className={`${className} flex flex-wrap gap-x-6 gap-y-1 py-2 text-xs text-stone-600`} aria-label="Último dato obtenido">
        <dt className="font-semibold text-stone-900">Último dato obtenido</dt>
        {ultimos.map((u) => (
          <div key={u.red} className="flex gap-1">
            <dt>{REDES[u.red].nombre}:</dt>
            <dd className="font-medium text-stone-900">
              {fechaTexto(u.fecha)}
              {u.parametro && <span className="font-normal text-stone-600"> ({u.parametro.toLowerCase()})</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
