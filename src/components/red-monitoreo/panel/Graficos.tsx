"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { marcasDe } from "@/lib/red-monitoreo-inferencias-graficas";
import type { FilaMatriz, ParPanel, Punto } from "@/lib/red-monitoreo-panel";
import { plural } from "@/lib/red-monitoreo-formato";
import { Extenso } from "@/components/red-monitoreo/Extenso";

const VERDE = "#82c9ab";
const LINEA = "#40ab85";
const NARANJA = "#e06c0c";
const EXACTO = "[print-color-adjust:exact]";
const cifra = (v: number) => numero(v).replace("-", "−");

/** Al hacer clic se filtran las demás piezas. `elegida` es la que filtra: las otras marcas se atenúan. */
type Eleccion = { elegida?: string; alElegir?: (clave: string) => void };

function useAncho<T extends Element>() {
  const caja = useRef<T>(null);
  const [ancho, setAncho] = useState(600);
  useEffect(() => {
    if (!caja.current) return;
    const o = new ResizeObserver(([e]) => setAncho(Math.max(220, Math.round(e.contentRect.width))));
    o.observe(caja.current);
    return () => o.disconnect();
  }, []);
  return [caja, ancho] as const;
}

function Globo({ x, y, ancho, children }: { x: number; y: number; ancho: number; children: ReactNode }) {
  const lado = x < 90 ? "translate-x-0" : x > ancho - 90 ? "-translate-x-full" : "-translate-x-1/2";
  return (
    <div role="status" className={`pointer-events-none absolute z-20 -translate-y-full ${lado} whitespace-nowrap rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 shadow-md print:hidden`} style={{ left: x, top: Math.max(y - 8, 40) }}>
      {children}
    </div>
  );
}

const [IZQ, DER, SUP, INF] = [46, 10, 10, 24];
const mesesDe = (c: string) => (c.length === 2 ? Number(c) : c.length === 4 ? Number(c) * 12 : Number(c.slice(0, 4)) * 12 + Number(c.slice(5, 7)) + (c.length === 10 ? Number(c.slice(8)) / 31 : 0));
/** Entre un punto y el siguiente no falta ninguno. */
const seguidos = (a: string, b: string) => (a.length === 10 ? Date.parse(b) - Date.parse(a) === 86_400_000 : mesesDe(b) - mesesDe(a) <= (a.length === 4 ? 12 : 1));

