import { terminosDe, type Descripcion } from "@/lib/red-monitoreo-secciones";

/** Al inicio de cada sección: qué muestra, para qué sirve, cómo se usa y con qué datos. */
export function DescripcionSeccion({ descripcion: d, className = "" }: { descripcion: Descripcion; className?: string }) {
  const partes = [["Objeto", d.muestra], ["Aplicación", d.sirve], ["Consulta", d.uso], ["Fuente de los datos", d.datos && `${d.datos}.`]].filter((p): p is [string, string] => Boolean(p[1]));
  const terminos = terminosDe(d);
  return (
    <div className={`rounded-md bg-cdmb-50 px-4 py-3 text-sm leading-relaxed text-stone-800 [print-color-adjust:exact] ${className}`}>
      <dl className={`grid gap-x-6 gap-y-2.5 sm:grid-cols-2 ${partes.length === 4 ? "lg:grid-cols-[1.6fr_1fr_1.2fr_1.2fr] print:grid-cols-[1.6fr_1fr_1.2fr_1.2fr]" : "lg:grid-cols-3 print:grid-cols-3"}`}>
        {partes.map(([rotulo, texto]) => (
          <div key={rotulo}>
            <dt className="text-xs font-semibold text-cdmb-800">{rotulo}</dt>
            <dd>{texto}</dd>
          </div>
        ))}
      </dl>
      {terminos.length > 0 && (
        <div className="mt-3 border-t border-cdmb-200 pt-2.5">
          <p className="text-xs font-semibold text-cdmb-800">Significado de los términos</p>
          <ul className="mt-1 gap-x-6 sm:columns-2">
            {terminos.map((t) => <li key={t.nombre} className="break-inside-avoid pb-1"><strong className="font-semibold text-stone-900">{t.nombre}:</strong> {t.significado}</li>)}
          </ul>
        </div>
      )}
      {d.tablas && <p className="mt-2 border-t border-cdmb-200 pt-2 text-xs leading-relaxed text-stone-700"><strong className="font-semibold">Tablas de la base institucional.</strong> {d.tablas}.</p>}
    </div>
  );
}
