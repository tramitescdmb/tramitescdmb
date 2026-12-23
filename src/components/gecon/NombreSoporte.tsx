"use client";

// GECON · Poner el nombre de un soporte de educación cuando el archivo no dice qué título, curso o diplomado es.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";

type Clave = "educacion_formal" | "educacion_no_formal";

const campo = "rounded-md border border-stone-300 bg-white px-2 py-1 text-xs text-stone-800 focus:border-cdmb-500 focus:outline-none focus:ring-1 focus:ring-cdmb-500";

export function NombreSoporte({
  documentoId,
  clave,
  clases,
  falta,
}: {
  documentoId: string;
  clave: Clave;
  /** Lo que puede ser el documento en esa casilla (CLASES_EDUCACION). */
  clases: readonly string[];
  falta: boolean;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [clase, setClase] = useState("");
  const [titulo, setTitulo] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/contratacion/documentos/${documentoId}/nombre`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clase, titulo }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo guardar el nombre.");
      setAbierto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el nombre.");
    } finally {
      setGuardando(false);
    }
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={
          falta
            ? "inline-flex items-center gap-1 rounded-md bg-amber-600 px-2 py-1 text-xs font-semibold text-white hover:bg-amber-700"
            : "text-xs text-stone-500 hover:text-cdmb-700 hover:underline"
        }
      >
        {falta && <Pencil className="h-3 w-3" aria-hidden />}
        {falta ? "Poner nombre (obligatorio)" : "Cambiar nombre"}
      </button>
    );
  }

  return (
    <form onSubmit={guardar} className="flex w-full flex-wrap items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 p-2">
      <select value={clase} onChange={(e) => setClase(e.target.value)} required aria-label="Qué es el documento" className={campo}>
        <option value="">¿Qué es?</option>
        {clases.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <input
        value={titulo}
        onChange={(e) => setTitulo(e.target.value)}
        required
        minLength={3}
        maxLength={150}
        autoFocus
        aria-label="Nombre del título, curso o diplomado"
        placeholder={clave === "educacion_formal" ? "Ingeniería ambiental, Universidad…" : "Excel avanzado, 40 horas, SENA"}
        className={`${campo} min-w-0 flex-1 basis-48`}
      />
      <button type="submit" disabled={guardando} className="rounded-md bg-cdmb-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-cdmb-700 disabled:opacity-50">
        {guardando ? "Guardando…" : "Guardar"}
      </button>
      <button type="button" onClick={() => setAbierto(false)} className="px-1 text-xs text-stone-600 hover:underline">
        Cancelar
      </button>
      {error && (
        <p role="alert" className="w-full text-xs text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}
