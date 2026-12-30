import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Icono } from "@/components/red-monitoreo/iconos";

/** Detalle que se abre al tocar el título. Impreso sale siempre completo o, con `opcional`, solo si está abierto. */
export function Plegado({ titulo, id, opcional = false, className = "", children }: { titulo: string; id?: string; opcional?: boolean; className?: string; children: ReactNode }) {
  const sustento = titulo.startsWith("Sustento técnico");
  return (
    <>
      <details id={id} className={`group scroll-mt-20 rounded-md border border-stone-200 bg-white ${opcional ? "print:[&:not([open])]:hidden" : "print:hidden"} ${className}`}>
        <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-semibold text-cdmb-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
          <Icono de="Sustento técnico" className="h-3.5 w-3.5" />
          {titulo}
          {sustento && <span data-siglas-rotulo className="font-normal text-stone-600" />}
          <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-stone-200 px-3 py-2.5">
          {/* Aquí escribe SiglasPantalla el significado de las siglas de la pantalla. */}
          {sustento && <div data-siglas />}
          {children}
        </div>
      </details>
      {!opcional && <div className="mt-3 hidden print:block">{children}</div>}
    </>
  );
}
