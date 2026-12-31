import { useState } from "react";
import { ArrowLeft, TrendingUp } from "lucide-react";
import { avanceCorrientes, avancePunto, avanceTotal, conSigno, ORDEN_SENTIDO, parte, puntosDe, SENTIDOS, textoCambio, textoConteo, type Cambio, type PuntoAvance } from "@/lib/red-monitoreo-avance";
import { plural } from "@/lib/red-monitoreo-formato";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";

/** El cumplimiento de antes (círculo vacío) y el de ahora (lleno), sobre una escala de 0 a 100 %. */
function Recta({ c }: { c: Pick<Cambio, "antes" | "ahora" | "sentido"> }) {
  const [a, b] = [parte(c.antes), parte(c.ahora)];
  const { fondo } = SENTIDOS[c.sentido];
  return (
    <span className="relative mx-2 block h-5" role="img" aria-label={`Cumplimiento: de ${textoCambio(c)}`}>
      <span className="absolute inset-x-0 top-1/2 h-px bg-stone-300" />
      {[0, 50, 100].map((x) => <span key={x} className="absolute top-1 h-3 w-px bg-stone-300" style={{ left: `${x}%` }} />)}
      <span className="absolute top-1/2 h-1.5 -translate-y-1/2 [print-color-adjust:exact]" style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%`, backgroundColor: fondo }} />
      <span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-600 bg-white" style={{ left: `${a}%` }} />
      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-stone-800 [print-color-adjust:exact]" style={{ left: `${b}%`, backgroundColor: fondo }} />
    </span>
  );
}

const Sello = ({ c }: { c: Cambio }) => <span className="inline-block rounded px-2 py-0.5 text-xs font-medium text-stone-900 [print-color-adjust:exact]" style={{ backgroundColor: SENTIDOS[c.sentido].fondo }}>{SENTIDOS[c.sentido].nombre}</span>;
const Cifra = ({ c }: { c: Pick<Cambio, "antes" | "ahora"> }) => <span className="whitespace-nowrap tabular-nums"><strong className="font-semibold text-stone-900">{textoCambio(c)}</strong> <span className="text-xs text-stone-600">({conSigno(puntosDe(c))})</span><span className="block text-xs text-stone-600">{textoConteo(c)}</span></span>;

export const CompararCon = ({ anios, base, alCambiar }: { anios: string[]; base: string; alCambiar: (a: string) => void }) => (
  <div role="group" aria-label="Año con el que se compara" className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-stone-600">
    Comparar con
    {anios.map((a) => (
      <button key={a} type="button" aria-pressed={a === base} onClick={() => alCambiar(a)} className={`rounded border px-2.5 py-1.5 tabular-nums ${a === base ? "border-cdmb-300 bg-cdmb-200 text-cdmb-950" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"}`}>{a}</button>
    ))}
  </div>
);

