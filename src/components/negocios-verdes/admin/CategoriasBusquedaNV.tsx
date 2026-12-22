"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { llamarNV } from "@/lib/negocios-verdes-cliente";
import type { CategoriasBusquedaAdmin } from "@/lib/negocios-verdes-categorias-busqueda-admin";
import { InterruptorNV, claseBotonFlotanteNV } from "@/components/negocios-verdes/admin/ListaNegociosNV";

type Fila = CategoriasBusquedaAdmin["categorias"][number];
type Edicion = Omit<Fila, "id" | "usos"> & { id: string | null };
type Resultado = { revisados: number; clasificados: number; sinCategoria: { id: string; nombre: string; producto: string | null }[] };

const entrada = "w-full rounded-[8px] border border-nv-borde bg-white px-3 py-2 text-sm focus:border-nv-primario focus:outline-none";
const accion = "inline-flex items-center gap-2 rounded-[8px] px-4 py-2 text-sm font-semibold disabled:opacity-50";

/**
 * «Categorías de búsqueda»: las categorías sencillas con las que la ciudadanía busca en el Buscador y
 * el Visor (Café, Miel, Turismo…), con su equivalencia en la clasificación oficial. Desde aquí también
 * se lanza la clasificación automática de los negocios.
 */
export function CategoriasBusquedaNV({ datos }: { datos: CategoriasBusquedaAdmin }) {
  const router = useRouter();
  const [ed, setEd] = useState<Edicion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const conCategoria = datos.total - datos.sinCategoria.length;

  async function ejecutar(fn: () => Promise<unknown>) {
    setOcupado(true);
    setError(null);
    try {
      await fn();
      setEd(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  }

  function clasificar(todos: boolean) {
    if (todos && !window.confirm("Se reemplazarán las categorías de búsqueda de TODOS los negocios, también las corregidas a mano. ¿Continuar?")) return;
    void ejecutar(async () => setResultado(await llamarNV<Resultado>("/api/negocios-verdes/categorias-busqueda", "POST", { accion: "clasificar", todos })));
  }

  const nueva = (): Edicion => ({ id: null, nombre: "", slug: "", icono: "", categoriaOficial: "", subcategoriaOficial: "", actividadOficial: "", orden: (datos.categorias.at(-1)?.orden ?? 0) + 10, activo: true });

  return (
    <div className="space-y-6 pb-24">
      <div>
        <h2 className="text-[26px] font-normal">Categorías de búsqueda</h2>
        <p className="mt-1 max-w-[900px] text-[13px] text-nv-texto2">
          Son las categorías sencillas del Buscador y del Visor (Café, Miel, Turismo…). Van aparte de la clasificación oficial (categoría, subcategoría y actividad productiva del Plan Nacional), que se sigue guardando en cada negocio. Un negocio puede tener varias. Solo se muestran en el sitio las activas que tengan al menos un negocio publicado.
        </p>
      </div>
      {error && <p className="rounded-[8px] bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <section className="rounded-[12px] border border-nv-borde bg-white p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Sparkles className="h-5 w-5 text-nv-vivo" aria-hidden />
          <h3 className="flex-1 text-[17px] font-medium">Clasificación automática</h3>
          <span className="text-sm text-nv-texto2">
            {conCategoria} de {datos.total} negocios tienen categoría de búsqueda
          </span>
        </div>
        <p className="mt-1 text-[13px] text-nv-texto2">
          Propone las categorías de cada negocio según su producto principal (por ejemplo «CHOCOLATE DE MESA» → Chocolate y derivados), luego según su nombre y, si no, según su actividad productiva oficial. Lo que no encaje en ninguna queda en «Otros negocios verdes», para que todo negocio tenga al menos una; se puede cambiar a mano en la ficha del negocio.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={ocupado} onClick={() => clasificar(false)} className={`${accion} bg-nv-acento text-white hover:bg-nv-acento-oscuro`}>
            Clasificar los que no tienen categoría
          </button>
          <button type="button" disabled={ocupado} onClick={() => clasificar(true)} className={`${accion} border border-nv-borde text-nv-texto hover:bg-nv-claro`}>
            Volver a clasificar todos
          </button>
        </div>
        {resultado && (
          <p className="mt-3 rounded-[8px] bg-nv-claro px-3 py-2 text-sm" role="status">
            Se revisaron {resultado.revisados} negocios: {resultado.clasificados} quedaron clasificados y {resultado.sinCategoria.length} no se pudieron deducir.
          </p>
        )}
        {datos.sinCategoria.length > 0 && (
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium text-nv-oscuro">Negocios sin categoría de búsqueda ({datos.sinCategoria.length})</summary>
            <ul className="mt-2 grid gap-1 text-[13px] sm:grid-cols-2">
              {datos.sinCategoria.map((n) => (
                <li key={n.id}>
                  <Link prefetch={false} href={`/negocios-verdes/admin/negocios/${n.id}`} className="text-nv-vivo hover:underline">
                    {n.nombre}
                  </Link>
                  {n.producto ? <span className="text-nv-texto2"> · {n.producto}</span> : null}
                  {!n.activo ? <span className="text-nv-texto2"> (no publicado)</span> : null}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {ed && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ejecutar(() => llamarNV("/api/negocios-verdes/categorias-busqueda", "POST", ed));
          }}
          className="space-y-3 rounded-[12px] border border-nv-borde bg-white p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-medium">{ed.id ? "Editar categoría de búsqueda" : "Nueva categoría de búsqueda"}</h3>
            <button type="button" onClick={() => setEd(null)} aria-label="Cerrar" className="rounded p-1 text-nv-texto2 hover:bg-nv-claro">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[1fr_120px_120px]">
            <label className="text-sm">
              Nombre
              <input required maxLength={120} value={ed.nombre} onChange={(e) => setEd({ ...ed, nombre: e.target.value })} className={`${entrada} mt-1`} />
            </label>
            <label className="text-sm">
              Ícono (emoji)
              <input maxLength={16} value={ed.icono} onChange={(e) => setEd({ ...ed, icono: e.target.value })} className={`${entrada} mt-1`} />
            </label>
            <label className="text-sm">
              Orden
              <input type="number" min={0} max={9999} value={ed.orden} onChange={(e) => setEd({ ...ed, orden: Number(e.target.value) })} className={`${entrada} mt-1`} />
            </label>
          </div>
          <p className="text-[13px] font-medium text-nv-oscuro">Equivalencia en la clasificación oficial (informativa)</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <input placeholder="Categoría oficial" value={ed.categoriaOficial} onChange={(e) => setEd({ ...ed, categoriaOficial: e.target.value })} className={entrada} aria-label="Categoría oficial" />
            <input placeholder="Subcategoría oficial" value={ed.subcategoriaOficial} onChange={(e) => setEd({ ...ed, subcategoriaOficial: e.target.value })} className={entrada} aria-label="Subcategoría oficial" />
            <input placeholder="Actividad productiva oficial" value={ed.actividadOficial} onChange={(e) => setEd({ ...ed, actividadOficial: e.target.value })} className={entrada} aria-label="Actividad productiva oficial" />
          </div>
          <div className="flex items-center gap-3 text-sm">
            <InterruptorNV valor={ed.activo} alCambiar={(v) => setEd({ ...ed, activo: v })} etiqueta="Activa" />
            {ed.activo ? "Activa (se ofrece en el sitio)" : "Inactiva (no se ofrece en el sitio)"}
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={ocupado} className={`${accion} bg-nv-acento text-white hover:bg-nv-acento-oscuro`}>
              {ocupado ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={() => setEd(null)} className={`${accion} border border-nv-borde`}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <ul className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {datos.categorias.map((c) => (
          <li key={c.id} className={`flex items-center gap-3 rounded-[12px] border border-nv-borde bg-white px-3 py-2.5 ${c.activo ? "" : "opacity-60"}`}>
            <span className="w-8 flex-none text-center text-[24px] leading-none" aria-hidden>
              {c.icono}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold">{c.nombre}</p>
              <p className="truncate text-[11.5px] text-nv-texto2" title={[c.categoriaOficial, c.subcategoriaOficial, c.actividadOficial].filter(Boolean).join(" › ")}>
                {[c.subcategoriaOficial, c.actividadOficial].filter(Boolean).join(" › ") || "Sin equivalencia oficial"}
              </p>
              <p className="text-[11.5px] text-nv-texto2">
                {c.usos} {c.usos === 1 ? "negocio" : "negocios"}
              </p>
            </div>
            <InterruptorNV valor={c.activo} deshabilitado={ocupado} etiqueta={c.activo ? "Desactivar" : "Activar"} alCambiar={(v) => void ejecutar(() => llamarNV("/api/negocios-verdes/categorias-busqueda", "POST", { ...c, activo: v }))} />
            <button type="button" onClick={() => setEd({ ...c })} title="Editar" aria-label={`Editar ${c.nombre}`} className="rounded p-1.5 text-nv-texto2 hover:bg-nv-claro">
              <Pencil className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => window.confirm(`¿Eliminar «${c.nombre}»?${c.usos ? ` Se quitará de ${c.usos} negocios.` : ""}`) && ejecutar(() => llamarNV(`/api/negocios-verdes/categorias-busqueda?id=${c.id}`, "DELETE"))}
              title="Eliminar"
              aria-label={`Eliminar ${c.nombre}`}
              className="rounded p-1.5 text-nv-texto2 hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {!ed && (
        <button type="button" onClick={() => setEd(nueva())} className={claseBotonFlotanteNV}>
          <Plus className="h-5 w-5" aria-hidden /> Nueva categoría de búsqueda
        </button>
      )}
    </div>
  );
}
