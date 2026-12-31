import type { ReactNode } from "react";
import { Lightbulb } from "lucide-react";
import type { Partes } from "@/lib/red-monitoreo-partes";
import { TresPartes } from "@/components/red-monitoreo/TresPartes";

/** Qué quieren decir las cifras de lo que está elegido. `sobre` dice qué es: el lugar, las fechas o el punto. */
export function Interpretacion({ sobre, lectura, children, className = "" }: { sobre?: string; lectura?: Partes | null; children?: ReactNode; className?: string }) {
  if (!lectura && !children) return null;
  return (
    <div data-guia="interpretacion" className={`flex gap-3 bg-cdmb-50 px-4 py-3 [print-color-adjust:exact] ${className}`} aria-live="polite">
      <Lightbulb className="mt-0.5 h-5 w-5 flex-none text-cdmb-700" aria-hidden />
      <div className="min-w-0 text-sm leading-relaxed text-stone-800">
        <p className="font-semibold text-stone-900">Interpretación{sobre && <span className="font-normal text-stone-700">: {sobre}</span>}</p>
        {lectura && <TresPartes de={lectura} className="mt-0.5" />}
        {children}
      </div>
    </div>
  );
}
