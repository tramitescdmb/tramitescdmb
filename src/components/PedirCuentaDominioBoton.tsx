"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";

/** Pide a la Mesa de Ayuda la cuenta de dominio del contratista (o lo intenta de nuevo si antes falló). */
export function PedirCuentaDominioBoton({ expedienteId, reintento }: { expedienteId: string; reintento: boolean }) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  async function pedir() {
    setCargando(true);
    setMensaje(null);
    try {
      const res = await fetch(`/api/contratacion/expedientes/${expedienteId}/cuenta-dominio`, { method: "POST" });
      const body = await res.json().catch(() => ({}));
      setMensaje({ ok: res.ok, texto: body.mensaje || body.error || (res.ok ? "Pedida." : "No se pudo pedir la cuenta de dominio.") });
      router.refresh();
    } catch {
      setMensaje({ ok: false, texto: "No se pudo conectar con la plataforma." });
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={pedir}
        disabled={cargando}
        className="inline-flex items-center gap-1.5 rounded-md border border-cdmb-200 bg-white px-2.5 py-1 text-xs font-medium text-cdmb-700 transition hover:bg-cdmb-50 disabled:opacity-60"
      >
        <Send className="h-3.5 w-3.5" aria-hidden />
        {cargando ? "Pidiendo…" : reintento ? "Intentar de nuevo" : "Pedir cuenta de dominio a la Mesa de Ayuda"}
      </button>
      {mensaje && <span className={`text-xs ${mensaje.ok ? "text-emerald-700" : "text-red-700"}`}>{mensaje.texto}</span>}
    </div>
  );
}
