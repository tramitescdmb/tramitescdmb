import { cifra } from "@/components/ambiente/PaginaAmbiente";

/** Columnas por periodo; cada periodo puede llevar varias series juntas. Null es un periodo sin dato. */
export function Columnas({ rotulos, series, decimales = 0 }: { rotulos: string[]; series: { nombre: string; color: string; valores: (number | null)[] }[]; decimales?: number }) {
  const mayor = Math.max(1, ...series.flatMap((s) => s.valores.map((v) => v ?? 0)));
  const una = series.length === 1;
  return (
    <figure>
      <div className="flex h-36 items-end gap-1" aria-hidden>
        {rotulos.map((r, i) => (
          <div key={r} className="flex h-full min-w-0 flex-1 flex-col justify-end">
            {una && <span className="text-center text-[0.65rem] tabular-nums text-stone-600">{series[0]!.valores[i] === null ? "" : cifra(series[0]!.valores[i]!, decimales)}</span>}
            <div className="flex items-end gap-px" style={{ height: "80%" }}>
              {series.map((s) => (
                <span key={s.nombre} className="flex-1 rounded-t-sm" style={{ height: `${((s.valores[i] ?? 0) / mayor) * 100}%`, background: s.color }} title={s.valores[i] === null ? `${r}: sin dato` : `${s.nombre}, ${r}: ${cifra(s.valores[i]!, decimales)}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1 border-t border-stone-200 pt-1" aria-hidden>
        {rotulos.map((r) => (
          <span key={r} className="min-w-0 flex-1 text-center text-[0.65rem] leading-tight text-stone-500">{r}</span>
        ))}
      </div>
      <table className="sr-only">
        <thead>
          <tr>
            <th>Mes</th>
            {series.map((s) => (
              <th key={s.nombre}>{s.nombre}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rotulos.map((r, i) => (
            <tr key={r}>
              <th>{r}</th>
              {series.map((s) => (
                <td key={s.nombre}>{s.valores[i] === null ? "Sin dato" : cifra(s.valores[i]!, decimales)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Barras acostadas, para comparar municipios. `marca` es un valor de referencia que se dibuja como raya. */
export function Barras({ filas, color, unidad }: { filas: { nombre: string; valor: number; marca?: number; detalle?: string }[]; color: string; unidad?: string }) {
  const mayor = Math.max(1, ...filas.map((f) => Math.max(f.valor, f.marca ?? 0)));
  return (
    <ul className="space-y-3">
      {filas.map((f) => (
        <li key={f.nombre}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-medium text-stone-900">{f.nombre}</span>
            <span className="tabular-nums text-stone-700">
              {cifra(f.valor)}
              {unidad && ` ${unidad}`}
            </span>
          </div>
          <div className="relative mt-1 h-3 rounded-sm bg-stone-100" aria-hidden>
            <span className="block h-full rounded-sm" style={{ width: `${(f.valor / mayor) * 100}%`, background: color }} />
            {f.marca !== undefined && <span className="absolute -inset-y-0.5 w-0.5 bg-stone-700" style={{ left: `${(f.marca / mayor) * 100}%` }} />}
          </div>
          {f.detalle && <p className="mt-0.5 text-xs text-stone-500">{f.detalle}</p>}
        </li>
      ))}
    </ul>
  );
}
