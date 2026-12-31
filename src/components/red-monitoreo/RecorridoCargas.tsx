"use client";

import { TresPartes } from "@/components/red-monitoreo/TresPartes";
import { Fragment, useState } from "react";
import { Waves } from "lucide-react";
import { parametroDe } from "@/lib/red-monitoreo";
import { DIAS_CAMPANA, mayorExceso, PARAMETROS_CARGA, type ParametroCarga } from "@/lib/red-monitoreo-cargas";
import { kilos } from "@/lib/red-monitoreo-cargas-texto";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo } from "@/lib/red-monitoreo-formato";
import { interpretarCarga, interpretarCorriente } from "@/lib/red-monitoreo-interpretacion";
import type { Recorridos } from "@/lib/red-monitoreo-recorridos";
import { puntoDeEjemplo, sustentoCargas } from "@/lib/red-monitoreo-sustento";
import { TarjetaTablero } from "@/components/tablero";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { Plegado } from "@/components/red-monitoreo/Plegado";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { BAJA, RioCarga, SUBE } from "@/components/red-monitoreo/RioCarga";
import { Sustento } from "@/components/red-monitoreo/Sustento";

const CORTO: Record<ParametroCarga, string> = { DBO5: "DBO5", SOLIDOSSUSPENDIDOS: "Sólidos suspendidos", NITROGENOTOTAL: "Nitrógeno total", FOSFOROTOTAL: "Fósforo total" };
type Props = {
  recorridos: Recorridos;
  municipio: string | null;
  /** El punto tocado en el mapa: se abre su corriente. */
  punto?: string;
  interno: boolean;
  inicio?: { parametro?: string; rio?: string };
};

