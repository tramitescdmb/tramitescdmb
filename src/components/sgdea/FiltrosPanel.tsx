"use client";

import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { SelectorPeriodo } from "@/components/SelectorPeriodo";

type Opcion = { valor: string; etiqueta: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Rangos rápidos (fechas en UTC, igual que el filtro de la bandeja). */
function rangosRapidos(): { clave: string; etiqueta: string; desde: string; hasta: string }[] {
  const hoy = new Date();
  const a = hoy.getUTCFullYear();
  const m = hoy.getUTCMonth();
  return [
    { clave: "mes", etiqueta: "Este mes", desde: iso(new Date(Date.UTC(a, m, 1))), hasta: iso(new Date(Date.UTC(a, m + 1, 0))) },
    { clave: "mes-anterior", etiqueta: "Mes anterior", desde: iso(new Date(Date.UTC(a, m - 1, 1))), hasta: iso(new Date(Date.UTC(a, m, 0))) },
    { clave: "anio", etiqueta: `Año ${a}`, desde: `${a}-01-01`, hasta: `${a}-12-31` },
    { clave: "anio-anterior", etiqueta: `Año ${a - 1}`, desde: `${a - 1}-01-01`, hasta: `${a - 1}-12-31` },
    { clave: "trimestre", etiqueta: "Últimos 3 meses", desde: iso(new Date(Date.UTC(a, m - 2, 1))), hasta: iso(new Date(Date.UTC(a, m + 1, 0))) },
    { clave: "12m", etiqueta: "Últimos 12 meses", desde: iso(new Date(Date.UTC(a, m - 11, 1))), hasta: iso(new Date(Date.UTC(a, m + 1, 0))) },
  ];
}

const CLASE_SELECT =
  "max-w-[13rem] truncate rounded-lg border border-stone-200 bg-white px-2 py-1.5 text-sm text-stone-700 focus:border-vivo-500 focus:outline-none focus:ring-4 focus:ring-vivo-500/15";
const CLASE_ACTIVO = "border-cdmb-300 bg-cdmb-50 text-cdmb-800";

/**
 * Filtros del Panel de control del SGDEA: período y tipo de correspondencia. Se guardan en la dirección
 * (los mismos parámetros de la bandeja), así que cifras, gráficas y enlaces a las listas usan el mismo filtro.
 */
export function FiltrosPanel({
  tipos,
  tiposPqrsd,
  medios,
  dependencias,
}: {
  tipos: Opcion[];
  tiposPqrsd: Opcion[];
  medios: Opcion[];
  dependencias: Opcion[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const rapidos = rangosRapidos();
  const conPeriodo = Boolean(sp.get("desde") && sp.get("hasta"));
  const rapidoActual = rapidos.find((r) => r.desde === sp.get("desde") && r.hasta === sp.get("hasta"))?.clave ?? (conPeriodo ? "personalizado" : "");

  function ir(cambios: Record<string, string | null>) {
    const params = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(cambios)) {
      if (v) params.set(k, v);
      else params.delete(k);
    }
    const q = params.toString();
    router.push(q ? `${pathname}?${q}` : pathname);
  }

  const hayFiltros = ["desde", "hasta", "tipo", "tipoPqrsd", "medio", "dependencia"].some((k) => sp.get(k));

  const selector = (param: string, rotulo: string, opciones: Opcion[]) => {
    const valor = sp.get(param) ?? "";
    return (
      <select aria-label={rotulo} value={valor} onChange={(e) => ir({ [param]: e.target.value || null })} className={`${CLASE_SELECT} ${valor ? CLASE_ACTIVO : ""}`}>
        <option value="">{rotulo}</option>
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.etiqueta}
          </option>
        ))}
      </select>
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-stone-200 bg-white px-4 py-2.5">
      <select
        aria-label="Rango rápido"
        value={rapidoActual}
        onChange={(e) => {
          if (e.target.value === "personalizado") return;
          const r = rapidos.find((x) => x.clave === e.target.value);
          ir({ desde: r?.desde ?? null, hasta: r?.hasta ?? null });
        }}
        className={`${CLASE_SELECT} ${rapidoActual ? CLASE_ACTIVO : ""}`}
      >
        <option value="">Todo el histórico</option>
        {rapidoActual === "personalizado" && (
          <option value="personalizado" disabled>
            Personalizado
          </option>
        )}
        {rapidos.map((r) => (
          <option key={r.clave} value={r.clave}>
            {r.etiqueta}
          </option>
        ))}
      </select>
      <SelectorPeriodo key={`${sp.get("desde")}-${sp.get("hasta")}`} desdeActual={sp.get("desde") ?? undefined} hastaActual={sp.get("hasta") ?? undefined} compacto />
      <span className="mx-1 hidden h-6 w-px bg-stone-200 sm:block" aria-hidden />
      {selector("tipo", "Recibidas y enviadas", tipos)}
      {selector("tipoPqrsd", "Tipo de PQRSD", tiposPqrsd)}
      {selector("medio", "Canal", medios)}
      {selector("dependencia", "Dependencia", dependencias)}
      {hayFiltros && (
        <button
          type="button"
          onClick={() => ir({ desde: null, hasta: null, tipo: null, tipoPqrsd: null, medio: null, dependencia: null })}
          className="ml-auto flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm text-stone-500 hover:bg-stone-50 hover:text-stone-800"
        >
          <X className="h-3.5 w-3.5" aria-hidden />
          Quitar filtros
        </button>
      )}
    </div>
  );
}
