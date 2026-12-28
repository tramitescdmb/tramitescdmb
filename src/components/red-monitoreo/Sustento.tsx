import katex from "katex";
import type { Calculo, DatoFormula } from "@/lib/red-monitoreo-sustento";
import { Formula } from "@/components/red-monitoreo/Formula";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

/** El símbolo, escrito como en la fórmula. Solo recibe LaTeX del código. */
const Simbolo = ({ latex }: { latex: string }) => <span className="whitespace-nowrap" dangerouslySetInnerHTML={{ __html: katex.renderToString(latex, { throwOnError: false }) }} />;

/** Las tablas y los campos se muestran a quien entra con su usuario; en la consulta pública basta con saber que es la base institucional. */
function Origen({ d, interno }: { d: DatoFormula; interno: boolean }) {
  if (!d.tabla) return <>{d.fuente}</>;
  if (!interno) return <>Base institucional de la CDMB</>;
  return (
    <>
      <code className="font-semibold text-stone-900">{d.tabla}</code>
      <span className="block text-stone-600">{d.campo}</span>
    </>
  );
}

/** Cada cálculo de la pantalla: qué mide, su fórmula, la fórmula con los datos reales y de dónde sale cada valor. */
export function Sustento({ calculos, interno }: { calculos: Calculo[]; interno: boolean }) {
  return (
    <div className="space-y-8">
      <p className="text-sm leading-relaxed text-stone-700">
        {interno
          ? "La tabla y el campo son los de la base institucional. El SIC los lee sin modificarlos, guarda una copia en su tabla MonitoreoDato y calcula con esa copia."
          : "El SIC lee la base institucional sin modificarla, guarda una copia y calcula con ella."}
      </p>
      {calculos.map((c, i) => (
        <section key={c.titulo} className={`space-y-3 ${i ? "border-t border-stone-200 pt-6" : ""}`}>
          <h3 className="text-base font-semibold text-stone-900">{c.titulo}</h3>
          <Presentacion item={{ algoritmo: c.algoritmo, mide: c.mide, objetivo: c.objetivo }} />
          <div className="grid gap-3 lg:grid-cols-2">
            <div className="min-w-0 space-y-2 rounded-md border border-stone-200 px-4 py-3">
              <p className="text-xs font-semibold text-stone-600">Fórmula</p>
              {c.formulas.map((f) => (
                <div key={f.latex}>
                  <Formula latex={f.latex} />
                  <p className="text-xs leading-relaxed text-stone-600">{f.explica}</p>
                </div>
              ))}
            </div>
            {c.ejemplo && (
              <div className="min-w-0 space-y-2 rounded-md bg-cdmb-50 px-4 py-3 [print-color-adjust:exact]">
                <p className="text-xs font-semibold text-stone-700">Con los datos cargados</p>
                <Formula latex={c.ejemplo.latex} />
                <p className="text-xs leading-relaxed text-stone-700">{c.ejemplo.titulo}</p>
              </div>
            )}
          </div>
          <div className="overflow-x-auto rounded-md border border-stone-200">
            <table className="w-full min-w-[44rem] text-xs leading-relaxed">
              <thead className="border-b border-stone-200 bg-stone-50 text-left text-stone-600">
                <tr>
                  {["Símbolo", "Qué es", interno ? "Tabla y campo" : "Fuente", "Valor usado"].map((t) => (
                    <th key={t} scope="col" className="px-3 py-2 font-medium">{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top text-stone-700">
                {c.datos.map((d) => (
                  <tr key={d.simbolo}>
                    <th scope="row" className="px-3 py-2 text-left text-sm font-normal text-stone-900"><Simbolo latex={d.simbolo} /></th>
                    <td className="w-2/5 px-3 py-2">{d.que}</td>
                    <td className="w-1/3 px-3 py-2"><Origen d={d} interno={interno} /></td>
                    <td className="px-3 py-2 font-medium tabular-nums text-stone-900">{d.valor}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {c.notas && <p className="text-xs leading-relaxed text-stone-600">{c.notas.join(" ")}</p>}
        </section>
      ))}
    </div>
  );
}
