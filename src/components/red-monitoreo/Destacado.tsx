import type { ReactNode } from "react";
import { CircleCheck, Lightbulb, Quote, TriangleAlert } from "lucide-react";
import type { Tono } from "@/lib/red-monitoreo-comentarios";
import type { LecturaInforme } from "@/lib/red-monitoreo-partes";

const TONOS: Record<Tono, { icono: typeof Lightbulb; caja: string; sello: string; rotulo: string }> = {
  alerta: { icono: TriangleAlert, caja: "border-red-600 bg-red-50", sello: "bg-red-600", rotulo: "text-red-800" },
  bien: { icono: CircleCheck, caja: "border-cdmb-600 bg-cdmb-50", sello: "bg-cdmb-200 !text-cdmb-950", rotulo: "text-cdmb-800" },
  dato: { icono: Lightbulb, caja: "border-sky-600 bg-sky-50", sello: "bg-sky-600", rotulo: "text-sky-900" },
};

/** `**cifra**` sale en negrilla. La cifra y su unidad no se separan al cambiar de línea. */
export const Texto = ({ children }: { children: string }) =>
  children
    .replace(/(\d) (?=%|°C|µg|mg|mm)/g, "$1\u00a0")
    .split("**")
    .map((t, i) => (i % 2 ? <strong key={i} className="font-bold text-stone-900">{t}</strong> : t));

/** Separa la primera frase, que se lee destacada, de las que la sustentan. */
export function partir(texto: string): [string, string] {
  const corte = texto.search(/\.\s+(?=[*«]*[A-ZÁÉÍÓÚ])/);
  return corte < 0 ? [texto, ""] : [texto.slice(0, corte + 1), texto.slice(corte + 1).trim()];
}

/** Descripción de una pantalla, como una cita: la frase principal en cursiva y el detalle a continuación. */
export function Cita({ children }: { children: string }) {
  const [frase, resto] = partir(children);
  return (
    <div className="flex gap-2">
      <Quote className="mt-0.5 h-4 w-4 flex-none rotate-180 fill-cdmb-100 text-cdmb-600" strokeWidth={1.5} aria-hidden />
      <p className="min-w-0 text-sm leading-relaxed text-stone-600">
        <span className="italic text-stone-800">{frase}</span> {resto}
      </p>
    </div>
  );
}

/** Párrafo cuya primera frase, en cursiva, dice de qué trata. */
export function Parrafo({ children }: { children: string }) {
  const [frase, resto] = partir(children);
  return (
    <p className="break-inside-avoid">
      <span className="italic text-stone-900">{frase}</span> {resto}
    </p>
  );
}

/** Lo más importante de un análisis: en cursiva, con color e ícono según sea una alerta, un cumplimiento o un dato. `apoyo` es el detalle que lo sustenta. */
export function Destacado({ tono = "dato", rotulo, apoyo, grande = false, className = "", children }: { tono?: Tono; rotulo?: string; apoyo?: ReactNode; grande?: boolean; className?: string; children: ReactNode }) {
  const t = TONOS[tono];
  return (
    <div className={`flex break-inside-avoid gap-3 border-l-4 px-4 py-3 [print-color-adjust:exact] ${grande ? "sm:gap-4 sm:px-5 sm:py-4" : ""} ${t.caja} ${className}`}>
      <span className={`flex flex-none items-center justify-center rounded-full text-white [print-color-adjust:exact] ${grande ? "h-10 w-10" : "h-7 w-7"} ${t.sello}`}>
        <t.icono className={grande ? "h-6 w-6" : "h-4 w-4"} aria-hidden />
      </span>
      <div className="min-w-0">
        {rotulo && <p className={`text-xs font-semibold ${t.rotulo}`}>{rotulo}</p>}
        <p className={`italic text-stone-900 ${grande ? "text-lg font-medium leading-snug" : "text-[15px] font-medium leading-snug"}`}>{children}</p>
        {apoyo && <div className="mt-1 text-sm leading-relaxed text-stone-700">{apoyo}</div>}
      </div>
    </div>
  );
}

/** La lectura de un cuadro de informe: resultado (un hecho por viñeta), significado y seguimiento. */
export const Lecturas = ({ de }: { de: LecturaInforme }) => (
  <div className="my-4 flex gap-3 bg-cdmb-50 px-4 py-3 [print-color-adjust:exact]">
    <Lightbulb className="mt-0.5 h-5 w-5 flex-none text-cdmb-700" aria-hidden />
    <div className="min-w-0 space-y-1 text-sm leading-relaxed text-stone-800">
      <p className="font-semibold text-stone-900">Resultado.</p>
      <ul className="list-disc space-y-1 pl-5">
        {de.resultado.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p><strong className="font-semibold text-stone-900">Significado.</strong> {de.significado}</p>
      <p><strong className="font-semibold text-stone-900">Seguimiento.</strong> {de.seguimiento}</p>
    </div>
  </div>
);
