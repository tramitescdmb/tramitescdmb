"use client";

import { useState } from "react";
import { ClipboardCheck, SlidersHorizontal, Waves } from "lucide-react";
import { CATEGORIAS_AGUA, categoriaAgua, numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import {
  ica7Con,
  REDUCIBLES,
  reduccionPara,
  subindicesCon,
  trasladar,
  valorCon,
  type Enlaces,
  type PuntoSimulado,
  type Reducciones,
  type Reducible,
  type Resumen,
} from "@/lib/red-monitoreo-simulador";
import type { SubindicesIca7 } from "@/lib/red-monitoreo-ica7";
import { TarjetaTablero } from "@/components/tablero";

/** `objetivos` son los límites máximos del tramo para los parámetros que se simulan. */
export type PuntoRio = PuntoSimulado & { objetivos: { parametro: string; nombre: string; unidad: string; max: number }[] };

/** Con un decimal: el navegador recorta los largos y no coincidirían con los del servidor. */
const lugar = (x: number) => `${Math.round(x * 1000) / 10}%`;
const pct = (x: number) => `${Math.round(x * 100)} %`;
const TODAS = REDUCIBLES.map((r) => r.clave);
const SUBINDICES: [keyof SubindicesIca7, string][] = [
  ["oxigeno", "Saturación de oxígeno"],
  ["sst", "Sólidos suspendidos"],
  ["dqo", "DQO"],
  ["conductividad", "Conductividad"],
  ["nitrogenoFosforo", "Relación nitrógeno/fósforo"],
  ["ph", "pH"],
  ["coliformes", "Coliformes fecales"],
];

/** El punto con menor ICA7, que es el que se propone intervenir. */
function masBajo(puntos: PuntoRio[]): number {
  const valores = puntos.map((p) => ica7Con(p, {})?.mediana ?? Infinity);
  return valores.indexOf(Math.min(...valores));
}

function Categoria({ valor }: { valor: number }) {
  const c = CATEGORIAS_AGUA[categoriaAgua(valor)];
  return (
    <span className="whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium [print-color-adjust:exact]" style={{ backgroundColor: c.fondo, color: c.texto }}>
      {c.nombre}
    </span>
  );
}

function Escala({ antes, despues, titulo }: { antes: Resumen; despues: Resumen; titulo: string }) {
  return (
    <div className="relative h-7 w-full min-w-40" title={titulo}>
      <div className="absolute inset-y-1 flex w-full overflow-hidden rounded opacity-30 [print-color-adjust:exact]" aria-hidden>
        {CATEGORIAS_AGUA.map((c, i) => (
          <span key={c.nombre} style={{ width: lugar(c.max - (CATEGORIAS_AGUA[i - 1]?.max ?? 0)), backgroundColor: c.fondo }} />
        ))}
      </div>
      <span className="absolute top-1/2 h-px bg-stone-900 [print-color-adjust:exact]" style={{ left: lugar(despues.min), width: lugar(despues.max - despues.min) }} aria-hidden />
      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-900 bg-white [print-color-adjust:exact]" style={{ left: lugar(antes.mediana) }} aria-hidden />
      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-stone-900 ring-2 ring-white [print-color-adjust:exact]" style={{ left: lugar(despues.mediana) }} aria-hidden />
    </div>
  );
}

function Control({ nombre, valor, cambiar }: { nombre: string; valor: number; cambiar: (v: number) => void }) {
  return (
    <label className="block text-sm text-stone-800">
      <span className="flex justify-between gap-2">
        {nombre}
        <span className="whitespace-nowrap font-semibold tabular-nums">{pct(valor)}</span>
      </span>
      <input type="range" min={0} max={95} step={5} value={Math.round(valor * 100)} onChange={(e) => cambiar(Number(e.target.value) / 100)} className="mt-1 w-full accent-cdmb-600 print:hidden" />
    </label>
  );
}

export function Simulador({ puntos, enlaces, rio, lapso }: { puntos: PuntoRio[]; enlaces: Enlaces; rio: string; lapso: string }) {
  const [inicio, setInicio] = useState(() => masBajo(puntos));
  const [pedida, setPedida] = useState<Reducciones>({ materia: 0.5, coliformes: 0.5, solidos: 0.5 });
  const reducciones = trasladar(puntos, enlaces, inicio, pedida);
  const filas = puntos.flatMap((p, i) => {
    const [antes, despues] = [ica7Con(p, {}), ica7Con(p, reducciones[i])];
    return antes && despues ? [{ p, i, antes, despues }] : [];
  });
  const elegido = puntos[inicio];
  const [subAntes, subDespues] = [subindicesCon(elegido, {}), subindicesCon(elegido, reducciones[inicio])];
  const mediaInicio = filas.find((f) => f.i === inicio);
  const categoria = mediaInicio ? categoriaAgua(mediaInicio.antes.mediana) : CATEGORIAS_AGUA.length - 1;
  const siguiente = CATEGORIAS_AGUA[categoria + 1];
  const activas = TODAS.filter((k) => (pedida[k] ?? 0) > 0);
  const cumplimientos = puntos.flatMap((p, i) =>
    p.objetivos.flatMap((o) => {
      const [antes, despues] = [valorCon(p, o.parametro, {}), valorCon(p, o.parametro, reducciones[i])];
      return antes && despues && antes.mediana !== despues.mediana ? [{ p, o, antes: antes.mediana, despues: despues.mediana }] : [];
    }),
  );
  const mejoran = filas.filter((f) => categoriaAgua(f.despues.mediana) > categoriaAgua(f.antes.mediana));
  const bajan = filas.filter((f) => Math.round(f.despues.mediana * 100) < Math.round(f.antes.mediana * 100));
  const alcanzan = cumplimientos.filter((c) => c.antes > c.o.max && c.despues <= c.o.max);
  const detenidas = REDUCIBLES.filter((r) => activas.includes(r.clave)).map((r) => {
    const ultimo = reducciones.findLastIndex((x) => (x[r.clave] ?? 0) > 0);
    return { ...r, ultimo };
  });

  return (
    <>
      <TarjetaTablero icon={SlidersHorizontal} titulo="Escenario" descripcion={`${rio}, ${lapso}`} detalle="Punto de la corriente donde se interviene y porcentaje en que se reduce cada variable. El resultado cambia al mover cada control.">
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm text-stone-800">
            Punto intervenido
            <select value={inicio} onChange={(e) => setInicio(Number(e.target.value))} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
              {puntos.map((p, i) => (
                <option key={p.codigo} value={i}>
                  {p.codigo} {p.nombre}
                </option>
              ))}
            </select>
          </label>
          {REDUCIBLES.map((r) => (
            <Control key={r.clave} nombre={r.nombre} valor={pedida[r.clave] ?? 0} cambiar={(v) => setPedida({ ...pedida, [r.clave]: v })} />
          ))}
        </div>
      </TarjetaTablero>

      <TarjetaTablero icon={Waves} titulo="ICA7 medido y simulado" descripcion="De aguas arriba a aguas abajo" detalle="Mediana del ICA7 de las muestras del periodo, sin cambios y con el escenario elegido.">
        <div className="space-y-1.5 text-sm leading-relaxed text-stone-700" aria-live="polite">
          {activas.length === 0 ? (
            <p>Sin reducciones elegidas, los dos valores son iguales.</p>
          ) : (
            <p>
              {mediaInicio
                ? `En ${elegido.codigo}, el ICA7 pasa de ${textoIca7(mediaInicio.antes.mediana)} (${CATEGORIAS_AGUA[categoria].nombre.toLowerCase()}) a ${textoIca7(mediaInicio.despues.mediana)} (${CATEGORIAS_AGUA[categoriaAgua(mediaInicio.despues.mediana)].nombre.toLowerCase()}). `
                : `${elegido.codigo} no tiene muestras con las siete variables del ICA7. `}
              {mejoran.length ? `Suben de categoría ${mejoran.length} de ${filas.length} puntos: ${mejoran.map((f) => f.p.codigo).join(", ")}. ` : "Ningún punto sube de categoría. "}
              {bajan.length > 0 && `Baja en ${bajan.map((f) => f.p.codigo).join(", ")}, porque cambia la relación entre nitrógeno y fósforo.`}
            </p>
          )}
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-stone-600">
              <tr>
                <th scope="col" className="pb-2 pr-3 font-medium">
                  Punto
                </th>
                <th scope="col" className="w-1/2 pb-2 pr-3 font-medium">
                  <span className="flex justify-between tabular-nums">
                    <span>0</span>
                    <span>ICA7</span>
                    <span>1</span>
                  </span>
                </th>
                <th scope="col" className="pb-2 pr-3 font-medium">
                  Medido
                </th>
                <th scope="col" className="pb-2 pr-3 font-medium">
                  Simulado
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Muestras
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filas.map(({ p, i, antes, despues }) => (
                <tr key={p.codigo} className={i === inicio ? "bg-stone-50 [print-color-adjust:exact]" : undefined}>
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal text-stone-800">
                    <span className="font-medium">{p.codigo}</span> {p.nombre}
                  </th>
                  <td className="py-1.5 pr-3">
                    <Escala antes={antes} despues={despues} titulo={`Medido ${textoIca7(antes.mediana)}; simulado ${textoIca7(despues.mediana)}, entre ${textoIca7(despues.min)} y ${textoIca7(despues.max)}`} />
                  </td>
                  <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums">
                    {textoIca7(antes.mediana)} <Categoria valor={antes.mediana} />
                  </td>
                  <td className="whitespace-nowrap py-1.5 pr-3 tabular-nums">
                    <span className="font-semibold">{textoIca7(despues.mediana)}</span> <Categoria valor={despues.mediana} />
                  </td>
                  <td className="py-1.5 text-right tabular-nums text-stone-600">{antes.n}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full border-2 border-stone-900 bg-white [print-color-adjust:exact]" aria-hidden /> Medido
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-stone-900 [print-color-adjust:exact]" aria-hidden /> Simulado
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-px w-5 bg-stone-900 [print-color-adjust:exact]" aria-hidden /> Variación entre campañas
          </li>
          {CATEGORIAS_AGUA.map((c) => (
            <li key={c.nombre} className="flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-sm opacity-40 [print-color-adjust:exact]" style={{ backgroundColor: c.fondo }} aria-hidden /> {c.nombre} ({c.rango})
            </li>
          ))}
        </ul>
      </TarjetaTablero>

      <TarjetaTablero icon={ClipboardCheck} titulo={`Qué cambia en ${elegido.codigo}`} descripcion={elegido.nombre} detalle="Subíndice de cada variable, de 0 a 1, y reducción mínima con la que el punto sube de categoría.">
        <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
          {subAntes && subDespues && (
            <table className="w-full self-start text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr>
                  <th scope="col" className="py-1.5 font-medium">
                    Subíndice del ICA7
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Medido
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Simulado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-800">
                {SUBINDICES.map(([k, nombre]) => (
                  <tr key={k}>
                    <th scope="row" className="py-1.5 text-left font-normal">
                      {nombre}
                    </th>
                    <td className="py-1.5 text-right tabular-nums">{textoIca7(subAntes[k])}</td>
                    <td className={`py-1.5 text-right tabular-nums ${textoIca7(subAntes[k]) !== textoIca7(subDespues[k]) ? "font-semibold" : ""}`}>{textoIca7(subDespues[k])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {siguiente && mediaInicio && (
            <table className="w-full self-start text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr>
                  <th scope="col" className="py-1.5 font-medium">
                    Reducción mínima para llegar a «{siguiente.nombre}»
                  </th>
                  <th scope="col" className="py-1.5 text-right font-medium">
                    Reducción
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-stone-800">
                {[...REDUCIBLES.map((r) => ({ nombre: `Solo ${r.corto.replace(/^(?!DQO)./, (x) => x.toLowerCase())}`, claves: [r.clave] as Reducible[] })), { nombre: "Todas las variables a la vez", claves: TODAS }].map((f) => {
                  const r = reduccionPara(elegido, f.claves, CATEGORIAS_AGUA[categoria].max);
                  return (
                    <tr key={f.nombre}>
                      <th scope="row" className="py-1.5 text-left font-normal">
                        {f.nombre}
                      </th>
                      <td className="py-1.5 text-right tabular-nums">{r === null ? "No alcanza" : pct(r)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </TarjetaTablero>

      {activas.length > 0 && (
        <TarjetaTablero icon={ClipboardCheck} titulo="Efecto aguas abajo y objetivos de calidad" detalle="Hasta qué punto llega cada reducción y qué concentraciones medianas quedan dentro del objetivo de calidad del tramo.">
          <div className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
            <table className="w-full self-start text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr>
                  <th scope="col" className="py-1.5 pr-2 font-medium">
                    Variable
                  </th>
                  <th scope="col" className="py-1.5 pr-2 font-medium">
                    Llega hasta
                  </th>
                  <th scope="col" className="py-1.5 font-medium">
                    Relación con el punto siguiente
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 align-top text-stone-800">
                {detenidas.map((d) => {
                  const e = enlaces[d.ultimo]?.[d.clave];
                  return (
                    <tr key={d.clave}>
                      <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                        {d.corto}
                      </th>
                      <td className="whitespace-nowrap py-1.5 pr-2">
                        {puntos[d.ultimo].codigo} ({pct(reducciones[d.ultimo][d.clave]!)})
                      </td>
                      <td className="py-1.5 text-stone-600">
                        {d.ultimo === puntos.length - 1 ? "Último punto de la corriente" : !e ? "Menos de ocho campañas en común" : `No comprobada: ρ = ${e.rho.toLocaleString("es-CO", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}, ${e.n} campañas`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {cumplimientos.length === 0 ? (
              <p className="text-sm text-stone-600">Los puntos con cambios no tienen objetivo de calidad para las variables reducidas.</p>
            ) : (
              <div>
                <p className="text-sm text-stone-700">
                  {alcanzan.length ? `Con el escenario, ${alcanzan.length} de ${cumplimientos.filter((c) => c.antes > c.o.max).length} concentraciones que superan el objetivo quedan dentro de él.` : "Con el escenario, ninguna concentración que supera el objetivo queda dentro de él."}
                </p>
                <div className="mt-2 max-h-80 overflow-auto print:max-h-none">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 border-b border-stone-200 bg-white text-left text-xs text-stone-600">
                      <tr>
                        {["Punto y parámetro", "Medido", "Simulado", "Objetivo"].map((t, i) => (
                          <th key={t} scope="col" className={`py-1.5 font-medium ${i ? "text-right" : ""}`}>
                            {t}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100 text-stone-800">
                      {cumplimientos.map(({ p, o, antes, despues }) => (
                        <tr key={`${p.codigo}|${o.parametro}`}>
                          <th scope="row" className="py-1.5 text-left font-normal">
                            <span className="font-medium">{p.codigo}</span> {o.nombre} <span className="text-xs text-stone-500">{o.unidad}</span>
                          </th>
                          <td className="py-1.5 text-right tabular-nums">{numero(antes)}</td>
                          <td className={`py-1.5 text-right font-semibold tabular-nums ${despues <= o.max ? "text-green-800" : "text-red-700"}`}>
                            {numero(despues)}
                            <span className="sr-only">{despues <= o.max ? " cumple" : " no cumple"}</span>
                          </td>
                          <td className="py-1.5 text-right tabular-nums">≤ {numero(o.max)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </TarjetaTablero>
      )}
    </>
  );
}
