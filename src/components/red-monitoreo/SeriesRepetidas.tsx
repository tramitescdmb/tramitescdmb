import Link from "next/link";
import { textoRepetida, type SerieRepetida } from "@/lib/red-monitoreo-repetidas";

/** Las que se nombran junto a una gráfica; las demás están en «Estado de la red». */
const VISIBLES = 3;

/** Una línea por pareja de estaciones con los mismos valores, junto a los datos afectados. Sin nada que decir, no sale. */
export function SeriesRepetidas({ series, nombre, completas = false }: { series: SerieRepetida[]; nombre: (id: string) => string; /** Quien consulta puede abrir «Estado de la red». */ completas?: boolean }) {
  if (series.length === 0) return null;
  const faltan = series.length - VISIBLES;
  return (
    <div className="mt-2 space-y-0.5 text-xs text-stone-600">
      {series.slice(0, VISIBLES).map((r) => (
        <p key={`${r.a}|${r.b}|${r.desde}`}>{textoRepetida(r, nombre)}</p>
      ))}
      {(faltan > 0 || completas) && (
        <p>
          {faltan > 0 && `Hay ${faltan} ${faltan === 1 ? "caso más" : "casos más"}. `}
          {completas && (
            <Link prefetch={false} href="/red-monitoreo/estado?periodo=todo#series-repetidas" className="text-cdmb-700 hover:underline print:hidden">
              Ver las series repetidas en Estado de la red
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
