"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";

export function EliminarInforme({ id, nombre }: { id: string; nombre: string }) {
  const router = useRouter();
  const [estado, setEstado] = useState<"listo" | "eliminando" | "error">("listo");
  async function eliminar() {
    if (!window.confirm(`¿Eliminar «${nombre}»? No se puede deshacer.`)) return;
    setEstado("eliminando");
    const res = await fetch(`/api/red-monitoreo/mis-informes?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    // Si ya no existía, la lista se actualiza igual.
    if (res?.ok || res?.status === 404) router.refresh();
    else setEstado("error");
  }
  return (
    <button type="button" onClick={eliminar} disabled={estado === "eliminando"} aria-label={`Eliminar ${nombre}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-red-700 hover:underline disabled:opacity-60">
      <Trash2 className="h-4 w-4" aria-hidden />
      {estado === "error" ? "No se pudo. Reintentar" : "Eliminar"}
    </button>
  );
}
