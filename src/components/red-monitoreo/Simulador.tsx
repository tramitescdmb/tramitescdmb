"use client";

import { useState } from "react";
import { ClipboardCheck, SlidersHorizontal } from "lucide-react";
import { CATEGORIAS_AGUA, categoriaAgua, numero, textoIca7 } from "@/lib/red-monitoreo-estadistica";
import {
  efectosEn,
  escribirReducciones,
  ica7Con,
  pasosDe,
  reduccionesParaObjetivos,
  REDUCIBLES,
  reduccionPara,
  subindicesCon,
  trasladar,
  valorCon,
  type Efecto,
  type Enlaces,
  type PuntoSimulado,
  type Reducciones,
  type Reducible,
  type Resumen,
} from "@/lib/red-monitoreo-simulador";
import type { SubindicesIca7 } from "@/lib/red-monitoreo-ica7";
import { TarjetaTablero } from "@/components/tablero";
import { UnoALaVez } from "@/components/red-monitoreo/UnoALaVez";
import { Interpretacion } from "@/components/red-monitoreo/Interpretacion";
import { encadenadas } from "@/lib/red-monitoreo-partes";
import { Icono } from "@/components/red-monitoreo/iconos";
import { Extenso } from "@/components/red-monitoreo/Extenso";
import { lista, plural } from "@/lib/red-monitoreo-formato";

/** `objetivos` son los límites máximos del tramo para los parámetros que se simulan. */
export type PuntoRio = PuntoSimulado & { objetivos: { parametro: string; nombre: string; unidad: string; max: number }[] };

/** Con un decimal: el navegador recorta los largos y no coincidirían con los del servidor. */
const lugar = (x: number) => `${Math.round(x * 1000) / 10}%`;
const pct = (x: number) => `${(Math.round(x * 1e4) / 100).toLocaleString("es-CO", { maximumFractionDigits: x > 0.99 ? 2 : 0 })} %`;
const conSigno = (x: number, decimales: number) => x.toLocaleString("es-CO", { minimumFractionDigits: decimales, maximumFractionDigits: decimales, signDisplay: "exceptZero" });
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
    <div className="relative h-7 w-full" title={titulo}>
      <div className="absolute inset-y-1 flex w-full overflow-hidden rounded opacity-30 [print-color-adjust:exact]" aria-hidden>
        {CATEGORIAS_AGUA.map((c, i) => (
          <span key={c.nombre} style={{ width: lugar(c.max - (CATEGORIAS_AGUA[i - 1]?.max ?? 0)), backgroundColor: c.fondo }} />
        ))}
      </div>
      <span className="absolute top-1/2 h-px bg-stone-900 transition-[left,width] duration-300 motion-reduce:transition-none [print-color-adjust:exact]" style={{ left: lugar(despues.min), width: lugar(despues.max - despues.min) }} aria-hidden />
      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-stone-900 bg-white [print-color-adjust:exact]" style={{ left: lugar(antes.mediana) }} aria-hidden />
      <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-stone-900 ring-2 ring-white transition-[left] duration-300 motion-reduce:transition-none [print-color-adjust:exact]" style={{ left: lugar(despues.mediana) }} aria-hidden />
    </div>
  );
}

/**
 * Un control: muestra la concentración, empieza en la medida y al moverlo hacia la izquierda la baja. El oxígeno es al
 * contrario: sube hacia la derecha. Debajo, cuánto cambia el ICA7 o por qué no lo cambia.
 */
