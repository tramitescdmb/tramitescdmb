import type { PuntoVisor } from "@/lib/red-monitoreo-visor";

/** Barras de los últimos valores de una estación. `techo` es el valor mínimo de la escala: 1 en los índices del agua. */
export function SerieMini({ serie, titulo, techo = 0 }: { serie: PuntoVisor["serie"]; titulo: string; techo?: number }) {
  if (serie.length < 2) return null;
  const maximo = Math.max(...serie.map((s) => s.valor), techo);
  const paso = 264 / serie.length;
  return (
    <figure className="mx-0 mb-0 mt-3">
      <figcaption className="text-xs text-stone-500">{titulo}</figcaption>
      <svg viewBox="0 0 264 70" className="mt-1 w-full" role="img" aria-label={`${titulo}: ${serie.map((s) => s.etiqueta).join("; ")}`}>
        {serie.map((s, i) => {
          const alto = maximo > 0 ? Math.max(1, (s.valor / maximo) * 66) : 1;
          return (
            <rect key={s.etiqueta} x={i * paso + 1} y={69 - alto} width={Math.min(paso - 2, 26)} height={alto} fill={s.color} stroke="#57534e" strokeWidth=".4">
              <title>{s.etiqueta}</title>
            </rect>
          );
        })}
        <line x1="0" x2="264" y1="69.5" y2="69.5" stroke="#a8a29e" />
      </svg>
      <div className="flex justify-between text-[11px] text-stone-500">
        <span>{serie[0].etiqueta.split(":")[0]}</span>
        <span>{serie[serie.length - 1].etiqueta.split(":")[0]}</span>
      </div>
    </figure>
  );
}
