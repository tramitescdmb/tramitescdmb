import type { ReactNode } from "react";

const COLORES = ["#99e6d8", "#bfd4fb", "#fcd59b", "#dcc2f5", "#f9bfce", "#bbe7c4", "#fcc9a6", "#a9dfec", "#d3eaa0", "#f0c2f5", "#cbd5e1"];

/** Color fijo por código de serie: el mismo código se ve igual en todas las cajas. */
export function colorSerie(codigo: string): string {
  let h = 0;
  for (const c of codigo) h = (h * 37 + c.charCodeAt(0)) >>> 0;
  return COLORES[h % COLORES.length]!;
}

/** Sticker de una serie o subserie de la TRD. */
export function StickerTrd({ codigo, titulo }: { codigo: string; titulo?: string }) {
  return (
    <span title={titulo} className="inline-flex items-center rounded-sm px-1.5 py-0.5 text-[10px] font-bold leading-none text-stone-900" style={{ backgroundColor: colorSerie(codigo.split(".")[0] ?? codigo) }}>
      {codigo}
    </span>
  );
}

/** Caja de archivo dibujada: tapa, cuerpo de cartón y, al frente, el rótulo con lo que contiene. */
export function CajaArchivo({ rotulo, pequena = false }: { rotulo: ReactNode; pequena?: boolean }) {
  return (
    <div className={`mx-auto w-full ${pequena ? "max-w-[15rem]" : "max-w-2xl"}`}>
      <div className="h-3 rounded-t-md border border-amber-400 bg-amber-300 print:border-stone-400 print:bg-stone-100" />
      <div className="relative rounded-b-md border border-t-0 border-amber-400 bg-amber-200 p-3 shadow-soft print:border-stone-400 print:bg-white print:shadow-none">
        <div className="absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-amber-400/70 print:hidden" aria-hidden />
        <div className="mt-3 rounded border border-stone-300 bg-white p-3 text-stone-900">{rotulo}</div>
      </div>
    </div>
  );
}
