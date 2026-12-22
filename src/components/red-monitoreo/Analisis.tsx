import type { Lectura } from "@/lib/red-monitoreo-lecturas";

export function Analisis({ lectura, className = "mt-4" }: { lectura: Lectura; className?: string }) {
  return (
    <div className={`${className} border-t border-stone-100 pt-3 text-sm`}>
      {lectura.resultado && <p className="text-stone-800">{lectura.resultado}</p>}
      <p className="mt-1 text-xs text-stone-500">
        <span className="font-medium">Método.</span> {lectura.metodo}
      </p>
    </div>
  );
}
