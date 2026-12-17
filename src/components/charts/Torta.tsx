import Link from "next/link";

type Porcion = { etiqueta: string; valor: number; color: string; href?: string };

const CX = 80;
const CY = 80;
const R = 74;

/** Punto del borde a una fracción de la vuelta, empezando arriba y en el sentido del reloj. */
function punto(fraccion: number) {
  const angulo = fraccion * 2 * Math.PI - Math.PI / 2;
  return [CX + R * Math.cos(angulo), CY + R * Math.sin(angulo)] as const;
}

function trazo(inicio: number, fin: number) {
  const [x1, y1] = punto(inicio);
  const [x2, y2] = punto(fin);
  const grande = fin - inicio > 0.5 ? 1 : 0;
  return `M ${CX} ${CY} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${R} ${R} 0 ${grande} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

/**
 * Gráfica de torta con leyenda (valor y porcentaje). Cada porción y cada fila de la leyenda
 * abren la lista filtrada cuando traen href.
 */
export function Torta({ porciones, vacio, unidad }: { porciones: Porcion[]; vacio: string; unidad: string }) {
  const total = porciones.reduce((s, x) => s + x.valor, 0);
  if (total === 0) return <p className="py-10 text-center text-sm text-stone-400">{vacio}</p>;

  const visibles = porciones.filter((p) => p.valor > 0);
  const sectores = visibles.map((p, i) => {
    const antes = visibles.slice(0, i).reduce((s, x) => s + x.valor, 0);
    return { ...p, inicio: antes / total, fin: (antes + p.valor) / total, porcentaje: Math.round((p.valor / total) * 100) };
  });

  return (
    <div className="flex flex-col items-center gap-3">
      <svg viewBox="0 0 160 160" className="h-40 w-40 flex-none" role="img" aria-label={`Distribución de ${total.toLocaleString("es-CO")} ${unidad}`}>
        {sectores.map((s) => {
          const titulo = `${s.etiqueta}: ${s.valor.toLocaleString("es-CO")} (${s.porcentaje} %)`;
          const figura =
            sectores.length === 1 ? (
              <circle cx={CX} cy={CY} r={R} fill={s.color} className="transition-opacity hover:opacity-80">
                <title>{titulo}</title>
              </circle>
            ) : (
              <path d={trazo(s.inicio, s.fin)} fill={s.color} stroke="white" strokeWidth={1.5} strokeLinejoin="round" className="transition-opacity hover:opacity-80">
                <title>{titulo}</title>
              </path>
            );
          return s.href ? (
            <Link key={s.etiqueta} href={s.href} aria-label={titulo} className="cursor-pointer">
              {figura}
            </Link>
          ) : (
            <g key={s.etiqueta}>{figura}</g>
          );
        })}
      </svg>
      <ul className="w-full min-w-0 space-y-0.5 text-xs">
        {sectores.map((s) => {
          const fila = (
            <>
              <span className="h-2.5 w-2.5 flex-none rounded-sm" style={{ backgroundColor: s.color }} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-stone-700" title={s.etiqueta}>{s.etiqueta}</span>
              <span className="tabular-nums font-medium text-stone-900">{s.valor.toLocaleString("es-CO")}</span>
              <span className="w-10 whitespace-nowrap text-right tabular-nums text-stone-500">{s.porcentaje} %</span>
            </>
          );
          return (
            <li key={s.etiqueta}>
              {s.href ? (
                <Link href={s.href} className="flex items-center gap-2 rounded px-1 py-0.5 hover:bg-stone-50 hover:text-cdmb-700">
                  {fila}
                </Link>
              ) : (
                <div className="flex items-center gap-2 px-1 py-0.5">{fila}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
