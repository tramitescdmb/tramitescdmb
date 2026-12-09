"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Image as ImagenIcono, Newspaper, Pencil, Plus, Trash2, X } from "lucide-react";
import { llamarNV } from "@/lib/negocios-verdes-cliente";
import { InterruptorNV } from "@/components/negocios-verdes/admin/ListaNegociosNV";

export type NoticiaAdminNV = {
  id: string;
  titulo: string;
  slug: string;
  resumen: string;
  contenido: string;
  enlaceUrl: string;
  imagenUrl: string | null;
  /** AAAA-MM-DD (Bogotá). */
  fecha: string;
  publicada: boolean;
};

const entrada = "w-full rounded-[8px] border border-nv-borde bg-white px-3 py-2 text-sm focus:border-nv-primario focus:outline-none";
const TIPOS = "image/jpeg,image/png,image/webp";
const hoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
const VACIA: NoticiaAdminNV = { id: "", titulo: "", slug: "", resumen: "", contenido: "", enlaceUrl: "", imagenUrl: null, fecha: "", publicada: true };

/**
 * Noticias del inicio del sitio público: crear, editar, ocultar y eliminar. La imagen se guarda en el
 * NAS (almacén público de Negocios Verdes, carpeta noticias/). Una noticia con fecha futura no se
 * muestra hasta ese día.
 */
