"use client";

import { useId, useState, type ReactNode } from "react";
import { Info } from "lucide-react";

/** Ícono «i» con una explicación flotante: se abre al pasar el mouse, al tocarlo o con el teclado. Ocupa el ancho del contenedor con `relative`. */
export function Ayuda({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  return (
    <div className="flex-none print:hidden" onPointerLeave={(e) => e.pointerType === "mouse" && setAbierta(false)} onBlur={() => setAbierta(false)} onKeyDown={(e) => e.key === "Escape" && setAbierta(false)}>
      <button
        type="button"
        aria-label={`Explicación de ${titulo}`}
        aria-expanded={abierta}
        aria-controls={id}
        onPointerEnter={(e) => e.pointerType === "mouse" && setAbierta(true)}
        onClick={(e) => setAbierta((e.nativeEvent as PointerEvent).pointerType === "mouse" || !abierta)}
        className={`flex h-9 w-9 items-center justify-center rounded-md border ${abierta ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950" : "border-stone-300 bg-white text-cdmb-700"}`}
      >
        <Info className="h-[18px] w-[18px]" aria-hidden />
      </button>
      <div id={id} hidden={!abierta} className="absolute inset-x-0 top-full z-30 pt-1.5">
        <div className="space-y-1.5 rounded-md border border-stone-300 bg-white p-3.5 text-[13px] leading-relaxed text-stone-700 shadow-lg">
          <p className="font-semibold text-stone-900">{titulo}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
