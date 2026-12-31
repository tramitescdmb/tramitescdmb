import { TresPartes } from "@/components/red-monitoreo/TresPartes";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { interpretarCumplimiento, interpretarUltima } from "@/lib/red-monitoreo-interpretacion";
import type { Partes } from "@/lib/red-monitoreo-partes";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, Lightbulb, Target, TriangleAlert } from "lucide-react";
import type { Rango } from "@/lib/red-monitoreo";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { fechaTexto, intervalo, plural } from "@/lib/red-monitoreo-formato";
import type { Prioridad, PuntoPanorama } from "@/lib/red-monitoreo-panorama";
import { claseAgua, VISTAS_RELIEVE, type ClaveVista } from "@/lib/red-monitoreo-panorama-vistas";
import { loPermitido } from "@/lib/red-monitoreo-rios";
import { TarjetaTablero } from "@/components/tablero";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

/** Las partes de la Ficha ambiental que salen igual en la pantalla y en el PDF. */

const TEMAS: ClaveVista[] = ["agua", "lluvia", "incendios", "territorio"];

export function InterpretacionLugar({ lugar, lecturas, fechas }: { lugar: string; lecturas: Record<ClaveVista, Partes | null>; fechas: Record<ClaveVista, string> }) {
  return (
    <TarjetaTablero icon={Lightbulb} titulo={`Interpretación de los datos de ${lugar}`} className="print:break-inside-auto!">
      <dl className="grid gap-x-8 gap-y-4 md:grid-cols-2 print:grid-cols-2">
        {TEMAS.flatMap((k) => (lecturas[k] ? [[k, lecturas[k]] as const] : [])).map(([k, lectura]) => (
          <div key={k} className="print:break-inside-avoid">
            <dt className="text-sm font-semibold text-stone-900">{VISTAS_RELIEVE[k].nombre}{fechas[k] && <span className="font-normal text-stone-600">, {fechas[k]}</span>}</dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-stone-700"><TresPartes de={lectura} /></dd>
          </div>
        ))}
      </dl>
    </TarjetaTablero>
  );
}

