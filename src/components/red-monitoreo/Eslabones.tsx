import { Fragment, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { Icono } from "@/components/red-monitoreo/iconos";
import { Texto } from "@/components/red-monitoreo/Destacado";

/** De dónde sale una conclusión: dos o tres cifras en orden, cada una con lo que significa. */
export function Eslabones({ pasos }: { pasos: { titulo: string; cifra: string; texto: string; accion?: ReactNode }[] }) {
  return (
    <ol className="flex flex-col gap-2 lg:flex-row lg:items-stretch print:flex-row">
      {pasos.map((x, i) => (
        <Fragment key={x.titulo}>
          {i > 0 && <ChevronRight className="h-5 w-5 flex-none rotate-90 self-center text-stone-400 lg:rotate-0 print:rotate-0" aria-hidden />}
          <li className="flex-1 break-inside-avoid rounded-md border border-stone-200 bg-stone-50 px-4 py-3 [print-color-adjust:exact]">
            <p className="flex items-center gap-1.5 text-xs font-medium text-stone-600">
              <Icono de={x.titulo} className="h-4 w-4 text-cdmb-600" />
              {x.titulo}
            </p>
            <p className="mt-1 text-lg font-semibold leading-snug tabular-nums text-stone-900">
              <Texto>{x.cifra}</Texto>
            </p>
            <p className="mt-1 text-sm leading-relaxed text-stone-700">
              <Texto>{x.texto}</Texto> {x.accion}
            </p>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
