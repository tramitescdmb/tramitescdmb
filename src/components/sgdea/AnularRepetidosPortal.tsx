"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Botón que anula los radicados repetidos de solicitudes del portal (conserva el primero de cada una). */
export function AnularRepetidosPortal({ cantidad }: { cantidad: number }) {
  const router = useRouter();
  const [enCurso, setEnCurso] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  async function anular() {
    if (!window.confirm(`Se anularán ${cantidad} radicado(s) repetido(s). Se conserva el primero de cada solicitud. ¿Continuar?`)) return;
    setEnCurso(true);
    setMensaje(null);
    try {
      const r = await fetch("/api/sgdea/pqrsd-portal/repetidos", { method: "POST" });
      const j = (await r.json().catch(() => ({}))) as { anulados?: number; error?: string };
      if (!r.ok) throw new Error(j.error || "No se pudo completar la anulación.");
      setMensaje(`${j.anulados ?? 0} radicado(s) anulado(s).`);
      router.refresh();
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : "No se pudo completar la anulación.");
    } finally {
      setEnCurso(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={anular} disabled={enCurso} className="rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50">
        {enCurso ? "Anulando…" : `Anular ${cantidad} repetido(s)`}
      </button>
      {mensaje && <span className="text-xs text-stone-600">{mensaje}</span>}
    </div>
  );
}
