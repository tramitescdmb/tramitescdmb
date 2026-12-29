"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Punto } from "@/lib/red-monitoreo-datos";

const IZQ = 44;
const DER = 14;
const SUP = 28;
const INF = 30;
const DIA = 86_400_000;

const numero = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 2 });

function fechaCorta(f: string, porMes: boolean, conAnio: boolean) {
  const formato: Intl.DateTimeFormatOptions = porMes ? { month: "short", year: "numeric" } : { day: "numeric", month: "short", ...(conAnio ? { year: "numeric" } : {}) };
  return new Date(f).toLocaleDateString("es-CO", { ...formato, timeZone: "UTC" });
}

function escala(max: number): number[] {
  const bruto = max / 4 || 1;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * base).find((k) => k >= bruto)!;
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => i * paso);
}

export function GraficaSerie({
  puntos,
  titulo,
  unidad,
  desde,
  hasta,
  porMes,
  continua,
  limite,
}: {
  puntos: Punto[];
  titulo: string;
  unidad: string;
  desde: string;
  hasta: string;
  porMes: boolean;
  continua: boolean;
  limite?: number;
}) {
  const [activo, setActivo] = useState<number | null>(null);
  const [ANCHO, setAncho] = useState(520);
  const lienzo = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!lienzo.current) return;
    const observador = new ResizeObserver(([e]) => e.contentRect.width > 0 && setAncho(Math.max(280, Math.round(e.contentRect.width))));
    observador.observe(lienzo.current);
    return () => observador.disconnect();
  }, []);
  const ALTO = ANCHO > 700 ? 280 : 210;
  const valores = puntos.map((p) => p.valor);
  const marcas = escala(Math.max(...valores, limite ?? 0) * 1.08);
  const minimo = Math.min(0, ...valores);
  const tope = marcas[marcas.length - 1];
  const t0 = Date.parse(porMes ? puntos[0].fecha : desde);
  const t1 = Math.max(Date.parse(porMes ? puntos[puntos.length - 1].fecha : hasta), t0 + DIA);
  const x = (f: string) => IZQ + 18 + ((Date.parse(f) - t0) / (t1 - t0)) * (ANCHO - IZQ - DER - 36);
  const y = (v: number) => SUP + (1 - (v - minimo) / (tope - minimo)) * (ALTO - SUP - INF);
  const salto = (porMes ? 31 : 1) * DIA;
  const corta = (i: number) => i === 0 || (continua && Date.parse(puntos[i].fecha) - Date.parse(puntos[i - 1].fecha) > salto);
  const trazo = puntos.map((p, i) => `${corta(i) ? "M" : "L"}${x(p.fecha).toFixed(1)} ${y(p.valor).toFixed(1)}`).join(" ");
  const conAnio = desde.slice(0, 4) !== hasta.slice(0, 4);
  const rotulos = puntos.length <= 8;
  const rotulosFecha = new Set<number>();
  let ultimaX = -Infinity;
  puntos.forEach((p, i) => {
    // Junto al borde derecho el rótulo termina en el punto y ocupa más hacia la izquierda.
    const borde = x(p.fecha) > ANCHO - 60 ? (porMes ? 30 : conAnio ? 45 : 24) : 0;
    if (x(p.fecha) - ultimaX >= (porMes ? 90 : conAnio ? 124 : 60) + borde) {
      rotulosFecha.add(i);
      ultimaX = x(p.fecha);
    }
  });
  const elegido = activo === null ? null : puntos[activo];

  const cercano = (e: PointerEvent<SVGSVGElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - caja.left) / caja.width) * ANCHO;
    setActivo(puntos.reduce((m, p, i) => (Math.abs(x(p.fecha) - px) < Math.abs(x(puntos[m].fecha) - px) ? i : m), 0));
  };

  return (
    <svg
      ref={lienzo}
      viewBox={`0 0 ${ANCHO} ${ALTO}`}
      className="h-auto w-full touch-pan-y"
      role="img"
      aria-label={`${titulo}: ${puntos.length} datos en ${unidad}`}
      onPointerMove={cercano}
      onPointerDown={cercano}
      onPointerLeave={() => setActivo(null)}
    >
      {marcas.map((m) => (
        <g key={m}>
          <line x1={IZQ} x2={ANCHO - DER} y1={y(m)} y2={y(m)} className="stroke-stone-200" />
          <text x={IZQ - 6} y={y(m) + 4} textAnchor="end" fontSize="12" className="fill-stone-500">
            {numero(m)}
          </text>
        </g>
      ))}
      {limite !== undefined && <line x1={IZQ} x2={ANCHO - DER} y1={y(limite)} y2={y(limite)} stroke="#d03b3b" strokeWidth={2} />}
      <path d={trazo} fill="none" className="stroke-cdmb-400" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {puntos.map((p, i) => (
        <g key={p.fecha}>
          {(puntos.length <= 40 || i === activo) && <circle cx={x(p.fecha)} cy={y(p.valor)} r={i === activo ? 5 : 4} className="fill-cdmb-400 stroke-white" strokeWidth={2} />}
          {rotulos && (
            <text x={x(p.fecha)} y={y(p.valor) - 10} textAnchor="middle" fontSize="12" className="fill-stone-700">
              {p.menorQue ? "<" : ""}
              {numero(p.valor)}
            </text>
          )}
          {rotulosFecha.has(i) && (
            <text x={x(p.fecha)} y={ALTO - 8} textAnchor={x(p.fecha) > ANCHO - 60 ? "end" : "middle"} fontSize="12" className="fill-stone-500">
              {fechaCorta(p.fecha, porMes, conAnio)}
            </text>
          )}
        </g>
      ))}
      {elegido && !rotulos && (
        <g className="pointer-events-none print:hidden">
          <line x1={x(elegido.fecha)} x2={x(elegido.fecha)} y1={SUP} y2={ALTO - INF} className="stroke-stone-400" />
          <g transform={`translate(${Math.min(Math.max(x(elegido.fecha), IZQ + 90), ANCHO - 94)}, 2)`}>
            <rect x={-90} width={180} height={22} rx={4} className="fill-white stroke-cdmb-300" />
            <text y={15} textAnchor="middle" fontSize="12" fill="#1c1917">
              {fechaCorta(elegido.fecha, porMes, true)}: {elegido.menorQue ? "<" : ""}
              {numero(elegido.valor)}
            </text>
          </g>
        </g>
      )}
    </svg>
  );
}
