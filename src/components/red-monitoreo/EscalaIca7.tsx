import { CATEGORIAS_AGUA } from "@/lib/red-monitoreo-estadistica";

export function EscalaIca7() {
  return (
    <ul className="grid gap-2 sm:grid-cols-5">
      {[...CATEGORIAS_AGUA].reverse().map((c) => (
        <li key={c.nombre} className="break-inside-avoid overflow-hidden rounded-md border border-stone-200 bg-white">
          <p className="px-3 py-2 text-sm font-semibold [print-color-adjust:exact]" style={{ backgroundColor: c.fondo, color: c.texto }}>
            {c.nombre} <span className="font-normal tabular-nums">· {c.rango}</span>
          </p>
          <p className="px-3 py-2 text-xs text-stone-600">{c.lectura}</p>
        </li>
      ))}
    </ul>
  );
}
