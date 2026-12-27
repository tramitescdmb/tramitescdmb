"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserPlus, X } from "lucide-react";
import { OPCIONES_CALIDAD_ASIGNACION, ETIQUETA_CALIDAD_FIRMA, rotuloCalidadFirma, type CalidadPresentacion } from "@/lib/calidad-firma";
import { ETIQUETA_NIVEL_FIRMA, type NivelFirma } from "@/lib/jerarquia-firma";
import { useUsuariosFirma, type UsuarioFirmaOpcion } from "@/components/UsuariosFirmaContexto";

function etiquetaTurno(orden: number): string {
  return ETIQUETA_NIVEL_FIRMA[orden as NivelFirma] ?? `Turno ${orden}`;
}

type RolFirmante = "FIRMA" | "VISTO_BUENO" | "LECTURA";
type EstadoSolicitudFirma = "PENDIENTE" | "COMPLETADA" | "RECHAZADA";

const ETIQUETA_ROL: Record<RolFirmante, string> = {
  FIRMA: "Debe firmar",
  VISTO_BUENO: "Debe dar visto bueno",
  LECTURA: "Solo lectura",
};

const ETIQUETA_ESTADO: Record<EstadoSolicitudFirma, string> = {
  PENDIENTE: "Pendiente",
  COMPLETADA: "Completada",
  RECHAZADA: "Rechazada",
};

const CLASE_ESTADO: Record<EstadoSolicitudFirma, string> = {
  PENDIENTE: "bg-amber-50 text-amber-700",
  COMPLETADA: "bg-emerald-50 text-emerald-700",
  RECHAZADA: "bg-red-50 text-red-700",
};

export type FirmanteAsignado = {
  id: string;
  usuarioAsignadoId?: string;
  calidad?: string | null;
  usuarioAsignadoNombre: string;
  rol: RolFirmante;
  orden: number;
  estado: EstadoSolicitudFirma;
  completadoEn?: string | null;
};

