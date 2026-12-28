import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, Clock, ListChecks } from "lucide-react";
import { formatearFecha } from "@/lib/fecha";

export type TareaPorHacer = {
  clave: string;
  /** Qué debe hacer, en palabras: «Expedir el registro presupuestal del CD-CPS-0007-2026». */
  texto: string;
  detalle?: string;
  href: string;
  termino: { limite: Date; vencido: boolean; diasHabiles: number } | null;
};

const VISIBLES = 8;

/** Cuándo vence, en palabras; «Vence hoy» también cuando el término se cumplió hoy mismo (0 días hábiles). */
export function textoVence(t: TareaPorHacer["termino"]): string | null {
  if (!t) return null;
  if (t.diasHabiles === 0) return "Vence hoy";
  if (t.vencido) return `Vencida hace ${t.diasHabiles} día${t.diasHabiles === 1 ? "" : "s"} hábil${t.diasHabiles === 1 ? "" : "es"}`;
  if (t.diasHabiles === 1) return "Vence en 1 día hábil";
  return `Vence el ${formatearFecha(t.limite)}`;
}

const urgencia = (t: TareaPorHacer["termino"]) => (!t ? 3 : t.vencido && t.diasHabiles > 0 ? 0 : t.diasHabiles <= 1 ? 1 : 2);

/** Lo primero del Panel de GECON: lo que le toca hacer a la persona, cada cosa con su enlace (28-dic-2026). */
export function LeTocaHacer({ tareas }: { tareas: TareaPorHacer[] }) {
  if (tareas.length === 0) {
    return (
      <section className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4 flex-none" aria-hidden />
        No tiene nada pendiente por hacer en GECON.
      </section>
    );
  }
  const ordenadas = [...tareas].sort(
    (a, b) => urgencia(a.termino) - urgencia(b.termino) || (a.termino?.limite.getTime() ?? Infinity) - (b.termino?.limite.getTime() ?? Infinity),
  );
  const mostrar = ordenadas.slice(0, VISIBLES);
  return (
    <section id="le-toca-hacer" className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <ListChecks className="h-4 w-4" aria-hidden />
        Le toca hacer
        <span className="rounded-sm bg-amber-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
          {tareas.length} por hacer
        </span>
      </h2>
      <ul className="mt-2 divide-y divide-amber-100 overflow-hidden rounded-lg border border-amber-100 bg-white">
        {mostrar.map((t) => {
          const vence = textoVence(t.termino);
          const u = urgencia(t.termino);
          return (
            <li key={t.clave}>
              <Link href={t.href} className="flex items-center gap-3 px-3 py-2 text-sm hover:bg-amber-50">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-stone-800">{t.texto}</span>
                  {t.detalle && <span className="block truncate text-xs text-stone-500">{t.detalle}</span>}
                </span>
                {vence && (
                  <span className={`flex flex-none items-center gap-1 text-xs font-medium ${u === 0 ? "text-red-600" : u === 1 ? "text-amber-700" : "text-stone-500"}`}>
                    {u === 0 ? <AlertTriangle className="h-3 w-3" aria-hidden /> : <Clock className="h-3 w-3" aria-hidden />}
                    {vence}
                  </span>
                )}
                <ChevronRight className="h-4 w-4 flex-none text-stone-400" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      {ordenadas.length > VISIBLES && (
        <p className="mt-2 text-xs text-amber-900">
          Y {ordenadas.length - VISIBLES} más: vea «Pasos de flujo a su cargo» y «Documentos por firmar o revisar» más abajo.
        </p>
      )}
    </section>
  );
}
