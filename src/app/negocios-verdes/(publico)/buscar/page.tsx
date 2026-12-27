import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { MUNICIPIOS_NV, filtrarNegociosNV, leerFiltroNV, paginar, type FiltroNV } from "@/lib/negocios-verdes";
import { categoriasBusquedaPublicasNV, listarNegociosPublicos, taxonomiaPublicaNV } from "@/lib/negocios-verdes-data";
import { aPuntoMapa, type PuntoMapaNV } from "@/lib/negocios-verdes-mapa";
import { TarjetaCompactaNV } from "@/components/negocios-verdes/TarjetaNegocio";
import { FiltroSelectNV, FormFiltrosNV } from "@/components/negocios-verdes/sitio/FiltroSelectNV";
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

/** Buscador público: una franja con la búsqueda y tres listas desplegables (municipio, categoría, reconocimiento) y, debajo, el mapa (mitad izquierda) y las tarjetas pequeñas con paginador (mitad derecha). */
export default async function BuscarNV({ searchParams }: Props) {
  const sp = await searchParams;
  const filtro = leerFiltroNV(sp);
  const [todos, categorias, catalogoTipos] = await Promise.all([listarNegociosPublicos(), taxonomiaPublicaNV(), categoriasBusquedaPublicasNV()]);
  const resultado = filtrarNegociosNV(todos, filtro);
  const pag = paginar(resultado, Number(sp.pagina) || 1, POR_PAGINA_BUSCAR);
  // Cada lista cuenta con los demás filtros elegidos (sin el suyo): la cifra de cada opción es lo que
  // se obtiene al elegirla, y las que darían 0 no se ofrecen (salvo la elegida).
  const sin = (cambio: Partial<FiltroNV>) => filtrarNegociosNV(todos, { ...filtro, ...cambio });
  const sinTipo = sin({ tipo: undefined });
  const cuenta = new Map<string, number>();
  for (const n of sinTipo) for (const c of n.categoriasBusqueda) cuenta.set(c.slug, (cuenta.get(c.slug) ?? 0) + 1);
  const tipos = catalogoTipos.map((t) => ({ ...t, cuenta: cuenta.get(t.slug) ?? 0 })).filter((t) => t.cuenta > 0 || t.slug === filtro.tipo);
  const porMunicipio = new Map<string, number>();
  for (const n of sin({ municipio: undefined })) porMunicipio.set(n.municipio, (porMunicipio.get(n.municipio) ?? 0) + 1);
  const municipios = MUNICIPIOS_NV.filter((m) => (porMunicipio.get(m) ?? 0) > 0 || m === filtro.municipio);
  const sinRec = sin({ reconocimiento: undefined });
  const rec = {
    emprendimiento: sinRec.filter((n) => n.emprendimientoVerde).length,
    avalado: sinRec.filter((n) => n.avalado).length,
    sello: sinRec.filter((n) => n.selloMarca).length,
  };
  const reconocimientos = (
    [
      ["emprendimiento", "🌱 Emprendimiento Verde"],
      ["avalado", "✅ Negocio Verde Avalado"],
      ["sello", "🎖️ Sello Marca"],
    ] as const
  ).filter(([v]) => rec[v] > 0 || filtro.reconocimiento === v);
  // La clasificación oficial ya no se ofrece aquí, pero los enlaces que la traen (ficha, inicio) siguen filtrando.
  const cat = categorias.find((c) => c.slug === filtro.categoria);
  const sub = cat?.subcategorias.find((s) => s.slug === filtro.subcategoria);
  const act = sub?.actividades.find((a) => a.slug === filtro.actividad);
  const oficial = [
    filtro.categoria && { clave: "categoria", nombre: cat?.nombre ?? filtro.categoria, quitar: { categoria: undefined } as Partial<FiltroNV> },
    filtro.subcategoria && { clave: "subcategoria", nombre: sub?.nombre ?? filtro.subcategoria, quitar: { subcategoria: undefined } as Partial<FiltroNV> },
    filtro.actividad && { clave: "actividad", nombre: act?.nombre ?? filtro.actividad, quitar: { actividad: undefined } as Partial<FiltroNV> },
  ].filter((o): o is { clave: string; nombre: string; quitar: Partial<FiltroNV> } => Boolean(o));
  const hayFiltro = Object.values(filtro).some(Boolean);
  const nombreRec = { emprendimiento: "Emprendimiento Verde", avalado: "Negocio Verde Avalado", sello: "Sello Marca" } as Record<string, string>;
  const tipoElegido = catalogoTipos.find((t) => t.slug === filtro.tipo);
  // Filtros activos, en el orden en que se leen en la franja; cada uno se quita con su «x».
  const activos = [
    filtro.q && { clave: "q", rotulo: "Texto", nombre: `«${filtro.q}»`, quitar: { q: undefined } as Partial<FiltroNV> },
    filtro.municipio && { clave: "municipio", rotulo: "Municipio", nombre: filtro.municipio, quitar: { municipio: undefined } as Partial<FiltroNV> },
    filtro.tipo && { clave: "tipo", rotulo: "Categoría", nombre: tipoElegido?.nombre ?? filtro.tipo, quitar: { tipo: undefined } as Partial<FiltroNV> },
    filtro.reconocimiento && { clave: "reconocimiento", rotulo: "Reconocimiento", nombre: nombreRec[filtro.reconocimiento] ?? filtro.reconocimiento, quitar: { reconocimiento: undefined } as Partial<FiltroNV> },
    ...oficial.map((o) => ({ ...o, rotulo: "Clasificación oficial" })),
  ].filter((o): o is { clave: string; rotulo: string; nombre: string; quitar: Partial<FiltroNV> } => Boolean(o));
  const puntos = resultado.map(aPuntoMapa).filter((p): p is PuntoMapaNV => p !== null);

  return (
    <div className="pb-6">
      <div className="px-5 pt-4">
        <div className="rounded-[16px] bg-white p-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.06)]">
          <FormFiltrosNV className="grid gap-3 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto] md:items-end">
            {/* La clasificación oficial ya no se elige aquí, pero si viene en la dirección se conserva. */}
            {(["categoria", "subcategoria", "actividad"] as const).map((k) => (filtro[k] ? <input key={k} type="hidden" name={k} value={filtro[k]} /> : null))}
            <label className="flex min-w-0 flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-nv-oscuro">Buscar</span>
              <span className="flex h-11 items-center rounded-[10px] bg-nv-fondo pl-3">
                <Search className="h-5 w-5 flex-none text-nv-vivo" aria-hidden />
                <input
                  name="q"
                  defaultValue={filtro.q ?? ""}
                  placeholder="ej. café, miel, turismo de naturaleza..."
                  aria-label="Buscar negocios verdes"
                  className="min-w-0 flex-1 bg-transparent px-2.5 text-sm outline-none placeholder:text-nv-texto2"
                />
              </span>
            </label>
            <FiltroSelectNV nombre="municipio" etiqueta="Municipio" valor={filtro.municipio} opciones={[{ valor: "", texto: "Todos los municipios" }, ...municipios.map((m) => ({ valor: m, texto: `${m} (${porMunicipio.get(m) ?? 0})` }))]} />
            <FiltroSelectNV
              nombre="tipo"
              etiqueta="Categoría"
              valor={filtro.tipo}
              opciones={[{ valor: "", texto: "Todas las categorías" }, ...tipos.map((t) => ({ valor: t.slug, texto: `${t.icono ? `${t.icono} ` : ""}${t.nombre} (${t.cuenta})` }))]}
            />
            <FiltroSelectNV
              nombre="reconocimiento"
              etiqueta="Reconocimiento"
              valor={filtro.reconocimiento}
              opciones={[{ valor: "", texto: "Todos los reconocimientos" }, ...reconocimientos.map(([v, t]) => ({ valor: v, texto: `${t} (${rec[v]})` }))]}
            />
            <div className="flex gap-2">
              <button type="submit" className="h-11 rounded-[10px] bg-cdmb-200 px-5 text-sm font-semibold text-cdmb-950 hover:bg-cdmb-300">
                Buscar
              </button>
              {hayFiltro && (
                <Link prefetch={false} href="/negocios-verdes/buscar" className="inline-flex h-11 items-center gap-1 rounded-[10px] border border-nv-borde px-3 text-sm text-nv-texto2 hover:bg-nv-fondo" title="Quitar todos los filtros">
                  <X className="h-4 w-4" aria-hidden /> Limpiar
                </Link>
              )}
            </div>
          </FormFiltrosNV>

          {activos.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="font-semibold text-nv-oscuro">
                {resultado.length} {resultado.length === 1 ? "negocio" : "negocios"} con:
              </span>
              {activos.map((o) => (
                <Link key={o.clave} prefetch={false} href={enlace(filtro, o.quitar)} className="inline-flex items-center gap-1 rounded-full bg-nv-claro px-3 py-1 font-medium text-nv-oscuro hover:bg-[#cfe6da]" title="Quitar este filtro">
                  <span className="text-nv-texto2">{o.rotulo}:</span> {o.nombre} <X className="h-3.5 w-3.5" aria-hidden />
                </Link>
              ))}
            </div>
          )}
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
