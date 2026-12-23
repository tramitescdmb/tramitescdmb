import type { ReactNode } from "react";
import { BookOpenCheck } from "lucide-react";
import type { Metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { Formula } from "@/components/red-monitoreo/Formula";
import { TituloVista } from "@/components/red-monitoreo/Marco";

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="break-inside-avoid">
      <h3 className="text-sm font-semibold text-stone-900">{titulo}</h3>
      <div className="mt-1.5 text-sm leading-relaxed text-stone-700">{children}</div>
    </div>
  );
}

const Lista = ({ textos }: { textos: string[] }) => (
  <ul className="list-disc space-y-1 pl-5">
    {textos.map((t) => (
      <li key={t}>{t}</li>
    ))}
  </ul>
);

/** Abre la pantalla con el nombre de la función, qué calcula, de dónde sale la información y hasta dónde llega. */
export function PresentacionMetodo({ metodo: m }: { metodo: Metodo }) {
  return (
    <section className="rounded-md border border-stone-200 bg-white px-5 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <TituloVista titulo={m.nombre} muestra={m.objeto} />
        </div>
        <div className="flex-none print:hidden">
          <BotonImprimir />
        </div>
      </div>
      <div className="mt-3 space-y-2 border-t border-stone-100 pt-3 text-sm leading-relaxed text-stone-700">
        {m.descripcion.map((t) => (
          <p key={t}>{t}</p>
        ))}
        <a href={`#${m.clave}`} className="inline-block font-medium text-cdmb-700 hover:underline print:hidden">
          Ver fuentes, cálculo, margen de error y limitaciones
        </a>
      </div>
    </section>
  );
}

/** Fuentes, cálculo, margen de error y limitaciones de una función. `comprobacion` es el error medido con los datos de la consulta. */
export function FichaMetodo({ metodo: m, titulo = "Fuentes, margen de error y limitaciones", comprobacion }: { metodo: Metodo; titulo?: string; comprobacion?: ReactNode }) {
  return (
    <TarjetaTablero id={m.clave} icon={BookOpenCheck} titulo={titulo} className="print:break-inside-auto!">
      <div className="space-y-5">
        <div className="overflow-x-auto rounded-md border border-stone-200">
          <table className="w-full min-w-[42rem] text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-left text-xs text-stone-600">
              <tr>
                {["Fuente", "Qué información se lee", "Actualización"].map((t) => (
                  <th key={t} scope="col" className="px-3 py-2 font-medium">
                    {t}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 align-top text-stone-700">
              {m.fuentes.map((f) => (
                <tr key={f.nombre}>
                  <th scope="row" className="w-1/3 px-3 py-2 text-left font-medium text-stone-900">
                    {f.enlace ? (
                      <a href={f.enlace} target="_blank" rel="noreferrer" className="text-cdmb-700 hover:underline">
                        {f.nombre}
                      </a>
                    ) : (
                      f.nombre
                    )}
                    <span className="block text-xs font-normal text-stone-600">{f.entidad}</span>
                    {f.condiciones && <span className="block text-xs font-normal text-stone-600">{f.condiciones}</span>}
                  </th>
                  <td className="px-3 py-2">{f.lee}</td>
                  <td className="px-3 py-2">{f.actualiza}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
          <Bloque titulo="Cómo se calcula">
            <Lista textos={m.calculo} />
            {m.formulas?.map((f) => (
              <div key={f.latex} className="mt-2">
                <div className="rounded-md bg-stone-50 px-3 [print-color-adjust:exact]">
                  <Formula latex={f.latex} />
                </div>
                <p className="mt-1 text-xs text-stone-600">{f.explica}</p>
              </div>
            ))}
          </Bloque>
          <div className="space-y-5">
            <Bloque titulo="Lectura de la gráfica">{m.grafica}</Bloque>
            <Bloque titulo="Margen de error">
              {comprobacion}
              <Lista textos={m.error} />
            </Bloque>
            <Bloque titulo="Limitaciones">
              <Lista textos={m.limitaciones} />
            </Bloque>
          </div>
        </div>
      </div>
    </TarjetaTablero>
  );
}
