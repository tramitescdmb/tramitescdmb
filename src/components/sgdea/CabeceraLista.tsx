import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * Cabecera de una lista abierta desde un indicador del Panel de control: título, total y regreso.
 * Sustituye el encabezado con indicadores de la pantalla completa, para que el indicador lleve
 * directo a los registros que cuenta.
 */
export function CabeceraLista({
  titulo,
  total,
  detalle,
  verTodoHref,
  verTodoTexto,
}: {
  titulo: string;
  total: number;
  detalle?: string;
  verTodoHref: string;
  verTodoTexto: string;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-stone-200 bg-white px-4 py-3">
      <Link
        href="/correspondencia/panel"
        prefetch={false}
        className="inline-flex flex-none items-center gap-1 text-sm text-stone-500 hover:text-stone-900"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Panel de control
      </Link>
      <div className="min-w-0 flex-1 border-l border-stone-200 pl-4">
        <h2 className="text-base font-semibold text-stone-900">
          {titulo}
          <span className="ml-2 font-normal tabular-nums text-stone-500">{total.toLocaleString("es-CO")}</span>
        </h2>
        {detalle && <p className="text-xs text-stone-500">{detalle}</p>}
      </div>
      <Link href={verTodoHref} prefetch={false} className="flex-none text-sm font-medium text-cdmb-700 hover:underline">
        {verTodoTexto}
      </Link>
    </header>
  );
}