function Control({ nombre, clave, parametro, valor, cambiar, efecto, unidad }: { nombre: string; clave: Reducible; parametro: string; valor: number; cambiar: (v: number) => void; efecto?: Efecto; unidad: string }) {
  const pasos = pasosDe(clave);
  const sube = clave === "deficit";
  const paso = (i: number) => (sube ? i : pasos.length - 1 - i);
  const cifra = efecto ? `${numero(efecto.despues)} ${unidad}` : `−${pct(valor)}`;
  const cambio = sube ? `déficit ${pct(valor)} menor` : `${pct(valor)} menos`;
  return (
    <div className="border-t border-stone-200 pt-2 text-sm text-stone-800">
      <label className="block">
        <span className="flex justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <Icono de={parametro} className="h-4 w-4 text-cdmb-600" />
            {nombre}
          </span>
          <span className="whitespace-nowrap font-semibold tabular-nums">{cifra}</span>
        </span>
        <input
          type="range"
          min={0}
          max={pasos.length - 1}
          step={1}
          value={paso(pasos.indexOf(valor))}
          aria-valuetext={valor > 0 ? `${cifra}, ${cambio}` : `${cifra}, valor medido`}
          onChange={(e) => cambiar(pasos[paso(Number(e.target.value))])}
          className="mt-1 w-full accent-cdmb-400 print:hidden"
        />
      </label>
      {efecto && (
        <div className="mt-0.5 text-xs leading-snug text-stone-600">
          <div className="flex flex-wrap justify-between gap-x-3 tabular-nums">
            <span>{valor > 0 ? `Medido: ${numero(efecto.antes)}, ${cambio}` : "Valor medido"}</span>
            {valor > 0 && <span className={efecto.cambio > 0 ? "font-semibold text-green-800" : efecto.cambio < 0 ? "font-semibold text-red-700" : ""}>{efecto.cambio === 0 ? "No cambia el ICA7" : `ICA7 ${conSigno(efecto.cambio, 3)}`}</span>}
          </div>
          {efecto.razon && <p className="mt-0.5">{efecto.razon}</p>}
        </div>
      )}
    </div>
  );
}

function Valor({ valor, resaltado = false }: { valor: number; resaltado?: boolean }) {
  return (
    <td className="py-1 pr-3 align-bottom tabular-nums last:pr-0">
      <span className="flex flex-col items-start gap-0.5 pb-1 sm:flex-row sm:items-center sm:gap-1.5">
        <span className={resaltado ? "font-semibold" : ""}>{textoIca7(valor)}</span>
        <Categoria valor={valor} />
      </span>
    </td>
  );
}

function Cifra({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div>
      <div className="text-xs text-stone-600">{rotulo}</div>
      <div className="mt-0.5 flex items-center gap-1.5">
        <span className="text-xl sm:text-2xl font-semibold tabular-nums text-stone-900">{textoIca7(valor)}</span>
        <Categoria valor={valor} />
      </div>
    </div>
  );
}

function Cifras({ antes, despues }: { antes?: number; despues?: number }) {
  if (antes === undefined || despues === undefined) return <p className="text-sm text-stone-600">El punto no tiene muestras con las siete variables del ICA7.</p>;
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-2 sm:gap-x-10">
      <Cifra rotulo="ICA7 medido" valor={antes} />
      <Cifra rotulo="ICA7 simulado" valor={despues} />
      <div>
        <div className="text-xs text-stone-600">Diferencia</div>
        <div className="mt-0.5 text-xl font-semibold tabular-nums text-stone-900 sm:text-2xl">{conSigno(despues - antes, 3)}</div>
      </div>
    </div>
  );
}

/** «una reducción de 30 % en los contaminantes y en el déficit de oxígeno», o la lista de las que se reducen. */
function enPalabras(r: Reducciones): string {
  const activas = REDUCIBLES.filter((x) => (r[x.clave] ?? 0) > 0);
  if (activas.length === TODAS.length && new Set(activas.map((x) => r[x.clave])).size === 1) return `una reducción de ${pct(r.materia!)} en los contaminantes y en el déficit de oxígeno`;
  return `una reducción de ${lista(activas.map((x) => `${pct(r[x.clave]!)} en ${x.corto.replace(/^(?!DQO)./, (l) => l.toLowerCase())}`))}`;
}

/** Los escenarios ya resueltos. Al mover un control, el escenario pasa a ser propio. */
type Resuelto = "categoria" | "objetivos" | "medido";
type Escenario = Resuelto | "propio";
function resolver(tipo: Resuelto, p: PuntoRio): Reducciones | null {
  if (tipo === "medido") return SIN_REDUCCION;
  if (tipo === "categoria") return paraSubir(p);
  const r = reduccionesParaObjetivos(p, p.objetivos);
  return TODAS.every((k) => r[k] === 0) ? null : r;
}
/** Reducción igual en todas las variables con la que el punto mejora de categoría. Null si ya está en la más alta o si ninguna lo logra. */
function paraSubir(p: PuntoRio): Reducciones | null {
  const medido = ica7Con(p, {});
  const c = medido ? categoriaAgua(medido.mediana) : CATEGORIAS_AGUA.length - 1;
  const r = c < CATEGORIAS_AGUA.length - 1 ? reduccionPara(p, TODAS, CATEGORIAS_AGUA[c].max) : null;
  return r === null ? null : (Object.fromEntries(TODAS.map((k) => [k, r])) as Reducciones);
}

