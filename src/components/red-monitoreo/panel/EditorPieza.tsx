"use client";

import { useEffect, useRef } from "react";
import { AreaChart, ChartColumn, ChartColumnStacked, ChartLine, ChartScatter, Gauge, Grid3x3, Hash, ListOrdered, MapPin, Type, X, type LucideIcon } from "lucide-react";
import { REDES, type Rango, type Red } from "@/lib/red-monitoreo";
import { DIMENSIONES, medidasPara, nombreMedida, PIEZAS, REPARTOS, type Dimension, type Medida, type Pieza, type TipoPieza } from "@/lib/red-monitoreo-panel";
import type { ParametroPanel } from "@/lib/red-monitoreo-panel-datos";
import { tituloPieza } from "@/components/red-monitoreo/panel/PiezaPanel";

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900";
const ROTULO = "block text-xs font-medium text-stone-600";
const ICONO: Record<TipoPieza, LucideIcon> = { cifra: Hash, medidor: Gauge, lineas: ChartLine, areas: AreaChart, columnas: ChartColumn, barras: ListOrdered, apiladas: ChartColumnStacked, matriz: Grid3x3, mapa: MapPin, dispersion: ChartScatter, texto: Type };

/** Deja la pieza en algo que se pueda dibujar: si lo elegido ya no aplica, pasa a lo usual. */
export function ajustar(z: Pieza, parametros: Map<string, ParametroPanel>): Pieza {
  const p = parametros.get(`${z.red}|${z.parametro}`);
  const por = REPARTOS[z.tipo].includes(z.por!) ? z.por : REPARTOS[z.tipo][0];
  const medidas = p ? medidasPara(z.tipo, por, p, p.continua) : [];
  return { ...z, por, medida: medidas.includes(z.medida) ? z.medida : "usual" };
}

