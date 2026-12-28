"use client";

// GECON · Obligaciones específicas del contratista (CD-CPS): las registra el supervisor con el acta de inicio, una por
// casilla, como están en el contrato. Cada mes el contratista carga las evidencias de cada una (28-dic-2026).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ListChecks, Pencil, Plus, Save, Trash2, X } from "lucide-react";

const boton =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-50";

type Obligacion = { id: string; orden: number; texto: string };

export function ObligacionesContrato({
  expedienteId,
  obligaciones,
  puedeEditar,
  motivoBloqueo,
}: {
  expedienteId: string;
  obligaciones: Obligacion[];
  puedeEditar: boolean;
  motivoBloqueo: string | null;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [textos, setTextos] = useState<string[]>(obligaciones.length ? obligaciones.map((o) => o.texto) : ["", "", "", "", "", ""]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function guardar() {
    setOcupado(true);
    setError(null);
    try {
      const res = await fetch(`/api/contratacion/expedientes/${expedienteId}/obligaciones`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ obligaciones: textos }),
      });
      const datos = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(datos.error || "No se pudieron guardar las obligaciones.");
      setEditando(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Ocurrió un error inesperado.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section id="obligaciones-contrato" className="scroll-mt-28 rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-stone-900">
          <ListChecks className="h-4 w-4 text-stone-400" aria-hidden />
          Obligaciones del contratista
        </h2>
        {puedeEditar && !editando && (
          <button type="button" onClick={() => setEditando(true)} className={`${boton} border border-cdmb-200 bg-cdmb-50 text-cdmb-700 hover:bg-cdmb-100`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            {obligaciones.length ? "Editar" : "Registrar obligaciones"}
          </button>
        )}
      </div>
      <p className="mt-0.5 text-xs text-stone-500">
        Las obligaciones específicas del contrato. Las registra el supervisor con el acta de inicio; cada mes el contratista carga en el informe las evidencias de
        cada una, y GECON le arma el ZIP para SECOP II.
      </p>
      {motivoBloqueo && <p className="mt-2 text-xs text-amber-700">{motivoBloqueo}</p>}

      {!editando &&
        (obligaciones.length ? (
          <ol className="mt-2 space-y-1.5 text-sm text-stone-700">
            {obligaciones.map((o) => (
              <li key={o.id} className="flex gap-2">
                <span className="w-6 flex-none text-right font-semibold text-stone-400">{o.orden}.</span>
                <span className="whitespace-pre-line">{o.texto}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Aún no se han registrado. Sin ellas el contratista no puede cargar las evidencias ni enviar el informe del mes.
          </p>
        ))}

      {editando && (
        <form
          className="mt-3 space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void guardar();
          }}
        >
          {textos.map((t, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="w-6 flex-none pt-2 text-right text-xs font-semibold text-stone-400">{i + 1}.</span>
              <textarea
                value={t}
                onChange={(e) => setTextos((xs) => xs.map((x, j) => (j === i ? e.target.value : x)))}
                rows={2}
                aria-label={`Obligación n.º ${i + 1}`}
                placeholder="Escriba la obligación como está en el contrato"
                className="min-w-0 flex-1 rounded-lg border border-stone-200 px-3 py-1.5 text-sm focus:border-cdmb-500 focus:outline-none focus:ring-1 focus:ring-cdmb-500"
              />
              <button
                type="button"
                onClick={() => setTextos((xs) => xs.filter((_, j) => j !== i))}
                aria-label={`Quitar la obligación n.º ${i + 1}`}
                className="mt-1 rounded-md p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" onClick={() => setTextos((xs) => [...xs, ""])} className={`${boton} border border-stone-200 bg-white text-stone-700 hover:bg-stone-50`}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              Agregar otra
            </button>
            <button type="submit" disabled={ocupado} className={`${boton} bg-cdmb-600 text-white hover:bg-cdmb-700`}>
              <Save className="h-3.5 w-3.5" aria-hidden />
              {ocupado ? "Guardando…" : "Guardar obligaciones"}
            </button>
            <button
              type="button"
              onClick={() => {
                setEditando(false);
                setError(null);
                setTextos(obligaciones.length ? obligaciones.map((o) => o.texto) : ["", "", "", "", "", ""]);
              }}
              className={`${boton} border border-stone-200 bg-white text-stone-600 hover:bg-stone-50`}
            >
              <X className="h-3.5 w-3.5" aria-hidden />
              Cancelar
            </button>
          </div>
          {error && <p className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        </form>
      )}
    </section>
  );
}
