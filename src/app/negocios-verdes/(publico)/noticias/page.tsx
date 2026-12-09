import type { Metadata } from "next";
import { BandaTituloNV } from "@/components/negocios-verdes/sitio/BandaTituloNV";
import { TarjetaNoticiaNV } from "@/components/negocios-verdes/sitio/NoticiasNV";
import { listarNoticiasPublicasNV } from "@/lib/negocios-verdes-noticias";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Noticias", description: "Noticias de la Ventanilla de Negocios Verdes de la CDMB." };

/** Todas las noticias publicadas, de la más reciente a la más antigua. */
export default async function NoticiasPublicasNV() {
  const noticias = await listarNoticiasPublicasNV();
  return (
    <>
      <BandaTituloNV titulo="Noticias" subtitulo="Lo más reciente de la Ventanilla de Negocios Verdes de la CDMB" />
      <div className="px-5 py-7">
        {noticias.length === 0 ? (
          <p className="py-12 text-center text-nv-texto2">Todavía no hay noticias publicadas.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {noticias.map((n) => (
              <li key={n.id} className="flex">
                <TarjetaNoticiaNV noticia={n} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
