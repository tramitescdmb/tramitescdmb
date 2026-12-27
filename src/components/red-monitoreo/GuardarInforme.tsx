"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Save } from "lucide-react";
import { MAX_NOMBRE } from "@/lib/red-monitoreo-constructor";

const BOTON = "rounded-md px-4 py-2 text-sm font-medium disabled:opacity-60";

/** Guarda lo que está en pantalla. Con un informe abierto se puede cambiar ese o guardar otro. */
export function GuardarInforme({ consulta, informe }: { consulta: string; informe: { id: string; nombre: string } | null }) {
  const router = useRouter();
  const [nombre, setNombre] = useState(informe?.nombre ?? "");
  const [estado, setEstado] = useState<{ tipo: "listo" | "guardando" } | { tipo: "error" | "guardado"; texto: string }>({ tipo: "listo" });

  async function guardar(id?: string) {
    setEstado({ tipo: "guardando" });
    try {
      const res = await fetch("/api/red-monitoreo/mis-informes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, nombre, consulta }) });
      const r = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !r.id) return setEstado({ tipo: "error", texto: r.error ?? "No se pudo guardar." });
      setEstado({ tipo: "guardado", texto: "Guardado en «Mis informes»." });
      router.replace(`/red-monitoreo/mis-informes/constructor?informe=${r.id}&${consulta}`, { scroll: false });
      router.refresh();
    } catch {
      setEstado({ tipo: "error", texto: "No se pudo guardar. Revise la conexión e inténtelo de nuevo." });
    }
  }

  const ocupado = estado.tipo === "guardando" || !nombre.trim();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void guardar(informe?.id);
      }}
      className="flex flex-wrap items-end gap-3 rounded-md border border-stone-200 bg-white p-4 print:hidden"
    >
      <label className="min-w-0 flex-1 basis-64 text-xs font-medium text-stone-600">
        Nombre del informe
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={MAX_NOMBRE} required className="mt-1 block w-full rounded-md border border-stone-300 px-2.5 py-2 text-sm font-normal text-stone-900" />
      </label>
      <button type="submit" disabled={ocupado} className={`${BOTON} inline-flex items-center gap-1.5 bg-cdmb-200 text-cdmb-950 hover:bg-cdmb-300`}>
        <Save className="h-4 w-4" aria-hidden />
        {informe ? "Guardar cambios" : "Guardar"}
      </button>
      {informe && (
        <button type="button" disabled={ocupado} onClick={() => guardar()} className={`${BOTON} border border-stone-300 text-stone-700 hover:bg-stone-50`}>
          Guardar como nuevo
        </button>
      )}
      <p role="status" className={`basis-full text-xs ${estado.tipo === "error" ? "text-red-700" : "text-stone-600"}`}>
        {"texto" in estado ? estado.texto : "Solo usted lo ve. Los datos se leen de nuevo cada vez que lo abra."}
      </p>
    </form>
  );
}