/** Serie en el tiempo como línea, área o columnas. Con `cortar`, la línea se interrumpe donde faltan datos. */
export function Cartesiana({ lugares = ["estación", "estaciones"], tipo, puntos, unidad, cortar, elegida, alElegir }: { lugares?: [string, string]; tipo: "lineas" | "areas" | "columnas"; puntos: Punto[]; unidad: string; cortar: boolean } & Eleccion) {
  const [caja, ancho] = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<number | null>(null);
  const alto = 230;
  const vs = puntos.map((p) => p.valor);
  const base = tipo === "lineas" ? [] : [0];
  const marcas = marcasDe(Math.min(...vs, ...base), Math.max(...vs, ...base));
  const [abajo, arriba] = [marcas[0], marcas[marcas.length - 1]];
  const y = (v: number) => SUP + ((arriba - v) / (arriba - abajo || 1)) * (alto - SUP - INF);
  const paso = (ancho - IZQ - DER) / puntos.length;
  const [m0, m1] = [mesesDe(puntos[0].clave), mesesDe(puntos[puntos.length - 1].clave)];
  // Las columnas se reparten iguales; las líneas van a su lugar en el tiempo.
  const x = (i: number) => (tipo === "columnas" || m1 === m0 ? IZQ + paso * (i + 0.5) : IZQ + 6 + ((mesesDe(puntos[i].clave) - m0) / (m1 - m0)) * (ancho - IZQ - DER - 12));
  const cero = y(Math.max(abajo, Math.min(arriba, 0)));
  const tramos = puntos.reduce<number[][]>((t, _, i) => {
    if (i > 0 && (!cortar || seguidos(puntos[i - 1].clave, puntos[i].clave))) t[t.length - 1].push(i);
    else t.push([i]);
    return t;
  }, []);
  const trazo = (t: number[]) => t.map((i, k) => `${k ? "L" : "M"}${x(i).toFixed(1)} ${y(puntos[i].valor).toFixed(1)}`).join(" ");
  const letras = Math.max(...puntos.map((p) => p.etiqueta.length)) * 6.6 + 24;
  const salto = Math.max(1, Math.ceil(puntos.length / Math.max(1, Math.floor((ancho - IZQ) / letras))));
  const opaco = (p: Punto) => (elegida && elegida !== p.clave ? 0.3 : 1);
  const cercano = (clientX: number, izq: number) => puntos.reduce((m, _, i) => (Math.abs(x(i) - (clientX - izq)) < Math.abs(x(m) - (clientX - izq)) ? i : m), 0);
  const p = activo === null ? null : puntos[Math.min(activo, puntos.length - 1)];

  return (
    <div ref={caja} className="relative">
      <svg
        viewBox={`0 0 ${ancho} ${alto}`}
        className={`block h-auto w-full touch-pan-y ${alElegir ? "cursor-pointer" : ""}`}
        role="img"
        aria-label={`${puntos.length} valores en ${unidad}, de ${puntos[0].etiqueta} a ${puntos[puntos.length - 1].etiqueta}`}
        onPointerMove={(e) => setActivo(cercano(e.clientX, e.currentTarget.getBoundingClientRect().left))}
        onPointerLeave={() => setActivo(null)}
        onClick={(e) => alElegir?.(puntos[cercano(e.clientX, e.currentTarget.getBoundingClientRect().left)].clave)}
      >
        {marcas.map((m) => (
          <g key={m}>
            <line x1={IZQ} x2={ancho - DER} y1={y(m)} y2={y(m)} className={m === 0 ? "stroke-stone-400" : "stroke-stone-200"} />
            <text x={IZQ - 6} y={y(m) + 4} textAnchor="end" fontSize="11" className="fill-stone-500">
              {cifra(m)}
            </text>
          </g>
        ))}
        {puntos.map((q, i) => i % salto === 0 && (
          <text key={q.clave} x={Math.min(Math.max(x(i), IZQ + letras / 2 - 10), ancho - letras / 2 + 4)} y={alto - 6} textAnchor="middle" fontSize="11" className="fill-stone-500">
            {q.etiqueta}
          </text>
        ))}
        {tipo === "columnas" ? (
          puntos.map((q, i) => {
            const w = Math.max(1, Math.min(24, paso - 2));
            return <rect key={q.clave} x={x(i) - w / 2} y={Math.min(y(q.valor), cero)} width={w} height={Math.max(1, Math.abs(y(q.valor) - cero))} rx={Math.min(3, w / 3)} fill={abajo < 0 && q.valor > 0 ? NARANJA : VERDE} opacity={activo === i ? 0.8 : opaco(q)} className={EXACTO} />;
          })
        ) : (
          <>
            {tipo === "areas" && tramos.map((t) => t.length > 1 && <path key={t[0]} d={`${trazo(t)} L${x(t[t.length - 1]).toFixed(1)} ${cero} L${x(t[0]).toFixed(1)} ${cero} Z`} fill={VERDE} opacity={0.15} className={EXACTO} />)}
            {tramos.map((t) => (
              <path key={t[0]} d={trazo(t)} fill="none" stroke={LINEA} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" opacity={elegida ? 0.4 : 1} />
            ))}
            {activo !== null && p && <line x1={x(Math.min(activo, puntos.length - 1))} x2={x(Math.min(activo, puntos.length - 1))} y1={SUP} y2={alto - INF} className="stroke-stone-400" />}
            {puntos.map((q, i) => (puntos.length <= 40 || i === activo || q.clave === elegida || tramos.some((t) => t.length === 1 && t[0] === i)) && <circle key={q.clave} cx={x(i)} cy={y(q.valor)} r={i === activo || q.clave === elegida ? 5 : 4} fill={VERDE} className="stroke-white" strokeWidth={1.5} opacity={opaco(q)} />)}
          </>
        )}
      </svg>
      {p && activo !== null && (
        <Globo x={x(Math.min(activo, puntos.length - 1))} y={y(Math.max(p.valor, 0))} ancho={ancho}>
          <span className="block text-sm font-semibold text-stone-900">
            {cifra(p.valor)} {unidad}
          </span>
          {p.etiqueta} · {p.estaciones} {lugares[p.estaciones === 1 ? 0 : 1]}
        </Globo>
      )}
    </div>
  );
}