export function NoticiasNV({ noticias, puedeCrear, puedeEditar, puedeEliminar }: { noticias: NoticiaAdminNV[]; puedeCrear: boolean; puedeEditar: boolean; puedeEliminar: boolean }) {
  const router = useRouter();
  const [editando, setEditando] = useState<NoticiaAdminNV | null>(null);
  const [imagen, setImagen] = useState<File | null>(null);
  const [quitarImagen, setQuitarImagen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const hoyBogota = hoy();

  function abrir(n: NoticiaAdminNV | null) {
    setEditando(n ? { ...n } : { ...VACIA, fecha: hoyBogota });
    setImagen(null);
    setQuitarImagen(false);
    setError(null);
  }

  async function ejecutar(fn: () => Promise<unknown>) {
    setOcupado(true);
    setError(null);
    try {
      await fn();
      router.refresh();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  function enviar(n: NoticiaAdminNV, extra?: { imagen?: File | null; quitarImagen?: boolean }) {
    const fd = new FormData();
    if (n.id) fd.append("id", n.id);
    fd.append("titulo", n.titulo);
    fd.append("resumen", n.resumen);
    fd.append("contenido", n.contenido);
    fd.append("enlaceUrl", n.enlaceUrl);
    fd.append("fecha", n.fecha);
    fd.append("publicada", String(n.publicada));
    if (extra?.imagen) fd.append("imagen", extra.imagen);
    if (extra?.quitarImagen) fd.append("quitarImagen", "true");
    return llamarNV("/api/negocios-verdes/noticias", "POST", fd);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!editando) return;
    if (await ejecutar(() => enviar(editando, { imagen, quitarImagen }))) setEditando(null);
  }

  const vistaPrevia = imagen ? URL.createObjectURL(imagen) : quitarImagen ? null : editando?.imagenUrl ?? null;

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[26px] font-normal">Noticias</h2>
          <p className="text-[13px] text-nv-texto2">Se muestran en la sección «Noticias» del inicio del sitio público, de la más reciente a la más antigua. Las ocultas o con fecha futura no se ven todavía.</p>
        </div>
        {puedeCrear && !editando && (
          <button type="button" onClick={() => abrir(null)} className="inline-flex items-center gap-2 rounded-[8px] bg-nv-acento px-5 py-1.5 text-[15px] font-semibold text-white hover:bg-nv-acento-oscuro">
            <Plus className="h-4 w-4" aria-hidden /> Nueva noticia
          </button>
        )}
      </div>
      {error && !editando && <p className="rounded-[8px] bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {editando && (
        <form onSubmit={guardar} className="space-y-4 rounded-[12px] border border-nv-borde bg-white p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[17px] font-medium">{editando.id ? "Editar noticia" : "Nueva noticia"}</h3>
            <button type="button" onClick={() => setEditando(null)} aria-label="Cerrar" className="rounded p-1 text-nv-texto2 hover:bg-nv-claro">
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          {error && <p className="rounded-[8px] bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <label className="block text-sm">
            Título
            <input required maxLength={180} value={editando.titulo} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} className={`${entrada} mt-1`} />
          </label>
          <label className="block text-sm">
            Resumen <span className="text-nv-texto2">(se ve en la tarjeta del inicio; máximo 400 caracteres)</span>
            <textarea required maxLength={400} rows={3} value={editando.resumen} onChange={(e) => setEditando({ ...editando, resumen: e.target.value })} className={`${entrada} mt-1`} />
          </label>
          <label className="block text-sm">
            Texto completo <span className="text-nv-texto2">(opcional; se ve al abrir la noticia; deje una línea en blanco entre párrafos)</span>
            <textarea rows={8} value={editando.contenido} onChange={(e) => setEditando({ ...editando, contenido: e.target.value })} className={`${entrada} mt-1`} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              Enlace para ampliar <span className="text-nv-texto2">(opcional)</span>
              <input type="url" inputMode="url" placeholder="https://…" value={editando.enlaceUrl} onChange={(e) => setEditando({ ...editando, enlaceUrl: e.target.value })} className={`${entrada} mt-1`} />
            </label>
            <label className="block text-sm">
              Fecha de publicación
              <input type="date" required value={editando.fecha} onChange={(e) => setEditando({ ...editando, fecha: e.target.value })} className={`${entrada} mt-1`} />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex h-24 w-40 flex-none items-center justify-center overflow-hidden rounded-[10px] bg-nv-claro">
              {vistaPrevia ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={vistaPrevia} alt="" className="h-full w-full object-cover" />
              ) : (
                <ImagenIcono className="h-7 w-7 text-nv-vivo" aria-hidden />
              )}
            </div>
            <div className="space-y-1 text-sm">
              <label className="inline-block cursor-pointer font-semibold text-nv-vivo hover:underline">
                {vistaPrevia ? "Cambiar imagen" : "Subir imagen"}
                <input type="file" accept={TIPOS} className="sr-only" onChange={(e) => { setImagen(e.target.files?.[0] ?? null); setQuitarImagen(false); e.target.value = ""; }} />
              </label>
              {vistaPrevia && (
                <button type="button" onClick={() => { setImagen(null); setQuitarImagen(true); }} className="ml-4 text-nv-texto2 hover:text-red-700">
                  Quitar imagen
                </button>
              )}
              <p className="text-xs text-nv-texto2">Opcional. JPG, PNG o WebP de menos de 2 MB; horizontal (ideal 1200 × 675 px).</p>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <InterruptorNV valor={editando.publicada} alCambiar={(v) => setEditando({ ...editando, publicada: v })} etiqueta="Publicada" />
            {editando.publicada ? "Publicada en el sitio" : "Oculta (borrador)"}
          </div>
          <div className="flex gap-3">
            <button type="submit" disabled={ocupado} className="rounded-[8px] bg-nv-acento px-5 py-2 text-sm font-semibold text-white hover:bg-nv-acento-oscuro disabled:opacity-60">
              {ocupado ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" onClick={() => setEditando(null)} className="rounded-[8px] border border-nv-borde px-5 py-2 text-sm">
              Cancelar
            </button>
          </div>
        </form>
      )}

      {noticias.length === 0 ? (
        <div className="rounded-[12px] border border-dashed border-nv-borde bg-white px-5 py-10 text-center text-nv-texto2">
          <Newspaper className="mx-auto h-8 w-8 text-nv-vivo" aria-hidden />
          <p className="mt-2">Todavía no hay noticias. Mientras no haya ninguna publicada, la sección no aparece en el inicio.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {noticias.map((n) => {
            const futura = n.fecha > hoyBogota;
            return (
              <li key={n.id} className="flex items-center gap-4 rounded-[12px] border border-nv-borde bg-white px-4 py-3">
                {n.imagenUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={n.imagenUrl} alt="" className="h-14 w-24 flex-none rounded-[8px] object-cover" />
                ) : (
                  <span className="flex h-14 w-24 flex-none items-center justify-center rounded-[8px] bg-nv-claro">
                    <Newspaper className="h-5 w-5 text-nv-vivo" aria-hidden />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{n.titulo}</p>
                  <p className="truncate text-[13px] text-nv-texto2">{n.resumen}</p>
                  <p className="mt-0.5 text-xs text-nv-texto2">
                    {n.fecha}
                    {!n.publicada ? " · Oculta" : futura ? " · Se publica en esa fecha" : " · Publicada"}
                  </p>
                </div>
                {n.publicada && !futura && (
                  <a href={`/negocios-verdes/noticias/${encodeURIComponent(n.slug)}`} target="_blank" rel="noopener" title="Ver en el sitio" aria-label={`Ver «${n.titulo}» en el sitio`} className="rounded p-1.5 text-nv-texto2 hover:bg-nv-claro">
                    <ExternalLink className="h-4 w-4" aria-hidden />
                  </a>
                )}
                {puedeEditar && (
                  <>
                    <InterruptorNV valor={n.publicada} deshabilitado={ocupado} etiqueta={n.publicada ? "Ocultar" : "Publicar"} alCambiar={(v) => void ejecutar(() => enviar({ ...n, publicada: v }))} />
                    <button type="button" onClick={() => abrir(n)} title="Editar" aria-label={`Editar «${n.titulo}»`} className="rounded p-1.5 text-nv-texto2 hover:bg-nv-claro">
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                  </>
                )}
                {puedeEliminar && (
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => window.confirm(`¿Eliminar la noticia «${n.titulo}»?`) && ejecutar(() => llamarNV(`/api/negocios-verdes/noticias?id=${n.id}`, "DELETE"))}
                    title="Eliminar"
                    aria-label={`Eliminar «${n.titulo}»`}
                    className="rounded p-1.5 text-nv-texto2 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
