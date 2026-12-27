import { Fragment } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { GraficaInferencia } from "@/components/red-monitoreo/GraficaInferencia";
import type { InferenciaDe } from "@/lib/red-monitoreo-inferencias";
import type { Item } from "@/lib/red-monitoreo-items";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { Icono } from "@/components/red-monitoreo/iconos";
import { Plegado } from "@/components/red-monitoreo/Plegado";

/** La cifra y su unidad quedan en el mismo renglón. */
const unida = (t: string) => t.replace(/(\d) (?=%|µg|mg|mm|°C)/g, "$1\u00a0");

function Parte({ titulo, children }: { titulo: string; children: string }) {
  return (
    <div>
      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-cdmb-700">
        <Icono de={titulo} className="h-3.5 w-3.5" />
        {titulo}
      </h4>
      <p className="mt-0.5 text-sm leading-relaxed text-stone-700">{unida(children)}</p>
    </div>
  );
}

/** Pruebas estadísticas, alcance de los datos y fuentes de una conclusión. */
const Sustento = ({ f }: { f: InferenciaDe }) => (
  <div className="space-y-2 text-xs leading-relaxed text-stone-600">
    {f.pruebas && f.pruebas.length > 0 && (
      <dl className="space-y-0.5">
        {f.pruebas.map((x) => (
          <div key={x.nombre} className="flex justify-between gap-4">
            <dt>{x.nombre}</dt>
            <dd className="text-right font-medium tabular-nums text-stone-800">{unida(x.valor)}</dd>
          </div>
        ))}
      </dl>
    )}
    <p>Procedimiento: {f.calculo.replace(/^Se /, "se ")}</p>
    <p>{unida(f.alcance)}</p>
    {f.fuentes && <p>Fuentes: {f.fuentes.join("; ")}.</p>}
  </div>
);

/** Los hechos medidos que sustentan la conclusión, numerados. */
const Evidencia = ({ hechos }: { hechos: string[] }) => (
  <div>
    <h4 className="flex items-center gap-1.5 text-xs font-semibold text-cdmb-700">
      <Icono de="Evidencia" className="h-3.5 w-3.5" />
      Evidencia
    </h4>
    <ol className="mt-1.5 space-y-2">
      {hechos.map((h, i) => (
        <li key={h} className="flex gap-2.5 text-sm leading-relaxed text-stone-800">
          <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-cdmb-100 text-xs font-semibold text-cdmb-800 [print-color-adjust:exact]" aria-hidden>{i + 1}</span>
          <span>{unida(h)}</span>
        </li>
      ))}
    </ol>
  </div>
);

/** Ancla de un resultado: el mismo título la tiene en el análisis estadístico y en la inferencia técnica. */
export const ancla = (titulo: string, vista: "inferencia" | "analisis" = "inferencia") => `${vista}-${titulo.normalize("NFD").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()}`;

/** Salto de un resultado a su otra lectura: la inferencia o la gráfica del análisis. */
export function EnlaceVista({ href, nombre }: { href: string; nombre: "Análisis estadístico" | "Inferencia técnica" }) {
  return (
    <Link prefetch={false} href={href} className="inline-flex flex-none items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 py-1 text-xs font-medium text-cdmb-700 hover:border-cdmb-600 hover:bg-cdmb-50 print:hidden">
      <Icono de={nombre} className="h-3.5 w-3.5" />
      {nombre === "Inferencia técnica" ? "Ver inferencia" : "Ver análisis"}
    </Link>
  );
}

