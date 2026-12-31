import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { interpretarEscenario, puntosEscenario, simular } from "@/lib/red-monitoreo-escenario";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { TarjetaTablero } from "@/components/tablero";
import { CABE, PASA } from "@/components/red-monitoreo/CargaAdmisible";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { plural } from "@/lib/red-monitoreo-formato";
import { Formula } from "@/components/red-monitoreo/Formula";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

const RAPIDOS = [0, 25, 50, 75, 90];
const tex = String.raw;

/** Se elige un porcentaje de reducción y se ve qué puntos entrarían en su objetivo de calidad. */
export function EscenarioCarga({ lugar, puntos, foco }: { lugar: string; puntos: PuntoPanorama[]; foco?: string }) {
  const [reduccion, setReduccion] = useState(50);
  const [corriente, setCorriente] = useState("");
  const todos = puntosEscenario(puntos);
  const conExceso = [...new Set(todos.filter((p) => p.necesita).map((p) => p.corriente))].sort((a, b) => a.localeCompare(b, "es"));
  const elegida = conExceso.includes(corriente) ? corriente : "";
  const suyos = elegida ? todos.filter((p) => p.corriente === elegida) : todos;
  const r = simular(suyos, reduccion);
  const donde = elegida || lugar;
  const peor = r.exceden.find((p) => p.codigo === foco) ?? r.exceden.at(-1);
  return (
    <TarjetaTablero icon={SlidersHorizontal} titulo={`Escenario de reducción de la carga de DBO5 en ${donde}`} descripcion="Última muestra con caudal de cada punto" className="print:break-inside-auto!">
      <Presentacion
        item={{
          algoritmo: "Simulación de escenario: carga reducida frente a la carga máxima",
          mide: "Puntos que quedarían dentro de su objetivo de calidad si la carga de DBO5 bajara el porcentaje elegido, y la reducción mínima que necesita cada uno.",
          objetivo: "Apoyar la definición de metas de reducción e identificar las corrientes donde tendrían mayor efecto.",
        }}
      />
      {r.exceden.length > 0 && (
        <>
          <div className="mt-4 grid gap-x-8 gap-y-4 border-t border-stone-200 pt-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <label htmlFor="reduccion" className="text-sm font-semibold text-stone-900">Reducción de la carga: <output className="text-2xl tabular-nums">{reduccion} %</output></label>
                <label className="text-xs font-medium text-stone-600 print:hidden">
                  Corriente
                  <select value={elegida} onChange={(e) => setCorriente(e.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm font-normal text-stone-900">
                    <option value="">Todas las corrientes</option>
                    {conExceso.map((c) => <option key={c}>{c}</option>)}
                  </select>
                </label>
              </div>
              <input id="reduccion" type="range" min={0} max={100} step={1} value={reduccion} onChange={(e) => setReduccion(Number(e.target.value))} className="mt-3 w-full accent-cdmb-600 print:hidden" />
              <div className="mt-1 flex flex-wrap gap-1.5 print:hidden">
                {RAPIDOS.map((x) => <button key={x} type="button" aria-pressed={x === reduccion} onClick={() => setReduccion(x)} className={`rounded border px-2.5 py-1 text-xs font-medium tabular-nums ${x === reduccion ? "border-cdmb-300 bg-cdmb-200 text-cdmb-950" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"}`}>{x} %</button>)}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              {[["Puntos dentro de su carga máxima", r.cumplian], [`Con ${reduccion} % menos de carga`, r.cumplen]].map(([rotulo, n]) => (
                <div key={rotulo} className="border-l-4 border-cdmb-300 pl-3"><dt className="text-xs text-stone-600">{rotulo}</dt><dd className="text-2xl font-semibold tabular-nums text-stone-900">{n}<span className="text-sm font-normal text-stone-600"> de {r.total}</span></dd></div>
              ))}
              <dd className="col-span-2 flex h-3 overflow-hidden rounded [print-color-adjust:exact]" aria-hidden><span className="h-full transition-[width]" style={{ width: `${(r.cumplen / r.total) * 100}%`, backgroundColor: CABE }} /><span className="h-full flex-1" style={{ backgroundColor: PASA }} /></dd>
            </dl>
          </div>
          <h3 className="mt-5 text-sm font-semibold text-stone-900">Reducción mínima requerida en cada punto con exceso de carga</h3>
          <p className="mb-2 mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700">
            <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: CABE }} aria-hidden />Quedaría dentro de su carga máxima</span>
            <span className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: PASA }} aria-hidden />Seguiría por encima</span>
            <span className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 bg-stone-900 [print-color-adjust:exact]" aria-hidden />Raya negra: reducción elegida</span>
          </p>
          <Extenso total={plural(r.exceden.length, "punto", "puntos")}><ol className="space-y-1">
            {r.exceden.map((p) => (
              <li key={p.codigo} aria-current={p.codigo === foco ? "true" : undefined} className={`grid gap-x-4 gap-y-1 rounded px-2 py-1 sm:grid-cols-[11rem_minmax(0,1fr)_14rem] sm:items-center ${p.codigo === foco ? "bg-cdmb-100" : ""}`}>
                <span className="text-sm leading-tight"><span className="font-medium text-stone-900">{p.codigo}</span><span className="block text-xs text-stone-600">{[p.corriente, p.municipio].filter(Boolean).join(", ")}</span></span>
                <span className="relative block h-5 rounded bg-stone-100 [print-color-adjust:exact]">
                  <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${p.necesita}%`, backgroundColor: p.necesita <= reduccion ? CABE : PASA }} />
                  <span className="absolute -inset-y-0.5 w-0.5 bg-stone-900" style={{ left: `calc(${reduccion}% - 1px)` }} />
                </span>
                <span className="text-xs leading-tight tabular-nums text-stone-600"><strong className="block text-sm font-semibold text-stone-900">Debe bajar {p.menorQue && "hasta "}{p.necesita} %</strong>de {p.menorQue && "< "}{kilos(p.kg)} a {kilos(p.admite)} kg/día</span>
              </li>
            ))}
          </ol></Extenso>
        </>
      )}
      <Interpretacion lectura={todos.length ? interpretarEscenario(donde, suyos, reduccion) : { resultado: `Ningún punto de ${lugar} tiene carga y objetivo de calidad para comparar.`, significado: "Por lo anterior, no es posible simular una reducción.", seguimiento: "En consecuencia, se recomienda medir el caudal y la DBO5 en los puntos con objetivo de calidad." }} className="mt-4 rounded-md" />
      {peor && (
        <Plegado titulo={`Fórmula y cálculo en ${peor.codigo}`} className="mt-4">
          <Formula latex={tex`\begin{aligned} R_{min} &= \left(1 - \frac{C_{adm}}{C_c}\right) \times 100 \\ &= \left(1 - \frac{${peor.admite.toLocaleString("es-CO", { maximumFractionDigits: 1 }).replace(",", "{,}")}}{${peor.kg.toLocaleString("es-CO", { maximumFractionDigits: 1 }).replace(",", "{,}")}}\right) \times 100 \approx ${peor.necesita}\ \% \end{aligned}`} />
          <p className="text-xs leading-relaxed text-stone-600">R<sub>min</sub>: reducción mínima, redondeada al entero superior. C<sub>c</sub>: carga medida en el punto. C<sub>adm</sub>: carga máxima. Su origen, con tablas y campos, está en «Sustento técnico».</p>
        </Plegado>
      )}
    </TarjetaTablero>
  );
}
