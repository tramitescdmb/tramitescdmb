import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Icono } from "@/components/red-monitoreo/iconos";

/** Detalle que se abre al tocar el título. Impreso sale siempre completo. */
export function Plegado({ titulo, className = "", children }: { titulo: string; className?: string; children: ReactNode }) {
  return (
    <>
      <details className={`group rounded-md border border-stone-200 print:hidden ${className}`}>
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-semibold text-cdmb-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
          <Icono de="Sustento técnico" className="h-3.5 w-3.5" />
          {titulo}
          <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-stone-200 px-3 py-2.5">{children}</div>
      </details>
      <div className="mt-3 hidden print:block">{children}</div>
    </>
  );
}
