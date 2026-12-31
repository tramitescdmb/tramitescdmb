import { ArrowRight, ClipboardCheck } from "lucide-react";
import { balance } from "@/lib/red-monitoreo-cargas-texto";
import type { Permisos } from "@/lib/red-monitoreo-cruce";
import { corrientesConExceso, resumirDecision } from "@/lib/red-monitoreo-decision";
import type { PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { TarjetaTablero } from "@/components/tablero";
import { CABE, PASA } from "@/components/red-monitoreo/CargaAdmisible";

type Props = { lugar: string; puntos: PuntoPanorama[]; permisos: Permisos | null; km: number; /** El punto elegido en el mapa. */ foco?: string; /** Abre el recorrido de una corriente. Null si no tiene. */ verCorriente: (corriente: string) => (() => void) | null; /** El periodo elegido ya pasó: no se sugieren acciones con él. */ pasado?: boolean };

/** El estado de la carga, dónde empezar y qué hacer. El sustento queda en los pasos. */
export function DecisionCarga({ lugar, puntos, permisos, km, foco, verCorriente, pasado }: Props) {
  const r = resumirDecision(puntos, permisos, km, foco);
  if (!r) return null;
  const corrientes = foco ? [] : corrientesConExceso(puntos);
  const tono = r.sobra === null ? "#b9b3a5" : r.sobra ? PASA : CABE;
  return (
    <TarjetaTablero icon={ClipboardCheck} titulo={`Resumen de la carga contaminante de ${foco ?? lugar}`} descripcion="DBO5, última muestra con caudal de cada punto" className="print:break-inside-auto!">
      <p className="mb-4 text-sm leading-relaxed text-stone-700">La carga máxima es la que puede transportar la corriente en un punto sin incumplir su objetivo de calidad. La diferencia por encima de ese valor es el exceso de carga.</p>
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-2">
        <dl className="grid content-start gap-4">
          {r.datos.map((d) => (
            <div key={d.rotulo} className="border-l-8 pl-4 [print-color-adjust:exact]" style={{ borderColor: tono }}>
              <dt className="text-xs font-semibold text-stone-600">{d.rotulo}</dt>
              <dd className="text-2xl font-semibold leading-tight tabular-nums text-stone-900">{d.cifra}</dd>
              <dd className="mt-0.5 text-sm text-stone-700">{d.texto}</dd>
            </div>
          ))}
        </dl>
        <div>
          <h3 className="text-xs font-semibold text-stone-600">Acciones sugeridas</h3>
          {pasado ? <p className="mt-1.5 text-sm leading-relaxed text-stone-800">Estas cifras corresponden a un periodo pasado y sirven de comparación. Las visitas se programan con los últimos datos, disponibles en «Últimos datos».</p> : <ol className="mt-1.5 space-y-2.5">
            {r.acciones.map((t, i) => (
              <li key={t} className="flex gap-2.5 text-sm leading-snug text-stone-800">
                <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-cdmb-200 text-xs font-semibold text-cdmb-950 [print-color-adjust:exact]">{i + 1}</span>
                <span className="pt-0.5">{t}</span>
              </li>
            ))}
          </ol>}
        </div>
      </div>
      {corrientes.length > 0 && (
        <div className="mt-5 border-t border-stone-200 pt-4">
          <h3 className="text-sm font-semibold text-stone-900">Corrientes con exceso de carga <span className="font-normal text-stone-600">En orden, de mayor a menor exceso en su punto más crítico</span></h3>
          <ol className="mt-2 divide-y divide-stone-100">
            {corrientes.map((c, i) => {
              const ver = verCorriente(c.corriente);
              return (
                <li key={c.corriente} className="grid gap-x-4 gap-y-1 py-2 text-sm sm:grid-cols-[1.5rem_12rem_minmax(0,1fr)_minmax(0,1.3fr)_7rem] sm:items-center">
                  <span className="hidden font-semibold tabular-nums text-stone-600 sm:block">{i + 1}</span>
                  <span className="font-semibold text-stone-900">{c.corriente}</span>
                  <span className="text-stone-700">
                    <span className="flex gap-0.5" aria-hidden>{Array.from({ length: c.evaluados }, (_, k) => <span key={k} className="h-2.5 max-w-5 flex-1 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: k < c.pasan ? PASA : CABE }} />)}</span>
                    <span className="text-xs">{c.pasan} de {c.evaluados} {c.evaluados === 1 ? "punto" : "puntos"} con exceso</span>
                  </span>
                  <span className="text-xs leading-snug text-stone-700"><strong className="block text-sm font-semibold tabular-nums text-stone-900">{balance(c.peor.carga)} en {c.peor.codigo}</strong>El {c.exceso} % de la carga de esa muestra</span>
                  {ver ? <button type="button" onClick={ver} className="inline-flex items-center gap-1 text-xs font-semibold text-cdmb-700 hover:underline sm:justify-end print:hidden">Ver recorrido<ArrowRight className="h-3.5 w-3.5" aria-hidden /></button> : <span />}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <p className="mt-4 text-xs leading-relaxed text-stone-600">La DBO5 mide la materia orgánica del agua, como la de las aguas residuales; un valor mayor implica menos oxígeno disponible para la vida acuática. Cada resultado corresponde a la fecha de la muestra y no representa el año completo; por lo anterior, estas cifras orientan la prioridad de las visitas y el origen de la contaminación se determina en campo.</p>
    </TarjetaTablero>
  );
}
