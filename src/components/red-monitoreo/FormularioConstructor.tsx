"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChartColumn, ChartLine, ChartPie, ChartScatter, ChevronDown, Grid3x3, ListOrdered, Plus, Table, X, type LucideIcon } from "lucide-react";
import { AGRUPACIONES, GRAFICAS, MAX_DIAS_POR_DIA, MAX_LINEAS, type Agrupacion, type Calculo, type OpcionGrafica, type TipoGrafica } from "@/lib/red-monitoreo-constructor";
import type { Dato, OpcionEstacion } from "@/lib/red-monitoreo-constructor-datos";
import { diasEntre, PERIODOS, type ClavePeriodo, type Rango } from "@/lib/red-monitoreo";
import { fechaTexto } from "@/lib/red-monitoreo-formato";

const CAMPO = "mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm font-normal text-stone-900 disabled:bg-stone-100 disabled:text-stone-400";
const ROTULO = "block text-xs font-medium text-stone-600";
const RUTA = "/red-monitoreo/mis-informes/constructor";
const ICONO: Record<TipoGrafica, LucideIcon> = { lineas: ChartLine, columnas: ChartColumn, estaciones: ListOrdered, calor: Grid3x3, torta: ChartPie, dispersion: ChartScatter, tabla: Table };

type DatoFormulario = Pick<Dato, "red" | "redes" | "parametros" | "estaciones" | "marcadas" | "disponible"> & { parametro: string };
type Valores = {
  periodo: ClavePeriodo | null;
  desde: string;
  hasta: string;
  red: string;
  parametro: string;
  estacion: string[];
  red2: string;
  parametro2: string;
  estacion2: string[];
  agrupar: Agrupacion;
  calculo: Calculo;
  series: "conjunto" | "estaciones";
  grafica: TipoGrafica;
};

