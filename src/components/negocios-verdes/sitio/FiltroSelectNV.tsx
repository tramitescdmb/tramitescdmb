"use client";

import { useEffect, useRef } from "react";

/** Lista desplegable de un filtro del Buscador: al elegir, envía el formulario (sin botón). */
export function FiltroSelectNV({ nombre, etiqueta, valor, opciones }: { nombre: string; etiqueta: string; valor?: string; opciones: { valor: string; texto: string }[] }) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-nv-oscuro">{etiqueta}</span>
      <select
        name={nombre}
        defaultValue={valor ?? ""}
        onChange={(e) => e.currentTarget.form?.requestSubmit()}
        className={`h-11 w-full min-w-0 rounded-[10px] border px-3 text-sm outline-none focus:border-nv-vivo ${valor ? "border-nv-vivo bg-nv-claro font-medium text-nv-oscuro" : "border-nv-borde bg-white"}`}
      >
        {opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Formulario del Buscador: no manda los campos vacíos, para que la dirección quede limpia. */
export function FormFiltrosNV({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLFormElement>(null);
  // Al volver con «Atrás», el navegador puede restaurar los campos deshabilitados: se habilitan de nuevo.
  useEffect(() => {
    const habilitar = () => {
      for (const el of Array.from(ref.current?.elements ?? [])) if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.disabled = false;
    };
    window.addEventListener("pageshow", habilitar);
    return () => window.removeEventListener("pageshow", habilitar);
  }, []);
  return (
    <form
      ref={ref}
      action="/negocios-verdes/buscar"
      method="get"
      role="search"
      className={className}
      onSubmit={(e) => {
        for (const el of Array.from(e.currentTarget.elements)) {
          if ((el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && el.name && !el.value.trim()) el.disabled = true;
        }
      }}
    >
      {children}
    </form>
  );
}
