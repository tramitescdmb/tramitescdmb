import type { Admisible } from "@/lib/red-monitoreo-cargas";
import { kilos as kg } from "@/lib/red-monitoreo-cargas-texto";

export const PASA = "#ee9a7e";
export const CABE = "#8fd0b4";

/** Cada punto como un tanque: la barra es la carga que lleva y la línea negra, la que admite sin pasar el objetivo de calidad. */
export function CargaAdmisible({ puntos, detalle }: { puntos: Pick<Admisible, "codigo" | "carga" | "admite" | "exceso" | "menorQue">[]; detalle: (codigo: string) => string }) {
  const tope = Math.max(...puntos.flatMap((p) => [p.carga, p.admite])) * 1.02;
  const ancho = (n: number) => `${Math.max((n / tope) * 100, 0.5)}%`;
  return (
    <ol className="space-y-3">
      {puntos.map((p) => {
        const pasa = p.exceso > 0;
        return (
          <li key={p.codigo} className="grid gap-x-4 gap-y-1 sm:grid-cols-[11rem_minmax(0,1fr)_12rem] sm:items-center print:grid-cols-[11rem_minmax(0,1fr)_12rem]">
            <span className="text-sm leading-tight"><span className="font-medium text-stone-900">{p.codigo}</span><span className="block text-xs text-stone-600">{detalle(p.codigo)}</span></span>
            <span className="relative block h-7 rounded bg-stone-100 [print-color-adjust:exact]" title={`${p.codigo}: lleva ${p.menorQue ? "menos de " : ""}${kg(p.carga)} kg/día y admite ${kg(p.admite)} kg/día`}>
              <span className="absolute inset-y-0 left-0 rounded" style={{ width: ancho(p.carga), backgroundColor: pasa ? PASA : CABE }} />
              <span className="absolute -inset-y-1 w-0.5 bg-stone-900" style={{ left: ancho(p.admite) }} />
            </span>
            <span className="text-xs leading-tight tabular-nums text-stone-600">
              <strong className="block text-sm font-semibold text-stone-900">{pasa ? `Sobran ${kg(p.exceso)} kg/día` : `Margen de ${kg(-p.exceso)} kg/día`}</strong>
              lleva {p.menorQue && "< "}{kg(p.carga)}, admite {kg(p.admite)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
