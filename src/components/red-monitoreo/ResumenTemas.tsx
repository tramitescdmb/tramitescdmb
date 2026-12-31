import { ArrowRight, ClipboardCheck } from "lucide-react";
import type { Tema } from "@/lib/red-monitoreo-resumen-temas";
import type { ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { TarjetaTablero } from "@/components/tablero";
import { Icono } from "@/components/red-monitoreo/iconos";

const COLOR = { alto: "#c81e1e", medio: "#f59e0b" };
const CON_SEGUIMIENTO = "md:grid-cols-[9rem_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_1.5rem]";
const SIN_SEGUIMIENTO = "md:grid-cols-[9rem_minmax(0,1.3fr)_minmax(0,1fr)_1.5rem]";

/** Resumen de la Ficha ambiental: los temas por fuera de la norma o de lo habitual, el sitio más crítico de cada uno y el seguimiento. */
export function ResumenTemas({ lugar, periodo, temas, pasado, alAbrir }: { /** El periodo elegido ya pasó: no se sugiere seguimiento con él. */ pasado?: boolean; lugar: string; periodo: string; temas: Tema[]; alAbrir: (v: ClaveVista) => void }) {
  const COLUMNAS = pasado ? SIN_SEGUIMIENTO : CON_SEGUIMIENTO;
  return (
    <TarjetaTablero icon={ClipboardCheck} titulo={`Situación por tema en ${lugar}`} descripcion={`${periodo[0].toUpperCase()}${periodo.slice(1)}. Al tocar un tema, el mapa muestra su sustento`} sinRelleno className="print:break-inside-auto!">
      {temas.length === 0 ? (
        <p className="px-5 py-6 text-sm text-stone-700">Sin temas por fuera de su objetivo o de lo habitual en el periodo.</p>
      ) : (
        <>
          <div className={`hidden gap-x-4 border-b border-stone-200 bg-stone-50 px-5 py-1.5 text-xs font-medium text-stone-600 md:grid ${COLUMNAS}`} aria-hidden><span>Tema</span><span>Resultado</span><span>Significado</span>{!pasado && <span>Seguimiento</span>}<span /></div>
          <ul className="divide-y divide-stone-200">
            {temas.map((a) => (
              <li key={a.vista}>
                <button type="button" onClick={() => alAbrir(a.vista)} className={`grid w-full gap-x-4 gap-y-1 border-l-4 py-2.5 pl-4 pr-5 text-left text-[13px] leading-snug text-stone-800 hover:bg-cdmb-50 md:items-center [print-color-adjust:exact] ${COLUMNAS}`} style={{ borderLeftColor: COLOR[a.nivel] }}>
                  <span className="flex items-center gap-2 text-sm font-semibold text-stone-900"><Icono de={a.tema} className="h-4 w-4 flex-none text-cdmb-600" />{a.tema}</span>
                  <span><strong className="block text-xl font-semibold leading-tight tabular-nums text-stone-900">{a.cifra}</strong><span className="block text-xs text-stone-600">{a.situacion}</span><span className="mt-1 block">{a.critico}.</span></span>
                  <span><span className="font-semibold md:hidden">Significado. </span>{a.significado}</span>
                  {!pasado && <span><span className="font-semibold md:hidden">Seguimiento. </span>{a.accion}</span>}
                  <ArrowRight className="hidden h-4 w-4 text-cdmb-700 md:block print:hidden" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
          <p className="flex flex-wrap gap-x-5 gap-y-1 border-t border-stone-200 px-5 py-2 text-xs text-stone-600">
            <span className="flex items-center gap-1.5"><span className="h-3 w-1 [print-color-adjust:exact]" style={{ backgroundColor: COLOR.alto }} aria-hidden />Por fuera de la norma o del objetivo de calidad</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-1 [print-color-adjust:exact]" style={{ backgroundColor: COLOR.medio }} aria-hidden />Requiere seguimiento</span>
            <span>{pasado ? "Las cifras corresponden a un periodo pasado. Las visitas se programan con los últimos datos." : "Estos resultados orientan la prioridad de las visitas. El origen de cada situación se determina en campo."}</span>
          </p>
        </>
      )}
    </TarjetaTablero>
  );
}