/** Un cuadro por inferencia: el algoritmo, los datos que se cruzan y lo que resulta; cada uno lleva a su gráfica y explicación. */
export function Cruces({ filas, items }: { filas: InferenciaDe[]; items: Record<string, Item> }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-2">
      {filas.map((f, i) => (
        <li key={f.titulo} className="rm-entra break-inside-avoid" style={{ animationDelay: `${i * 45}ms` }}>
          <a href={`#${ancla(f.titulo)}`} className="flex h-full flex-col gap-2.5 rounded-lg border border-stone-200 bg-white p-3.5 transition hover:-translate-y-0.5 hover:border-cdmb-600 hover:shadow-md">
            <span className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cdmb-200 text-cdmb-950 [print-color-adjust:exact]">
                <Icono de={f.titulo} className="h-[1.125rem] w-[1.125rem]" />
              </span>
              <span className="min-w-0 text-[13px] font-semibold leading-tight text-cdmb-700">{f.enunciado}</span>
            </span>
            <span className="text-[11px] leading-4 text-stone-600">
              Algoritmo: <span className="font-semibold text-stone-800">{items[f.titulo].algoritmo}</span>
            </span>
            <span className="text-[15px] font-semibold leading-snug text-stone-900">{unida(f.sintesis)}</span>
            <span className="mt-auto flex flex-wrap items-center gap-1 text-[11px] leading-4 text-stone-600">
              {f.cruce.split(" × ").map((parte, k) => (
                <Fragment key={parte}>
                  {k > 0 && <X className="h-3 w-3 flex-none text-cdmb-600" aria-label="cruzado con" />}
                  <span className="rounded bg-stone-100 px-1.5 py-0.5 [print-color-adjust:exact]">{parte}</span>
                </Fragment>
              ))}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * Una fila por resultado: el algoritmo y el objetivo, la inferencia obtenida, las cifras que la sustentan y la explicación
 * junto a la gráfica. Las pruebas estadísticas, el alcance y las fuentes quedan plegados; impresos salen siempre.
 * `enTarjeta` omite el título y la presentación, que ya los tiene la tarjeta. `analisis` da la dirección de la gráfica
 * estadística del mismo resultado, cuando la tiene.
 */
export function Inferencias({ filas, items, enTarjeta = false, analisis }: { filas: InferenciaDe[]; items: Record<string, Item>; enTarjeta?: boolean; analisis?: (titulo: string) => string | undefined }) {
  return (
    <ul className="divide-y divide-stone-200">
      {filas.map((f) => (
        <li key={f.titulo} id={ancla(f.titulo)} className="scroll-mt-4 break-inside-avoid space-y-4 py-6 first:pt-0 last:pb-0 print:space-y-2 print:py-3">
          <div className="flex flex-wrap items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-cdmb-200 text-cdmb-950 [print-color-adjust:exact]">
              <Icono de={f.titulo} className="h-5 w-5" />
            </span>
            <div className="min-w-[13rem] flex-1">
              {!enTarjeta && <p className="text-xs font-medium text-cdmb-700">{[items[f.titulo].titulo, items[f.titulo].donde].join(" · ")}</p>}
              <h3 className="text-lg font-semibold leading-snug text-stone-900">{unida(f.enunciado)}</h3>
            </div>
            {analisis?.(f.titulo) && <EnlaceVista href={analisis(f.titulo)!} nombre="Análisis estadístico" />}
          </div>
          {!enTarjeta && <Presentacion item={items[f.titulo]} />}
          <div className="rounded-r-md border-l-4 border-cdmb-600 bg-cdmb-50 px-3 py-2 [print-color-adjust:exact]">
            <h4 className="flex items-center gap-1.5 text-xs font-semibold text-cdmb-700">
              <Icono de="Inferencia" className="h-3.5 w-3.5" />
              Inferencia
            </h4>
            <p className="mt-0.5 text-base font-medium leading-snug text-stone-900">{unida(f.sintesis)}</p>
          </div>
          <div className="gap-x-10 space-y-4 md:grid md:grid-cols-2 md:space-y-0 print:grid print:grid-cols-2 print:gap-x-6">
            <Evidencia hechos={f.evidencia} />
            {f.grafica && (
              <div>
                <GraficaInferencia grafica={f.grafica} />
              </div>
            )}
          </div>
          <Parte titulo="Razonamiento">{f.texto}</Parte>
          <Plegado titulo="Sustento técnico" className="self-start">
            <Sustento f={f} />
          </Plegado>
        </li>
      ))}
    </ul>
  );
}
