import type { Partes } from "@/lib/red-monitoreo-partes";
import { Texto } from "@/components/red-monitoreo/Destacado";

const PARTES = [["Resultado", "resultado"], ["Significado", "significado"], ["Seguimiento", "seguimiento"]] as const;

/** Resultado, significado y seguimiento, en ese orden y cada uno con su nombre. */
export function TresPartes({ de, className = "" }: { de: Partes; className?: string }) {
  return (
    <div className={`space-y-1 ${className}`}>
      {PARTES.map(([rotulo, k]) => (
        <p key={k}>
          <strong className="font-semibold text-stone-900">{rotulo}.</strong> <Texto>{de[k]}</Texto>
        </p>
      ))}
    </div>
  );
}