/** Una corriente a la vez: cuánta carga lleva en cada punto y entre cuáles aumenta. */
export function RecorridoCargas({ recorridos, municipio, punto, interno, inicio }: Props) {
  const [parametro, setParametro] = useState<ParametroCarga>(PARAMETROS_CARGA.find((p) => p === inicio?.parametro) ?? "DBO5");
  const [rio, setRio] = useState(inicio?.rio ?? null);
  const p = parametroDe("MDC", parametro)!;
  const nombre = p.nombre.toLowerCase().replace("(dbo5)", "(DBO5)");
  const lugar = municipio ?? "la jurisdicción";
  const corrientes = recorridos[parametro].filter((c) => !municipio || Object.values(c.municipios).includes(municipio)).toSorted((a, b) => b.puntos.at(-1)!.carga - a.puntos.at(-1)!.carga);
  const c = corrientes.find((x) => x.clave === rio) ?? corrientes.find((x) => x.puntos.some((y) => y.codigo === punto)) ?? corrientes[0];
  const controles = (
    <div className="flex flex-wrap items-end gap-3 print:hidden">
      {c && (
        <label className="text-xs font-medium text-stone-600">
          Corriente
          <select value={c.clave} onChange={(e) => setRio(e.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white px-2 py-2 text-sm font-normal text-stone-900">
            {corrientes.map((x) => <option key={x.clave} value={x.clave}>{x.nombre}</option>)}
          </select>
        </label>
      )}
      <div role="group" aria-label="Contaminante" className="flex flex-wrap gap-0.5 rounded-md border border-stone-200 p-0.5">
        {PARAMETROS_CARGA.map((x) => (
          <button key={x} type="button" aria-pressed={x === parametro} onClick={() => setParametro(x)} className={`rounded px-3 py-1.5 text-[13px] font-medium ${x === parametro ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700 hover:bg-stone-100"}`}>{CORTO[x]}</button>
        ))}
      </div>
    </div>
  );
  if (!c)
    return (
      <TarjetaTablero icon={Waves} titulo={`Recorrido de la carga en ${lugar}`}>
        {controles}
        <p className="mt-3 text-sm text-stone-700">Ninguna corriente de {lugar} tiene en estas fechas caudal y {nombre} en dos puntos o más. Con un solo punto no es posible identificar el tramo donde aumenta la carga.</p>
      </TarjetaTablero>
    );
  const ajeno = punto && !c.puntos.some((x) => x.codigo === punto) ? punto : null;
  const mayor = c.mayor === null ? null : c.tramos[c.mayor];
  const peor = mayorExceso(c.admisibles);
  const comparables = c.tramos.filter((t) => t.cambio !== null).length;
  const fechas = c.puntos.map((x) => x.fecha).sort();
  const lectura = interpretarCorriente({ nombre: c.nombre, parametro: CORTO[parametro], puntos: c.puntos, mayor, comparables, admisibles: c.admisibles, peor, repetido: c.repetidos[0] ?? null });
  const leyenda = [[SUBE, "Aumenta la carga"], [BAJA, "Disminuye la carga"], ...(comparables < c.tramos.length ? [["#d9d5c9", `No se comparan: más de ${DIAS_CAMPANA} días entre muestras o ambas por debajo de lo que mide el laboratorio`]] : [])];
  return (
    <TarjetaTablero icon={Waves} titulo={`${c.nombre}: recorrido de la carga de ${CORTO[parametro]}, kg por día`} descripcion={`Última muestra de cada punto, ${fechas[0] === fechas.at(-1) ? fechaTexto(fechas[0]) : intervalo(fechas[0], fechas.at(-1)!)}`} className="print:break-inside-auto!">
      {controles}
      {ajeno && <p className="mt-3 rounded-md border border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-800">{ajeno} no hace parte de este recorrido. {corrientes.some((x) => x.puntos.some((y) => y.codigo === ajeno)) ? "Elija su corriente en la lista para verlo." : "Su corriente no tiene en estas fechas dos puntos con caudal; por esta razón, no es posible identificar el tramo donde aumenta la carga."}</p>}
      <div className="mt-4">
        <Presentacion
          item={{
            algoritmo: "Balance de carga entre puntos consecutivos: caudal × concentración × 0,0864 (Decreto 1553 de 2024)",
            mide: `Kilogramos de ${nombre} que pasan por cada punto en un día. El ancho de la franja es proporcional a esa carga.`,
            objetivo: "Identificar el tramo con mayor aumento de la carga para priorizar allí las visitas de control.",
          }}
        />
      </div>
      <div className="mt-3 overflow-x-auto">
        <div className="min-w-[44rem]">
          <div className="flex justify-between text-xs font-medium text-stone-600"><span>Aguas arriba</span><span>Aguas abajo</span></div>
          <RioCarga puntos={c.puntos} tramos={c.tramos} mayor={mayor} />
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {leyenda.map(([color, texto]) => (
          <li key={texto} className="flex items-center gap-1.5"><span className="h-3 w-3 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: color }} aria-hidden />{texto}</li>
        ))}
      </ul>
      <Interpretacion className="mt-4 rounded-md" lectura={lectura} />
      <div className="mt-4 space-y-2">
        <Plegado opcional titulo="Cálculo de cada punto">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
                <tr>
                  <th scope="col" className="py-2 pr-3 font-medium">Punto</th>
                  <th scope="col" className="px-3 font-medium">Muestra</th>
                  <th scope="col" className="px-3 text-right font-medium">Caudal, L/s</th>
                  <th scope="col" className="px-3 text-right font-medium">{CORTO[parametro]}, {p.unidad}</th>
                  <th scope="col" className="px-3 text-right font-medium">Carga, kg/día</th>
                  <th scope="col" className="px-3 text-right font-medium">Cambio</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {c.puntos.map((x, i) => {
                  const cambio = c.tramos[i - 1]?.cambio ?? null;
                  return (
                    <Fragment key={x.codigo}>
                      <tr className={i ? "border-t border-stone-100" : ""}>
                        <th scope="row" className="py-2 pr-3 text-left font-normal"><span className="font-medium text-stone-900">{x.codigo}</span>{c.municipios[x.codigo] && <span className="text-stone-600">, {c.municipios[x.codigo]}</span>}</th>
                        <td className="whitespace-nowrap px-3 py-2 text-stone-700">{fechaTexto(x.fecha)}</td>
                        <td className="px-3 py-2 text-right">{numero(x.caudal)}</td>
                        <td className="px-3 py-2 text-right">{x.menorQue && "< "}{numero(x.concentracion)}</td>
                        <td className="px-3 py-2 text-right font-semibold text-stone-900">{x.menorQue && "< "}{kilos(x.carga)}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-right">{i === 0 ? "Primer punto" : cambio === null ? "No se compara" : `${cambio > 0 ? "+" : "−"}${kilos(Math.abs(cambio))}`}</td>
                      </tr>
                      <tr><td colSpan={6} className="pb-2.5 text-xs leading-relaxed text-stone-600"><TresPartes de={interpretarCarga({ ...x, kg: x.carga, admite: c.admisibles.find((a) => a.codigo === x.codigo)?.admite ?? null }, CORTO[parametro])} /></td></tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-stone-600">
            {c.puntos.some((x) => x.menorQue) && "«<»: el laboratorio no alcanzó a medir la concentración y la carga mostrada es la máxima posible. "}
            Cada carga corresponde al momento de la muestra; no es el promedio del año ni la carga de un vertimiento.
          </p>
        </Plegado>
        <Plegado opcional titulo={`Sustento técnico de ${c.nombre}: fórmulas, tablas y campos`}>
          <Sustento interno={interno} calculos={sustentoCargas({ parametro, nombre, punto: puntoDeEjemplo(c.puntos, mayor), tramo: mayor, admisible: peor ?? c.admisibles.at(-1) ?? null, repetido: c.repetidos[0] ?? null })} />
        </Plegado>
      </div>
    </TarjetaTablero>
  );
}
