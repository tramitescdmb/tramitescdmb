"use client";

import { useEffect, useRef } from "react";
import { AreaChart, ChartColumn, ChartColumnStacked, ChartLine, ChartPie, ChartScatter, Gauge, Table, Grid3x3, Hash, ListOrdered, MapPin, Type, X, type LucideIcon } from "lucide-react";
import { REDES, type Rango, type Red } from "@/lib/red-monitoreo";
import { conUnAnioMas, DIMENSIONES, filtrar, medidasPara, nombreMedida, PIEZAS, REPARTOS, type Dimension, type Medida, type Pieza, type TipoPieza } from "@/lib/red-monitoreo-panel";
import type { ParametroPanel } from "@/lib/red-monitoreo-panel-datos";
import { consultaDe, useConjuntos } from "@/components/red-monitoreo/panel/conjuntos";
import { tituloPieza } from "@/components/red-monitoreo/panel/PiezaPanel";
import { MAX_LINEAS, sitioDe } from "@/lib/red-monitoreo-constructor";

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900";
const ROTULO = "block text-xs font-medium text-stone-600";
const ICONO: Record<TipoPieza, LucideIcon> = { cifra: Hash, medidor: Gauge, lineas: ChartLine, areas: AreaChart, columnas: ChartColumn, barras: ListOrdered, apiladas: ChartColumnStacked, torta: ChartPie, tabla: Table, matriz: Grid3x3, mapa: MapPin, dispersion: ChartScatter, texto: Type };

/** Lo que se mide por municipio no se reparte por estación. */
const repartosDe = (tipo: TipoPieza, p?: ParametroPanel) => REPARTOS[tipo].filter((d) => !(p?.porMunicipio && d === "estacion"));

