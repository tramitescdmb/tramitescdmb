"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";

/**
 * «Quitar validación»: devuelve a «Pendiente de revisión» un documento de Precontractual validado por error, con el
 * motivo, para validarlo o devolverlo de nuevo (23-dic-2026).
 */
export function QuitarValidacionBoton({ documentoId, nombre }: { documentoId: string; nombre: string }) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function quitar() {
    const motivo = window.prompt(`¿Por qué se quita la validación de "${nombre}"? Vuelve a «Pendiente de revisión» y el motivo queda en el historial.`);
    if (motivo === null) return;
    if (motivo.trim().length < 5) {
      setError("Escriba por qué se quita la validación.");
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/contratacion/documentos/${documentoId}/validar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion: "quitar", observaciones: motivo }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo quitar la validación.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
      setEnviando(false);
    }
  }

  return (
    <span className="inline-flex items-center gap-1">
      <button
        type="button"
        onClick={quitar}
        disabled={enviando}
        title="Validado por error: vuelve a «Pendiente de revisión»"
        className="inline-flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2 py-1 text-[11px] font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden />
        {enviando ? "Quitando…" : "Quitar validación"}
      </button>
      {error && <span className="text-[11px] text-red-700">{error}</span>}
    </span>
  );
}
