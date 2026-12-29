"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

const IZQ = 40;
const DER = 12;
const SUP = 30;
const INF = 26;
const DIA = 86_400_000;

export type PuntoEstimado = { fecha: string; medido: number | null; estimado: number | null; bajo?: number; alto?: number };

const cifra = (n: number) => n.toLocaleString("es-CO", { maximumFractionDigits: 1 });

function escala(max: number): number[] {
  const bruto = max / 4 || 1;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * base).find((k) => k >= bruto)!;
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => i * paso);
}

/** Lo medido y lo estimado en el mismo eje, con el intervalo de la estimación. `marca` es una fecha que se señala, como el día de hoy. */
export function GraficaEstimada({ puntos, unidad, titulo, limite, marca, porMes = false }: { puntos: PuntoEstimado[]; unidad: string; titulo: string; limite?: number; marca?: { fecha: string; texto: string }; porMes?: boolean }) {
  const [activo, setActivo] = useState<number | null>(null);
  const [ancho, setAncho] = useState(1060);
  const lienzo = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!lienzo.current) return;
    const observador = new ResizeObserver(([e]) => e.contentRect.width > 0 && setAncho(Math.max(300, Math.round(e.contentRect.width))));
    observador.observe(lienzo.current);
    return () => observador.disconnect();
  }, []);
  const alto = 260;
  const marcas = escala(Math.max(...puntos.flatMap((p) => [p.medido ?? 0, p.estimado ?? 0, p.alto ?? 0]), limite ?? 0) * 1.03);
  const tope = marcas[marcas.length - 1];
  const t0 = Date.parse(puntos[0].fecha);
  const t1 = Math.max(Date.parse(puntos[puntos.length - 1].fecha), t0 + DIA);
  const x = (f: string) => Number((IZQ + 8 + ((Date.parse(f) - t0) / (t1 - t0)) * (ancho - IZQ - DER - 16)).toFixed(1));
  const y = (v: number) => Number((SUP + (1 - v / tope) * (alto - SUP - INF)).toFixed(1));
  const salto = (porMes ? 31 : 1) * DIA;
  const trazo = (clave: "medido" | "estimado") => {
    let anterior: string | null = null;
    return puntos
      .flatMap((p) => {
        const v = p[clave];
        if (v === null) return [];
        const nuevo = anterior === null || Date.parse(p.fecha) - Date.parse(anterior) > salto;
        anterior = p.fecha;
        return [`${nuevo ? "M" : "L"}${x(p.fecha)} ${y(v)}`];
      })
      .join(" ");
  };
  const conBanda = puntos.filter((p): p is PuntoEstimado & { bajo: number; alto: number } => p.bajo !== undefined && p.alto !== undefined);
  const banda = conBanda.length > 1 ? `M${conBanda.map((p) => `${x(p.fecha)} ${y(p.alto)}`).join(" L")} L${[...conBanda].reverse().map((p) => `${x(p.fecha)} ${y(p.bajo)}`).join(" L")} Z` : null;
  const fecha = (f: string, conAnio: boolean) =>
    new Date(f).toLocaleDateString("es-CO", { ...(porMes ? { month: "short", year: "numeric" } : { day: "numeric", month: "short", ...(conAnio && { year: "numeric" }) }), timeZone: "UTC" });
  const rotulos: string[] = [];
  for (const p of puntos) if (x(p.fecha) <= ancho - 40 && (!rotulos.length || x(p.fecha) - x(rotulos[rotulos.length - 1]) >= (porMes ? 90 : 72))) rotulos.push(p.fecha);
  const elegido = activo === null ? null : puntos[activo];
  const cercano = (e: PointerEvent<SVGSVGElement>) => {
    const caja = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - caja.left) / caja.width) * ancho;
    setActivo(puntos.reduce((m, p, i) => (Math.abs(x(p.fecha) - px) < Math.abs(x(puntos[m].fecha) - px) ? i : m), 0));
  };
  const ayuda = elegido && [fecha(elegido.fecha, true), elegido.medido !== null && `medido ${cifra(elegido.medido)}`, elegido.estimado !== null && `estimado ${cifra(elegido.estimado)}${elegido.bajo !== undefined ? ` (${cifra(elegido.bajo)} a ${cifra(elegido.alto!)})` : ""}`].filter(Boolean).join(" · ");
  const medio = Math.min(170, ancho / 2 - 4);

  return (
    <figure>
      <svg ref={lienzo} viewBox={`0 0 ${ancho} ${alto}`} className="h-auto w-full touch-pan-y" role="img" aria-label={`${titulo}, en ${unidad}`} onPointerMove={cercano} onPointerDown={cercano} onPointerLeave={() => setActivo(null)}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={IZQ} x2={ancho - DER} y1={y(m)} y2={y(m)} className="stroke-stone-200" />
            <text x={IZQ - 6} y={y(m) + 4} textAnchor="end" fontSize="12" className="fill-stone-500">
              {cifra(m)}
            </text>
          </g>
        ))}
        {banda && <path d={banda} fill="#2a78d6" fillOpacity={0.16} />}
        {limite !== undefined && <line x1={IZQ} x2={ancho - DER} y1={y(limite)} y2={y(limite)} stroke="#d03b3b" strokeWidth={2} />}
        {marca && (
          <g>
            <line x1={x(marca.fecha)} x2={x(marca.fecha)} y1={SUP} y2={alto - INF} className="stroke-stone-500" strokeDasharray="4 3" />
            <text x={x(marca.fecha) - 5} y={SUP + 10} textAnchor="end" fontSize="12" className="fill-stone-600">
              {marca.texto}
            </text>
          </g>
        )}
        <path d={trazo("estimado")} fill="none" stroke="#2a78d6" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <path d={trazo("medido")} fill="none" className="stroke-stone-900" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {rotulos.map((f) => (
          <text key={f} x={x(f)} y={alto - 8} textAnchor="middle" fontSize="12" className="fill-stone-500">
            {fecha(f, false)}
          </text>
        ))}
        {elegido && (
          <g className="pointer-events-none print:hidden">
            <line x1={x(elegido.fecha)} x2={x(elegido.fecha)} y1={SUP} y2={alto - INF} className="stroke-stone-400" />
            {elegido.estimado !== null && <circle cx={x(elegido.fecha)} cy={y(elegido.estimado)} r={5} fill="#2a78d6" stroke="#ffffff" strokeWidth={2} />}
            {elegido.medido !== null && <circle cx={x(elegido.fecha)} cy={y(elegido.medido)} r={5} className="fill-stone-900" stroke="#ffffff" strokeWidth={2} />}
            <g transform={`translate(${Math.min(Math.max(x(elegido.fecha), medio), ancho - medio)}, 2)`}>
              <rect x={-medio} width={medio * 2} height={22} rx={4} className="fill-white stroke-cdmb-300" />
              <text y={15} textAnchor="middle" fontSize="12" fill="#1c1917">
                {ayuda}
              </text>
            </g>
          </g>
        )}
      </svg>
      <figcaption>
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
          <li className="flex items-center gap-1.5">
            <span className="h-0.5 w-5 bg-stone-900 [print-color-adjust:exact]" aria-hidden /> Medido
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-0.5 w-5 bg-[#2a78d6] [print-color-adjust:exact]" aria-hidden /> Estimado
          </li>
          {banda && (
            <li className="flex items-center gap-1.5">
              <span className="h-3 w-5 bg-[#2a78d6]/20 [print-color-adjust:exact]" aria-hidden /> Intervalo del 80 %
            </li>
          )}
          {limite !== undefined && (
            <li className="flex items-center gap-1.5">
              <span className="h-0.5 w-5 bg-[#d03b3b] [print-color-adjust:exact]" aria-hidden /> Nivel máximo permisible, {cifra(limite)} {unidad}
            </li>
          )}
        </ul>
      </figcaption>
    </figure>
  );
}
