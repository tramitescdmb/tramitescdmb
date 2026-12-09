import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { MUNICIPIOS_NV, filtrarNegociosNV, leerFiltroNV, paginar, type FiltroNV } from "@/lib/negocios-verdes";
import { categoriasBusquedaPublicasNV, listarNegociosPublicos, taxonomiaPublicaNV } from "@/lib/negocios-verdes-data";
import { aPuntoMapa, type PuntoMapaNV } from "@/lib/negocios-verdes-mapa";
import { ChipNV, TarjetaCompactaNV } from "@/components/negocios-verdes/TarjetaNegocio";
import { MapaResultadosNV } from "@/components/negocios-verdes/sitio/MapaResultadosNV";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Buscador" };

/** Tarjetas por página: 2 columnas × 5 filas, la altura del mapa. */
const POR_PAGINA_BUSCAR = 10;
/** Alto del mapa = 5 filas de tarjetas (84 px) + 4 separaciones (8 px). */
const ALTO_MAPA = 5 * 84 + 4 * 8;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Dirección del buscador con el filtro actual cambiado (cambiar un nivel limpia los de abajo). */
function enlace(filtro: FiltroNV, cambio: Partial<FiltroNV>, pagina = 1) {
  const f: FiltroNV = { ...filtro, ...cambio };
  if ("categoria" in cambio) {
    f.subcategoria = undefined;
    f.actividad = undefined;
  }
  if ("subcategoria" in cambio) f.actividad = undefined;
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v) q.set(k, v);
  if (pagina > 1) q.set("pagina", String(pagina));
  const s = q.toString();
  return `/negocios-verdes/buscar${s ? `?${s}` : ""}`;
}

