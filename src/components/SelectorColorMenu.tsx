"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { IconCheck, IconPalette } from "@tabler/icons-react";
import { COOKIE_TEMA_MENU, TEMAS_MENU, temaMenuValido, type TemaMenu } from "@/lib/tema-menu";
import { PALETAS_SGDEA, paletaSgdeaValida, productoDeRuta, type PaletaSgdea } from "@/lib/tema-sgdea";

/** Aplica el color al instante (atributo en <html>) y lo recuerda un año en este navegador. */
function aplicarTema(id: TemaMenu) {
  document.documentElement.dataset.temaMenu = id;
  const segura = location.protocol === "https:" ? "; secure" : "";
  document.cookie = `${COOKIE_TEMA_MENU}=${id}; path=/; max-age=31536000; samesite=lax${segura}`;
  // También queda en el perfil de la persona (panel de accesibilidad).
  window.dispatchEvent(new CustomEvent("preferencias:tema", { detail: { tema: id } }));
}

/** En el SGDEA: cambia al instante sus colores (menú, botones, tipografía) y los guarda en el perfil. */
function aplicarPaletaSgdea(id: PaletaSgdea) {
  document.documentElement.dataset.paletaSgdea = id;
  window.dispatchEvent(new CustomEvent("preferencias:paleta-sgdea", { detail: { paleta: id } }));
}

type Opcion = { id: string; nombre: string; muestra: string; acento: string };

/**
 * Botón «Color del menú» con una paleta corta. En el SGDEA, que tiene identidad propia, ofrece en cambio
 * los colores del SGDEA (la primera vez se ve la paleta de la entidad). Solo cambia la apariencia de la barra lateral;
 * no recarga la página ni consulta el servidor.
 */
export function SelectorColorMenu({ colapsado = false, abreHacia = "arriba" }: { colapsado?: boolean; abreHacia?: "arriba" | "derecha" }) {
  const [abierto, setAbierto] = useState(false);
  const [actual, setActual] = useState<string>("verde");
  const [vista, setVista] = useState<string | null>(null);
  const enSgdea = productoDeRuta(usePathname() ?? "") === "sgdea";
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  function escoger(id: string) {
    if (enSgdea && paletaSgdeaValida(id)) aplicarPaletaSgdea(id);
    else aplicarTema(id as TemaMenu);
    setActual(id);
    setVista(null);
    setAbierto(false);
  }

  const titulo = enSgdea ? "Colores del SGDEA" : "Color del menú";
  const opciones: readonly Opcion[] = enSgdea ? PALETAS_SGDEA : TEMAS_MENU;

  const posicion = abreHacia === "derecha" ? "bottom-0 left-full ml-2" : "bottom-full right-0 mb-2";

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        onClick={() => {
          const html = document.documentElement;
          setActual(enSgdea ? html.dataset.paletaSgdea ?? "" : temaMenuValido(html.dataset.temaMenu));
          setAbierto((v) => !v);
        }}
        aria-expanded={abierto}
        aria-label={titulo}
        title={titulo}
        className={`flex items-center justify-center rounded-md text-white/75 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-lateral-acento ${
          colapsado ? "h-9 w-9" : "h-8 w-8"
        }`}
      >
        <IconPalette className="h-[18px] w-[18px]" stroke={1.75} aria-hidden />
      </button>

      {abierto && (
        <div role="group" aria-label={titulo} className={`absolute z-50 w-[13.5rem] rounded-lg border border-stone-200 bg-white p-2.5 text-stone-800 shadow-soft-lg ${posicion}`}>
          <p className="pb-2 text-[11px] font-semibold uppercase tracking-wider text-stone-500">{titulo}</p>
          {/* Muestras compactas: el nombre se lee al pasar el cursor (o con el foco) y el de la elegida queda abajo. */}
          <ul className="grid grid-cols-5 gap-1.5">
            {opciones.map((t) => {
              const elegido = t.id === actual;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    aria-pressed={elegido}
                    aria-label={t.nombre}
                    title={t.nombre}
                    onClick={() => escoger(t.id)}
                    onMouseEnter={() => setVista(t.nombre)}
                    onMouseLeave={() => setVista(null)}
                    onFocus={() => setVista(t.nombre)}
                    onBlur={() => setVista(null)}
                    className={`relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-full ring-1 ring-black/10 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-800 ${
                      elegido ? "ring-2 ring-stone-800 ring-offset-2" : "hover:scale-110"
                    }`}
                    style={{ backgroundColor: t.muestra }}
                  >
                    <span className="absolute bottom-0 right-0 h-3 w-3 rounded-tl-full" style={{ backgroundColor: t.acento }} aria-hidden />
                    {elegido && <IconCheck className="relative h-4 w-4 text-white drop-shadow" stroke={2.5} aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 border-t border-stone-100 pt-2 text-[12.5px] leading-snug font-medium text-stone-700" aria-live="polite">
            {vista ?? opciones.find((t) => t.id === actual)?.nombre ?? ""}
            {!vista && actual === "verde" && !enSgdea && <span className="block text-[11px] font-normal text-stone-500">Predeterminado</span>}
          </p>
        </div>
      )}
    </div>
  );
}
