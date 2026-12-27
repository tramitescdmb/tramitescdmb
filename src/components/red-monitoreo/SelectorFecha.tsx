"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Rotulo } from "@/components/red-monitoreo/iconos";
import { fechaDelMes, hayMes, partes, texto } from "@/lib/red-monitoreo-calendario";
import type { Rango } from "@/lib/red-monitoreo";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const NOMBRES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["lu", "ma", "mi", "ju", "vi", "sá", "do"];
const dos = (n: number) => String(n).padStart(2, "0");

const CELDA = "rounded-md py-1.5 text-center text-sm tabular-nums";
const activa = (elegida: boolean) => (elegida ? "bg-cdmb-200 font-semibold text-cdmb-950" : "text-stone-800 hover:bg-cdmb-50");
const APAGADA = "disabled:cursor-not-allowed disabled:bg-transparent disabled:text-stone-300";

/**
 * Fecha o mes: se escoge el año, el mes y el día, sin salirse de los que tienen datos. La ventana solo se cierra al
 * escoger el día (o el mes, si se pide un mes), al tocar por fuera o con Escape.
 */
export function SelectorFecha({
  rotulo,
  valor,
  limites,
  meses,
  extremo = "desde",
  soloMes = false,
  onChange,
}: {
  rotulo: string;
  /** «AAAA-MM-DD», o «AAAA-MM» si solo se pide el mes. */
  valor: string;
  limites: Rango;
  /** Meses con datos, «AAAA-MM». Sin la lista valen todos los que quedan entre los límites. */
  meses?: string[];
  /** Al escoger un mes, «desde» toma su primer día y «hasta» el último. */
  extremo?: "desde" | "hasta";
  soloMes?: boolean;
  onChange: (valor: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState(() => partes(valor || limites.hasta));
  const [anios, setAnios] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const conDatos = meses && new Set(meses);
  const hay = (a: number, m: number) => hayMes(`${a}-${dos(m)}`, limites, conDatos);
  const [primero, ultimo] = [Number(limites.desde.slice(0, 4)), Number(limites.hasta.slice(0, 4))];
  const lista = Array.from({ length: ultimo - primero + 1 }, (_, i) => primero + i);
  const hayAnio = (a: number) => MESES.some((_, i) => hay(a, i + 1));

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => !caja.current?.contains(e.target as Node) && setAbierto(false);
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbierto(false);
      boton.current?.focus();
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  const abrir = () => {
    if (!abierto) {
      setVista(partes(valor || limites.hasta));
      setAnios(false);
    }
    setAbierto(!abierto);
  };
  const cerrar = () => {
    setAbierto(false);
    boton.current?.focus();
  };
  const elegirMes = (m: number) => {
    setVista({ ...vista, mes: m });
    if (soloMes) {
      onChange(`${vista.anio}-${dos(m)}`);
      cerrar();
    } else onChange(fechaDelMes(vista.anio, m, extremo, limites));
  };
  const irA = (anio: number) => {
    const mes = hay(anio, vista.mes) ? vista.mes : MESES.findIndex((_, i) => hay(anio, i + 1)) + 1;
    setVista({ anio, mes: mes || vista.mes });
  };
  const vecino = (paso: -1 | 1) => (paso < 0 ? lista.filter((a) => a < vista.anio && hayAnio(a)).pop() : lista.find((a) => a > vista.anio && hayAnio(a)));

  const dias = new Date(Date.UTC(vista.anio, vista.mes, 0)).getUTCDate();
  const vacias = (new Date(Date.UTC(vista.anio, vista.mes - 1, 1)).getUTCDay() + 6) % 7;
  const flecha = (paso: -1 | 1) => {
    const destino = vecino(paso);
    return (
      <button type="button" disabled={destino === undefined} onClick={() => irA(destino!)} aria-label={paso < 0 ? "Año anterior" : "Año siguiente"} className={`rounded-md p-1.5 text-stone-700 hover:bg-stone-100 ${APAGADA}`}>
        {paso < 0 ? <ChevronLeft className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
      </button>
    );
  };

  return (
    <div ref={caja} className="relative text-xs font-medium text-stone-600">
      <Rotulo>{rotulo}</Rotulo>
      <button
        ref={boton}
        type="button"
        onClick={abrir}
        aria-expanded={abierto}
        aria-haspopup="dialog"
        aria-label={`${rotulo}: ${texto(valor)}`}
        className="mt-1 flex w-full min-w-36 items-center justify-between gap-2 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-left text-sm font-normal tabular-nums text-stone-900"
      >
        {texto(valor)}
        <CalendarDays className="h-4 w-4 flex-none text-stone-500" aria-hidden />
      </button>
      {abierto && (
        <div role="dialog" aria-label={`Escoger ${rotulo.toLowerCase()}`} className="absolute left-0 z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-stone-200 bg-white p-3 text-stone-900 shadow-lg">
          <div className="flex items-center justify-between gap-2">
            {flecha(-1)}
            <button type="button" onClick={() => setAnios(!anios)} aria-expanded={anios} className="inline-flex items-center gap-1 rounded-md px-3 py-1 text-sm font-semibold hover:bg-stone-100">
              {vista.anio}
              <ChevronDown className={`h-4 w-4 ${anios ? "rotate-180" : ""}`} aria-hidden />
            </button>
            {flecha(1)}
          </div>
          {anios ? (
            <div className="mt-2 grid grid-cols-6 gap-1">
              {lista.map((a) => (
                <button
                  key={a}
                  type="button"
                  disabled={!hayAnio(a)}
                  onClick={() => {
                    irA(a);
                    setAnios(false);
                  }}
                  className={`${CELDA} ${activa(a === vista.anio)} ${APAGADA}`}
                >
                  {a}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="mt-2 grid grid-cols-4 gap-1">
                {MESES.map((nombre, i) => (
                  <button key={nombre} type="button" disabled={!hay(vista.anio, i + 1)} aria-label={`${NOMBRES[i]} de ${vista.anio}`} aria-pressed={vista.mes === i + 1} onClick={() => elegirMes(i + 1)} className={`${CELDA} ${activa(vista.mes === i + 1)} ${APAGADA}`}>
                    {nombre}
                  </button>
                ))}
              </div>
              {!soloMes && (
                <div className="mt-2 border-t border-stone-200 pt-2">
                  <p className="mb-1 text-center text-xs font-medium text-stone-500">{`${NOMBRES[vista.mes - 1]} de ${vista.anio}`}</p>
                  <div className="grid grid-cols-7 gap-0.5">
                    {DIAS.map((d) => (
                      <span key={d} className="text-center text-[11px] font-medium text-stone-500">
                        {d}
                      </span>
                    ))}
                    {Array.from({ length: vacias }, (_, i) => (
                      <span key={`v${i}`} />
                    ))}
                    {Array.from({ length: dias }, (_, i) => {
                      const f = `${vista.anio}-${dos(vista.mes)}-${dos(i + 1)}`;
                      return (
                        <button
                          key={f}
                          type="button"
                          disabled={f < limites.desde || f > limites.hasta || !hay(vista.anio, vista.mes)}
                          aria-label={texto(f)}
                          aria-pressed={valor === f}
                          onClick={() => {
                            onChange(f);
                            cerrar();
                          }}
                          className={`${CELDA} ${activa(valor === f)} ${APAGADA}`}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** El mismo calendario dentro de un formulario que se envía tal cual. */
export function CampoFecha({ name, inicial, ...resto }: { name: string; inicial: string; rotulo: string; limites: Rango; meses?: string[]; soloMes?: boolean }) {
  const [valor, setValor] = useState(inicial);
  return (
    <>
      <input type="hidden" name={name} value={valor} />
      <SelectorFecha {...resto} valor={valor} onChange={setValor} />
    </>
  );
}