function Rotulo({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-[0.06em] text-nv-oscuro">{children}</p>;
}

/** Buscador público: barra de filtros en fichas y, debajo, el mapa (mitad izquierda) y las tarjetas pequeñas con paginador (mitad derecha). */
export default async function BuscarNV({ searchParams }: Props) {
  const sp = await searchParams;
  const filtro = leerFiltroNV(sp);
  const [todos, categorias, catalogoTipos] = await Promise.all([listarNegociosPublicos(), taxonomiaPublicaNV(), categoriasBusquedaPublicasNV()]);
  const resultado = filtrarNegociosNV(todos, filtro);
  const pag = paginar(resultado, Number(sp.pagina) || 1, POR_PAGINA_BUSCAR);
  // Categorías de fácil búsqueda con cuántos negocios publicados tiene cada una (las vacías no se ofrecen).
  const cuenta = new Map<string, number>();
  for (const n of todos) for (const c of n.categoriasBusqueda) cuenta.set(c.slug, (cuenta.get(c.slug) ?? 0) + 1);
  const tipos = catalogoTipos.map((t) => ({ ...t, cuenta: cuenta.get(t.slug) ?? 0 })).filter((t) => t.cuenta > 0 || t.slug === filtro.tipo);
  // La clasificación oficial ya no se ofrece aquí, pero los enlaces que la traen (ficha, inicio) siguen filtrando.
  const cat = categorias.find((c) => c.slug === filtro.categoria);
  const sub = cat?.subcategorias.find((s) => s.slug === filtro.subcategoria);
  const act = sub?.actividades.find((a) => a.slug === filtro.actividad);
  const oficial = [
    filtro.categoria && { clave: "categoria", nombre: cat?.nombre ?? filtro.categoria, quitar: { categoria: undefined } as Partial<FiltroNV> },
    filtro.subcategoria && { clave: "subcategoria", nombre: sub?.nombre ?? filtro.subcategoria, quitar: { subcategoria: undefined } as Partial<FiltroNV> },
    filtro.actividad && { clave: "actividad", nombre: act?.nombre ?? filtro.actividad, quitar: { actividad: undefined } as Partial<FiltroNV> },
  ].filter((o): o is { clave: string; nombre: string; quitar: Partial<FiltroNV> } => Boolean(o));
  const puntos = resultado.map(aPuntoMapa).filter((p): p is PuntoMapaNV => p !== null);

  return (
    <div className="pb-6">
      <div className="px-5 pt-4">
        <div className="rounded-[16px] bg-white p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
          <form action="/negocios-verdes/buscar" method="get" role="search" className="flex items-center rounded-[28px] bg-nv-fondo pl-4">
            {Object.entries(filtro).map(([k, v]) => (k !== "q" && v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <Search className="h-6 w-6 flex-none text-nv-vivo" aria-hidden />
            <input
              name="q"
              defaultValue={filtro.q ?? ""}
              placeholder="Buscar negocios verdes (ej. café, miel, turismo de naturaleza...)"
              aria-label="Buscar negocios verdes"
              className="min-w-0 flex-1 bg-transparent px-3 py-3 text-sm outline-none placeholder:text-nv-texto2"
            />
          </form>

          <Rotulo>Municipio</Rotulo>
          <div className="flex flex-wrap gap-2">
            <ChipNV href={enlace(filtro, { municipio: undefined })} elegido={!filtro.municipio}>
              Todos los municipios
            </ChipNV>
            {MUNICIPIOS_NV.map((m) => (
              <ChipNV key={m} href={enlace(filtro, { municipio: m })} elegido={filtro.municipio === m}>
                {m}
              </ChipNV>
            ))}
          </div>

          {tipos.length > 0 && (
            <>
              <Rotulo>Categoría</Rotulo>
              <div className="flex flex-wrap gap-2">
                <ChipNV href={enlace(filtro, { tipo: undefined })} elegido={!filtro.tipo}>
                  Todas las categorías
                </ChipNV>
                {tipos.map((t) => (
                  <ChipNV key={t.id} href={enlace(filtro, { tipo: t.slug })} elegido={filtro.tipo === t.slug}>
                    {t.icono ? `${t.icono} ` : ""}
                    {t.nombre}
                    <span className="text-[11.5px] text-nv-texto2">({t.cuenta})</span>
                  </ChipNV>
                ))}
              </div>
            </>
          )}

          {oficial.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-nv-texto2">Filtrando también por la clasificación oficial:</span>
              {oficial.map((o) => (
                <Link key={o.clave} prefetch={false} scroll={false} href={enlace(filtro, o.quitar)} className="inline-flex items-center gap-1 rounded-full bg-nv-claro px-3 py-1 font-medium text-nv-oscuro hover:bg-[#cfe6da]" title="Quitar este filtro">
                  {o.nombre} <X className="h-3.5 w-3.5" aria-hidden />
                </Link>
              ))}
            </div>
          )}

          <Rotulo>Reconocimiento</Rotulo>
          <div className="flex flex-wrap gap-2">
            <ChipNV href={enlace(filtro, { reconocimiento: undefined })} elegido={!filtro.reconocimiento}>
              Todos los reconocimientos
            </ChipNV>
            <ChipNV href={enlace(filtro, { reconocimiento: "emprendimiento" })} elegido={filtro.reconocimiento === "emprendimiento"}>
              🌱 Emprendimiento Verde
            </ChipNV>
            <ChipNV href={enlace(filtro, { reconocimiento: "avalado" })} elegido={filtro.reconocimiento === "avalado"}>
              ✅ Negocio Verde Avalado
            </ChipNV>
            <ChipNV href={enlace(filtro, { reconocimiento: "sello" })} elegido={filtro.reconocimiento === "sello"}>
              🎖️ Sello Marca
            </ChipNV>
          </div>
        </div>
      </div>

      <p id="resultados" className="scroll-mt-28 px-5 pb-2.5 pt-3.5 text-xs text-nv-texto2">
        {pag.total} {pag.total === 1 ? "negocio encontrado" : "negocios encontrados"}
        {puntos.length > 0 ? ` · ${puntos.length} en el mapa` : ""}
        {pag.paginas > 1 ? ` · página ${pag.pagina} de ${pag.paginas}` : ""}
      </p>

      <div className="grid gap-4 px-5 lg:grid-cols-2">
        <section aria-label="Mapa de los resultados" className="order-2 lg:order-1">
          <MapaResultadosNV puntos={puntos} alto={ALTO_MAPA} jurisdiccion municipio={filtro.municipio} />
        </section>

        <section aria-label="Negocios encontrados" className="order-1 lg:order-2">
          {pag.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-nv-borde px-5 text-center" style={{ minHeight: ALTO_MAPA }}>
              <p className="text-lg font-semibold">No encontramos negocios con estos filtros</p>
              <p className="mt-1 text-sm text-nv-texto2">Prueba con otra búsqueda o quita algún filtro.</p>
            </div>
          ) : (
            <ul className="grid content-start gap-2 sm:grid-cols-2 lg:min-h-[var(--alto-mapa)]" style={{ "--alto-mapa": `${ALTO_MAPA}px` } as React.CSSProperties}>
              {pag.items.map((n) => (
                <li key={n.id} className="flex">
                  <TarjetaCompactaNV negocio={n} />
                </li>
              ))}
            </ul>
          )}

          {pag.paginas > 1 && (
            <nav aria-label="Páginas" className="mt-3 flex flex-wrap items-center justify-center gap-2.5 text-sm">
              {pag.pagina > 1 ? (
                <Link prefetch={false} href={`${enlace(filtro, {}, pag.pagina - 1)}#resultados`} className="inline-flex items-center gap-1 rounded-[8px] border border-nv-vivo px-3 py-1 font-semibold text-nv-vivo hover:bg-nv-claro">
                  <ChevronLeft className="h-[18px] w-[18px]" aria-hidden /> Anterior
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-[8px] border border-nv-borde px-3 py-1 text-nv-texto2/60">
                  <ChevronLeft className="h-[18px] w-[18px]" aria-hidden /> Anterior
                </span>
              )}
              <span className="font-semibold">
                Página {pag.pagina} de {pag.paginas}
              </span>
              {pag.pagina < pag.paginas ? (
                <Link prefetch={false} href={`${enlace(filtro, {}, pag.pagina + 1)}#resultados`} className="inline-flex items-center gap-1 rounded-[8px] border border-nv-vivo px-3 py-1 font-semibold text-nv-vivo hover:bg-nv-claro">
                  Siguiente <ChevronRight className="h-[18px] w-[18px]" aria-hidden />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-[8px] border border-nv-borde px-3 py-1 text-nv-texto2/60">
                  Siguiente <ChevronRight className="h-[18px] w-[18px]" aria-hidden />
                </span>
              )}
            </nav>
          )}
        </section>
      </div>
    </div>
  );
}
