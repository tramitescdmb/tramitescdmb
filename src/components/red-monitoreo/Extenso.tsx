"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

/** Lista o tabla larga: muestra el comienzo y un botón para verla completa, sin barra de desplazamiento propia. Impresa sale completa. */
export function Extenso({ total, className = "", children }: { /** Lo que hay en total, como «109 puntos». */ total: string; className?: string; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [sobra, setSobra] = useState(false);
  useEffect(() => {
    const contenido = caja.current?.firstElementChild;
    if (!contenido) return;
    const observador = new ResizeObserver(() => caja.current && setSobra(contenido.scrollHeight > ALTO));
    observador.observe(contenido);
    return () => observador.disconnect();
  }, []);
  const Flecha = abierto ? ChevronUp : ChevronDown;
  return (
    <div className={className}>
      <div className="relative">
        <div ref={caja} className="overflow-x-auto overflow-y-hidden print:!max-h-none print:overflow-visible" style={abierto ? undefined : { maxHeight: ALTO }}>
          <div>{children}</div>
        </div>
        {sobra && !abierto && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-white to-transparent print:hidden" aria-hidden />}
      </div>
      {sobra && (
        <button
          type="button"
          aria-expanded={abierto}
          onClick={() => {
            if (abierto) caja.current?.scrollIntoView({ block: "center" });
            setAbierto(!abierto);
          }}
          className="flex w-full items-center justify-center gap-1.5 border-t border-stone-200 bg-white py-2.5 text-sm font-medium text-cdmb-700 hover:bg-stone-50 print:hidden"
        >
          <Flecha className="h-4 w-4" aria-hidden />
          {abierto ? "Mostrar menos" : `Mostrar todo, ${total}`}
        </button>
      )}
    </div>
  );
}

const ALTO = 420;
