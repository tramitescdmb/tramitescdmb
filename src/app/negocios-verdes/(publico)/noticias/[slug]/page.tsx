import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ExternalLink } from "lucide-react";
import { fechaNoticiaNV, noticiaPublicaPorSlug } from "@/lib/negocios-verdes-noticias";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = await noticiaPublicaPorSlug(decodeURIComponent((await params).slug));
  return n ? { title: n.titulo, description: n.resumen } : { title: "Noticia no encontrada" };
}

/** Página de una noticia: imagen, fecha, título, resumen destacado y texto completo por párrafos. */
export default async function NoticiaNV({ params }: Props) {
  const n = await noticiaPublicaPorSlug(decodeURIComponent((await params).slug));
  if (!n) notFound();
  const parrafos = (n.contenido ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <article className="mx-auto max-w-[820px] px-5 pb-12 pt-6">
      <Link prefetch={false} href="/negocios-verdes/noticias" className="inline-flex items-center gap-1 text-sm font-semibold text-nv-vivo hover:underline">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Noticias
      </Link>
      <p className="mt-4 flex items-center gap-1.5 text-sm font-medium text-nv-oscuro">
        <CalendarDays className="h-4 w-4" aria-hidden />
        <time dateTime={n.fecha}>{fechaNoticiaNV(n.fecha)}</time>
      </p>
      <h1 className="mt-1.5 text-[28px] font-bold leading-tight sm:text-[32px]">{n.titulo}</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-nv-texto2">{n.resumen}</p>
      {n.imagenUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={n.imagenUrl} alt="" className="mt-6 w-full rounded-[16px] object-cover shadow-[0_4px_14px_rgba(0,0,0,0.08)]" />
      )}
      {parrafos.length > 0 && (
        <div className="mt-6 space-y-4 text-[15.5px] leading-[1.7]">
          {parrafos.map((p, i) => (
            <p key={i} className="whitespace-pre-line">
              {p}
            </p>
          ))}
        </div>
      )}
      {n.enlaceUrl && (
        <a href={n.enlaceUrl} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex items-center gap-2 rounded-[8px] bg-nv-acento px-5 py-2 text-sm font-semibold text-white hover:bg-nv-acento-oscuro">
          Más información <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      )}
    </article>
  );
}
