"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";

export function AprobarEtapaContratoBoton({
  expedienteId,
  etapaActual,
  etiquetaActual,
  etiquetaSiguiente,
}: {
  expedienteId: string;
  etapaActual: string;
  etiquetaActual: string;
  etiquetaSiguiente: string;
}) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function aprobar() {
    setCargando(true);
    setError(null);
    try {
      const comentario = window.prompt(`Cierre de la etapa ${etiquetaActual}. Comentario (opcional):`);
      if (comentario === null) return;
      const enviar = (motivoSinEnlaceSecop?: string) =>
        fetch(`/api/contratacion/expedientes/${expedienteId}/aprobar-etapa`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comentario, etapa: etapaActual, motivoSinEnlaceSecop }),
        });
      let res = await enviar();
      let body = await res.json().catch(() => ({}));
      // Precontractual se cierra con el contrato enlazado con SECOP II, y Contractual del CD-CPS con los pagos que muestra
      // SECOP II; sin el enlace, solo con un motivo.
      if (res.status === 409 && body.sinEnlaceSecop) {
        const motivo = window.prompt(
          `${body.error}\n\nMotivo para cerrar sin el enlace (queda en el historial; la alerta sigue cada día hasta enlazarlo):`
        );
        if (motivo === null) return;
        res = await enviar(motivo);
        body = await res.json().catch(() => ({}));
      }
      if (res.status === 409 && Array.isArray(body.faltantes)) {
        const lista = body.faltantes.map((f: string) => `• ${f}`).join("\n");
        window.alert(
          `No se puede cerrar la etapa ${etiquetaActual}. Pendiente:\n\n${lista}\n\nLos documentos ya subidos que no estén validados se aprueban al cerrar la etapa.`
        );
        return;
      }
      if (!res.ok) throw new Error(body.error || "No se pudo aprobar la etapa.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={aprobar}
        disabled={cargando}
        title={`Cierra ${etiquetaActual} y aprueba los documentos subidos de esa etapa`}
        className="inline-flex items-center gap-1.5 rounded-md bg-acento-200 px-3 py-1.5 text-xs font-medium text-acento-950 transition hover:bg-acento-300 disabled:opacity-60"
      >
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
        {cargando ? "Aprobando…" : `Cerrar ${etiquetaActual} → ${etiquetaSiguiente}`}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}
