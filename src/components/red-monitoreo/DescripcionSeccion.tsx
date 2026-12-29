import { ChevronDown } from "lucide-react";
import { terminosDe, type Descripcion } from "@/lib/red-monitoreo-secciones";

/**
 * Al inicio de cada sección: a la vista queda solo lo que muestra; la aplicación, la consulta, la fuente y los términos
 * se abren en un botón, para que el mapa o los datos queden arriba. Va dentro de una fila `flex flex-wrap`. Impreso sale completo.
 */
export function DescripcionSeccion({ descripcion: d, className = "", alcance = [] }: { descripcion: Descripcion; className?: string; alcance?: string[] }) {
  const partes = [["Aplicación", d.sirve], ["Consulta", d.uso], ["Fuente de los datos", d.datos && `${d.datos}.`]].filter((p): p is [string, string] => Boolean(p[1]));
  const terminos = terminosDe(d);
  const detalle = (
    <>
      <dl className={`grid gap-x-6 gap-y-2.5 ${partes.length === 3 ? "sm:grid-cols-3 print:grid-cols-3" : "sm:grid-cols-2 print:grid-cols-2"}`}>
        {partes.map(([rotulo, texto]) => (
          <div key={rotulo}>
            <dt className="text-xs font-semibold text-cdmb-800">{rotulo}</dt>
            <dd>{texto}</dd>
          </div>
        ))}
      </dl>
      {alcance.length > 0 && (
        <div className="mt-3 border-t border-cdmb-200 pt-2.5">
          <p className="text-xs font-semibold text-cdmb-800">Alcance</p>
          {alcance.map((t) => <p key={t}>{t}</p>)}
        </div>
      )}
      {terminos.length > 0 && (
        <div className="mt-3 border-t border-cdmb-200 pt-2.5">
          <p className="text-xs font-semibold text-cdmb-800">Significado de los términos</p>
          <ul className="mt-1 gap-x-6 sm:columns-2">
            {terminos.map((t) => <li key={t.nombre} className="break-inside-avoid pb-1"><strong className="font-semibold text-stone-900">{t.nombre}:</strong> {t.significado}</li>)}
          </ul>
        </div>
      )}
      {d.tablas && <p className="mt-2 border-t border-cdmb-200 pt-2 text-xs leading-relaxed text-stone-700"><strong className="font-semibold">Tablas de la base institucional.</strong> {d.tablas}.</p>}
    </>
  );
  return (
    <>
      {d.muestra && <p className="min-w-0 flex-1 basis-96 text-sm leading-relaxed text-stone-800">{d.muestra}</p>}
      <details className={`group rounded-md bg-cdmb-50 text-sm leading-relaxed text-stone-800 open:basis-full print:hidden ${className}`}>
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 px-3 py-1 text-xs font-semibold text-cdmb-800 hover:underline [&::-webkit-details-marker]:hidden">
          {terminos.length > 0 ? "Aplicación, fuente y términos" : "Aplicación y fuente"}
          <ChevronDown className="h-3.5 w-3.5 flex-none transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className="border-t border-cdmb-200 px-4 py-3">{detalle}</div>
      </details>
      <div className="mt-2 hidden basis-full rounded-md bg-cdmb-50 px-4 py-2.5 text-sm leading-relaxed [print-color-adjust:exact] print:block">{detalle}</div>
    </>
  );
}