/** Deja la pieza en algo que se pueda dibujar: si lo elegido ya no aplica, pasa a lo usual. */
export function ajustar(z: Pieza, parametros: Map<string, ParametroPanel>): Pieza {
  const p = parametros.get(`${z.red}|${z.parametro}`);
  const repartos = repartosDe(z.tipo, p);
  const por = repartos.includes(z.por!) ? z.por : repartos[0];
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

/** Varias estaciones por gráfica. Las que no tienen datos en el periodo quedan a la vista, en gris, y no se pueden marcar. */
function Estaciones({ p, rango, marcadas, cambiar }: { p: ParametroPanel; rango: Rango; marcadas: string[]; cambiar: (ids: string[] | undefined) => void }) {
  const [c] = useConjuntos([consultaDe(p, conUnAnioMas(rango))]);
  const conDatos = c ? new Set(filtrar(c, {}, rango).map((f) => sitioDe(c.estaciones[f.e].id))) : null;
  const opciones = [...p.estaciones].sort((a, b) => Number(conDatos?.has(b.id) ?? 0) - Number(conDatos?.has(a.id) ?? 0) || a.nombre.localeCompare(b.nombre, "es"));
  return (
    <fieldset>
      <legend className={ROTULO}>{p.porMunicipio ? "Municipios" : "Estaciones"} de esta gráfica</legend>
      {!conDatos ? (
        <p className="mt-1 text-xs text-stone-600">Cargando.</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-stone-600">
            {marcadas.length === 0 ? `Todas las que tienen datos (${conDatos.size} de ${opciones.length}).` : `${marcadas.length} elegidas.`}{" "}
            {marcadas.length > 0 && (
              <button type="button" onClick={() => cambiar(undefined)} className="font-medium text-cdmb-700 hover:underline">
                Usar todas
              </button>
            )}
          </p>
          <ul className="mt-1 max-h-44 overflow-y-auto rounded-md border border-stone-200 p-1.5 text-sm">
            {opciones.map((e) => {
              const hay = conDatos.has(e.id);
              const marcada = marcadas.includes(e.id);
              return (
                <li key={e.id}>
                  <label className={`flex items-start gap-2 rounded px-1 py-0.5 ${hay || marcada ? "cursor-pointer text-stone-800 hover:bg-stone-50" : "cursor-not-allowed text-stone-400"}`}>
                    <input
                      type="checkbox"
                      disabled={!hay && !marcada}
                      checked={marcada}
                      onChange={(x) => {
                        const n = x.target.checked ? [...marcadas, e.id] : marcadas.filter((id) => id !== e.id);
                        cambiar(n.length ? n : undefined);
                      }}
                      className="mt-1"
                    />
                    <span>
                      {e.nombre}
                      <span className="text-xs"> {[!p.porMunicipio && e.municipio, !hay && "sin datos en el periodo"].filter(Boolean).join(" · ")}</span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </fieldset>
  );
}

/** Ventana lateral: cada cambio se ve de una vez en el informe. */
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
    <div ref={caja} tabIndex={-1} style={{ margin: 0 }} role="dialog" aria-label={z.tipo === "texto" ? "Editar texto" : "Editar gráfica"} className="fixed inset-y-0 right-0 z-[1100] flex w-96 max-w-full flex-col border-l border-stone-200 bg-white shadow-xl outline-none print:hidden">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
        <h2 className="font-semibold text-stone-900">{z.tipo === "texto" ? "Editar texto" : "Editar gráfica"}</h2>
        <button type="button" onClick={cerrar} aria-label="Cerrar" className="rounded p-1 text-stone-500 hover:bg-stone-100">
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {z.tipo !== "texto" && (
        <div role="radiogroup" aria-label="Tipo de gráfica" className="grid grid-cols-3 gap-2">
          {(Object.keys(PIEZAS) as TipoPieza[]).filter((t) => t !== "texto").map((tipo) => {
            const Icono = ICONO[tipo];
            const no = (tipo === "apiladas" || tipo === "torta") && !p?.categorias;
            return (
              <button key={tipo} type="button" role="radio" aria-checked={z.tipo === tipo} disabled={no} title={no ? "Necesita un parámetro con categorías oficiales, como PM2.5 o ICA7" : undefined} onClick={() => poner({ tipo })} className={`flex flex-col items-center gap-1 rounded-md border px-1 py-2 text-center text-xs font-medium disabled:cursor-not-allowed disabled:text-stone-300 ${z.tipo === tipo ? "border-cdmb-600 bg-cdmb-50 text-cdmb-800 ring-1 ring-cdmb-600" : "border-stone-200 text-stone-700 enabled:hover:border-stone-400"}`}>
                <Icono className="h-5 w-5" aria-hidden />
                {PIEZAS[tipo]}
              </button>
            );
          })}
        </div>
        )}
        <SelectorParametro rotulo={z.tipo === "dispersion" ? "Parámetro horizontal" : z.tipo === "texto" ? "Parámetro de los datos automáticos" : "Parámetro"} valor={`${z.red}|${z.parametro}`} parametros={parametros} rango={rango} cambiar={(n) => poner({ red: n.red, parametro: n.codigo, meta: undefined, estaciones: undefined, ...((z.tipo === "apiladas" || z.tipo === "torta") && !n.categorias && { tipo: "columnas" as const }) })} />
        {p?.nota && <p className="text-xs leading-relaxed text-stone-600">{p.nota}</p>}
        {p && <Estaciones key={`${p.red}|${p.codigo}`} p={p} rango={rango} marcadas={z.estaciones ?? []} cambiar={(estaciones) => poner({ estaciones })} />}
        {z.tipo === "texto" && <p className="text-xs text-stone-600">El texto se escribe en el mismo bloque, dentro del informe.</p>}
        {z.tipo === "dispersion" && <SelectorParametro rotulo="Parámetro vertical" valor={`${z.red2}|${z.parametro2}`} parametros={parametros} rango={rango} cambiar={(n) => poner({ red2: n.red, parametro2: n.codigo })} />}
        {z.tipo === "medidor" && (
          <label className={ROTULO}>
            Valor de referencia{p?.unidad ? ` (${p.unidad}${p.acumulado ? " al mes" : ""})` : ""}
            <input type="number" min="0" step="any" value={z.meta ?? ""} placeholder={p?.limiteAnual !== undefined ? `Límite anual: ${p.limiteAnual}` : p?.max === 1 ? "Escala de 0 a 1" : "Escriba un valor"} onChange={(e) => poner({ meta: e.target.valueAsNumber > 0 ? e.target.valueAsNumber : undefined })} className={CAMPO} />
            <span className="mt-1 block font-normal">{p?.limiteAnual !== undefined ? "Vacío, compara el último año con el límite anual de la norma." : p?.max === 1 ? "Vacío, usa la escala del índice." : "El promedio del periodo se compara con este valor."}</span>
          </label>
        )}
        {REPARTOS[z.tipo].length > 0 && (
          <label className={ROTULO}>
            Repartir por
            <select value={z.por} onChange={(e) => poner({ por: e.target.value as Dimension })} className={CAMPO}>
              {repartosDe(z.tipo, p).map((d) => (
                <option key={d} value={d}>
                  {DIMENSIONES[d]}
                </option>
              ))}
            </select>
          </label>
        )}
        {z.tipo === "lineas" && z.por !== "temporada" && (
          <label className={ROTULO}>
            Líneas
            <select value={z.separar ? "estaciones" : "conjunto"} onChange={(e) => poner({ separar: e.target.value === "estaciones" ? true : undefined })} className={CAMPO}>
              <option value="conjunto">{p?.porMunicipio ? "Todos los municipios" : "Todas las estaciones"} en conjunto</option>
              <option value="estaciones">Una por {p?.porMunicipio ? "municipio" : "estación"} (hasta {MAX_LINEAS})</option>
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
          <input value={z.titulo ?? ""} maxLength={120} placeholder={z.tipo === "texto" ? "Sin título" : tituloPieza({ ...z, titulo: undefined }, p, p2)} onChange={(e) => poner({ titulo: e.target.value || undefined })} className={CAMPO} />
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
        <button type="button" onClick={cerrar} className="w-full rounded-md bg-cdmb-200 px-4 py-2 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300">
          Listo
        </button>
      </div>
    </div>
  );
}
