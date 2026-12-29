import type { ReactNode } from "react";
import { Lightbulb } from "lucide-react";

/** Qué quieren decir las cifras de lo que está elegido. `sobre` dice qué es: el lugar, las fechas o el punto. */
export function Interpretacion({ sobre, frases, children, className = "" }: { sobre?: string; frases: string[]; children?: ReactNode; className?: string }) {
  if (!frases.length && !children) return null;
  return (
    <div data-guia="interpretacion" className={`flex gap-3 bg-cdmb-50 px-4 py-3 [print-color-adjust:exact] ${className}`} aria-live="polite">
      <Lightbulb className="mt-0.5 h-5 w-5 flex-none text-cdmb-700" aria-hidden />
      <div className="min-w-0 text-sm leading-relaxed text-stone-800">
        <p className="font-semibold text-stone-900">Interpretación{sobre && <span className="font-normal text-stone-700">: {sobre}</span>}</p>
        <ul className="mt-0.5 space-y-0.5">{frases.map((t) => <li key={t}>{t}</li>)}</ul>
        {children}
      </div>
    </div>
  );
}
