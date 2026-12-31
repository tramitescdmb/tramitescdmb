import type { Admisible } from "@/lib/red-monitoreo-cargas";
import { balance, kilos as kg } from "@/lib/red-monitoreo-cargas-texto";

export const PASA = "#ee9a7e";
export const CABE = "#8fd0b4";

export type Barra = Pick<Admisible, "codigo" | "carga" | "admite" | "exceso" | "menorQue">;
/** La escala, en porcentaje de la carga máxima de cada punto: así se ven igual de bien una quebrada y un río. Lo que la pasa llega al borde. */
export const TOPE = 200;

/** Cómo se lee cada barra. Va antes de ellas. */
export function LeyendaBarras() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700">
      <li className="font-semibold text-stone-900">Barra: carga medida, en porcentaje de su máxima</li>
      {[[PASA, "Supera su carga máxima"], [CABE, "No la supera"]].map(([color, texto]) => (
        <li key={texto} className="flex items-center gap-1.5"><span className="h-3 w-5 flex-none rounded-sm [print-color-adjust:exact]" style={{ backgroundColor: color }} aria-hidden />{texto}</li>
      ))}
      <li className="flex items-center gap-1.5 font-semibold text-stone-900"><span className="h-3.5 w-0.5 flex-none bg-stone-900 [print-color-adjust:exact]" aria-hidden />Raya negra: carga máxima (100 %)</li>
    </ul>
  );
}

/** Cada punto con la carga que lleva como parte de su carga máxima, que es la línea negra de la mitad. */
export function CargaAdmisible({ puntos, detalle, foco }: { puntos: Barra[]; detalle: (codigo: string) => string; /** El punto elegido, resaltado. */ foco?: string }) {
  return (
    <ol className="space-y-1">
      {puntos.map((p) => {
        const pasa = p.exceso > 0;
        return (
          <li key={p.codigo} aria-current={p.codigo === foco ? "true" : undefined} className={`grid gap-x-4 gap-y-1 rounded px-2 py-1.5 [print-color-adjust:exact] sm:grid-cols-[11rem_minmax(0,1fr)_14rem] sm:items-center print:grid-cols-[11rem_minmax(0,1fr)_14rem] ${p.codigo === foco ? "bg-cdmb-100" : ""}`}>
            <span className="text-sm leading-tight"><span className="font-medium text-stone-900">{p.codigo}</span><span className="block text-xs text-stone-600">{detalle(p.codigo)}</span></span>
            <span className="relative block h-5 rounded bg-stone-100 [print-color-adjust:exact]" title={`${p.codigo}: carga medida, ${p.menorQue ? "menos de " : ""}${kg(p.carga)} kg/día; carga máxima, ${kg(p.admite)} kg/día`}>
              <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${Math.min(Math.max(((p.carga / p.admite) * 10000) / TOPE, 0.5), 100)}%`, backgroundColor: pasa ? PASA : CABE }} />
              <span className="absolute -inset-y-0.5 left-1/2 w-0.5 bg-stone-900" />
            </span>
            <span className="text-xs leading-tight tabular-nums text-stone-600">
              <strong className="block text-sm font-semibold text-stone-900">{balance({ kg: p.carga, admite: p.admite, menorQue: p.menorQue })}</strong>
              medida {p.menorQue && "< "}{kg(p.carga)}; máxima {kg(p.admite)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
