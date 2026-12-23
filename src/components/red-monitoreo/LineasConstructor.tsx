"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { claveTexto } from "@/lib/red-monitoreo-constructor";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { marcasDe } from "@/lib/red-monitoreo-inferencias-graficas";

export type Linea = { nombre: string; color: string; puntos: { clave: string; valor: number }[] };

const [IZQ, DER, SUP, INF] = [48, 14, 12, 28];
const tiempo = (c: string) => Date.parse(c.length === 4 ? `${c}-01-01` : c.length === 7 ? `${c}-01` : c);
/** Más separación que esta entre dos puntos seguidos es un hueco sin datos, y la línea se corta. */
const SALTO: Record<number, number> = { 4: 366, 7: 31, 10: 1 };

/** Una o varias series en el mismo eje. Con `continua` la línea se interrumpe donde faltan datos. */
export function LineasConstructor({ lineas, unidad, continua, alto = 280 }: { lineas: Linea[]; unidad: string; continua: boolean; alto?: number }) {
  const [ancho, setAncho] = useState(900);
  const [activa, setActiva] = useState<string | null>(null);
  const lienzo = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!lienzo.current) return;
    const o = new ResizeObserver(([e]) => setAncho(Math.max(280, Math.round(e.contentRect.width))));
    o.observe(lienzo.current);
    return () => o.disconnect();
  }, []);

  const claves = [...new Set(lineas.flatMap((l) => l.puntos.map((p) => p.clave)))].sort();
  const vs = lineas.flatMap((l) => l.puntos.map((p) => p.valor));
  const marcas = marcasDe(vs.reduce((a, b) => Math.min(a, b), 0), vs.reduce((a, b) => Math.max(a, b), 0));
  const [abajo, arriba] = [marcas[0], marcas[marcas.length - 1]];
  const [t0, t1] = [tiempo(claves[0]), tiempo(claves[claves.length - 1])];
  const x = (c: string) => (t1 === t0 ? (IZQ + ancho - DER) / 2 : IZQ + 8 + ((tiempo(c) - t0) / (t1 - t0)) * (ancho - IZQ - DER - 16));
  const y = (v: number) => SUP + ((arriba - v) / (arriba - abajo)) * (alto - SUP - INF);
  const salto = SALTO[claves[0].length] * 86_400_000;
  const trazo = (l: Linea) => l.puntos.map((p, i) => `${i === 0 || (continua && tiempo(p.clave) - tiempo(l.puntos[i - 1].clave) > salto) ? "M" : "L"}${x(p.clave).toFixed(1)} ${y(p.valor).toFixed(1)}`).join(" ");
  const cuantos = Math.max(2, Math.floor((ancho - IZQ) / 95));
  const rotulos = claves.filter((_, i) => i % Math.ceil(claves.length / cuantos) === 0);

  const mover = (e: PointerEvent<SVGSVGElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - caja.left) / caja.width) * ancho;
    setActiva(claves.reduce((m, c) => (Math.abs(x(c) - px) < Math.abs(x(m) - px) ? c : m), claves[0]));
  };

  return (
    <figure>
      <svg ref={lienzo} viewBox={`0 0 ${ancho} ${alto}`} className="h-auto w-full touch-pan-y" role="img" aria-label={`${lineas.map((l) => l.nombre).join(", ")}, en ${unidad}`} onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setActiva(null)}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={IZQ} x2={ancho - DER} y1={y(m)} y2={y(m)} className={m === 0 ? "stroke-stone-400" : "stroke-stone-200"} />
            <text x={IZQ - 6} y={y(m) + 4} textAnchor="end" fontSize="12" className="fill-stone-500">
              {numero(m)}
            </text>
          </g>
        ))}
        {rotulos.map((c) => (
          <text key={c} x={x(c)} y={alto - 8} textAnchor={x(c) > ancho - 50 ? "end" : x(c) < IZQ + 30 ? "start" : "middle"} fontSize="12" className="fill-stone-500">
            {claveTexto(c)}
          </text>
        ))}
        {activa && <line x1={x(activa)} x2={x(activa)} y1={SUP} y2={alto - INF} className="stroke-stone-400" />}
        {lineas.map((l) => (
          <g key={l.nombre}>
            <path d={trazo(l)} fill="none" stroke={l.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {l.puntos.map((p) => (l.puntos.length <= 60 || p.clave === activa) && <circle key={p.clave} cx={x(p.clave)} cy={y(p.valor)} r={p.clave === activa ? 5 : 3.5} fill={l.color} className="stroke-white" strokeWidth={1.5} />)}
          </g>
        ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700">
        {activa && <span className="font-semibold text-stone-900">{claveTexto(activa)}</span>}
        {lineas.map((l) => {
          const p = activa && l.puntos.find((q) => q.clave === activa);
          return (
            <span key={l.nombre} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: l.color }} aria-hidden />
              {l.nombre}
              {activa && <span className="tabular-nums">: {p ? `${numero(p.valor)} ${unidad}` : "sin dato"}</span>}
            </span>
          );
        })}
      </figcaption>
    </figure>
  );
}