function SelectorParametro({ rotulo, valor, parametros, rango, cambiar }: { rotulo: string; valor: string; parametros: Map<string, ParametroPanel>; rango: Rango; cambiar: (p: ParametroPanel) => void }) {
  return (
    <label className={ROTULO}>
      {rotulo}
      <select value={valor} onChange={(e) => cambiar(parametros.get(e.target.value)!)} className={CAMPO}>
        {!parametros.has(valor) && <option value={valor}>Elija uno</option>}
        {(Object.keys(REDES) as Red[]).map((red) => (
          <optgroup key={red} label={REDES[red].nombre}>
            {[...parametros.values()].filter((p) => p.red === red).map((p) => {
              const hay = p.disponible.desde <= rango.hasta && p.disponible.hasta >= rango.desde;
              return (
                <option key={p.codigo} value={`${red}|${p.codigo}`} disabled={!hay}>
                  {p.nombre}
                  {hay ? "" : " (sin datos en el periodo)"}
                </option>
              );
            })}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** Ventana lateral: cada cambio se ve de una vez en el tablero. */
export function EditorPieza({ z, paginas, parametros, rango, cambiar, cerrar }: { z: Pieza; paginas: { id: string; nombre: string; piezas: Pieza[] }[]; parametros: Map<string, ParametroPanel>; rango: Rango; cambiar: (z: Pieza) => void; cerrar: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    caja.current?.focus();
    const escape = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [cerrar]);
  const p = parametros.get(`${z.red}|${z.parametro}`);
  const p2 = parametros.get(`${z.red2}|${z.parametro2}`);
  const poner = (parte: Partial<Pieza>) => cambiar(ajustar({ ...z, ...parte }, parametros));
  const medidas = p ? medidasPara(z.tipo, z.por, p, p.continua) : [];
  return (
    <div ref={caja} tabIndex={-1} style={{ margin: 0 }} role="dialog" aria-label="Editar pieza" className="fixed inset-y-0 right-0 z-[1100] flex w-96 max-w-full flex-col border-l border-stone-200 bg-white shadow-xl outline-none print:hidden">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
        <h2 className="font-semibold text-stone-900">Editar pieza</h2>
        <button type="button" onClick={cerrar} aria-label="Cerrar" className="rounded p-1 text-stone-500 hover:bg-stone-100">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div role="radiogroup" aria-label="Tipo de pieza" className="grid grid-cols-3 gap-2">
          {(Object.keys(PIEZAS) as TipoPieza[]).map((tipo) => {
            const Icono = ICONO[tipo];
            const no = tipo === "apiladas" ? !p?.categorias : tipo === "medidor" && p?.limiteAnual === undefined && p?.max !== 1;
            return (
              <button key={tipo} type="button" role="radio" aria-checked={z.tipo === tipo} disabled={no} title={no ? (tipo === "medidor" ? "Necesita un índice de 0 a 1 o un parámetro con límite anual, como PM2.5" : "Necesita un parámetro con categorías oficiales, como PM2.5 o ICA7") : undefined} onClick={() => poner({ tipo })} className={`flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-center text-xs font-medium disabled:cursor-not-allowed disabled:text-stone-300 ${z.tipo === tipo ? "border-cdmb-600 bg-cdmb-50 text-cdmb-800 ring-1 ring-cdmb-600" : "border-stone-200 text-stone-700 enabled:hover:border-stone-400"}`}>
                <Icono className="h-5 w-5" aria-hidden />
                {PIEZAS[tipo]}
              </button>
            );
          })}
        </div>
        {z.tipo === "texto" ? (
          <label className={ROTULO}>
            Texto
            <textarea value={z.texto ?? ""} maxLength={1500} rows={7} onChange={(e) => poner({ texto: e.target.value })} className={CAMPO} />
          </label>
        ) : (
          <SelectorParametro rotulo={z.tipo === "dispersion" ? "Parámetro horizontal" : "Parámetro"} valor={`${z.red}|${z.parametro}`} parametros={parametros} rango={rango} cambiar={(n) => poner({ red: n.red, parametro: n.codigo, ...(z.tipo === "apiladas" && !n.categorias && { tipo: "columnas" as const }) })} />
        )}
        {z.tipo === "dispersion" && <SelectorParametro rotulo="Parámetro vertical" valor={`${z.red2}|${z.parametro2}`} parametros={parametros} rango={rango} cambiar={(n) => poner({ red2: n.red, parametro2: n.codigo })} />}
        {REPARTOS[z.tipo].length > 0 && (
          <label className={ROTULO}>
            Repartir por
            <select value={z.por} onChange={(e) => poner({ por: e.target.value as Dimension })} className={CAMPO}>
              {REPARTOS[z.tipo].map((d) => (
                <option key={d} value={d}>
                  {DIMENSIONES[d]}
                </option>
              ))}
            </select>
          </label>
        )}
        {p && medidas.length > 1 && (
          <label className={ROTULO}>
            Cálculo
            <select value={z.medida} onChange={(e) => poner({ medida: e.target.value as Medida })} className={CAMPO}>
              {medidas.map((m) => (
                <option key={m} value={m}>
                  {nombreMedida(m, p)}
                  {m === "sobre" && p.limite ? ` (${p.limite.valor} ${p.unidad})` : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className={ROTULO}>
          Título
          <input value={z.titulo ?? ""} maxLength={120} placeholder={tituloPieza({ ...z, titulo: undefined }, p, p2)} onChange={(e) => poner({ titulo: e.target.value || undefined })} className={CAMPO} />
        </label>
        {paginas.length > 1 && (
          <label className={ROTULO}>
            Página
            <select value={paginas.find((x) => x.piezas.some((y) => y.id === z.id))?.id} onChange={(e) => poner({ pagina: e.target.value })} className={CAMPO}>
              {paginas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <fieldset>
          <legend className={ROTULO}>Ancho</legend>
          <div className="mt-1 grid grid-cols-3 gap-2">
            {([[1, "Un tercio"], [2, "Dos tercios"], [3, "Completo"]] as const).map(([n, nombre]) => (
              <button key={n} type="button" aria-pressed={z.ancho === n} onClick={() => poner({ ancho: n })} className={`rounded-md border px-2 py-1.5 text-xs font-medium ${z.ancho === n ? "border-cdmb-600 bg-cdmb-50 text-cdmb-800" : "border-stone-300 text-stone-700"}`}>
                {nombre}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="border-t border-stone-200 p-4">
        <button type="button" onClick={cerrar} className="w-full rounded-md bg-cdmb-600 px-4 py-2 text-sm font-medium text-white hover:bg-cdmb-700">
          Listo
        </button>
      </div>
    </div>
  );
}
