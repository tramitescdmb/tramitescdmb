import type { CapaContexto } from "@/lib/capas-contexto";

/** Colores de una capa encendida y lo que no cubre. */
export function LeyendaCapa({ capa }: { capa: CapaContexto }) {
  if (!capa.categorias && !capa.nota) return null;
  return (
    <div className="mb-1 ml-6 space-y-1 text-[11px] leading-tight">
      {capa.categorias && (
        <ul className="flex flex-wrap gap-x-2.5 gap-y-0.5">
          {capa.categorias.map((c) => (
            <li key={c.nombre} className="flex items-center gap-1">
              <span className="h-2.5 w-2.5 flex-none rounded-sm" style={{ backgroundColor: c.color }} aria-hidden />
              {c.nombre}
            </li>
          ))}
        </ul>
      )}
      {capa.nota && <p className="opacity-75">{capa.nota}</p>}
    </div>
  );
}
