"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserCheck, UserPlus, X } from "lucide-react";

export const CARGO_PROFESIONAL_EVALUACION = "Profesional o Técnico de Evaluación";

type UsuarioOpcion = { id: string; nombre: string; cargos: { nombre: string; encargo: boolean }[]; dependenciaNombre: string | null; contratista?: boolean };

const FILTRO_CONTRATISTAS = "__contratistas";
const FILTRO_PASO = "__paso";

/** Personas cuyo cargo corresponde a los responsables del paso actual (sugeridas al asignar). */
export type SugeridosPaso = { numero: number; titulo: string; usuarioIds: string[] };

function normalizar(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function PersonalAsignadoTramiteForm({
  expedienteId,
  usuarios,
  cargos,
  usuariosIniciales,
  cargosIniciales,
  variante = "discreto",
  sugeridos,
  responsableActual,
  abrirAlCargar = false,
}: {
  expedienteId: string;
  usuarios: UsuarioOpcion[];
  cargos: { id: string; nombre: string }[];
  usuariosIniciales: string[];
  cargosIniciales: string[];
  /** «principal»: botón visible «Asignar» / «Reasignar» (ficha del expediente). */
  variante?: "principal" | "discreto";
  sugeridos?: SugeridosPaso | null;
  /** Quien tiene el expediente en el paso actual («A cargo de»). */
  responsableActual?: string | null;
  /** Abre el selector al cargar la página (enlace «Asignar» del listado). */
  abrirAlCargar?: boolean;
}) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(abrirAlCargar);
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set(usuariosIniciales));
  const [cargosSel, setCargosSel] = useState<Set<string>>(new Set(cargosIniciales));
  const [cargoFiltro, setCargoFiltro] = useState("");
  const [filtro, setFiltro] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const idsSugeridos = new Set(sugeridos?.usuarioIds ?? []);
  const haySugeridos = idsSugeridos.size > 0;
  const q = normalizar(filtro.trim());
  // Sin búsqueda, se muestran de entrada las personas que corresponden al paso actual.
  const filtroEfectivo = cargoFiltro || (q.length < 2 && haySugeridos ? FILTRO_PASO : "");
  const buscando = q.length >= 2 || Boolean(filtroEfectivo);
  const coincidentes = buscando
    ? usuarios.filter(
        (u) =>
          !seleccion.has(u.id) &&
          (!filtroEfectivo ||
            (filtroEfectivo === FILTRO_CONTRATISTAS
              ? u.contratista
              : filtroEfectivo === FILTRO_PASO
                ? idsSugeridos.has(u.id)
                : u.cargos.some((c) => c.nombre === filtroEfectivo))) &&
          (!q || normalizar(`${u.nombre} ${u.dependenciaNombre ?? ""} ${u.cargos.map((c) => c.nombre).join(" ")}`).includes(q))
      )
    : [];
  const MAX_RESULTADOS = 30;
  const filtrados = coincidentes.slice(0, MAX_RESULTADOS);
  const seleccionados = usuarios.filter((u) => seleccion.has(u.id));
  const cargosConUsuarios = cargos.filter((c) => usuarios.some((u) => u.cargos.some((uc) => uc.nombre === c.nombre)));

  function alternar(conjunto: Set<string>, fijar: (s: Set<string>) => void, id: string) {
    const next = new Set(conjunto);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    fijar(next);
  }

  function abrir() {
    setSeleccion(new Set(usuariosIniciales));
    setCargosSel(new Set(cargosIniciales));
    setError(null);
    setAbierto(true);
  }

  const hayAsignados = usuariosIniciales.length > 0 || cargosIniciales.length > 0;

  async function guardar() {
    setGuardando(true);
    setError(null);
    try {
      const res = await fetch(`/api/expedientes/${expedienteId}/asignar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ usuarioIds: Array.from(seleccion), cargoIds: Array.from(cargosSel) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo guardar.");
      setAbierto(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      {variante === "principal" ? (
        <button
          type="button"
          onClick={abrir}
          className="inline-flex items-center gap-1.5 rounded-md bg-acento-200 px-3 py-1.5 text-xs font-semibold text-acento-950 shadow-sm hover:bg-acento-300"
        >
          {hayAsignados ? <UserCheck className="h-3.5 w-3.5" aria-hidden /> : <UserPlus className="h-3.5 w-3.5" aria-hidden />}
          {hayAsignados ? "Reasignar" : "Asignar"}
        </button>
      ) : (
        <button
          type="button"
          onClick={abrir}
          className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
        >
          <UserCheck className="h-3 w-3" aria-hidden />
          Editar personal asignado
        </button>
      )}

      {abierto && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900">Asignar el expediente</h3>
              <button type="button" onClick={() => setAbierto(false)} className="text-stone-400 hover:text-stone-600" aria-label="Cerrar">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            <p className="mb-3 text-xs text-stone-500">
              Funcionarios o contratistas que deben trabajar este expediente. Cada persona que agregue recibe un aviso en la campana (y por correo si
              está activo) y el cambio queda en la Historia.
              {responsableActual && (
                <>
                  {" "}
                  <span className="text-stone-700">A cargo del paso actual: {responsableActual}.</span>
                </>
              )}
            </p>

            <div className="mb-2">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-stone-500">Asignados ({seleccionados.length})</p>
              {seleccionados.length === 0 ? (
                <p className="text-xs text-stone-400">Nadie asignado todavía.</p>
              ) : (
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
                  {seleccionados.map((u) => (
                    <span key={u.id} className="inline-flex items-center gap-1 rounded-sm bg-cdmb-50 px-2 py-0.5 text-xs text-cdmb-800">
                      {u.nombre}
                      <button type="button" onClick={() => alternar(seleccion, setSeleccion, u.id)} aria-label={`Quitar a ${u.nombre}`} className="rounded-full text-cdmb-600 hover:bg-cdmb-100">
                        <X className="h-3 w-3" aria-hidden />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={cargoFiltro}
                onChange={(e) => setCargoFiltro(e.target.value)}
                aria-label="Filtrar por cargo"
                className="w-full rounded-md border border-stone-200 px-2 py-1.5 text-xs"
              >
                <option value="">{haySugeridos ? "Responsables del paso o todos" : "Todos los cargos"}</option>
                {haySugeridos && sugeridos && (
                  <option value={FILTRO_PASO}>
                    Responsables del paso {sugeridos.numero}
                  </option>
                )}
                {usuarios.some((u) => u.contratista) && <option value={FILTRO_CONTRATISTAS}>Contratistas</option>}
                {cargosConUsuarios.map((c) => (
                  <option key={c.id} value={c.nombre}>
                    {c.nombre}
                  </option>
                ))}
              </select>
              <input
                type="search"
                value={filtro}
                onChange={(e) => setFiltro(e.target.value)}
                placeholder="Buscar por nombre, cargo o dependencia…"
                autoFocus
                className="w-full rounded-md border border-stone-200 px-2 py-1.5 text-xs"
              />
            </div>

            <div className="max-h-60 space-y-0.5 overflow-y-auto rounded-md border border-stone-100 p-1">
              {!buscando ? (
                <p className="px-1 py-2 text-xs text-stone-400">Escriba al menos dos letras o elija un cargo (o «Contratistas») para buscar.</p>
              ) : filtrados.length === 0 ? (
                filtroEfectivo === FILTRO_PASO && !cargoFiltro ? (
                  <p className="px-1 py-2 text-xs text-stone-400">
                    Ya están asignadas todas las personas que corresponden al paso. Escriba un nombre o elija un cargo para buscar a otras.
                  </p>
                ) : (
                <p className="px-1 py-2 text-xs text-stone-400">Ninguna persona coincide con la búsqueda.</p>
                )
              ) : (
                <>
                {filtroEfectivo === FILTRO_PASO && sugeridos && (
                  <p className="px-1 pb-1 pt-0.5 text-[11px] font-semibold uppercase tracking-wide text-stone-400">
                    Corresponden al paso {sugeridos.numero} ({sugeridos.titulo})
                  </p>
                )}
                {
                filtrados.map((u) => (
                  <label key={u.id} className="flex items-start gap-2 rounded px-1 py-1 text-sm text-stone-700 hover:bg-stone-50">
                    <input
                      type="checkbox"
                      checked={seleccion.has(u.id)}
                      onChange={() => alternar(seleccion, setSeleccion, u.id)}
                      className="mt-0.5 rounded border-stone-300"
                    />
                    <span className="min-w-0">
                      {u.nombre}
                      <span className="block truncate text-[11px] text-stone-400">
                        {[u.cargos.map((c) => (c.encargo ? `${c.nombre} (E)` : c.nombre)).join(", "), u.dependenciaNombre].filter(Boolean).join(" · ") ||
                          (u.contratista ? "Contratista" : "Sin cargo")}
                      </span>
                    </span>
                  </label>
                ))}
                </>
              )}
              {coincidentes.length > filtrados.length && (
                <p className="px-1 py-1.5 text-[11px] text-stone-400">
                  Se muestran {filtrados.length} de {coincidentes.length}; afine la búsqueda para ver las demás.
                </p>
              )}
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-xs font-medium text-cdmb-700">Asignar un cargo completo ({cargosSel.size})</summary>
              <div className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
                {cargos.map((c) => (
                  <label key={c.id} className="flex items-center gap-2 rounded px-1 py-0.5 text-xs text-stone-700 hover:bg-stone-50">
                    <input
                      type="checkbox"
                      checked={cargosSel.has(c.id)}
                      onChange={() => alternar(cargosSel, setCargosSel, c.id)}
                      className="rounded border-stone-300"
                    />
                    {c.nombre}
                  </label>
                ))}
              </div>
            </details>

            <button
              type="button"
              onClick={guardar}
              disabled={guardando}
              className="mt-3 w-full rounded-md bg-acento-200 px-3 py-1.5 text-xs font-medium text-acento-950 hover:bg-acento-300 disabled:opacity-50"
            >
              {guardando ? "Guardando…" : `Guardar (${seleccion.size} ${seleccion.size === 1 ? "persona" : "personas"})`}
            </button>
            {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
          </div>
        </div>
      )}
    </>
  );
}
