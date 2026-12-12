"use client";

import { useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { memorandoAPdf } from "@/lib/memorando-pdf";
import { imprimirPdfCarta } from "@/lib/pdfjs-cliente";
import type { DatosDocumentoMemorando } from "@/components/memorandos/DocumentoMemorando";

/** Imprime el mismo PDF del memorando (hoja carta, mismos cortes de página que «Por página» y «Descargar PDF»). */
export function ImprimirMemorando({
  datos,
  titulo,
  compacto = false,
}: {
  datos: DatosDocumentoMemorando;
  titulo: string;
  compacto?: boolean;
}) {
  const [imprimiendo, setImprimiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function imprimir() {
    setImprimiendo(true);
    setError(null);
    try {
      await imprimirPdfCarta(await memorandoAPdf(datos, titulo), titulo);
    } catch {
      setError("No se pudo imprimir.");
    } finally {
      setImprimiendo(false);
    }
  }

  const clase = compacto
    ? "inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60"
    : "inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60";
  const icono = compacto ? "h-3.5 w-3.5" : "h-4 w-4";

  return (
    <span className="inline-flex items-center gap-2 print:hidden">
      <button
        type="button"
        onClick={imprimir}
        disabled={imprimiendo}
        className={clase}
      >
        {imprimiendo ? (
          <Loader2 className={`${icono} animate-spin`} aria-hidden />
        ) : (
          <Printer className={icono} aria-hidden />
        )}
        Imprimir
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
