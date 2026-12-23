import type { ReactNode } from "react";
import { numero } from "@/lib/red-monitoreo-estadistica";
import { marcasDe, type Grafica, type GraficaBarras, type GraficaPuntos } from "@/lib/red-monitoreo-inferencias-graficas";

const ALTO = 150;
const EXACTO = "[print-color-adjust:exact]";
const TINTA = "#292524";
const CONTEOS = new Set(["días", "estaciones", "muestras"]);

function Marco({ g, valores, cero, linea, etiquetas, pie, children }: { g: Grafica; valores: number[]; cero: boolean; linea?: { nombre: string; puntos: { x: number; y: number }[] }; etiquetas: ReactNode; pie?: string; children: (y: (v: number) => number) => ReactNode }) {
  // Los conteos no tienen medios: el eje va en números enteros.
  const marcas = marcasDe(Math.min(...valores, ...(cero ? [0] : [])), Math.max(...valores, ...(cero ? [0] : [])), CONTEOS.has(g.unidad));
  const [abajo, arriba] = [marcas[0], marcas[marcas.length - 1]];
  /** Distancia al borde superior, en porcentaje. */
  const y = (v: number) => (100 * (arriba - v)) / (arriba - abajo);
  const usadas = new Set(g.tipo === "barras" ? g.barras.flatMap((b) => b.partes.map((p) => p.serie)) : g.puntos.map((p) => p.serie));
  const leyenda = Object.entries(g.series).filter(([clave]) => usadas.has(clave));
  return (
    <figure className="break-inside-avoid text-[11px] text-stone-600">
      <figcaption className="mb-2 text-xs font-medium text-stone-700">
        {g.titulo} <span className="font-normal text-stone-500">({g.unidad})</span>
      </figcaption>
      <div className="flex gap-1.5">
        <div className="relative w-9 flex-none text-right tabular-nums" style={{ height: ALTO }} aria-hidden>
          {marcas.map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2" style={{ top: `${y(v)}%` }}>
              {numero(v).replace("-", "−")}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: ALTO }}>
            {marcas.map((v) => (
              <span key={v} className={`absolute inset-x-0 border-t ${v === 0 ? "border-stone-400" : "border-stone-200"}`} style={{ top: `${y(v)}%` }} aria-hidden />
            ))}
            {children(y)}
            {linea && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
                <polyline points={linea.puntos.map((p) => `${p.x},${y(p.y)}`).join(" ")} fill="none" stroke={TINTA} strokeWidth={2} strokeDasharray="6 4" vectorEffect="non-scaling-stroke" />
              </svg>
            )}
          </div>
          <div className="relative mt-1 min-h-4" aria-hidden>
            {etiquetas}
          </div>
          {pie && <p className="text-center">{pie}</p>}
        </div>
      </div>
      {(leyenda.length > 1 || linea) && (
        <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 pl-10">
          {leyenda.map(([clave, s]) => (
            <li key={clave} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 flex-none rounded-sm ${EXACTO}`} style={{ backgroundColor: s.color }} aria-hidden />
              {s.nombre}
            </li>
          ))}
          {linea && (
            <li className="flex items-center gap-1.5">
              <span className="w-5 flex-none border-t-2 border-dashed" style={{ borderColor: TINTA }} aria-hidden />
              {linea.nombre}
            </li>
          )}
        </ul>
      )}
    </figure>
  );
}

function Barras({ g }: { g: GraficaBarras }) {
  const n = g.barras.length;
  const signo = (partes: GraficaBarras["barras"][number]["partes"]) => partes.reduce((s, p) => s + p.valor, 0);
  const rotuladas = g.barras.flatMap((b, i) => (b.etiqueta ? [i] : []));
  // Los nombres largos se parten en su columna; los cortos se omiten por tramos si no caben.
  const largas = n <= 8;
  const letras = Math.max(0, ...g.barras.map((b) => b.etiqueta.length));
  const salto = largas ? 1 : Math.ceil((rotuladas.length * letras) / 40);
  return (
    <Marco
      g={g}
      valores={[...g.barras.map((b) => signo(b.partes)), ...(g.linea?.valores ?? [])]}
      cero
      linea={g.linea && { nombre: g.linea.nombre, puntos: g.linea.valores.map((y, i) => ({ x: (100 * (i + 0.5)) / n, y })) }}
      etiquetas={
        largas ? (
          <div className="flex">
            {g.barras.map((b, i) => (
              <span key={i} className="min-w-0 flex-1 px-0.5 text-center leading-tight [overflow-wrap:anywhere]">
                {b.etiqueta}
              </span>
            ))}
          </div>
        ) : (
          rotuladas
            .filter((_, k) => k % salto === 0)
            .map((i) => (
              <span key={i} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${(100 * (i + 0.5)) / n}%` }}>
                {g.barras[i].etiqueta}
              </span>
            ))
        )
      }
    >
      {(y) => (
        <ul>
          {g.barras.map((b, i) => (
            <li key={i} title={b.titulo} className="absolute inset-y-0" style={{ left: `${(100 * i) / n}%`, width: `${100 / n}%` }}>
              <span className="sr-only">{b.titulo}</span>
              {b.partes.map((p, k) => {
                const desde = b.partes.slice(0, k).reduce((s, x) => s + x.valor, 0);
                const [alto, bajo] = [Math.max(desde, desde + p.valor), Math.min(desde, desde + p.valor)];
                const punta = k === b.partes.length - 1 && n <= 40 ? (p.valor < 0 ? "rounded-b" : "rounded-t") : "";
                return (
                  <span
                    key={p.serie}
                    className={`rm-crece absolute inset-x-0 mx-auto max-w-9 ${p.valor < 0 ? "rm-desde-arriba" : ""} ${EXACTO} ${punta} ${k > 0 ? "border-b-2 border-white" : ""}`}
                    style={{ top: `${y(alto)}%`, height: `${y(bajo) - y(alto)}%`, width: n > 40 ? "calc(100% + 0.5px)" : "72%", backgroundColor: g.series[p.serie].color }}
                  />
                );
              })}
            </li>
          ))}
        </ul>
      )}
    </Marco>
  );
}

