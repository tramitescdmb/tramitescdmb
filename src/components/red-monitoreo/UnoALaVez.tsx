"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, ChevronDown } from "lucide-react";
import { Icono } from "@/components/red-monitoreo/iconos";

export type Resultado = { nombre: string; icono?: string; /** Tema que reúne varios en la lista: solo se despliega el del elegido. */ grupo?: string; contenido: ReactNode };

/**
 * Muchos resultados sin una página larga: la lista a un lado y el elegido al otro. Un enlace a un ancla de adentro abre el resultado
 * que la contiene. Al repetir la consulta se conserva el elegido. Impreso salen todos. El rótulo distingue lo que se recuerda de cada
 * pantalla: no se repite entre pantallas con listas distintas.
 */
export function UnoALaVez({ rotulo, resultados, mando, soloElegido = false }: { rotulo: string; resultados: Resultado[]; /** Quien abre un resultado desde otra parte de la pantalla lleva la cuenta del elegido. */ mando?: { elegido: string; alElegir: (nombre: string) => void }; /** No arma los demás ni los imprime. */ soloElegido?: boolean }) {
  const [propio, setPropio] = useState(resultados[0]?.nombre);
  const mandado = mando !== undefined;
  const pedido = mando?.elegido ?? propio;
  const caja = useRef<HTMLDivElement>(null);
  const actual = Math.max(0, resultados.findIndex((r) => r.nombre === pedido));
  const clave = `red-resultado:${rotulo}`;

  const grupo = resultados[actual]?.grupo;
  const grupos = [...Map.groupBy(resultados, (r) => r.grupo)];

  const elegir = (nombre: string) => {
    if (mando) mando.alElegir(nombre);
    else setPropio(nombre);
    try {
      if (!mando) sessionStorage.setItem(clave, nombre);
    } catch {}
    if ((caja.current?.getBoundingClientRect().top ?? 0) < 0) caja.current?.scrollIntoView();
  };

  useEffect(() => {
    if (mandado) return;
    const abrir = () => {
      const ancla = window.location.hash && document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      const nombre = ancla && caja.current?.contains(ancla) ? ancla.closest<HTMLElement>("[data-resultado]")?.dataset.resultado : undefined;
      if (nombre) {
        setPropio(nombre);
        requestAnimationFrame(() => caja.current?.scrollIntoView());
      }
      return Boolean(nombre);
    };
    if (!abrir()) {
      try {
        const guardado = sessionStorage.getItem(clave);
        if (guardado) setPropio(guardado);
      } catch {}
    }
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, [clave, mandado]);

  const mover = (i: number, atras: boolean) =>
    resultados[i] && (
      <button type="button" onClick={() => elegir(resultados[i].nombre)} className={`inline-flex min-w-0 items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-2 text-left text-sm font-medium text-cdmb-700 hover:bg-cdmb-50 ${atras ? "" : "ml-auto"}`}>
        {atras && <ArrowLeft className="h-4 w-4 flex-none" aria-hidden />}
        {resultados[i].nombre}
        {!atras && <ArrowRight className="h-4 w-4 flex-none" aria-hidden />}
      </button>
    );

  const opciones = (rs: Resultado[]) => rs.map((r) => <option key={r.nombre}>{r.nombre}</option>);
  const botones = (rs: Resultado[]) => (
    <ul className="space-y-0.5">
      {rs.map((r) => {
        const activo = r === resultados[actual];
        return (
          <li key={r.nombre}>
            <button type="button" aria-current={activo ? "true" : undefined} onClick={() => elegir(r.nombre)} className={`flex w-full items-start gap-2 rounded px-2 py-1.5 text-left text-[13px] leading-snug ${activo ? "bg-cdmb-200 font-medium text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>
              <Icono de={r.icono ?? r.nombre} className="mt-0.5 h-4 w-4 text-cdmb-700" />
              {r.nombre}
            </button>
          </li>
        );
      })}
    </ul>
  );
  /** Un enlace de adentro que apunta a otro resultado lo abre, aunque la dirección ya sea esa. */
  const alTocar = (e: MouseEvent<HTMLDivElement>) => {
    const enlace = (e.target as Element).closest<HTMLAnchorElement>('a[href*="#"]');
    if (!enlace || enlace.pathname !== window.location.pathname) return;
    const nombre = document.getElementById(decodeURIComponent(enlace.hash.slice(1)))?.closest<HTMLElement>("[data-resultado]")?.dataset.resultado;
    if (nombre) elegir(nombre);
  };

  return (
    <div ref={caja} onClick={alTocar} className="scroll-mt-4 gap-5 lg:grid lg:grid-cols-[14.5rem_minmax(0,1fr)] lg:items-start print:block">
      <nav aria-label={rotulo} data-guia="lista" className="mb-3 rounded-md border border-stone-200 bg-white p-2 lg:sticky lg:top-4 lg:mb-0 print:hidden">
        <label className="block text-xs font-semibold text-stone-600 lg:hidden">
          {rotulo}
          <select value={resultados[actual]?.nombre} onChange={(e) => elegir(e.target.value)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900">
            {grupos.map(([g, rs]) => (g ? <optgroup key={g} label={g}>{opciones(rs)}</optgroup> : opciones(rs)))}
          </select>
        </label>
        <p className="hidden px-2 pb-1.5 pt-1 text-xs font-semibold text-stone-600 lg:block">{rotulo}</p>
        <div className="hidden space-y-0.5 lg:block">
          {grupos.map(([g, rs]) =>
            g ? (
              <div key={g}>
                <button type="button" aria-expanded={g === grupo} onClick={() => g !== grupo && elegir(rs[0].nombre)} className="flex w-full items-center justify-between gap-2 rounded px-2 py-2 text-left text-[13px] font-semibold leading-snug text-stone-900 hover:bg-stone-100">
                  {g}
                  <ChevronDown className={`h-4 w-4 flex-none text-stone-500 ${g === grupo ? "" : "-rotate-90"}`} aria-hidden />
                </button>
                {g === grupo && <div className="mb-2 ml-2 border-l border-stone-200 pl-1">{botones(rs)}</div>}
              </div>
            ) : (
              <div key="sin-grupo">{botones(rs)}</div>
            ),
          )}
        </div>
      </nav>
      <div className="min-w-0" data-guia="resultado">
        {resultados.map((r, i) => (soloElegido && i !== actual ? null : (
          <div key={r.nombre} data-resultado={r.nombre} className={i === actual ? "print:mb-5" : "hidden print:mb-5 print:block"}>
            {r.contenido}
          </div>
        )))}
        <div className="mt-3 flex flex-wrap justify-between gap-2 print:hidden">
          {mover(actual - 1, true)}
          {mover(actual + 1, false)}
        </div>
      </div>
    </div>
  );
}
