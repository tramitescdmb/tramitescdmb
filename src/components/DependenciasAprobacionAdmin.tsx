"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { FilaAprobacion } from "@/lib/gecon-dependencias-aprobacion";

const campo = "w-full rounded-md border border-stone-200 bg-white px-2.5 py-1.5 text-xs focus:border-vivo-500 focus:outline-none focus:ring-1 focus:ring-vivo-500";

export function DependenciasAprobacionAdmin({ filas, sinConfigurar }: { filas: FilaAprobacion[]; sinConfigurar: boolean }) {
  const router = useRouter();
  // Mientras no se haya guardado nada, se propone la regla del Manual (la SAF aprueba los de la Dirección, OCI, ADEI y CDI).
  const inicial = Object.fromEntries(filas.map((f) => [f.id, (sinConfigurar ? f.propuestaManual : f.apruebaId) ?? ""]));
  const [valores, setValores] = useState<Record<string, string>>(inicial);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const cambiados = filas.filter((f) => (valores[f.id] || null) !== f.apruebaId);

  async function guardar() {
    setGuardando(true);
    setMensaje(null);
    try {
      const res = await fetch("/api/contratacion/dependencias-aprobacion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cambios: Object.fromEntries(cambiados.map((f) => [f.id, valores[f.id] || null])) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo guardar.");
      setMensaje({ tipo: "ok", texto: "Guardado." });
      router.refresh();
    } catch (err) {
      setMensaje({ tipo: "error", texto: err instanceof Error ? err.message : "No se pudo guardar." });
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="space-y-3">
      {sinConfigurar && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Todavía no se ha guardado. Se propone la regla del Manual: revise y pulse «Guardar».
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
        <table className="w-full text-xs">
          <thead className="bg-stone-50 text-left text-stone-500">
            <tr>
              <th className="px-3 py-2 font-medium">Dependencia</th>
              <th className="px-3 py-2 font-medium">Aprueba sus contratos</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filas.map((f) => (
              <tr key={f.id}>
                <td className="px-3 py-2 text-stone-800">{f.nombre}</td>
                <td className="px-3 py-2">
                  <select
                    className={campo}
                    value={valores[f.id] ?? ""}
                    onChange={(e) => setValores((v) => ({ ...v, [f.id]: e.target.value }))}
                    aria-label={`Quién aprueba los contratos de ${f.nombre}`}
                  >
                    <option value="">La misma dependencia</option>
                    {filas
                      .filter((o) => o.id !== f.id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.nombre}
                        </option>
                      ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={guardar}
          disabled={guardando || cambiados.length === 0}
          className="rounded-lg bg-cdmb-200 px-3 py-1.5 text-xs font-medium text-cdmb-950 hover:bg-cdmb-300 disabled:opacity-50"
        >
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        {mensaje && <span className={`text-xs ${mensaje.tipo === "ok" ? "text-emerald-700" : "text-red-700"}`}>{mensaje.texto}</span>}
      </div>
    </div>
  );
}