export function AsignarFirmantesModal({
  endpointAsignar,
  usuarios: usuariosPropios,
  firmantesActuales,
  conCalidad = false,
  contratistaPrincipal = false,
  permiteQuitar = false,
}: {
  endpointAsignar: string;
  conCalidad?: boolean;
  contratistaPrincipal?: boolean;
  /** El endpoint acepta DELETE ?solicitudId= para quitar un firmante pendiente. */
  permiteQuitar?: boolean;
  usuarios?: UsuarioFirmaOpcion[];
  firmantesActuales: FirmanteAsignado[];
}) {
  const usuarios = useUsuariosFirma(usuariosPropios);
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [usuarioId, setUsuarioId] = useState("");
  const [filtro, setFiltro] = useState("");
  const [dependenciaFiltro, setDependenciaFiltro] = useState("");
  const [rol, setRol] = useState<RolFirmante>("FIRMA");
  const [calidad, setCalidad] = useState<CalidadPresentacion>("PRINCIPAL");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dependencias = Array.from(new Set(usuarios.map((u) => u.dependenciaNombre).filter((d): d is string => Boolean(d)))).sort();
  const yaAsignados = new Set(
    firmantesActuales.filter((f) => f.rol !== "LECTURA" && f.estado !== "RECHAZADA" && f.usuarioAsignadoId).map((f) => f.usuarioAsignadoId!)
  );
  const rolEfectivo: RolFirmante = conCalidad && rol === "FIRMA" && calidad === "VISTO_BUENO" ? "VISTO_BUENO" : rol;
  const q = filtro.trim().toLowerCase();
  const usuariosFiltrados =
    q || dependenciaFiltro
      ? usuarios.filter(
          (u) =>
            (rol === "LECTURA" || !yaAsignados.has(u.id)) &&
            (!q || u.nombre.toLowerCase().includes(q)) &&
            (!dependenciaFiltro || u.dependenciaNombre === dependenciaFiltro)
        )
      : [];

  async function agregar() {
    if (!usuarioId) return setError("Seleccione una persona.");
    setCargando(true);
    setError(null);
    try {
      const res = await fetch(endpointAsignar, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firmantes: [{ usuarioId, rol: rolEfectivo, ...(conCalidad && rolEfectivo === "FIRMA" ? { calidad } : {}) }],
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo asignar.");
      setUsuarioId("");
      setCalidad("PRINCIPAL");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setCargando(false);
    }
  }

  async function quitar(solicitudId: string, nombre: string) {
    const motivo = window.prompt(`Motivo para quitar a ${nombre} de los firmantes (por ejemplo: se retiró de la entidad):`)?.trim();
    if (!motivo) return;
    setCargando(true);
    setError(null);
    try {
      const res = await fetch(`${endpointAsignar}?solicitudId=${encodeURIComponent(solicitudId)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "No se pudo quitar.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error inesperado.");
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title="Asignar quién debe firmar, dar visto bueno, o tener solo lectura"
        className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-medium text-stone-600 hover:bg-stone-50"
      >
        <UserPlus className="h-3 w-3" aria-hidden />
        Asignar firmantes
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onKeyDown={(e) => e.key === "Escape" && setAbierto(false)}
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-stone-900">Firmantes / lectores asignados</h3>
              <button type="button" onClick={() => setAbierto(false)} className="text-stone-400 hover:text-stone-600">
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>

            {firmantesActuales.length > 0 ? (
              <ul className="mb-4 divide-y divide-stone-100 rounded-lg border border-stone-100 text-xs">
                {firmantesActuales.map((f) => (
                  <li key={f.id} className="flex flex-col gap-1 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-stone-700">
                        {f.usuarioAsignadoNombre}{" "}
                        <span className="text-stone-400">
                          — {ETIQUETA_ROL[f.rol]}
                          {f.rol === "FIRMA" && rotuloCalidadFirma(f.calidad) ? ` · ${rotuloCalidadFirma(f.calidad)}` : ""}
                        </span>
                      </span>
                      <span className="flex flex-none items-center gap-1">
                        <span className={`rounded-sm px-2 py-0.5 font-medium ${CLASE_ESTADO[f.estado]}`}>{ETIQUETA_ESTADO[f.estado]}</span>
                        {permiteQuitar && f.estado === "PENDIENTE" && f.rol !== "LECTURA" && (
                          <button
                            type="button"
                            disabled={cargando}
                            onClick={() => quitar(f.id, f.usuarioAsignadoNombre)}
                            title="Quitar este firmante pendiente (pide un motivo)"
                            className="rounded-sm border border-red-200 px-1.5 py-0.5 text-[11px] text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Quitar
                          </button>
                        )}
                      </span>
                    </div>
                    <span className="text-[11px] text-stone-400">
                      Turno: {etiquetaTurno(f.orden)}
                      {f.estado === "COMPLETADA" && f.completadoEn ? ` · ${f.completadoEn}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mb-4 text-xs text-stone-400">Todavía no hay nadie asignado.</p>
            )}

            <div className="space-y-2 border-t border-stone-100 pt-3">
              <label className="block text-xs font-medium text-stone-600">
                Persona
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={filtro}
                    onChange={(e) => setFiltro(e.target.value)}
                    placeholder="Buscar por nombre…"
                    className="rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  />
                  <select
                    value={dependenciaFiltro}
                    onChange={(e) => setDependenciaFiltro(e.target.value)}
                    className="rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  >
                    <option value="">Todas las dependencias</option>
                    {dependencias.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                {!q && !dependenciaFiltro ? (
                  <p className="mt-1.5 text-xs text-stone-400">Escriba un nombre o elija una dependencia para buscar.</p>
                ) : usuariosFiltrados.length === 0 ? (
                  <p className="mt-1.5 text-xs text-stone-400">Sin coincidencias.</p>
                ) : (
                  <div className="mt-1.5 flex max-h-40 flex-wrap gap-1.5 overflow-y-auto rounded-md border border-stone-200 p-2">
                    {usuariosFiltrados.map((u) => {
                      const activo = usuarioId === u.id;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => setUsuarioId(u.id)}
                          aria-pressed={activo}
                          className={`rounded-sm border px-3 py-1 text-xs font-medium transition ${
                            activo ? "border-menu-500 bg-menu-500 text-stone-900" : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                          }`}
                        >
                          {u.nombre}
                          {u.dependenciaNombre ? ` — ${u.dependenciaNombre}` : ""}
                        </button>
                      );
                    })}
                  </div>
                )}
              </label>
              <label className="block text-xs font-medium text-stone-600">
                Rol
                <select
                  value={rol}
                  onChange={(e) => setRol(e.target.value as RolFirmante)}
                  className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                >
                  <option value="FIRMA">Debe firmar</option>
                  {!conCalidad && <option value="VISTO_BUENO">Debe dar visto bueno</option>}
                  <option value="LECTURA">Solo lectura</option>
                </select>
              </label>
              {conCalidad && rol === "FIRMA" && (
                <label className="block text-xs font-medium text-stone-600">
                  Calidad de la firma
                  <select
                    value={calidad}
                    onChange={(e) => setCalidad(e.target.value as CalidadPresentacion)}
                    className="mt-1 w-full rounded-md border border-stone-200 px-2 py-1.5 text-sm"
                  >
                    {OPCIONES_CALIDAD_ASIGNACION.map((c) => (
                      <option key={c} value={c}>
                        {ETIQUETA_CALIDAD_FIRMA[c]}
                      </option>
                    ))}
                  </select>
                  <span className="mt-1 block text-[11px] font-normal text-stone-400">
                    Orden en el sello: firmante principal (sin rótulo), luego Proyectó, Revisó y al final el visto bueno, cada uno en menor tamaño.
                  </span>
                </label>
              )}
              {rol !== "LECTURA" && (
                <p className="rounded-md bg-stone-50 px-2 py-1.5 text-[11px] text-stone-500">
                  El turno se asigna por cargo: Dirección General, Secretaría General, Subdirección o Jefatura de Oficina, Funcionario o
                  Supervisor y, al final, Contratista.{contratistaPrincipal ? "" : " Un contratista solo puede firmar como Proyectó o Revisó."}
                </p>
              )}
              {error && <p className="text-xs text-red-700">{error}</p>}
              <button
                type="button"
                onClick={agregar}
                disabled={cargando}
                className="w-full rounded-md bg-acento-200 px-3 py-1.5 text-xs font-medium text-acento-950 hover:bg-acento-300 disabled:opacity-50"
              >
                {cargando ? "Agregando…" : "Agregar"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
