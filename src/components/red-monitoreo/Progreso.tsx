"use client";

import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { LoaderCircle } from "lucide-react";

const MODULO = "/red-monitoreo";
/** Una consulta más rápida que esto no necesita aviso. */
const DEMORA = 150;
/** Si la consulta falla o el navegador la cancela, el aviso no se queda en pantalla. */
const MAXIMO = 30_000;

/**
 * Aviso de que la consulta está en curso. Next conserva la pantalla anterior mientras llegan los datos cuando solo cambian
 * los filtros de la dirección (otra red, otra pestaña, otro periodo): sin el aviso parece que el menú no respondió.
 */
export function Progreso() {
  const ruta = usePathname();
  const filtros = useSearchParams().toString();
  const aqui = `${ruta}?${filtros}`;
  const [activo, setActivo] = useState(false);

  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined;
    const iniciar = () => {
      clearTimeout(espera);
      espera = setTimeout(() => setActivo(true), DEMORA);
    };
    const enlace = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (!a?.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      const u = new URL(a.href);
      if (u.origin !== location.origin || !u.pathname.startsWith(MODULO) || (u.pathname === location.pathname && u.search === location.search)) return;
      iniciar();
    };
    const formulario = (e: SubmitEvent) => {
      const f = e.target;
      if (f instanceof HTMLFormElement && !e.defaultPrevented && f.method === "get" && new URL(f.action).pathname.startsWith(MODULO)) iniciar();
    };
    document.addEventListener("click", enlace, true);
    document.addEventListener("submit", formulario);
    return () => {
      clearTimeout(espera);
      setActivo(false);
      document.removeEventListener("click", enlace, true);
      document.removeEventListener("submit", formulario);
    };
    // Al cambiar la dirección, los datos ya llegaron: se quita el aviso o se cancela si aún no había salido.
  }, [aqui]);

  useEffect(() => {
    if (!activo) return;
    const quitar = () => setActivo(false);
    const tope = setTimeout(quitar, MAXIMO);
    // Al volver con el botón «Atrás», el navegador muestra la página tal como quedó.
    window.addEventListener("pageshow", quitar);
    return () => {
      clearTimeout(tope);
      window.removeEventListener("pageshow", quitar);
    };
  }, [activo]);

  if (!activo) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[2000] print:hidden" role="status" data-progreso>
      <div className="h-1 overflow-hidden bg-cdmb-100">
        <div className="h-full w-1/3 bg-cdmb-600 motion-safe:animate-[progreso_1.1s_ease-in-out_infinite]" />
      </div>
      <p className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full border border-cdmb-300 bg-cdmb-100 px-4 py-2 text-sm font-medium text-cdmb-950 shadow-lg">
        <LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
        Consultando los datos
      </p>
    </div>
  );
}
