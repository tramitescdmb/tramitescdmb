"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRightLeft } from "lucide-react";
import type { PlanAjustesManual } from "@/lib/gecon-ajustes-manual";

/** Pasa a Precontractual los requisitos de ejecución (Manual A-BS-MA01, 6.2.7.7). Muestra antes qué va a mover. */
export function AjustesManualPanel({ plan }: { plan: PlanAjustesManual }) {
  const router = useRouter();
  const [aplicando, setAplicando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (plan.mover.length === 0) return null;
  const documentos = plan.mover.reduce((n, m) => n + m.documentos, 0);

  async function aplicar() {
    const detalle = documentos > 0 ? ` con ${documentos} documento(s) ya cargado(s) en los expedientes` : "";
    if (!window.confirm(`¿Pasar ${plan.mover.length} requisito(s) de la etapa contractual a la precontractual${detalle}?`)) return;
    setAplicando(true);
    setError(null);
    try {
      const res = await fetch("/api/contratacion/catalogo/ajustes-manual", { method: "POST" });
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
    <section className="space-y-3 rounded-lg border border-cdmb-200 bg-cdmb-50/50 p-4">
      <div className="flex flex-wrap items-start gap-3">
        <ArrowRightLeft className="mt-0.5 h-5 w-5 flex-none text-cdmb-700" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-cdmb-900">Requisitos de ejecución del contrato en la etapa precontractual</p>
          <p className="text-xs text-stone-600">
            El Manual A-BS-MA01 (num. 6.2.7.7) pone el registro presupuestal y la designación del supervisor entre los requisitos de ejecución,
            antes del acta de inicio. Pasan de la etapa contractual a la precontractual, para todas las modalidades, junto con los documentos que ya
            estén cargados en ellos. No se borra nada.
          </p>
        </div>
        <button
          type="button"
          onClick={aplicar}
          disabled={aplicando}
          className="inline-flex flex-none items-center gap-1.5 rounded-lg bg-cdmb-200 px-3 py-1.5 text-xs font-semibold text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-60"
        >
          {aplicando ? "Pasando…" : "Pasar a Precontractual"}
        </button>
      </div>
      <ul className="space-y-0.5 text-xs text-stone-700">
        {plan.mover.map((m) => (
          <li key={m.id}>
            {m.nombre}
            <span className="text-stone-400">
              {" "}
              · Contractual → Precontractual{m.documentos > 0 ? ` · ${m.documentos} documento(s) cargado(s)` : ""}
            </span>
          </li>
        ))}
      </ul>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </section>
  );
}
