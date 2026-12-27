"use client";

import { useState } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { CalendarRange, X } from "lucide-react";

export function SelectorPeriodo({ desdeActual, hastaActual, compacto }: { desdeActual?: string; hastaActual?: string; compacto?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [desde, setDesde] = useState(desdeActual ?? "");
  const [hasta, setHasta] = useState(hastaActual ?? "");
  const activo = Boolean(desdeActual && hastaActual);

  function irA(params: URLSearchParams) {
    router.push(`${pathname}?${params.toString()}`);
  }

  function aplicar() {
    if (!desde || !hasta) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set("desde", desde);
    params.set("hasta", hasta);
    irA(params);
  }

  function quitar() {
    setDesde("");
    setHasta("");
    const params = new URLSearchParams(searchParams.toString());
    params.delete("desde");
    params.delete("hasta");
    irA(params);
  }

  return (
    <div className={compacto ? "flex flex-wrap items-center gap-2" : "flex flex-wrap items-center gap-2.5 rounded-2xl border border-stone-200 bg-white shadow-soft px-4 py-3"}>
      <span className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
        <CalendarRange className="h-4 w-4 text-cdmb-600" aria-hidden />
        Período
      </span>
      <input
        type="date"
        value={desde}
        onChange={(e) => setDesde(e.target.value)}
        aria-label="Desde"
        className="rounded-lg border border-stone-200 px-2 py-1.5 text-sm text-stone-700 transition-shadow focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15"
      />
      <span className="text-xs text-stone-400">a</span>
      <input
        type="date"
        value={hasta}
        onChange={(e) => setHasta(e.target.value)}
        aria-label="Hasta"
        className="rounded-lg border border-stone-200 px-2 py-1.5 text-sm text-stone-700 transition-shadow focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15"
      />
      <button
        type="button"
        onClick={aplicar}
        disabled={!desde || !hasta}
        className="rounded-lg bg-acento-200 px-3 py-1.5 text-sm font-medium text-acento-950 transition hover:bg-acento-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Aplicar
      </button>
      {activo ? (
        <button
          type="button"
          onClick={quitar}
          title="Quitar el filtro y volver a ver todo el histórico"
          className="flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-sm text-stone-600 transition hover:bg-stone-50"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          Ver total
        </button>
      ) : (
        !compacto && <span className="text-xs text-stone-400">Histórico completo</span>
      )}
    </div>
  );
}
