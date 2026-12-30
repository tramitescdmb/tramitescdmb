"use client";

import { useState } from "react";
import { cargarCapasZonificacion, zonificarPunto } from "@/lib/zonificacion";

/** Determinantes ambientales de un punto, a pedido: las capas pesan y no se descargan hasta que se piden. Con otro punto, móntese con otra `key`. */
export function DeterminantesPunto({ lat, lon }: { lat: number; lon: number }) {
  const [texto, setTexto] = useState<string | null>(null);
  const [estado, setEstado] = useState<"" | "cargando" | "error">("");

  async function consultar() {
    setEstado("cargando");
    const capas = await cargarCapasZonificacion();
    if (Object.keys(capas).length === 0) return setEstado("error");
    setTexto(zonificarPunto(lat, lon, capas).resumen_ambiental);
    setEstado("");
  }

  if (texto) {
    return (
      <div className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-xs text-stone-700">
        <p className="mb-1 font-semibold text-stone-800">Determinantes ambientales del punto</p>
        <p>{texto}</p>
      </div>
    );
  }
  return (
    <div>
      <button type="button" onClick={consultar} disabled={estado === "cargando"} className="text-xs font-medium text-cdmb-700 hover:underline disabled:text-stone-400">
        {estado === "cargando" ? "Consultando las capas…" : "Ver determinantes ambientales de este punto"}
      </button>
      {estado === "error" && <p className="text-xs text-red-600">No fue posible descargar las capas. Intente de nuevo.</p>}
    </div>
  );
}
