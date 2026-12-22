"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListPlus } from "lucide-react";
import type { PlanCatalogoCps } from "@/lib/gecon-catalogo-cps";

/** Agrega al catálogo los documentos del A-BS-FO80 que faltan para CD-CPS. Muestra antes qué va a hacer. */
export function CatalogoCpsPanel({ plan }: { plan: PlanCatalogoCps }) {
  const router = useRouter();
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const total = plan.crear.length + plan.marcar.length;
  if (total === 0) return null;

  async function aplicar() {
    if (!window.confirm(`¿Agregar ${plan.crear.length} documento(s) del A-BS-FO80 al catálogo y dejar ${plan.marcar.length} requisito(s) solo para CD-CPS?`)) return;
    setAplicando(true);
    setError(null);
    try {
      const res = await fetch("/api/contratacion/catalogo/cps", { method: "POST" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo actualizar el catálogo.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el catálogo.");
    } finally {
      setAplicando(false);
    }
  }

  return (
    <section className="space-y-3 rounded-lg border border-violet-200 bg-violet-50/50 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <ListPlus className="mt-0.5 h-5 w-5 flex-none text-violet-700" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-violet-900">Documentos del A-BS-FO80 para prestación de servicios (CD-CPS)</p>
          <p className="text-xs text-stone-600">
            Se agregan a contratación directa, solo para la causal CD-CPS: los de la propuesta en la etapa precontractual y los del pago mensual en
            la contractual. No se borra ni se cambia nada de lo que ya existe; después se pueden editar, volver opcionales o desactivar.
          </p>
        </div>
        <button
          type="button"
          onClick={aplicar}
          disabled={aplicando}
          className="inline-flex flex-none items-center gap-1.5 rounded-lg bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-60"
        >
          {aplicando ? "Agregando…" : "Agregar al catálogo"}
        </button>
      </div>
      {plan.crear.length > 0 && (
        <ul className="grid gap-x-6 gap-y-0.5 text-xs text-stone-700 sm:grid-cols-2">
          {plan.crear.map((r) => (
            <li key={`${r.etapa}-${r.nombre}`}>
              <span className="text-stone-400">{r.numeroFo80}.</span> {r.nombre}
              <span className="text-stone-400">
                {" "}
                · {r.quien}
                {r.etapa === "CONTRACTUAL" ? " · cada mes" : ""}
                {r.obligatorio ? "" : " · opcional"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {plan.marcar.length > 0 && (
        <p className="text-xs text-stone-600">
          Quedan solo para CD-CPS: {plan.marcar.map((m) => `${m.nombre} (${m.codigoFormato})`).join("; ")}.
        </p>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </section>
  );
}
