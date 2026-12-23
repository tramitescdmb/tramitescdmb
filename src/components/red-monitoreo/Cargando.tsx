import { LoaderCircle } from "lucide-react";

const BLOQUE = "rounded-md border border-stone-200 bg-white";

/** Se ve al instante al cambiar de vista, mientras llegan los datos. */
export function Cargando() {
  return (
    <div className="space-y-5" role="status" data-cargando>
      <p className="flex items-center gap-2.5 text-sm font-medium text-stone-700">
        <LoaderCircle className="h-5 w-5 animate-spin text-cdmb-600 motion-reduce:animate-none" aria-hidden />
        Consultando los datos
      </p>
      <div className="space-y-5 motion-safe:animate-pulse" aria-hidden>
        <div className={`h-28 ${BLOQUE}`} />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`h-20 ${BLOQUE}`} />
          ))}
        </div>
        <div className={`h-80 ${BLOQUE}`} />
      </div>
    </div>
  );
}
