"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Gauge, Loader2 } from "lucide-react";

/** Botón de «Indicadores de servicio»: dispara la medición de tiempos y recarga la pantalla al terminar. */
export function MedirTiempos() {
  const router = useRouter();
  const [midiendo, setMidiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function medir() {
    setMidiendo(true);
    setError(null);
    try {
      const r = await fetch("/api/sgdea/indicadores/medir", { method: "POST" });
      if (!r.ok) setError(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "La medición no se pudo completar.");
      router.refresh();
    } catch {
      setError("La medición no se pudo completar.");
    } finally {
      setMidiendo(false);
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={medir}
        disabled={midiendo}
        className="inline-flex items-center gap-1.5 rounded-md bg-cdmb-200 px-3 py-1.5 text-sm font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {midiendo ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Gauge className="h-4 w-4" aria-hidden />}
        {midiendo ? "Midiendo… (puede tardar un minuto)" : "Medir tiempos ahora"}
      </button>
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}
