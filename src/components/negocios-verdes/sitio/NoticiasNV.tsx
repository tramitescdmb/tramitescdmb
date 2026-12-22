import Link from "next/link";
import { CalendarDays, Newspaper } from "lucide-react";
import { fechaNoticiaNV, type NoticiaPublicaNV } from "@/lib/negocios-verdes-noticias";

/** Tarjeta de noticia: imagen arriba (o franja verde con el ícono), fecha, título y resumen. */
export function TarjetaNoticiaNV({ noticia }: { noticia: NoticiaPublicaNV }) {
  const href = `/negocios-verdes/noticias/${encodeURIComponent(noticia.slug)}`;
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-[16px] bg-white shadow-[0_4px_14px_rgba(0,0,0,0.07)] transition hover:-translate-y-0.5 hover:shadow-[0_8px_22px_rgba(0,0,0,0.10)]">
      <div className="aspect-[16/9] w-full overflow-hidden bg-gradient-to-br from-nv-claro to-[#c8e6b0]">
        {noticia.imagenUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={noticia.imagenUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/negocios-verdes/iconografia/colibri_2.png" alt="" className="h-20 w-auto opacity-90" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-nv-oscuro">
          <CalendarDays className="h-3.5 w-3.5" aria-hidden />
          <time dateTime={noticia.fecha}>{fechaNoticiaNV(noticia.fecha)}</time>
        </p>
        <h3 className="mt-1.5 line-clamp-2 text-[16px] font-bold leading-snug">
          <Link prefetch={false} href={href} className="after:absolute after:inset-0 hover:text-nv-oscuro">
            {noticia.titulo}
          </Link>
        </h3>
        <p className="mt-1.5 line-clamp-3 flex-1 text-[13px] leading-[1.45] text-nv-texto2">{noticia.resumen}</p>
        <span className="mt-3 text-[13px] font-semibold text-nv-vivo">Leer más →</span>
      </div>
    </article>
  );
}

/** Sección «Noticias» del inicio: las 3 más recientes y el enlace a todas. No se muestra si no hay. */
export function SeccionNoticiasNV({ noticias, total }: { noticias: NoticiaPublicaNV[]; total: number }) {
  if (noticias.length === 0) return null;
  return (
    <section aria-labelledby="titulo-noticias" className="px-5 pb-4 pt-9">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-nv-claro text-nv-vivo">
            <Newspaper className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <h2 id="titulo-noticias" className="text-[22px] font-semibold leading-tight">
              Noticias
            </h2>
            <p className="text-[13px] text-nv-texto2">Lo más reciente de la Ventanilla de Negocios Verdes de la CDMB</p>
          </div>
        </div>
        {total > noticias.length && (
          <Link prefetch={false} href="/negocios-verdes/noticias" className="text-sm font-semibold text-nv-vivo hover:underline">
            Ver todas
          </Link>
        )}
      </div>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {noticias.map((n) => (
          <li key={n.id} className="flex">
            <TarjetaNoticiaNV noticia={n} />
          </li>
        ))}
      </ul>
    </section>
  );
}
