"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Footprints, Hand, X } from "lucide-react";
import { claveGuia, GUIAS_PANTALLA, selector, type Paso } from "@/lib/red-monitoreo-guia-pasos";

const VISTA = "red-guia-pasos";
const AIRE = 6;
type Marco = { x: number; y: number; ancho: number; alto: number };

/** El control que señala un paso, si está a la vista en la pantalla. */
const buscar = (p: Paso) => [...document.querySelectorAll<HTMLElement>(selector(p.en))].find((e) => e.getClientRects().length > 0) ?? null;

/** Dónde va el cuadro: debajo del control, encima, a un lado o, si el control llena la pantalla, dentro de él. */
function ubicar(m: Marco, ancho: number, alto: number) {
  const [vw, vh, sep] = [document.documentElement.clientWidth, window.innerHeight, 14];
  const dentro = (v: number, tope: number) => Math.max(12, Math.min(v, tope - 12));
  const izquierda = dentro(m.x, vw - ancho);
  if (m.y + m.alto + sep + alto < vh - 12) return { left: izquierda, top: Math.max(12, m.y + m.alto + sep) };
  if (m.y - sep - alto > 12) return { left: izquierda, top: m.y - sep - alto };
  if (m.x - sep - ancho > 12) return { left: m.x - sep - ancho, top: dentro(m.y, vh - alto) };
  if (m.x + m.ancho + sep + ancho < vw - 12) return { left: m.x + m.ancho + sep, top: dentro(m.y, vh - alto) };
  return { left: dentro(m.x + m.ancho - ancho - 12, vw - ancho), top: dentro(vh, vh - alto) };
}

/**
 * Botón «Guía paso a paso» del encabezado. Oscurece la pantalla, deja a la vista un control por vez y dice para qué sirve y qué
 * hacer. El control señalado se puede usar sin salir de la guía; si lleva a otra pantalla, la guía sigue en ella.
 * La primera vez se ofrece sola.
 */
