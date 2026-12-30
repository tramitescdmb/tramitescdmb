"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import { siglasDe, type Sigla } from "@/lib/red-monitoreo-siglas";

/** Lo que no es contenido de la pantalla elegida: los menús, las opciones de los filtros que no están elegidas y el propio sustento. */
const AJENO = "nav, select, script, style, [data-siglas], [data-siglas-rotulo], .print\\:block.hidden";

/** El texto a la vista de la pantalla: lo que está plegado u oculto no cuenta. */
function textoVisible(el: HTMLElement, sustento: Element | null): string {
  const partes: string[] = [];
  const paso = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (paso.nextNode()) {
    const padre = paso.currentNode.parentElement;
    if (padre && !padre.closest(AJENO) && !sustento?.contains(padre) && padre.checkVisibility()) partes.push(paso.currentNode.nodeValue ?? "");
  }
  for (const s of el.querySelectorAll("select")) if (s.checkVisibility()) partes.push(s.selectedOptions[0]?.text ?? "");
  // Con un espacio, «PM2.5» y el texto de al lado no se pegan; React parte una frase en varios nodos solo entre valores.
  return partes.join(" ");
}

const Lista = ({ siglas }: { siglas: Sigla[] }) => (
  <dl className="gap-x-8 text-sm leading-relaxed text-stone-800 sm:columns-2">
    {siglas.map((s) => (
      <div key={s.sigla} className="break-inside-avoid pb-1.5">
        <dt className="inline font-semibold text-stone-900">{s.sigla}, {s.nombre}. </dt>
        <dd className="inline">{s.significado}</dd>
      </div>
    ))}
  </dl>
);

type Lugar = { cuerpo: Element; rotulo: Element | null };

/**
 * Las siglas que se ven en la pantalla, con su significado. Van al comienzo del «Sustento técnico» del final o, si la pantalla no lo
 * tiene, en un desplegable propio. Se leen de lo que está a la vista, así que cambian con los filtros. Impreso salen todas al final.
 */
export function SiglasPantalla({ children }: { children: ReactNode }) {
  const pantalla = useRef<HTMLDivElement>(null);
  const [siglas, setSiglas] = useState<Sigla[]>([]);
  const [lugar, setLugar] = useState<Lugar | null>(null);
  useEffect(() => {
    const el = pantalla.current;
    if (!el) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const leer = () => {
      // El sustento de la pantalla es el último: los que están dentro de un resultado son solo de ese resultado.
      const cuerpo = [...el.querySelectorAll("[data-siglas]")].filter((x) => !x.closest("[data-resultado]") && x.closest("details")?.checkVisibility()).at(-1) ?? null;
      const details = cuerpo?.closest("details") ?? null;
      const nuevas = siglasDe(textoVisible(el, details));
      setSiglas((v) => (v.map((s) => s.sigla).join() === nuevas.map((s) => s.sigla).join() ? v : nuevas));
      setLugar((v) => (v?.cuerpo === cuerpo || (!v && !cuerpo) ? v : cuerpo && { cuerpo, rotulo: details!.querySelector("[data-siglas-rotulo]") }));
    };
    const pedir = () => {
      clearTimeout(espera);
      espera = setTimeout(leer, 300);
    };
    pedir();
    const cambios = new MutationObserver(pedir);
    cambios.observe(el, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden"] });
    // Abrir un desplegable o elegir en un filtro no cambia el contenido, solo lo que se ve.
    el.addEventListener("toggle", pedir, true);
    el.addEventListener("change", pedir);
    return () => {
      clearTimeout(espera);
      cambios.disconnect();
      el.removeEventListener("toggle", pedir, true);
      el.removeEventListener("change", pedir);
    };
  }, []);
  const hay = siglas.length > 0;
  return (
    <>
      <div ref={pantalla}>{children}</div>
      {hay && lugar && createPortal(
        <section className="mb-5 print:hidden">
          <h3 className="mb-1.5 text-sm font-semibold text-stone-900">Significado de las siglas de esta pantalla</h3>
          <Lista siglas={siglas} />
        </section>,
        lugar.cuerpo,
      )}
      {hay && lugar?.rotulo && createPortal(" y siglas de esta pantalla", lugar.rotulo)}
      {hay && !lugar && (
        <details className="group mt-4 rounded-md border border-stone-200 bg-white print:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-3 py-2 text-xs font-semibold text-cdmb-700 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
            Siglas de esta pantalla
            <ChevronDown className="ml-auto h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <div className="border-t border-stone-200 px-3 py-2.5"><Lista siglas={siglas} /></div>
        </details>
      )}
      {hay && (
        <section className="mt-4 hidden break-inside-avoid text-[10px] leading-snug print:block">
          <h2 className="font-semibold">Significado de las siglas</h2>
          <ul className="columns-2 gap-x-6">{siglas.map((s) => <li key={s.sigla} className="break-inside-avoid"><strong>{s.sigla}:</strong> {s.nombre}.</li>)}</ul>
        </section>
      )}
    </>
  );
}