function Puntos({ g }: { g: GraficaPuntos }) {
  const eje = (v: number) => (g.ejeX.logaritmica ? Math.log(v) : v);
  const xs = [...g.puntos, ...(g.curva?.puntos ?? [])].map((p) => eje(p.x));
  const [min, max] = [Math.min(...xs, eje(g.ejeX.marcas[0])), Math.max(...xs, eje(g.ejeX.marcas[g.ejeX.marcas.length - 1]))];
  const x = (v: number) => 2 + (96 * (eje(v) - min)) / (max - min);
  return (
    <Marco
      g={g}
      valores={[...g.puntos, ...(g.curva?.puntos ?? [])].map((p) => p.y)}
      cero={false}
      linea={g.curva && { nombre: g.curva.nombre, puntos: g.curva.puntos.map((p) => ({ x: x(p.x), y: p.y })) }}
      pie={g.ejeX.nombre}
      etiquetas={g.ejeX.marcas.map((v) => (
        <span key={v} className="absolute -translate-x-1/2 whitespace-nowrap tabular-nums" style={{ left: `${x(v)}%` }}>
          {numero(v).replace("-", "−")}
        </span>
      ))}
    >
      {(y) => (
        <ul>
          {g.puntos.map((p, i) => (
            <li key={i} title={p.titulo} className={`absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-1 ring-white ${EXACTO}`} style={{ left: `${x(p.x)}%`, top: `${y(p.y)}%`, backgroundColor: g.series[p.serie].color }}>
              <span className="sr-only">{p.titulo}</span>
            </li>
          ))}
        </ul>
      )}
    </Marco>
  );
}

/** Gráfica que respalda una inferencia. Al pasar el cursor, cada barra o punto muestra su valor. */
export const GraficaInferencia = ({ grafica }: { grafica: Grafica }) => (grafica.tipo === "barras" ? <Barras g={grafica} /> : <Puntos g={grafica} />);
