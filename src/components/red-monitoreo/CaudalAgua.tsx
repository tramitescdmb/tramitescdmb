import { ArrowLeft, ChevronDown, ChevronRight, WavesArrowDown } from "lucide-react";
import { AFOROS, ALTO, filasCaudal, litros, NIVELES_CAUDAL, ORDEN_CAUDAL, textoRelacion, type FilaCaudal, type PuntoCaudal } from "@/lib/red-monitoreo-caudal";
import { type Cercano, type Radio } from "@/lib/red-monitoreo-cruce";
import { fechaTexto, plural } from "@/lib/red-monitoreo-formato";
import { TarjetaTablero } from "@/components/tablero";
import { Presentacion } from "@/components/red-monitoreo/Presentacion";
import { Distancia, TramitesCerca } from "@/components/red-monitoreo/PuntoCarga";

const PRIMEROS = 4;
const VISIBLES = 12;
/** La escala de las barras, en porcentaje del caudal habitual. Lo que la pasa llega al borde. */
const TOPE = 200;
type Filas = ReturnType<typeof filasCaudal>;

/** Al lado del mapa: cuántos puntos hay de cada color y por dónde empezar, o el punto que se tocó. */
export function PanelCaudal({ filas, fila, cerca, km, alCambiar, alElegir, volver }: { filas: Filas; fila?: FilaCaudal; cerca: Cercano[] | null; km: Radio; alCambiar: (km: Radio) => void; alElegir: (p: PuntoCaudal | null) => void; volver: string }) {
  if (fila) {
    const { punto: p, relacion: r, nivel } = fila;
    return (
      <div className="flex-1 px-4 py-3">
        <button type="button" onClick={() => alElegir(null)} className="inline-flex items-center gap-1 text-xs font-medium text-cdmb-700 hover:underline"><ArrowLeft className="h-3.5 w-3.5" aria-hidden />Volver a {volver}</button>
        <div className="mt-2 flex gap-3">
          <span className="w-1.5 flex-none rounded-full" style={{ backgroundColor: NIVELES_CAUDAL[nivel].fondo }} aria-hidden />
          <div>
            <h3 className="text-sm font-semibold text-stone-900">{p.codigo}</h3>
            <p className="text-xs text-stone-600">{[p.corriente, p.municipio].filter(Boolean).join(", ")}</p>
            <p className="mt-1 text-xl font-semibold leading-tight tabular-nums text-stone-900">{litros(p.caudal)}</p>
            <p className="text-xs leading-snug tabular-nums text-stone-600">Medido el {fechaTexto(p.fecha)}. {r === null ? `Tiene ${plural(p.anteriores, "medición anterior", "mediciones anteriores")}; se necesitan ${AFOROS} para comparar.` : `El ${textoRelacion(r)} del habitual, ${litros(p.habitual!)}.`}</p>
          </div>
        </div>
        {cerca && <TramitesCerca titulo="Concesiones de aguas" primeros="Las más cercanas" cerca={cerca} km={km} alCambiar={alCambiar} />}
      </div>
    );
  }
  const bajos = filas.filter((f) => f.nivel === "bajo");
  return (
    <div className="flex-1 space-y-4 px-4 py-3 text-sm">
      <dl className="space-y-1.5">
        {ORDEN_CAUDAL.map((n) => { const cuantos = filas.filter((f) => f.nivel === n).length; return cuantos > 0 && (
          <div key={n} className="flex items-center gap-2"><span className="h-3.5 w-3.5 flex-none rounded-full" style={{ backgroundColor: NIVELES_CAUDAL[n].fondo }} aria-hidden /><dt className="flex-1">{NIVELES_CAUDAL[n].nombre}</dt><dd className="font-semibold tabular-nums text-stone-900">{cuantos}</dd></div>
        ); })}
      </dl>
      {bajos.length > 0 && (
        <div className="border-t border-stone-200 pt-3">
          <h3 className="font-semibold text-stone-900">Puntos por revisar primero</h3>
          <p className="text-xs text-stone-600">Caudal bajo{bajos[0].concesiones !== null && ` y más concesiones a ${km} km o menos`}.</p>
          {bajos[0].concesiones !== null && <div className="mt-2 flex"><Distancia km={km} alCambiar={alCambiar} /></div>}
          <ul className="mt-2 space-y-1">
            {bajos.slice(0, PRIMEROS).map((f) => (
              <li key={f.punto.id}>
                <button type="button" onClick={() => alElegir(f.punto)} className="flex w-full items-center gap-2 rounded-md border border-stone-200 px-2.5 py-1.5 text-left hover:bg-stone-50">
                  <span className="h-7 w-1.5 flex-none rounded-full" style={{ backgroundColor: NIVELES_CAUDAL.bajo.fondo }} aria-hidden />
                  <span className="min-w-0 flex-1"><span className="block font-semibold text-stone-900">{f.punto.codigo}</span><span className="block text-xs text-stone-600">{f.punto.corriente}. {textoRelacion(f.relacion!)} de lo habitual{f.concesiones !== null && `, ${plural(f.concesiones, "concesión", "concesiones")}`}</span></span>
                  <ChevronRight className="h-4 w-4 flex-none text-stone-500" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="text-xs leading-relaxed text-stone-600">Al tocar un punto del mapa sale su caudal{filas[0]?.concesiones != null && " y las concesiones de aguas que tiene cerca"}.</p>
    </div>
  );
}

const REJILLA = "grid w-full items-center gap-x-4 gap-y-1 px-2 py-1.5 text-left sm:grid-cols-[11rem_minmax(0,1fr)_13rem_7rem]";

function Fila({ f, elegido, alElegir }: { f: FilaCaudal; elegido?: string; alElegir: (p: PuntoCaudal) => void }) {
  const { punto: p, relacion: r, nivel, concesiones } = f;
  return (
    <li>
      <button type="button" onClick={() => alElegir(p)} aria-current={p.id === elegido ? "true" : undefined} className={`${REJILLA} rounded hover:bg-stone-50 ${p.id === elegido ? "bg-cdmb-100" : ""}`}>
        <span className="text-sm leading-tight"><strong className="font-medium text-stone-900">{p.codigo}</strong><span className="block text-xs text-stone-600">{[p.corriente, p.municipio].filter(Boolean).join(", ")}</span></span>
        <span className="relative block h-5 rounded bg-stone-100 [print-color-adjust:exact]">
          {r !== null && <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.max(1, Math.min(100, (r / TOPE) * 100))}%`, backgroundColor: NIVELES_CAUDAL[nivel].fondo }} />}
          {r !== null && <span className="absolute -inset-y-0.5 left-1/2 w-0.5 bg-stone-900" />}
        </span>
        <span className="text-xs leading-tight tabular-nums text-stone-600"><strong className="block text-sm font-semibold text-stone-900">{r === null ? litros(p.caudal) : `${textoRelacion(r)} de lo habitual`}</strong>{r === null ? `${plural(p.anteriores, "medición anterior", "mediciones anteriores")}` : `${litros(p.caudal)}, habitual ${litros(p.habitual!)}`}</span>
        {concesiones !== null && <span className="text-xs tabular-nums text-stone-600"><strong className="text-sm font-semibold text-stone-900">{concesiones}</strong> {concesiones === 1 ? "concesión" : "concesiones"}</span>}
      </button>
    </li>
  );
}

/** Debajo del mapa: cada punto con su último aforo frente al habitual y las concesiones que tiene cerca. */
export function CaudalPuntos({ lugar, filas, km, elegido, alElegir }: { lugar: string; filas: Filas; km: Radio; elegido?: string; alElegir: (p: PuntoCaudal) => void }) {
  if (!filas.length) return null;
  const comparables = filas.filter((f) => f.nivel !== "poco");
  const ver = comparables.length ? comparables : filas;
  const [primeras, resto] = [ver.slice(0, VISIBLES), ver.slice(VISIBLES)];
  const conPermiso = filas[0].concesiones !== null;
  const sin = filas.length - ver.length;
  return (
    <TarjetaTablero
      icon={WavesArrowDown}
      titulo={`Caudal medido en los puntos de ${lugar}${conPermiso ? " y concesiones de aguas cercanas" : ""}`}
      descripcion="Última medición de cada punto frente a su caudal habitual"
      detalle={<Presentacion item={{ algoritmo: conPermiso ? "Razón entre el último aforo y la mediana de los anteriores, y conteo por proximidad" : "Razón entre el último aforo y la mediana de los anteriores", mide: `Caudal de la última medición (aforo) como porcentaje del habitual del mismo punto${conPermiso ? `, y concesiones de aguas con resolución a ${km} km o menos en línea recta` : ""}.`, objetivo: "Establecer en qué puntos corría menos agua de la habitual y dónde conviene revisar primero las captaciones." }} />}
      className="print:break-inside-auto!"
    >
      <p className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-700">
        {ORDEN_CAUDAL.slice(0, 3).map((n) => <span key={n} className="flex items-center gap-1.5"><span className="h-3 w-5 rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: NIVELES_CAUDAL[n].fondo }} aria-hidden />{NIVELES_CAUDAL[n].nombre}</span>)}
        <span className="flex items-center gap-1.5"><span className="h-3.5 w-0.5 bg-stone-900 [print-color-adjust:exact]" aria-hidden />Raya negra: caudal habitual (100 %)</span>
      </p>
      <ul className="space-y-0.5">{primeras.map((f) => <Fila key={f.punto.id} f={f} elegido={elegido} alElegir={alElegir} />)}</ul>
      {resto.length > 0 && (
        <details open={resto.some((f) => f.punto.id === elegido) || undefined} className="group mt-1 print:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 px-2 py-2 text-xs font-semibold text-cdmb-700 hover:underline [&::-webkit-details-marker]:hidden">Ver {resto.length === 1 ? "el punto restante" : `los otros ${resto.length} puntos`}<ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" aria-hidden /></summary>
          <ul className="space-y-0.5">{resto.map((f) => <Fila key={f.punto.id} f={f} elegido={elegido} alElegir={alElegir} />)}</ul>
        </details>
      )}
      <p className="mt-2 text-xs leading-relaxed text-stone-600">
        Caudal habitual: valor central (mediana) de las mediciones anteriores del punto, con {AFOROS} o más.{comparables.some((f) => f.relacion! > ALTO) && ` La barra llega hasta el ${TOPE} %.`}
        {sin > 0 && ` ${sin === 1 ? "No aparece 1 punto que tiene" : `No aparecen ${sin} puntos que tienen`} menos mediciones anteriores.`}
        {conPermiso && " Una misma concesión puede quedar cerca de varios puntos, por eso los conteos no se suman."}
      </p>
    </TarjetaTablero>
  );
}
