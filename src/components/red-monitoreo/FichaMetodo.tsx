import type { ReactNode } from "react";
import { BookOpenCheck } from "lucide-react";
import type { Metodo } from "@/lib/red-monitoreo-metodos";
import { TarjetaTablero } from "@/components/tablero";
import { BotonImprimir } from "@/components/red-monitoreo/BotonImprimir";
import { Formula } from "@/components/red-monitoreo/Formula";
import { Presentacion } from "@/components/red-monitoreo/Marco";
import { Icono } from "@/components/red-monitoreo/iconos";

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="break-inside-avoid">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
        <Icono de={titulo} className="h-4 w-4 text-cdmb-600" />
        {titulo}
      </h3>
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

const ESQUEMA = [
  ["entrada", "Datos de entrada"],
  ["calculo", "Cálculo"],
  ["resultado", "Resultado"],
  ["aplicacion", "Aplicación"],
] as const;

/** Abre la pantalla con el objeto de la función y, en orden, qué toma, qué calcula, qué entrega y en qué se aplica. */
export function PresentacionMetodo({ metodo: m }: { metodo: Metodo }) {
  return (
    <Presentacion titulo={m.nombre} objeto={m.objeto} accion={<BotonImprimir />}>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print:gap-x-4">
        {ESQUEMA.map(([clave, titulo]) => (
          <div key={clave} className="break-inside-avoid">
            <dt className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
              <Icono de={titulo} className="h-4 w-4 text-cdmb-600" />
              {titulo}
            </dt>
            <dd className="mt-1">{m.esquema[clave]}</dd>
          </div>
        ))}
      </dl>
      <a href={`#${m.clave}`} className="inline-block font-medium text-cdmb-700 hover:underline print:hidden">
        Ver fuentes, cálculo, margen de error y limitaciones
      </a>
    </Presentacion>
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
                {["Fuente", "Información consultada", "Actualización"].map((t) => (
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
          <Bloque titulo="Método de cálculo">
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
