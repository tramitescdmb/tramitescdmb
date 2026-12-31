"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppWindow, ArrowLeft, ArrowRight, Footprints, Hand, LayoutList, X } from "lucide-react";
import type { Capacidad } from "@/lib/asistente/guias";
import { claveGuia, exigeRuta, GUIAS_PANTALLA, recorridoMenu, selector, type Paso } from "@/lib/red-monitoreo-guia-pasos";

const VISTA = "red-guia-pasos";
const AIRE = 6;
const MENU = "menu";
type Marco = { x: number; y: number; ancho: number; alto: number };

const OPCION = "flex w-full items-start gap-2.5 rounded-md border border-cdmb-300 bg-cdmb-50 px-3 py-2 text-left text-sm leading-snug hover:border-cdmb-600 hover:bg-cdmb-100";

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
 * Botón «Guía paso a paso» del encabezado. Ofrece dos: el recorrido por el menú, con lo que hay en cada sección, y la guía de la
 * pantalla abierta. Oscurece la pantalla, deja a la vista un control por vez y dice para qué sirve y qué
 * hacer. El control señalado se puede usar sin salir de la guía; si lleva a otra pantalla, la guía sigue en ella.
 * La primera vez se ofrece sola.
 */
export function GuiaPasos({ capacidades }: { capacidades: Capacidad[] }) {
  const ruta = usePathname();
  const vista = useSearchParams().get("vista");
  const router = useRouter();
  const pantalla = claveGuia(ruta, vista);
  const permisos = capacidades.join();
  const menu = useMemo(() => recorridoMenu((c) => permisos.split(",").includes(c)), [permisos]);
  const [porMenu, setPorMenu] = useState(false);
  const clave = porMenu ? MENU : pantalla;
  const guia = porMenu ? menu : GUIAS_PANTALLA[pantalla];
  const [activa, setActiva] = useState(false);
  /** Las dos guías por escoger: solas la primera vez, o debajo del botón. */
  const [opciones, setOpciones] = useState<"no" | "primera" | "boton">("no");
  const [en, setEn] = useState({ clave, i: 0 });
  /** Los pasos cuyo control está en la pantalla. */
  const [presentes, setPresentes] = useState<number[]>([]);
  const [marco, setMarco] = useState<Marco | null>(null);
  const [lugar, setLugar] = useState({ left: 12, top: 12 });
  const cuadro = useRef<HTMLDivElement>(null);
  const seguir = useRef<HTMLButtonElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const zona = useRef<HTMLDivElement>(null);

  const pedido = en.clave === clave ? en.i : 0;
  const actual = presentes.find((i) => i >= pedido) ?? presentes.at(-1);
  const paso = actual === undefined ? undefined : guia?.pasos[actual];
  const numero = actual === undefined ? 0 : presentes.indexOf(actual);
  const ultimo = numero === presentes.length - 1;
  const exige = guia?.sigue && exigeRuta(guia.sigue);
  const permitida = guia?.sigue && (!exige || capacidades.includes(exige)) ? guia.sigue : undefined;

  const recordar = () => {
    try {
      localStorage.setItem(VISTA, "1");
    } catch {}
    setOpciones("no");
  };
  const empezar = (porElMenu: boolean) => {
    recordar();
    setPorMenu(porElMenu);
    setEn({ clave: porElMenu ? MENU : pantalla, i: 0 });
    setPresentes([]);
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
        if (!localStorage.getItem(VISTA)) setOpciones((a) => (a === "no" ? "primera" : a));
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

  useEffect(() => {
    if (opciones !== "boton") return;
    const cerrarOpciones = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !zona.current?.contains(e.target as Node)) setOpciones("no");
    };
    window.addEventListener("keydown", cerrarOpciones);
    window.addEventListener("pointerdown", cerrarOpciones);
    return () => {
      window.removeEventListener("keydown", cerrarOpciones);
      window.removeEventListener("pointerdown", cerrarOpciones);
    };
  }, [opciones]);

  const deEstaPantalla = GUIAS_PANTALLA[pantalla];
  const escoger = (
    <div className="mt-2 grid gap-2">
      <button type="button" onClick={() => empezar(true)} className={OPCION}>
        <LayoutList className="mt-0.5 h-5 w-5 flex-none text-cdmb-700" aria-hidden />
        <span><span className="block font-semibold text-stone-900">Contenido de cada sección</span><span className="block text-stone-600">Recorre el menú y describe el contenido de cada opción.</span></span>
      </button>
      {deEstaPantalla && (
        <button type="button" onClick={() => empezar(false)} className={OPCION}>
          <AppWindow className="mt-0.5 h-5 w-5 flex-none text-cdmb-700" aria-hidden />
          <span><span className="block font-semibold text-stone-900">Esta pantalla: {deEstaPantalla.nombre}</span><span className="block text-stone-600">Describe el contenido y la utilidad de cada parte.</span></span>
        </button>
      )}
    </div>
  );
  const ir = (i: number) => setEn({ clave, i });
  const sombra = "fixed z-[3000] bg-stone-950/60 print:hidden";
  return (
    <>
      <div ref={zona} className="relative">
        <button ref={boton} type="button" onClick={() => setOpciones(opciones === "boton" ? "no" : "boton")} aria-expanded={opciones === "boton"} title="Guía paso a paso" className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-2.5 py-1.5 text-cdmb-950 hover:bg-cdmb-300">
          <Footprints className="h-4 w-4" aria-hidden />
          <span className="sr-only sm:not-sr-only">Guía paso a paso</span>
        </button>
        {opciones === "boton" && (
          <div role="dialog" aria-label="Guía paso a paso" className="absolute left-0 top-full z-[1500] mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-cdmb-600 bg-white p-3 shadow-xl">
            <p className="text-sm font-semibold text-stone-900">Elija una guía</p>
            {escoger}
          </div>
        )}
      </div>
      {opciones === "primera" && !activa && createPortal(
        <div role="dialog" aria-label="Guía paso a paso" className="fixed inset-x-0 bottom-0 z-[1500] flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-cdmb-600 bg-white px-4 py-1.5 text-sm shadow-lg print:hidden">
          <p className="flex items-center gap-2 font-semibold text-stone-900"><Footprints className="h-4 w-4 text-cdmb-600" aria-hidden />Guía paso a paso</p>
          <button type="button" onClick={() => empezar(true)} className="rounded-md px-2 py-1.5 font-medium text-cdmb-700 hover:bg-cdmb-50 hover:underline">Contenido de cada sección</button>
          {deEstaPantalla && <button type="button" onClick={() => empezar(false)} className="rounded-md px-2 py-1.5 font-medium text-cdmb-700 hover:bg-cdmb-50 hover:underline">Esta pantalla</button>}
          <button type="button" onClick={recordar} className="ml-auto rounded-md px-2 py-1.5 text-sm font-medium text-stone-600 hover:bg-stone-100">Ahora no</button>
        </div>,
        document.body,
      )}
      {activa && guia && marco && paso && createPortal(
        <>
          {/* Cuatro franjas alrededor del control: lo de adentro se puede tocar. */}
          <div className={sombra} style={{ left: 0, right: 0, top: 0, height: Math.max(0, marco.y) }} />
          <div className={sombra} style={{ left: 0, right: 0, top: marco.y + marco.alto, bottom: 0 }} />
          <div className={sombra} style={{ left: 0, top: marco.y, width: Math.max(0, marco.x), height: marco.alto }} />
          <div className={sombra} style={{ left: marco.x + marco.ancho, right: 0, top: marco.y, height: marco.alto }} />
          <div className="pointer-events-none fixed z-[3001] rounded-md border-[3px] border-cdmb-300 print:hidden" style={{ left: marco.x, top: marco.y, width: marco.ancho, height: marco.alto }} />
          <div ref={cuadro} role="dialog" aria-label={`Guía de ${guia.nombre}`} aria-live="polite" className="fixed z-[3002] w-[22rem] max-h-[calc(100dvh-1.5rem)] max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-lg border border-stone-200 bg-white p-4 shadow-2xl print:hidden" style={lugar}>
            <div className="flex items-start justify-between gap-3">
              <p className="text-xs font-medium text-cdmb-700">{guia.nombre}: paso {numero + 1} de {presentes.length}</p>
              <button type="button" onClick={cerrar} aria-label="Cerrar la guía" title="Cerrar la guía" className="-mr-1 -mt-1 rounded p-1 text-stone-500 hover:bg-stone-100 hover:text-stone-900"><X className="h-4 w-4" aria-hidden /></button>
            </div>
            <h2 className="mt-0.5 text-base font-semibold text-stone-900">{paso.titulo}</h2>
            <p className="mt-1 text-sm leading-relaxed text-stone-700">{paso.texto}</p>
            {paso.encuentra && paso.encuentra.length > 0 && (
              <ul className="mt-2 space-y-1.5 border-l-2 border-cdmb-300 pl-3 text-sm leading-snug text-stone-700">
                {paso.encuentra.map(([nombre, que]) => (
                  <li key={nombre}><strong className="font-semibold text-stone-900">{nombre}:</strong> {que}</li>
                ))}
              </ul>
            )}
            {paso.haga && <p className="mt-2 flex items-start gap-2 rounded-md bg-cdmb-50 px-2.5 py-2 text-sm font-medium text-cdmb-900"><Hand className="mt-0.5 h-4 w-4 flex-none" aria-hidden />{paso.haga}</p>}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              {numero > 0 ? (
                <button type="button" onClick={() => ir(presentes[numero - 1])} className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100"><ArrowLeft className="h-4 w-4" aria-hidden />Anterior</button>
              ) : <span />}
              {!ultimo ? (
                <button ref={seguir} type="button" onClick={() => ir(presentes[numero + 1])} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Siguiente<ArrowRight className="h-4 w-4" aria-hidden /></button>
              ) : (
                <span className="flex flex-wrap justify-end gap-2">
                  <button ref={permitida || porMenu ? undefined : seguir} type="button" onClick={cerrar} className="rounded-md border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">Terminar</button>
                  {porMenu && deEstaPantalla && <button ref={seguir} type="button" onClick={() => empezar(false)} className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">Guía de esta pantalla<ArrowRight className="h-4 w-4" aria-hidden /></button>}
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
