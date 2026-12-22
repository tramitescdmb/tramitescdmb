export type BarraDivergente = { clave: string; etiqueta: string; valor: number; texto: string; nota?: string; titulo?: string; apagada?: boolean };

/** Barras a un lado y otro del cero: azul por debajo, naranja por encima y gris si no es concluyente. */
export function BarrasDivergentes({ datos, tope = 0.01, etiquetas = "w-16" }: { datos: BarraDivergente[]; tope?: number; etiquetas?: string }) {
  const mayor = Math.max(...datos.map((d) => Math.abs(d.valor)), tope);
  return (
    <ul className="space-y-1.5">
      {datos.map((d) => {
        const barra = (lado: string, color: string) => (
          <span className={`h-full [print-color-adjust:exact] ${lado}`} style={{ width: `${(Math.abs(d.valor) / mayor) * 100}%`, backgroundColor: d.apagada ? "#d6d3d1" : color }} />
        );
        return (
          <li key={d.clave} className="flex items-center gap-2 text-xs" title={d.titulo}>
            <span className={`${etiquetas} flex-none text-stone-700`}>{d.etiqueta}</span>
            <span className="flex h-4 flex-1 justify-end">{d.valor <= 0 && barra("rounded-l", "#2a78d6")}</span>
            <span className="h-5 w-px flex-none bg-stone-400" aria-hidden />
            <span className="flex h-4 flex-1">{d.valor > 0 && barra("rounded-r", "#ff8623")}</span>
            <span className="w-28 flex-none text-right tabular-nums text-stone-700">
              {d.texto} {d.nota && <span className="text-stone-500">({d.nota})</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