/** Los puntos con objetivo de calidad, de menor a mayor cumplimiento. `max` acorta la lista del PDF. */
export function CumplimientoPuntos({ lugar, municipio, evaluados, rango, periodo, max = Infinity }: { lugar: string; municipio: string | null; evaluados: Prioridad[]; rango: Rango | null; periodo: Rango | null; max?: number }) {
  if (!evaluados.length || !rango)
    return (
      <TarjetaTablero icon={Target} titulo={`Objetivos de calidad del agua en ${lugar}`}>
        <Interpretacion lectura={{ resultado: `${municipio ?? "La jurisdicción"} no tiene en estas fechas puntos de monitoreo con objetivo de calidad.`, significado: "Por lo anterior, no es posible evaluar el cumplimiento.", seguimiento: "En consecuencia, se recomienda mantener el muestreo y ampliar el periodo consultado." }} className="rounded-md" />
      </TarjetaTablero>
    );
  const tramos = evaluados.slice(0, max);
  return (
    <TarjetaTablero
      icon={Target}
      titulo={`Cumplimiento de los objetivos de calidad por punto en ${lugar}`}
      descripcion={`${intervalo(rango.desde, rango.hasta)}. ${tramos.length < evaluados.length ? `Los ${tramos.length} puntos con menor cumplimiento, de ${evaluados.length} evaluados` : "De menor a mayor cumplimiento"}`}
      className="print:break-inside-auto!"
      detalle={<Presentacion item={{ algoritmo: "Porcentaje de resultados que cumplen el objetivo de calidad del tramo", mide: "Resultados de laboratorio y de campo que cumplen, sobre los evaluados, de menor a mayor.", objetivo: `Identificar los puntos de las corrientes de ${municipio ? "este municipio" : "la jurisdicción"} que requieren atención y el parámetro crítico de cada uno.` }} />}
    >
      <Interpretacion lectura={interpretarCumplimiento(evaluados)} className="mb-4 rounded-md" />
      <Extenso key={lugar} total={plural(tramos.length, "punto", "puntos")}>
        <table className="w-full text-sm">
          <thead className="border-b border-stone-200 text-left text-xs text-stone-600">
            <tr><th scope="col" className="py-2 pr-3 font-medium">Punto</th><th scope="col" className="px-3 font-medium">Corriente, tramo y uso</th><th scope="col" className="w-48 px-3 font-medium">Cumple</th><th scope="col" className="pl-3 font-medium">Parámetro más alejado de su objetivo</th></tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {tramos.map((t) => (
              <tr key={t.id}>
                <th scope="row" className="py-2 pr-3 text-left font-medium text-stone-900">{t.nombre.includes(t.codigo) ? t.nombre : `${t.codigo} · ${t.nombre}`}</th>
                <td className="px-3 text-stone-700">
                  {t.corriente}, tramo {t.tramo}, {t.uso.toLowerCase()}{!municipio && `, ${t.municipio}`}
                  {t.rio && (
                    <Link prefetch={false} href={`/red-monitoreo/rios?${new URLSearchParams({ rio: t.rio, ...periodo })}`} className="flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline print:hidden">
                      Ver la corriente
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  )}
                </td>
                <td className="px-3">
                  <span className="flex items-center gap-2">
                    <span className={`h-2 flex-1 overflow-hidden rounded-full [print-color-adjust:exact] ${t.cumplen ? "bg-stone-100" : "bg-red-500"}`}><span className="block h-full rounded-full [print-color-adjust:exact]" style={{ width: `${(t.cumplen / t.evaluados) * 100}%`, backgroundColor: claseAgua(t.cumplen / t.evaluados).fondo }} /></span>
                    <span className={`w-20 flex-none text-right text-xs tabular-nums ${t.cumplen ? "text-stone-900" : "font-semibold text-red-700"}`}>{!t.cumplen && <TriangleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-label="No cumple" />}{t.cumplen} de {t.evaluados}</span>
                  </span>
                </td>
                <td className="pl-3 text-stone-700">{t.peor ? <>{t.peor.parametro}: <strong className="font-semibold text-stone-900">{`${numero(t.peor.valor)} ${t.peor.unidad}`.trim()}</strong>; {loPermitido(t.peor.objetivo, t.peor.unidad)}. No cumple.{t.peor.cuando && <span className="mt-0.5 block text-xs text-stone-600">{t.peor.cuando}.</span>}</> : "Ninguno por fuera de su objetivo"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Extenso>
      <p className="mt-3 text-xs text-stone-600">Con varias muestras en el periodo, el valor de cada parámetro es el central (mediana).</p>
    </TarjetaTablero>
  );
}

export function UltimaMedicion({ lugar, puntos }: { lugar: string; puntos: PuntoPanorama[] }) {
  if (!puntos.length)
    return (
      <TarjetaTablero icon={ClipboardCheck} titulo={`Última medición de cada punto en ${lugar}`}>
        <Interpretacion lectura={{ resultado: `Sin mediciones del aire ni del agua en ${lugar} en el periodo.`, significado: "Por lo anterior, no es posible describir el estado de sus puntos.", seguimiento: "En consecuencia, se recomienda ampliar el periodo o programar la medición." }} className="rounded-md" />
      </TarjetaTablero>
    );
  return (
    <TarjetaTablero icon={ClipboardCheck} titulo={`Última medición de cada punto en ${lugar}`} className="print:break-inside-auto!">
      <Interpretacion lectura={interpretarUltima(lugar, puntos)} className="mb-4 rounded-md" />
      <Extenso key={lugar} total={plural(puntos.length, "punto", "puntos")}>
      <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-3">
        {puntos.map((x) => (
          <li key={x.id} className="flex items-center gap-3 border-b border-stone-100 py-2">
            <span className="flex h-8 w-12 flex-none items-center justify-center rounded text-sm font-semibold [print-color-adjust:exact]" style={{ backgroundColor: x.categoria.fondo, color: x.categoria.texto }}>{x.valor}</span>
            <span className="min-w-0 text-xs text-stone-600"><span className="block truncate text-sm font-medium text-stone-900" title={x.nombre}>{x.nombre.includes(x.codigo) ? x.nombre : `${x.codigo} · ${x.nombre}`}</span>{x.red === "AIRE" ? "ICA del aire" : "ICA7 del agua"}, {fechaTexto(x.fecha)}</span>
          </li>
        ))}
      </ul>
      </Extenso>
    </TarjetaTablero>
  );
}
