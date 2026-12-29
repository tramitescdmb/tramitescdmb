"use client";

import { Printer } from "lucide-react";

export function BotonImprimir({ texto = "Informe (PDF)" }: { texto?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 print:hidden"
    >
      <Printer className="h-4 w-4" aria-hidden />
      {texto}
    </button>
  );
}
