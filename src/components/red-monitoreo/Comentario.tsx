import { MessageSquareText } from "lucide-react";
import type { Apartado } from "@/lib/red-monitoreo-comentarios";

/** `**cifra**` sale en negrilla. La cifra y su unidad no se separan al cambiar de línea. */
const Texto = ({ children }: { children: string }) => children.replace(/(\d) (?=%|µg|mg|mm)/g, "$1\u00a0").split("**").map((t, i) => (i % 2 ? <strong key={i} className="font-semibold text-stone-900">{t}</strong> : t));

/** Lectura técnica de las cifras de la consulta, un tema por columna. No se muestra si no hay nada que decir. */
export function Comentario({ apartados }: { apartados: Apartado[] }) {
  if (apartados.length === 0) return null;
  return (
    <section className="break-inside-avoid overflow-hidden rounded-md border border-stone-200 bg-white">
      <h2 className="flex items-center gap-2 border-b border-cdmb-100 bg-cdmb-50 px-5 py-2.5 text-sm font-semibold text-cdmb-800 [print-color-adjust:exact]">
        <MessageSquareText className="h-4 w-4 flex-none" aria-hidden />
        Comentario técnico
      </h2>
      <div className="grid gap-x-8 gap-y-4 px-5 py-4 md:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] print:grid-cols-2">
        {apartados.map((a) => (
          <div key={a.titulo} className="border-l-2 border-cdmb-500 pl-3">
            <h3 className="text-sm font-semibold text-stone-900">{a.titulo}</h3>
            {a.texto && (
              <p className="mt-1 text-sm leading-relaxed text-stone-700">
                <Texto>{a.texto}</Texto>
              </p>
            )}
            {a.puntos && (
              <dl className="mt-1 divide-y divide-stone-100 text-sm">
                {a.puntos.map(([que, cuanto]) => (
                  <div key={que} className="py-1">
                    <dt className="font-medium text-stone-900">{que}</dt>
                    <dd className="text-stone-600">{cuanto}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
