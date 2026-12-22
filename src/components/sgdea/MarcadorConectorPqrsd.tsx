"use client";

import { useEffect, useRef } from "react";
import { Bookmark } from "lucide-react";

/** Enlace para arrastrar a la barra de favoritos. React no admite href «javascript:», por eso se asigna al montar. */
export function MarcadorConectorPqrsd({ codigo, texto = "Enviar PQRSD al SGDEA" }: { codigo: string; texto?: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    ref.current?.setAttribute("href", codigo);
  }, [codigo]);
  return (
    <a
      ref={ref}
      onClick={(e) => e.preventDefault()}
      className="inline-flex cursor-grab items-center gap-1.5 rounded-md border border-cdmb-300 bg-cdmb-50 px-3 py-1.5 text-sm font-medium text-cdmb-800 hover:bg-cdmb-100"
      title="Arrastre este botón a la barra de favoritos del navegador"
    >
      <Bookmark className="h-4 w-4" aria-hidden /> {texto}
    </a>
  );
}
