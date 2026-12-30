"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { siglasDe, type Sigla } from "@/lib/red-monitoreo-siglas";

/** Las siglas que se ven en la pantalla, con su significado al tocarlas. Se leen de lo que está a la vista, así que cambian con los filtros. Impreso salen todas al final. */
export function SiglasPantalla({ children }: { children: ReactNode }) {
  const pantalla = useRef<HTMLDivElement>(null);
  const [siglas, setSiglas] = useState<Sigla[]>([]);
  const [abierta, setAbierta] = useState<string | null>(null);
  useEffect(() => {
    const el = pantalla.current;
    if (!el) return;
    let espera: ReturnType<typeof setTimeout> | undefined;
    const leer = () => {
      const nuevas = siglasDe(el.innerText);
      setSiglas((v) => (v.map((s) => s.sigla).join() === nuevas.map((s) => s.sigla).join() ? v : nuevas));
    };
    const pedir = () => {
      clearTimeout(espera);
      espera = setTimeout(leer, 300);
    };
    leer();
    const cambios = new MutationObserver(pedir);
    cambios.observe(el, { childList: true, subtree: true, characterData: true });
    // Abrir un desplegable no cambia el contenido, solo lo que se ve.
    el.addEventListener("toggle", pedir, true);
    return () => {
      clearTimeout(espera);
      cambios.disconnect();
      el.removeEventListener("toggle", pedir, true);
    };
  }, []);
  const una = siglas.find((s) => s.sigla === abierta);
  return (
    <>
      {siglas.length > 0 && (
        <div data-guia="siglas" className="mb-3 rounded-md border border-stone-200 bg-white px-3 py-1.5 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-stone-700">Qué significa cada sigla</span>
            {siglas.map((s) => (
              <button key={s.sigla} type="button" aria-expanded={s === una} title={`${s.sigla}: ${s.nombre}`} onClick={() => setAbierta(s === una ? null : s.sigla)} className={`rounded px-1.5 py-0.5 text-xs font-medium ${s === una ? "bg-cdmb-200 text-cdmb-950" : "bg-stone-100 text-stone-800 hover:bg-cdmb-100"}`}>
                {s.sigla}
              </button>
            ))}
          </div>
          <p aria-live="polite" className={una ? "mt-1.5 border-t border-stone-200 pt-1.5 text-sm leading-relaxed text-stone-800" : "sr-only"}>
            {una && <><strong className="font-semibold text-stone-900">{una.sigla}, {una.nombre}.</strong> {una.significado}</>}
          </p>
        </div>
      )}
      <div ref={pantalla}>{children}</div>
      {siglas.length > 0 && (
        <section className="mt-4 hidden break-inside-avoid text-[10px] leading-snug print:block">
          <h2 className="font-semibold">Significado de las siglas</h2>
          <ul className="columns-2 gap-x-6">{siglas.map((s) => <li key={s.sigla} className="break-inside-avoid"><strong>{s.sigla}:</strong> {s.nombre}.</li>)}</ul>
        </section>
      )}
    </>
  );
}