/** Al lado del mapa: con qué año se compara y cuántas corrientes cambiaron, o el punto que se tocó. */
export function PanelAvance({ puntos, punto, anios, base, actual, alCambiar, alElegir }: { puntos: PuntoAvance[]; punto?: PuntoAvance; anios: string[]; base: string; actual: string; alCambiar: (a: string) => void; alElegir: (p: PuntoAvance | null) => void }) {
  const corrientes = avanceCorrientes(puntos, base);
  const c = punto && avancePunto(punto, base);
  const total = avanceTotal(puntos, base);
  return (
    <div className="flex-1 space-y-4 px-4 py-3 text-sm">
      <CompararCon anios={anios} base={base} alCambiar={alCambiar} />
      {punto && c ? (
        <div>
          <button type="button" onClick={() => alElegir(null)} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline"><ArrowLeft className="h-3.5 w-3.5" aria-hidden />Todas las corrientes</button>
          <h3 className="mt-2 font-semibold leading-tight text-stone-900">{punto.codigo}</h3>
          <p className="text-xs text-stone-600">{[punto.corriente, punto.municipio].filter(Boolean).join(", ")}</p>
          <p className="mt-2"><Sello c={c} /></p>
          <table className="mt-3 w-full text-xs">
            <caption className="pb-1 text-left text-stone-600">Resultados que cumplen, de los evaluados</caption>
            <thead className="border-b border-stone-200 text-stone-600"><tr><th scope="col" className="py-1 text-left font-medium">Parámetro</th><th scope="col" className="px-1 text-right font-medium">{base}</th><th scope="col" className="text-right font-medium">{actual.length > 4 ? "Periodo" : actual}</th></tr></thead>
            <tbody className="divide-y divide-stone-100 tabular-nums text-stone-800">
              {c.parametros.map((x) => <tr key={x.codigo}><th scope="row" className="py-1 text-left font-normal">{x.nombre}</th><td className="whitespace-nowrap px-1 text-right">{x.antes.join(" de ")}</td><td className="whitespace-nowrap text-right font-semibold">{x.ahora.join(" de ")}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : total ? (
        <>
          <div>
            <p className="text-xs text-stone-600">Resultados que cumplen el objetivo de calidad, {base} a {actual}</p>
            <p className="text-2xl font-semibold tabular-nums text-stone-900">{textoCambio(total)}</p>
            <p className="text-xs tabular-nums text-stone-600">{textoConteo(total)} resultados</p>
          </div>
          <dl className="space-y-1.5">
            {ORDEN_SENTIDO.map((s) => { const n = corrientes.filter((x) => x.sentido === s).length; return n > 0 && (
              <div key={s} className="flex items-center gap-2"><span className="h-3.5 w-3.5 flex-none rounded-full" style={{ backgroundColor: SENTIDOS[s].fondo }} aria-hidden /><dt className="flex-1">{n === 1 ? SENTIDOS[s].nombre : SENTIDOS[s].varias}</dt><dd className="font-semibold tabular-nums text-stone-900">{plural(n, "corriente", "corrientes")}</dd></div>
            ); })}
          </dl>
          <p className="text-xs leading-relaxed text-stone-600">Al tocar un punto del mapa se muestra el cambio de cada parámetro.</p>
        </>
      ) : <p className="text-stone-700">Ningún punto tiene los mismos parámetros en las dos fechas.</p>}
    </div>
  );
}

const REJILLA = "grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1.4fr)_8.5rem_9rem]";

/** Debajo del mapa: cada corriente, de la que más desmejoró a la que más mejoró, y sus puntos. */
export function AvanceCorrientes({ lugar, puntos, base, actual, elegido, alElegir }: { lugar: string; puntos: PuntoAvance[]; base: string; actual: string; elegido?: string; alElegir: (p: PuntoAvance) => void }) {
  const [abierto, setAbierto] = useState<string>();
  const corrientes = avanceCorrientes(puntos, base);
  if (!corrientes.length) return null;
  // Primero las que requieren intervención.
  const grupos = (["desmejora", "igual", "mejora", "poco"] as const).flatMap((s) => { const suyas = corrientes.filter((c) => c.sentido === s); return suyas.length ? [{ nombre: `${SENTIDOS[s].varias} (${suyas.length})`, suyas }] : []; });
  // Un punto tocado en el mapa abre el grupo de su corriente. Este bloque se arma de nuevo con cada punto.
  const inicial = grupos.find((g) => g.suyas.some((c) => c.puntos.some((p) => p.punto.codigo === elegido))) ?? grupos[0];
  const tarjeta = (suyas: typeof corrientes, grupo: string) => (
    <TarjetaTablero
      icon={TrendingUp}
      titulo={`Avance de las corrientes de ${lugar}`}
      descripcion={`${grupo}. ${base} frente a ${actual}`}
      detalle={
        <Presentacion
          item={{
            algoritmo: "Diferencia de cumplimiento entre dos fechas, con los mismos puntos y parámetros, y prueba exacta de Fisher",
            mide: "Porcentaje de resultados que cumplen el objetivo de calidad de su tramo en cada fecha. La diferencia va en puntos porcentuales.",
            objetivo: "Establecer qué corrientes mejoraron y cuáles requieren intervención, y verificar el resultado de la gestión.",
          }}
        />
      }
      className="print:break-inside-auto!"
    >
      <p className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-stone-700">
        <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-stone-600 bg-white" aria-hidden />{base}</span>
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded-full border border-stone-800 bg-stone-300" aria-hidden />{actual}, con el color de su cambio</span>
        <span>Escala de 0 a 100 % de cumplimiento</span>
      </p>
      <div className={`${REJILLA} hidden border-b border-stone-200 pb-1.5 text-xs font-medium text-stone-600 sm:grid`}><span>Corriente</span><span className="flex justify-between"><span>0 %</span><span>50 %</span><span>100 %</span></span><span>Cumplimiento</span><span>Cambio</span></div>
      <ul className="divide-y divide-stone-200">
        {suyas.map((c) => (
          <li key={c.corriente}>
            <details className="group" open={c.puntos.some((p) => p.punto.codigo === elegido) || undefined}>
              <summary className={`${REJILLA} cursor-pointer py-2.5 text-sm hover:bg-stone-50`}>
                <span><strong className="font-semibold text-stone-900">{c.corriente}</strong><span className="block text-xs text-cdmb-700 group-open:hidden">Ver {plural(c.puntos.length, "punto", "puntos")}</span><span className="hidden text-xs text-cdmb-700 group-open:block">Ocultar</span></span>
                <Recta c={c} />
                <Cifra c={c} />
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><Sello c={c} />{c.ahora[0] === c.ahora[1] && <span className="text-xs font-medium text-cdmb-800">Cumple todo</span>}</span>
              </summary>
              <ul className="mb-3 space-y-0.5 rounded-md bg-stone-50 px-2 py-2 [print-color-adjust:exact]">
                {c.puntos.map((p) => (
                  <li key={p.punto.id}>
                    <button type="button" onClick={() => alElegir(p.punto)} aria-current={p.punto.codigo === elegido ? "true" : undefined} className={`${REJILLA} w-full rounded px-1 py-1 text-left text-xs hover:bg-white ${p.punto.codigo === elegido ? "bg-cdmb-100" : ""}`}>
                      <span><strong className="font-semibold text-stone-900">{p.punto.codigo}</strong>{p.punto.municipio && `, ${p.punto.municipio}`}</span>
                      <Recta c={p} />
                      <Cifra c={p} />
                      <span>{p.ahora[0]} de {p.ahora[1]} cumplen</span>
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-stone-600">Entre paréntesis, la diferencia en puntos porcentuales; debajo, los resultados que cumplen, de los evaluados. Solo se incluyen los puntos y parámetros medidos en las dos fechas, con los objetivos de calidad vigentes. Un punto se excluye si no tiene muestras en {base}, no se midió en {actual} o no tiene objetivo de calidad.</p>
    </TarjetaTablero>
  );
  return <UnoALaVez rotulo="Corrientes según su cambio" mando={{ elegido: abierto ?? inicial.nombre, alElegir: setAbierto }} resultados={grupos.map((g) => ({ nombre: g.nombre, icono: "Evolución anual", contenido: tarjeta(g.suyas, g.nombre.replace(/ \(.*/, "")) }))} />;
}