const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function Paso({ numero, titulo, children }: { numero: number; titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-t border-stone-200 pt-4 first:border-0 first:pt-0">
      <legend className="float-left mb-3 flex w-full items-center gap-2 text-sm font-semibold text-stone-900">
        <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-cdmb-600 text-xs text-white">{numero}</span>
        {titulo}
      </legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

/** Las estaciones sin datos en el periodo quedan a la vista, en gris, y no se pueden marcar. */
function Estaciones({ opciones, marcadas, aplicar }: { opciones: OpcionEstacion[]; marcadas: string[]; aplicar: (ids: string[]) => void }) {
  const [elegidas, setElegidas] = useState(() => new Set(marcadas));
  const [texto, setTexto] = useState("");
  const caja = useRef<HTMLDetailsElement>(null);
  const conDatos = opciones.filter((o) => o.conDatos);
  const visibles = opciones.filter((o) => plano(`${o.nombre} ${o.detalle ?? ""} ${o.municipio ?? ""}`).includes(plano(texto)));
  const rotulo = marcadas.length === 0 ? `Todas las que tienen datos (${conDatos.length})` : marcadas.length === 1 ? opciones.find((o) => o.id === marcadas[0])?.nombre : `${marcadas.length} de ${conDatos.length}`;
  return (
    <div className="relative">
      <span className={ROTULO}>Estaciones</span>
      <details ref={caja} className="group mt-1">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900 [&::-webkit-details-marker]:hidden">
          <span className="truncate">{rotulo}</span>
          <ChevronDown className="h-4 w-4 flex-none text-stone-500 group-open:rotate-180" aria-hidden />
        </summary>
        <div className="absolute left-0 z-30 mt-1 w-80 max-w-[85vw] space-y-2 rounded-md border border-stone-200 bg-white p-3 shadow-lg">
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por nombre o municipio" aria-label="Buscar estación" className="w-full rounded-md border border-stone-300 px-2.5 py-1.5 text-sm" />
          <p className="text-xs text-stone-600">
            {conDatos.length} de {opciones.length} tienen datos en el periodo. Sin marcas, entran todas ellas.
          </p>
          <ul className="max-h-60 overflow-y-auto text-sm">
            {visibles.map((o) => (
              <li key={o.id}>
                <label className={`flex items-start gap-2 rounded px-1 py-1 ${o.conDatos ? "cursor-pointer text-stone-800 hover:bg-stone-50" : "cursor-not-allowed text-stone-400"}`}>
                  <input
                    type="checkbox"
                    disabled={!o.conDatos}
                    checked={o.conDatos && elegidas.has(o.id)}
                    onChange={(e) => {
                      const s = new Set(elegidas);
                      if (e.target.checked) s.add(o.id);
                      else s.delete(o.id);
                      setElegidas(s);
                    }}
                    className="mt-0.5"
                  />
                  <span>
                    {o.nombre}
                    <span className="text-xs"> {[o.detalle, o.municipio, !o.conDatos && "sin datos en el periodo"].filter(Boolean).join(" · ")}</span>
                  </span>
                </label>
              </li>
            ))}
            {visibles.length === 0 && <li className="px-1 py-2 text-stone-500">Sin coincidencias.</li>}
          </ul>
          <div className="flex items-center justify-between gap-3 border-t border-stone-100 pt-2">
            <button type="button" onClick={() => setElegidas(new Set())} className="text-xs font-medium text-cdmb-700 hover:underline">
              Quitar marcas
            </button>
            <button
              type="button"
              onClick={() => {
                caja.current?.removeAttribute("open");
                aplicar([...elegidas]);
              }}
              className="rounded-md bg-cdmb-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-cdmb-700"
            >
              Aplicar
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}

function CamposDato({ d, red, parametro, cambiarRed, cambiarParametro, cambiarEstaciones }: { d: DatoFormulario; red: string; parametro: string; cambiarRed: (r: string) => void; cambiarParametro: (p: string) => void; cambiarEstaciones: (ids: string[]) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className={ROTULO}>
        Red
        <select value={red} onChange={(e) => cambiarRed(e.target.value)} className={CAMPO}>
          {d.redes.map((r) => (
            <option key={r.red} value={r.red} disabled={!r.conDatos}>
              {r.nombre}
              {r.conDatos ? "" : " (sin datos en el periodo)"}
            </option>
          ))}
        </select>
      </label>
      <label className={ROTULO}>
        Parámetro
        <select value={parametro} onChange={(e) => cambiarParametro(e.target.value)} className={CAMPO}>
          {d.parametros.map((p) => (
            <option key={p.codigo} value={p.codigo} disabled={!p.conDatos}>
              {p.nombre}
              {p.conDatos ? "" : " (sin datos en el periodo)"}
            </option>
          ))}
        </select>
      </label>
      <Estaciones key={`${d.red}${d.parametro}${d.marcadas.join()}`} opciones={d.estaciones} marcadas={d.marcadas} aplicar={cambiarEstaciones} />
      {d.disponible && (
        <p className="text-xs text-stone-500 sm:col-span-3">
          {d.parametros.find((p) => p.codigo === d.parametro)?.nombre}: datos del {fechaTexto(d.disponible.desde)} al {fechaTexto(d.disponible.hasta)}.
        </p>
      )}
    </div>
  );
}

export function FormularioConstructor({ informe, limites, rango, clave, a, b, continua, agrupar, calculo, usual, separar, grafica, graficas, ajuste }: { informe: string | null; limites: Rango; rango: Rango; clave: ClavePeriodo | null; a: DatoFormulario; b: DatoFormulario | null; continua: boolean; agrupar: Agrupacion; calculo: Calculo; usual: string; separar: boolean; grafica: TipoGrafica; graficas: OpcionGrafica[]; ajuste: boolean }) {
  const router = useRouter();
  const [cargando, iniciar] = useTransition();
  const [v, setV] = useOptimistic<Valores>({
    periodo: clave,
    ...rango,
    red: a.red,
    parametro: a.parametro,
    estacion: a.marcadas,
    red2: b?.red ?? "",
    parametro2: b?.parametro ?? "",
    estacion2: b?.marcadas ?? [],
    agrupar,
    calculo,
    series: separar ? "estaciones" : "conjunto",
    grafica,
  });
  const [fechas, setFechas] = useState<Rango>(rango);
  const [rangoVisto, setRangoVisto] = useState(rango);
  if (rangoVisto.desde !== rango.desde || rangoVisto.hasta !== rango.hasta) {
    setRangoVisto(rango);
    setFechas(rango);
  }

  const cambiar = (parte: Partial<Valores>) =>
    iniciar(() => {
      const n = { ...v, ...parte };
      setV(n);
      const { periodo, desde, hasta, ...resto } = n;
      const q = new URLSearchParams();
      const todo = { ...(informe && { informe }), ...(periodo ? { periodo } : { desde, hasta }), ...resto };
      for (const [k, x] of Object.entries(todo)) for (const y of Array.isArray(x) ? x : [x]) if (y) q.append(k, y);
      router.push(`${RUTA}?${q}`, { scroll: false });
    });

  // Al escribir la fecha se espera a que termine; una fecha fuera de los datos no se consulta.
  const valida = (f: string) => f >= limites.desde && f <= limites.hasta;
  const fechasListas = valida(fechas.desde) && valida(fechas.hasta) && fechas.desde <= fechas.hasta;
  const enviar = useRef(cambiar);
  useEffect(() => {
    enviar.current = cambiar;
  });
  useEffect(() => {
    if (!fechasListas || (fechas.desde === rango.desde && fechas.hasta === rango.hasta)) return;
    const t = setTimeout(() => enviar.current({ periodo: null, ...fechas }), 800);
    return () => clearTimeout(t);
  }, [fechas, fechasListas, rango.desde, rango.hasta]);

  const boton = (activo: boolean) => `rounded-full px-3 py-1 text-xs font-medium ${activo ? "bg-stone-900 text-white" : "text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`;
  const puedeSeparar = !b && a.estaciones.some((e) => e.conDatos) && (a.marcadas.length || a.estaciones.filter((e) => e.conDatos).length) <= MAX_LINEAS;

  return (
    <form onSubmit={(e) => e.preventDefault()} aria-busy={cargando} className={`space-y-5 rounded-md border border-stone-200 bg-white p-4 transition-opacity print:hidden ${cargando ? "opacity-60" : ""}`}>
      <Paso numero={1} titulo="Periodo">
        <div className="grid gap-3 sm:grid-cols-[repeat(2,minmax(0,12rem))_1fr]">
          {(["desde", "hasta"] as const).map((k) => (
            <label key={k} className={ROTULO}>
              {k === "desde" ? "Desde" : "Hasta"}
              <input type="date" required min={limites.desde} max={limites.hasta} value={fechas[k]} onChange={(e) => setFechas({ ...fechas, [k]: e.target.value })} aria-invalid={!valida(fechas[k])} className={`${CAMPO} aria-invalid:border-red-600`} />
            </label>
          ))}
          <div className="flex flex-wrap items-end gap-2">
            {PERIODOS.map((p) => (
              <button key={p.clave} type="button" aria-pressed={v.periodo === p.clave} onClick={() => cambiar({ periodo: p.clave })} className={boton(v.periodo === p.clave)}>
                {p.nombre}
              </button>
            ))}
          </div>
        </div>
        <p role="status" className={`mt-2 text-xs ${fechasListas ? "text-stone-500" : "text-red-700"}`}>
          {!fechasListas && fechas.desde > fechas.hasta && valida(fechas.desde) && valida(fechas.hasta) ? "La fecha inicial es posterior a la final." : `Hay datos del ${fechaTexto(limites.desde)} al ${fechaTexto(limites.hasta)}.`}
        </p>
      </Paso>

      <Paso numero={2} titulo="Datos">
        <CamposDato d={a} red={v.red} parametro={v.parametro} cambiarRed={(red) => cambiar({ red, parametro: "", estacion: [] })} cambiarParametro={(parametro) => cambiar({ parametro })} cambiarEstaciones={(estacion) => cambiar({ estacion })} />
        {b ? (
          <div className="mt-4 rounded-md bg-stone-50 p-3">
            <div className="mb-2 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-stone-900">Cruzar con</p>
              <button type="button" onClick={() => cambiar({ red2: "", parametro2: "", estacion2: [], grafica: "lineas" })} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline">
                <X className="h-3.5 w-3.5" aria-hidden />
                Quitar el cruce
              </button>
            </div>
            <CamposDato d={b} red={v.red2} parametro={v.parametro2} cambiarRed={(red2) => cambiar({ red2, parametro2: "", estacion2: [] })} cambiarParametro={(parametro2) => cambiar({ parametro2 })} cambiarEstaciones={(estacion2) => cambiar({ estacion2 })} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              const otro = a.parametros.find((p) => p.conDatos && p.codigo !== a.parametro);
              cambiar({ red2: a.red, parametro2: otro?.codigo ?? "", estacion2: [], grafica: "dispersion", agrupar: v.agrupar === "anio" ? "mes" : v.agrupar });
            }}
            className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-cdmb-700 hover:underline"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Cruzar con otro parámetro
          </button>
        )}
      </Paso>

      <Paso numero={3} titulo="Gráfica">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7" role="radiogroup" aria-label="Tipo de gráfica">
          {graficas.map(({ tipo, motivo }) => {
            const Dibujo = ICONO[tipo];
            return (
              <label key={tipo} title={motivo ?? undefined} className={`flex flex-col items-center gap-1 rounded-md border px-2 py-2.5 text-center text-xs font-medium has-focus-visible:ring-2 has-focus-visible:ring-cdmb-400 ${motivo ? "cursor-not-allowed border-stone-200 bg-stone-50 text-stone-400" : v.grafica === tipo ? "border-cdmb-600 bg-cdmb-50 text-cdmb-800 ring-1 ring-cdmb-600" : "cursor-pointer border-stone-200 text-stone-700 hover:border-stone-400"}`}>
                <input type="radio" name="grafica" value={tipo} disabled={motivo !== null} checked={v.grafica === tipo} onChange={() => cambiar({ grafica: tipo })} className="sr-only" />
                <Dibujo className="h-5 w-5" aria-hidden />
                {GRAFICAS[tipo]}
                {motivo && <span className="text-[11px] font-normal leading-tight">{motivo}</span>}
              </label>
            );
          })}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className={ROTULO}>
            Agrupar por
            <select value={v.agrupar} disabled={grafica === "calor" || grafica === "torta"} onChange={(e) => cambiar({ agrupar: e.target.value as Agrupacion })} className={CAMPO}>
              {(Object.keys(AGRUPACIONES) as Agrupacion[]).map((k) => {
                const no = k === "dia" ? (diasEntre(rango.desde, rango.hasta) > MAX_DIAS_POR_DIA ? " (hasta 2 años)" : ajuste ? " (no miden los mismos días)" : "") : "";
                return (
                  <option key={k} value={k} disabled={no !== ""}>
                    {k === "dia" && !continua ? "Día de la muestra" : AGRUPACIONES[k]}
                    {no}
                  </option>
                );
              })}
            </select>
          </label>
          <label className={ROTULO}>
            Mostrar
            <select value={v.calculo} disabled={grafica === "torta"} onChange={(e) => cambiar({ calculo: e.target.value as Calculo })} className={CAMPO}>
              <option value="usual">{usual}</option>
              <option value="maximo">Valor más alto</option>
              <option value="minimo">Valor más bajo</option>
            </select>
          </label>
          {!b && (grafica === "lineas" || grafica === "tabla") && (
            <label className={ROTULO}>
              Series
              <select value={v.series} onChange={(e) => cambiar({ series: e.target.value as Valores["series"] })} className={CAMPO}>
                <option value="conjunto">Todas las estaciones en conjunto</option>
                <option value="estaciones" disabled={!puedeSeparar}>
                  Una por estación{puedeSeparar ? "" : ` (marque de 2 a ${MAX_LINEAS})`}
                </option>
              </select>
            </label>
          )}
        </div>
      </Paso>
    </form>
  );
}