const SIN_REDUCCION = Object.fromEntries(TODAS.map((k) => [k, 0])) as Reducciones;

const Paso = ({ n, children }: { n: number; children: string }) => (
  <h3 className="flex items-center gap-2 text-sm font-semibold text-stone-900">
    <span className="flex h-5 w-5 flex-none items-center justify-center rounded-full bg-cdmb-200 text-xs text-cdmb-950 [print-color-adjust:exact]">{n}</span>
    {children}
  </h3>
);

/** `formulario`: id del formulario de la consulta, que lleva el escenario para que no se pierda al cambiar el periodo. */
export function Simulador({ puntos, enlaces, rio, lapso, unidades, formulario, punto, escenario, resuelto = "categoria" }: { puntos: PuntoRio[]; enlaces: Enlaces; rio: string; lapso: string; unidades: Record<string, string>; formulario: string; punto?: string; escenario: Reducciones | null; resuelto?: Resuelto }) {
  const [inicio, setInicio] = useState(() => Math.max(0, punto && puntos.some((p) => p.codigo === punto) ? puntos.findIndex((p) => p.codigo === punto) : masBajo(puntos)));
  // Sin un escenario en la dirección, abre con la reducción mínima para subir de categoría: el resultado se ve desde el comienzo.
  const [pedida, setPedida] = useState<Reducciones>(() => escenario ?? resolver(resuelto, puntos[inicio]) ?? SIN_REDUCCION);
  const [tipo, setTipo] = useState<Escenario>(() => (escenario ? "propio" : resolver(resuelto, puntos[inicio]) ? resuelto : "medido"));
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
  const efectos = efectosEn(elegido, reducciones[inicio]);
  const [subir, paraObjetivos] = [resolver("categoria", elegido), resolver("objetivos", elegido)];
  const escenarios = [
    { tipo: "categoria" as const, nombre: siguiente ? `Subir a categoría ${siguiente.nombre}` : "Subir de categoría", nota: !siguiente ? "Está en la categoría más alta" : subir ? `${pct(subir.materia!)} menos en todas las variables` : "Ninguna reducción lo logra", valores: subir },
    { tipo: "objetivos" as const, nombre: "Cumplir los objetivos de calidad", nota: elegido.objetivos.length === 0 ? "El tramo no tiene objetivos fijados" : paraObjetivos ? "Reduce solo lo que supera el objetivo del tramo" : "Las medianas ya los cumplen", valores: paraObjetivos },
    { tipo: "medido" as const, nombre: "Sin reducción", nota: "Concentraciones medidas", valores: SIN_REDUCCION },
  ];
  const elegir = (i: number) => {
    setInicio(i);
    if (tipo === "propio") return;
    const nuevas = resolver(tipo, puntos[i]);
    setPedida(nuevas ?? SIN_REDUCCION);
    if (!nuevas) setTipo("medido");
  };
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
  const cambian = filas.filter((f) => f.i > inicio && Math.round(f.despues.mediana * 100) !== Math.round(f.antes.mediana * 100));
  const otros = mejoran.filter((f) => f.i > inicio).map((f) => f.p.codigo);
  const aguasAbajo = [
    inicio === puntos.length - 1
      ? "Es el último punto de la corriente."
      : cambian.length === 0
        ? "Aguas abajo, el ICA7 no cambia."
        : `Aguas abajo cambia el ICA7 de ${plural(cambian.length, "punto", "puntos")}${otros.length ? ` y ${otros.length === 1 ? "mejora" : "mejoran"} de categoría ${lista(otros)}` : ", sin cambio de categoría"}.`,
    ...(bajan.length ? [`Disminuye en ${lista(bajan.map((f) => f.p.codigo))}, porque cambia la relación entre nitrógeno y fósforo.`] : []),
  ].join(" ");
  const detenidas = REDUCIBLES.filter((r) => activas.includes(r.clave)).map((r) => {
    const ultimo = reducciones.findLastIndex((x) => (x[r.clave] ?? 0) > 0);
    return { ...r, ultimo };
  });

  return (
    <UnoALaVez
        rotulo="Resultados del simulador"
        resultados={[
          { nombre: "Reducción y respuesta del ICA7", icono: "Simulador del ICA7", contenido: (
      <TarjetaTablero
        icon={SlidersHorizontal}
        titulo="Reducción de contaminantes y respuesta del ICA7"
        descripcion={`${rio}, ${lapso}`}
        detalle="En la escala del ICA7, 0 corresponde a la calidad más desfavorable y 1 a la mejor. El valor de cada punto es la mediana de sus muestras del periodo."
        className="!overflow-clip print:!break-inside-auto"
      >
        <input type="hidden" name="punto" form={formulario} value={elegido.codigo} />
        <input type="hidden" name="escenario" form={formulario} value={tipo === "propio" ? escribirReducciones(pedida) : tipo} />
        <div className="grid gap-x-8 gap-y-5 grid-cols-[minmax(0,1fr)] lg:grid-cols-[19rem_minmax(0,1fr)]">
          {/* En el teléfono, el resultado queda fijo arriba mientras se mueven los controles. */}
          <div className="sticky top-0 z-10 -mx-5 border-b border-stone-200 bg-white px-5 py-3 lg:hidden print:hidden">
            <Cifras antes={mediaInicio?.antes.mediana} despues={mediaInicio?.despues.mediana} />
          </div>
          <div className="space-y-3 print:grid print:grid-cols-4 print:gap-x-6 print:gap-y-3 print:space-y-0">
            <label className="block text-sm text-stone-800 print:col-span-4">
              <Paso n={1}>Punto donde se reduce la contaminación</Paso>
              <select value={inicio} onChange={(e) => elegir(Number(e.target.value))} className="mt-1.5 block w-full rounded-md border border-stone-300 bg-white px-2.5 py-2 text-sm text-stone-900">
                {puntos.map((p, i) => (
                  <option key={p.codigo} value={i}>
                    {p.codigo} {p.nombre}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="print:hidden">
              <legend>
                <Paso n={2}>Escenario</Paso>
              </legend>
              <div className="mt-1.5 space-y-1.5">
                {escenarios.map((e) => (
                  <button
                    key={e.tipo}
                    type="button"
                    aria-pressed={tipo === e.tipo}
                    disabled={!e.valores}
                    onClick={() => {
                      setTipo(e.tipo);
                      setPedida({ ...e.valores! });
                    }}
                    className={`block w-full rounded-md border px-3 py-1.5 text-left text-sm font-medium disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-500 ${tipo === e.tipo ? "border-cdmb-400 bg-cdmb-200 text-cdmb-950" : "border-stone-300 bg-white text-stone-800 hover:bg-stone-50"}`}
                  >
                    {e.nombre}
                    <span className={`block text-xs font-normal ${tipo === e.tipo ? "text-cdmb-900" : "text-stone-600"}`}>{e.nota}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="print:col-span-4">
              <Paso n={3}>Concentraciones simuladas</Paso>
              <p className="mt-1 text-xs text-stone-600 print:hidden">Los controles modifican la concentración: hacia la izquierda disminuye la contaminación; hacia la derecha aumenta el oxígeno.</p>
            </div>
            {REDUCIBLES.map((r) => (
              <Control key={r.clave} clave={r.clave} parametro={r.parametros[0]} nombre={r.clave === "deficit" ? "Oxígeno (saturación)" : r.clave === "materia" ? "Materia orgánica (DQO)" : r.nombre} valor={pedida[r.clave] ?? 0} cambiar={(v) => {
                  setTipo("propio");
                  setPedida({ ...pedida, [r.clave]: v });
                }} efecto={efectos[r.clave]} unidad={unidades[r.parametros[0]] ?? ""} />
            ))}
          </div>
          <div className="lg:border-l lg:border-stone-200 lg:pl-8">
            <div className="lg:sticky lg:top-4">
              <div className="mb-4 hidden lg:block print:block" aria-live="polite">
                <Cifras antes={mediaInicio?.antes.mediana} despues={mediaInicio?.despues.mediana} />
              </div>
              <Interpretacion
                lectura={
                  !mediaInicio
                    ? encadenadas(`${elegido.codigo} no tiene muestras con las siete variables del ICA7.`, "no es posible simular este punto.", "se recomienda completar las siete variables en el muestreo.")
                    : activas.length === 0
                      ? encadenadas(`${elegido.codigo} tiene un ICA7 de ${textoIca7(mediaInicio.antes.mediana)}, categoría ${CATEGORIAS_AGUA[categoria].nombre}. Sin reducción, el simulado es igual al medido.`, "esta es la condición actual del punto.", "se recomienda elegir un escenario o ajustar las concentraciones para estimar el cambio.")
                      : categoriaAgua(mediaInicio.despues.mediana) > categoria
                        ? encadenadas(`Con ${enPalabras(pedida)}, ${elegido.codigo} mejora de categoría ${CATEGORIAS_AGUA[categoria].nombre} a ${CATEGORIAS_AGUA[categoriaAgua(mediaInicio.despues.mediana)].nombre}.`, "esa reducción permitiría mejorar la calidad del agua en el punto.", "se recomienda verificar si la reducción es viable en los vertimientos del tramo.")
                        : encadenadas(`Con ${enPalabras(pedida)}, ${elegido.codigo} ${categoriaAgua(mediaInicio.despues.mediana) < categoria ? "disminuye a" : "se mantiene en"} categoría ${CATEGORIAS_AGUA[categoriaAgua(mediaInicio.despues.mediana)].nombre}.`, "esa reducción no es suficiente para mejorar la categoría.", "se recomienda probar una reducción mayor o incluir otras variables.")
                }
                className={`border-l-4 ${mejoran.length ? "border-cdmb-600" : "border-sky-600"}`}
              >
                {activas.length > 0 && aguasAbajo ? <div className="mt-2 text-xs text-stone-600">{aguasAbajo}</div> : null}
              </Interpretacion>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-stone-600">
                    <tr>
                      <th scope="col" className="w-full pb-2 pr-3 font-medium">
                        <span className="flex justify-between tabular-nums">
                          <span>0</span>
                          <span>ICA7 de cada punto</span>
                          <span>1</span>
                        </span>
                      </th>
                      <th scope="col" className="pb-2 pr-3 font-medium">
                        Medido
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Simulado
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filas.map(({ p, i, antes, despues }) => (
                      <tr key={p.codigo} className={i === inicio ? "bg-stone-50 [print-color-adjust:exact]" : undefined}>
                        <th scope="row" className="py-1 pr-3 text-left font-normal text-stone-800">
                          <span className="flex justify-between gap-3 text-xs">
                            <span className="min-w-0">
                              <span className="font-semibold">{p.codigo}</span> {p.nombre}
                            </span>
                            <span className="flex-none whitespace-nowrap text-stone-500">{antes.n === 1 ? "1 muestra" : `${antes.n} muestras`}</span>
                          </span>
                          <Escala antes={antes} despues={despues} titulo={`Medido ${textoIca7(antes.mediana)}; simulado ${textoIca7(despues.mediana)}, entre ${textoIca7(despues.min)} y ${textoIca7(despues.max)}`} />
                        </th>
                        <Valor valor={antes.mediana} />
                        <Valor valor={despues.mediana} resaltado />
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
            </div>
          </div>
        </div>
      </TarjetaTablero>
          ) },
          { nombre: "Variables del punto", icono: "Variables que determinan el ICA7", contenido: (
      <TarjetaTablero icon={ClipboardCheck} titulo={`Subíndices del ICA7 en ${elegido.codigo}`} descripcion={elegido.nombre} detalle="Subíndice de cada variable, de 0 a 1, y reducción mínima con la que el punto mejora de categoría.">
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
          ) },
          ...(activas.length > 0 ? [{ nombre: "Efecto aguas abajo", icono: "De aguas arriba a aguas abajo", contenido: (
        <TarjetaTablero icon={ClipboardCheck} titulo="Propagación aguas abajo y cumplimiento de objetivos" detalle="Alcance de cada reducción aguas abajo y concentraciones medianas que quedan dentro del objetivo de calidad del tramo.">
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
                <Extenso total={plural(cumplimientos.length, "concentración", "concentraciones")}>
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
                          <td className="py-1.5 text-right tabular-nums">máximo {numero(o.max)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Extenso>
              </div>
            )}
          </div>
        </TarjetaTablero>
          ) }] : []),
        ]}
      />
  );
}
