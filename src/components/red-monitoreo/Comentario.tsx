import { ClipboardList } from "lucide-react";
import type { Apartado } from "@/lib/red-monitoreo-comentarios";
import { Destacado, partir, Texto } from "@/components/red-monitoreo/Destacado";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Icono } from "@/components/red-monitoreo/iconos";
import type { Resultado } from "@/components/red-monitoreo/UnoALaVez";

function Puntos({ puntos }: { puntos: [string, string][] }) {
  return (
    <dl className="mt-1 divide-y divide-stone-100 text-sm">
      {puntos.map(([que, cuanto]) => (
        <div key={que} className="py-1">
          <dt className="font-medium text-stone-900">{que}</dt>
          <dd className="text-stone-600">{cuanto}</dd>
        </div>
      ))}
    </dl>
  );
}

/** El mismo comentario, como uno de los resultados de una lista. Sin nada que decir, no sale en ella. */
export const resultadoComentario = (apartados: Apartado[]): Resultado[] => (apartados.length ? [{ nombre: "Datos técnicos", icono: "Interpretación", contenido: <Comentario apartados={apartados} /> }] : []);

/** Lectura técnica de las cifras de la consulta: arriba, el hallazgo principal; debajo, un tema por columna. No se muestra si no hay nada que decir. */
export function Comentario({ apartados }: { apartados: Apartado[] }) {
  if (apartados.length === 0) return null;
  const principal = apartados.find((a) => a.tono) ?? apartados[0];
  const resto = apartados.filter((a) => a !== principal);
  const [frase, apoyo] = partir(principal.texto);
  return (
    <section className="break-inside-avoid overflow-hidden rounded-md border border-stone-200 bg-white">
      <h2 className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-cdmb-800">
        <ClipboardList className="h-4 w-4 flex-none" aria-hidden />
        Datos técnicos
      </h2>
      {principal.significado && principal.seguimiento ? (
        <Interpretacion sobre={principal.titulo.toLowerCase()} lectura={{ resultado: principal.texto, significado: principal.significado, seguimiento: principal.seguimiento }}>
          {principal.puntos && <Puntos puntos={principal.puntos} />}
        </Interpretacion>
      ) : (
        <Destacado grande tono={principal.tono} rotulo={principal.titulo} apoyo={(apoyo || principal.puntos) && <>{apoyo && <Texto>{apoyo}</Texto>}{principal.puntos && <Puntos puntos={principal.puntos} />}</>}>
          <Texto>{frase}</Texto>
        </Destacado>
      )}
      {resto.length > 0 && (
        <div className="grid gap-x-8 gap-y-4 px-5 py-4 md:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] print:grid-cols-2">
          {resto.map((a) => (
            <div key={a.titulo} className="flex gap-2.5">
              <Icono de={a.titulo.replace(/^Resultado de \d+$/, "Resultado")} className="mt-0.5 h-5 w-5 text-cdmb-600" />
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-stone-900">{a.titulo}</h3>
                {a.texto && (
                  <p className="mt-0.5 text-sm leading-relaxed text-stone-700">
                    <Texto>{a.texto}</Texto>
                  </p>
                )}
                {a.puntos && <Puntos puntos={a.puntos} />}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
