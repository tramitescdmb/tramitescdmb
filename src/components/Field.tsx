import type { ReactNode } from "react";
import { Info } from "lucide-react";

/**
 * Ayuda de un campo: se abre al hacer clic o tocar el ícono (antes solo era un `title`, que no se ve al
 * hacer clic ni en el celular). Va fuera del `<label>` para que el clic no se pase al control del campo.
 */
export function AyudaCampo({ texto }: { texto: string }) {
  return (
    <details className="group relative inline-flex">
      <summary
        aria-label={`Ayuda: ${texto}`}
        title={texto}
        className="flex h-5 w-5 cursor-pointer list-none items-center justify-center rounded-sm text-stone-400 hover:text-cdmb-600 group-open:text-cdmb-600 [&::-webkit-details-marker]:hidden"
      >
        <Info className="h-3.5 w-3.5" aria-hidden />
      </summary>
      <div
        role="note"
        className="absolute left-0 top-6 z-30 w-72 max-w-[80vw] whitespace-pre-line rounded-md border border-stone-200 bg-white p-2.5 text-xs font-normal leading-snug text-stone-600 shadow-soft-lg"
      >
        {texto}
      </div>
    </details>
  );
}

export function Field({
  label,
  help,
  required,
  icon,
  children,
}: {
  label: string;
  help?: string;
  required?: boolean;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5">
        <label className="flex items-center gap-1.5 text-sm font-medium text-stone-700">
          {icon && (
            <span className="text-cdmb-600" aria-hidden>
              {icon}
            </span>
          )}
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        {help && <AyudaCampo texto={help} />}
      </div>
      {children}
    </div>
  );
}

export function SectionHelp({ children }: { children: ReactNode }) {
  return (
    <details className="group relative z-10 float-right mb-1 ml-2">
      <summary
        aria-label="Ayuda"
        title="Ayuda"
        className="flex h-6 w-6 cursor-pointer list-none items-center justify-center rounded-sm text-stone-400 hover:bg-stone-100 hover:text-cdmb-600 group-open:text-cdmb-600 [&::-webkit-details-marker]:hidden"
      >
        <Info className="h-4 w-4" aria-hidden />
      </summary>
      <div className="absolute right-0 top-7 w-80 rounded-md border border-stone-200 bg-white p-3 text-[13px] leading-snug text-stone-600 shadow-soft-lg">
        {children}
      </div>
    </details>
  );
}
