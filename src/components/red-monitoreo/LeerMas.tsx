"use client";

import { useState, type ReactNode } from "react";

/** Oculta el detalle de un texto hasta que se pida. Impreso sale completo. `bloque`: el detalle son párrafos aparte. */
export function LeerMas({ bloque = false, children }: { bloque?: boolean; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  const Caja = bloque ? "div" : "span";
  return (
    <>
      <Caja className={abierto ? "" : bloque ? "hidden print:block" : "hidden print:inline"}>{children}</Caja>{" "}
      <button type="button" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} className="whitespace-nowrap text-sm font-medium not-italic text-cdmb-700 hover:underline print:hidden">
        {abierto ? "Leer menos" : "Leer más"}
      </button>
    </>
  );
}