export function GuiaPasos({ mineria, informes }: { mineria: boolean; informes: boolean }) {
  const ruta = usePathname();
  const vista = useSearchParams().get("vista");
  const router = useRouter();
  const clave = claveGuia(ruta, vista);
  const guia = GUIAS_PANTALLA[clave];
  const [activa, setActiva] = useState(false);
  const [ofrecer, setOfrecer] = useState(false);
  const [en, setEn] = useState({ clave, i: 0 });
  /** Los pasos cuyo control está en la pantalla. */
  const [presentes, setPresentes] = useState<number[]>([]);
  const [marco, setMarco] = useState<Marco | null>(null);
  const [lugar, setLugar] = useState({ left: 12, top: 12 });
  const cuadro = useRef<HTMLDivElement>(null);
  const seguir = useRef<HTMLButtonElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  const pedido = en.clave === clave ? en.i : 0;
  const actual = presentes.find((i) => i >= pedido) ?? presentes.at(-1);
  const paso = actual === undefined ? undefined : guia?.pasos[actual];
  const numero = actual === undefined ? 0 : presentes.indexOf(actual);
  const ultimo = numero === presentes.length - 1;
  const permitida = guia?.sigue && !(guia.sigue.startsWith("/red-monitoreo/mineria") && !mineria) && !(guia.sigue.startsWith("/red-monitoreo/informes") && !informes) ? guia.sigue : undefined;

  const recordar = () => {
    try {
      localStorage.setItem(VISTA, "1");
    } catch {}
    setOfrecer(false);
  };
  const empezar = () => {
    recordar();
    setEn({ clave, i: 0 });
    setActiva(true);
  };
  const cerrar = useCallback(() => {
    setActiva(false);
    setMarco(null);
    setPresentes([]);
    boton.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const espera = setTimeout(() => {
      try {
        if (!localStorage.getItem(VISTA)) setOfrecer(true);
      } catch {}
    }, 1200);
    return () => clearTimeout(espera);
  }, []);

  // Sigue al control mientras la página se desplaza, carga o cambia de tamaño.
  useEffect(() => {
    if (!activa || !guia) return;
    let cuadroDeAnimacion = 0;
    const medir = () => {
      const hay = guia.pasos.flatMap((p, i) => (buscar(p) ? [i] : []));
      setPresentes((a) => (a.join() === hay.join() ? a : hay));
      const i = hay.find((x) => x >= pedido) ?? hay.at(-1);
      const r = i === undefined ? null : buscar(guia.pasos[i])!.getBoundingClientRect();
      setMarco((a) => {
        if (!r) return null;
        const n = { x: r.left - AIRE, y: r.top - AIRE, ancho: r.width + 2 * AIRE, alto: r.height + 2 * AIRE };
        return a && a.x === n.x && a.y === n.y && a.ancho === n.ancho && a.alto === n.alto ? a : n;
      });
      cuadroDeAnimacion = requestAnimationFrame(medir);
    };
    medir();
    return () => cancelAnimationFrame(cuadroDeAnimacion);
  }, [activa, guia, pedido]);

  // Al cambiar de paso lleva la pantalla hasta el control.
  useEffect(() => {
    const control = activa && paso ? buscar(paso) : null;
    if (!control) return;
    const r = control.getBoundingClientRect();
    const espacio = window.innerHeight - r.height;
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - (espacio > 260 ? Math.min(espacio / 3, 160) : 24)), behavior: suave ? "smooth" : "instant" });
    seguir.current?.focus({ preventScroll: true });
  }, [activa, paso]);

  useLayoutEffect(() => {
    if (!marco || !cuadro.current) return;
    const n = ubicar(marco, cuadro.current.offsetWidth, cuadro.current.offsetHeight);
    setLugar((a) => (a.left === n.left && a.top === n.top ? a : n));
  }, [marco, paso]);

  useEffect(() => {
    if (!activa) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [activa, cerrar]);

  if (!guia) return null;
  const ir = (i: number) => setEn({ clave, i });
  const sombra = "fixed z-[3000] bg-stone-950/60 print:hidden";
  return (
    <>
      <button ref={boton} type="button" onClick={empezar} title="Guía paso a paso de esta pantalla" className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-2.5 py-1.5 text-cdmb-950 hover:bg-cdmb-300">
        <Footprints className="h-4 w-4" aria-hidden />
        <span className="sr-only sm:not-sr-only">Guía paso a paso</span>
      </button>
      {ofrecer && !activa && createPortal(
        <div role="dialog" aria-label="Guía paso a paso" className="fixed inset-x-3 bottom-3 z-[1500] rounded-lg border border-cdmb-600 bg-white p-4 shadow-xl sm:inset-x-auto sm:left-5 sm:bottom-5 sm:w-80 print:hidden">
          <p className="flex items-center gap-2 text-base font-semibold text-stone-900"><Footprints className="h-5 w-5 text-cdmb-600" aria-hidden />Guía paso a paso</p>
          <p className="mt-1 text-sm leading-relaxed text-stone-700">Señala cada parte de la pantalla y dice para qué sirve y qué tocar.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={empezar} className="rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Empezar</button>
            <button type="button" onClick={recordar} className="rounded-md px-3 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">Ahora no</button>
          </div>
        </div>,
        document.body,
      )}
      {activa && marco && paso && createPortal(
        <>
          {/* Cuatro franjas alrededor del control: lo de adentro se puede tocar. */}
          <div className={sombra} style={{ left: 0, right: 0, top: 0, height: Math.max(0, marco.y) }} />
          <div className={sombra} style={{ left: 0, right: 0, top: marco.y + marco.alto, bottom: 0 }} />
          <div className={sombra} style={{ left: 0, top: marco.y, width: Math.max(0, marco.x), height: marco.alto }} />
          <div className={sombra} style={{ left: marco.x + marco.ancho, right: 0, top: marco.y, height: marco.alto }} />
          <div className="pointer-events-none fixed z-[3001] rounded-md border-[3px] border-cdmb-300 print:hidden" style={{ left: marco.x, top: marco.y, width: marco.ancho, height: marco.alto }} />
          <div ref={cuadro} role="dialog" aria-label={`Guía de ${guia.nombre}`} aria-live="polite" className="fixed z-[3002] w-[22rem] max-w-[calc(100vw-1.5rem)] rounded-lg border border-stone-200 bg-white p-4 shadow-2xl print:hidden" style={lugar}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-medium text-cdmb-700">{guia.nombre}: paso {numero + 1} de {presentes.length}</p>
              <button type="button" onClick={cerrar} aria-label="Cerrar la guía" title="Cerrar la guía" className="-mr-1 -mt-1 rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900"><X className="h-4 w-4" aria-hidden /></button>
            </div>
            <h2 className="mt-0.5 text-base font-semibold text-stone-900">{paso.titulo}</h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-700">{paso.texto}</p>
            {paso.haga && <p className="mt-2 flex items-start gap-2 rounded-md bg-cdmb-50 px-2.5 py-2 text-sm font-medium text-cdmb-900"><Hand className="mt-0.5 h-4 w-4 flex-none" aria-hidden />{paso.haga}</p>}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {numero > 0 ? (
                <button type="button" onClick={() => ir(presentes[numero - 1])} className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"><ArrowLeft className="h-4 w-4" aria-hidden />Anterior</button>
              ) : <span />}
              {!ultimo ? (
                <button ref={seguir} type="button" onClick={() => ir(presentes[numero + 1])} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Siguiente<ArrowRight className="h-4 w-4" aria-hidden /></button>
              ) : (
                <span className="flex flex-wrap justify-end gap-2">
                  <button ref={permitida ? undefined : seguir} type="button" onClick={cerrar} className="rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">Terminar</button>
                  {permitida && <button ref={seguir} type="button" onClick={() => router.push(permitida)} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Ir a {GUIAS_PANTALLA[permitida].nombre}<ArrowRight className="h-4 w-4" aria-hidden /></button>}
                </span>
              )}
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