/** La forma de la serie, sin ejes, debajo de una cifra. */
export function Minigrafico({ puntos }: { puntos: Punto[] }) {
  if (puntos.length < 3) return null;
  const vs = puntos.map((p) => p.valor);
  const [min, max] = [Math.min(...vs), Math.max(...vs)];
  const trazo = puntos.map((p, i) => `${i ? "L" : "M"}${((200 * i) / (puntos.length - 1)).toFixed(1)} ${(34 - (30 * (p.valor - min)) / (max - min || 1)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 200 38" preserveAspectRatio="none" className="mt-3 h-10 w-full" role="img" aria-label={`Mes a mes, de ${puntos[0].etiqueta} a ${puntos[puntos.length - 1].etiqueta}, entre ${cifra(min)} y ${cifra(max)}`}>
      <path d={trazo} fill="none" stroke={LINEA} strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Barra de 0 al tope. Con límite, la marca lo señala y el color cambia si se pasa. */
export function MedidorPanel({ valor, tope, unidad, marca, malo, detalle }: { valor: number; tope: number; unidad: string; /** Cómo se llama el tope; sin nombre, es el final de la escala. */ marca: string | null; /** De qué lado del tope se pinta en naranja. */ malo?: "encima" | "debajo"; detalle: string }) {
  const escala = marca ? Math.max(tope * 1.25, valor * 1.05) : tope;
  // El rótulo de una marca cercana a un extremo no se sale de la pieza.
  const en = (100 * tope) / escala;
  const conLimite = marca !== null;
  const pasa = conLimite && (malo === "encima" ? valor > tope : malo === "debajo" && valor < tope);
  return (
    <div>
      <p className="text-3xl font-semibold tracking-tight text-stone-900">
        {cifra(valor)} <span className="text-base font-normal text-stone-600">{unidad}</span>
      </p>
      <div className="relative mt-3 h-4 rounded bg-stone-100 [print-color-adjust:exact]">
        <div className={`h-full rounded ${EXACTO}`} style={{ width: `${Math.max(1, (100 * valor) / escala)}%`, backgroundColor: pasa ? NARANJA : VERDE }} />
        {conLimite && <span className={`absolute -inset-y-1 w-0.5 bg-stone-900 ${EXACTO}`} style={{ left: `${(100 * tope) / escala}%` }} aria-hidden />}
      </div>
      <div className="relative mt-1.5 h-4 text-xs tabular-nums text-stone-600">
        {(!conLimite || en > 20) && <span className="absolute left-0">0</span>}
        <span className={`absolute ${!conLimite ? "right-0" : en < 20 ? "" : en > 80 ? "-translate-x-full" : "-translate-x-1/2"} whitespace-nowrap`} style={conLimite ? { left: `${en}%` } : undefined}>
          {conLimite ? `${marca} ${cifra(tope)}` : cifra(tope)}
        </span>
      </div>
      <p className="mt-2 text-sm text-stone-800">{detalle}</p>
    </div>
  );
}

const MAX_BARRAS = 30;

export function BarrasPanel({ puntos, unidad, elegida, alElegir }: { puntos: Punto[]; unidad: string } & Eleccion) {
  const tope = Math.max(...puntos.map((p) => Math.abs(p.valor))) || 1;
  return (
    <>
      <Extenso total={plural(Math.min(puntos.length, MAX_BARRAS), "barra", "barras")}>
      <ul className="space-y-1">
        {puntos.slice(0, MAX_BARRAS).map((p) => (
          <li key={p.clave}>
            <button type="button" disabled={!alElegir} aria-pressed={elegida === p.clave} onClick={() => alElegir?.(p.clave)} title={`${p.etiqueta}: ${cifra(p.valor)} ${unidad}`} className={`block w-full rounded px-1.5 py-1 text-left enabled:hover:bg-stone-50 ${elegida && elegida !== p.clave ? "opacity-40" : ""}`}>
              <span className="flex items-baseline justify-between gap-3 text-xs">
                <span className="truncate text-stone-700">{p.etiqueta}</span>
                <span className="flex-none font-medium tabular-nums text-stone-900">{cifra(p.valor)}</span>
              </span>
              <span className={`mt-1 block h-2 rounded-r ${EXACTO}`} style={{ width: `${Math.max(1, (100 * Math.abs(p.valor)) / tope)}%`, backgroundColor: p.valor > 0 && puntos.some((q) => q.valor < 0) ? NARANJA : VERDE }} />
            </button>
          </li>
        ))}
      </ul>
      </Extenso>
      {puntos.length > MAX_BARRAS && <p className="mt-1 text-xs text-stone-600">Se muestran {MAX_BARRAS} de {puntos.length}. El CSV contiene todas las filas.</p>}
    </>
  );
}

export function ApiladasPanel({ barras, categorias, unidad, elegida, alElegir }: { barras: { clave: string; etiqueta: string; partes: number[]; total: number }[]; categorias: { nombre: string; fondo: string }[]; unidad: string } & Eleccion) {
  const usadas = categorias.map((_, i) => barras.some((b) => b.partes[i] > 0));
  return (
    <div>
      <Extenso total={plural(barras.length, "barra", "barras")}>
      <ul className="space-y-1">
        {barras.map((b) => (
          <li key={b.clave}>
            <button type="button" disabled={!alElegir} aria-pressed={elegida === b.clave} onClick={() => alElegir?.(b.clave)} className={`grid w-full grid-cols-[6.5rem_1fr] items-center gap-2 rounded px-1 py-0.5 text-left enabled:hover:bg-stone-50 ${elegida && elegida !== b.clave ? "opacity-40" : ""}`}>
              <span className="truncate text-xs text-stone-700" title={b.etiqueta}>
                {b.etiqueta}
              </span>
              <span className="flex h-5 gap-0.5">
                {b.partes.map((v, i) => v > 0 && <span key={i} title={`${b.etiqueta}, ${categorias[i].nombre}: ${cifra(v)} % de ${b.total.toLocaleString("es-CO")} ${unidad}`} className={`h-full rounded-sm ring-1 ring-inset ring-black/10 ${EXACTO}`} style={{ width: `${v}%`, backgroundColor: categorias[i].fondo }} />)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      </Extenso>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-700">
        {categorias.map((c, i) => usadas[i] && (
          <li key={c.nombre} className="inline-flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ring-1 ring-inset ring-black/10 ${EXACTO}`} style={{ backgroundColor: c.fondo }} aria-hidden />
            {c.nombre}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Verde más oscuro cuanto mayor es el valor. */
export function tono(v: number, min: number, max: number) {
  const f = max === min ? 0.5 : (v - min) / (max - min);
  return { fondo: `rgb(3 143 103 / ${(0.08 + 0.92 * f).toFixed(3)})`, texto: f > 0.6 ? "#ffffff" : "#1c1917" };
}

export function MatrizPanel({ rotulo, anios, filas, totales, resumen, pie = resumen, unidad, elegida, alElegir, anioElegido, alElegirAnio }: { rotulo: string; anios: string[]; filas: FilaMatriz[]; totales: (number | null)[]; resumen: string; /** Rótulo de la última fila, si no es el mismo de la última columna. */ pie?: string; unidad: string; anioElegido?: string; alElegirAnio?: (anio: string) => void } & Eleccion) {
  const vs = filas.flatMap((f) => f.celdas.filter((x) => x !== null));
  const [min, max] = [Math.min(...vs), Math.max(...vs)];
  const boton = (activo: boolean) => `rounded px-1 font-medium enabled:hover:underline ${activo ? "bg-cdmb-200 text-cdmb-950" : "text-stone-700"}`;
  const vacia = <span className="text-stone-400">–</span>;
  return (
    <Extenso total={plural(filas.length, "fila", "filas")}>
      <table className="w-full border-separate border-spacing-0.5 text-center text-xs tabular-nums">
        <thead className="bg-white">
          <tr>
            <th scope="col" className="text-left font-medium text-stone-500">{rotulo}</th>
            {anios.map((a) => (
              <th key={a} scope="col">
                <button type="button" disabled={!alElegirAnio} aria-pressed={anioElegido === a} onClick={() => alElegirAnio?.(a)} className={boton(anioElegido === a)}>
                  {a}
                </button>
              </th>
            ))}
            <th scope="col" className="font-semibold text-stone-900">{resumen}</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.clave} className={elegida && elegida !== f.clave ? "opacity-40" : ""}>
              <th scope="row" className="max-w-36 text-left">
                <button type="button" disabled={!alElegir} aria-pressed={elegida === f.clave} onClick={() => alElegir?.(f.clave)} title={f.etiqueta} className={`${boton(elegida === f.clave)} max-w-full truncate first-letter:uppercase`}>
                  {f.etiqueta}
                </button>
              </th>
              {f.celdas.map((v, i) => {
                const t = v === null ? null : tono(v, min, max);
                return (
                  <td key={anios[i]} title={`${f.etiqueta}, ${anios[i]}: ${v === null ? "sin datos suficientes" : `${cifra(v)} ${unidad}`}`} className={`h-7 min-w-10 rounded-sm ${EXACTO}`} style={t ? { backgroundColor: t.fondo, color: t.texto } : undefined}>
                    {v === null ? vacia : cifra(v)}
                  </td>
                );
              })}
              <td className="font-semibold text-stone-900">{f.total === null ? vacia : cifra(f.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-semibold text-stone-900">
            <th scope="row" className="text-left">{pie}</th>
            {totales.map((v, i) => (
              <td key={anios[i]} className="border-t border-stone-300 pt-1">{v === null ? vacia : cifra(v)}</td>
            ))}
            <td className="border-t border-stone-300" />
          </tr>
        </tfoot>
      </table>
    </Extenso>
  );
}

const MAX_PUNTOS = 1500;

export function DispersionPanel({ pares, x: ejeX, y: ejeY, elegida, alElegir }: { pares: ParPanel[]; x: { nombre: string; unidad: string }; y: { nombre: string; unidad: string } } & Eleccion) {
  const [caja, ancho] = useAncho<HTMLDivElement>();
  const [activo, setActivo] = useState<ParPanel | null>(null);
  const alto = 260;
  const salto = Math.ceil(pares.length / MAX_PUNTOS);
  const [mx, my] = (["x", "y"] as const).map((k) => marcasDe(pares.reduce((m, p) => Math.min(m, p[k]), Infinity), pares.reduce((m, p) => Math.max(m, p[k]), -Infinity)));
  const px = (v: number) => IZQ + ((v - mx[0]) / (mx[mx.length - 1] - mx[0] || 1)) * (ancho - IZQ - DER);
  const py = (v: number) => SUP + ((my[my.length - 1] - v) / (my[my.length - 1] - my[0] || 1)) * (alto - SUP - 40);
  return (
    <div ref={caja} className="relative">
      <p className="text-xs text-stone-600">{ejeY.nombre} ({ejeY.unidad})</p>
      <svg viewBox={`0 0 ${ancho} ${alto}`} className="block h-auto w-full" role="img" aria-label={`${ejeY.nombre} según ${ejeX.nombre}: ${pares.length} meses`}>
        {my.map((m) => (
          <g key={m}>
            <line x1={IZQ} x2={ancho - DER} y1={py(m)} y2={py(m)} className="stroke-stone-200" />
            <text x={IZQ - 6} y={py(m) + 4} textAnchor="end" fontSize="11" className="fill-stone-500">{cifra(m)}</text>
          </g>
        ))}
        {mx.map((m) => (
          <text key={m} x={px(m)} y={alto - 24} textAnchor="middle" fontSize="11" className="fill-stone-500">{cifra(m)}</text>
        ))}
        <text x={(IZQ + ancho) / 2} y={alto - 6} textAnchor="middle" fontSize="12" className="fill-stone-600">{ejeX.nombre} ({ejeX.unidad})</text>
        {pares.map((p, i) => i % salto === 0 && (
          <circle key={`${p.clave}${p.etiqueta}`} cx={px(p.x)} cy={py(p.y)} r={4.5} fill={LINEA} fillOpacity={elegida && elegida !== p.clave ? 0.12 : 0.55} className={`stroke-white ${alElegir ? "cursor-pointer" : ""}`} onPointerEnter={() => setActivo(p)} onPointerLeave={() => setActivo(null)} onClick={() => alElegir?.(p.clave)} />
        ))}
      </svg>
      {salto > 1 && <p className="text-xs text-stone-600">Para que se lea, se dibuja 1 de cada {salto} puntos.</p>}
      {activo && (
        <Globo x={px(activo.x)} y={py(activo.y) + 16} ancho={ancho}>
          <span className="block font-semibold text-stone-900">{activo.etiqueta}</span>
          <span className="block">{ejeX.nombre}: {cifra(activo.x)} {ejeX.unidad}</span>
          <span className="block">{ejeY.nombre}: {cifra(activo.y)} {ejeY.unidad}</span>
        </Globo>
      )}
    </div>
  );
}
