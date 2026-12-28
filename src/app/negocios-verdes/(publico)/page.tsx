import Link from "next/link";
import { redirect } from "next/navigation";
import { MapPin, Shapes, Store, Tag, Workflow } from "lucide-react";
import { MUNICIPIOS_NV } from "@/lib/negocios-verdes";
import { configuracionPublicaNV, listarNegociosPublicos, taxonomiaPublicaNV } from "@/lib/negocios-verdes-data";
import { TarjetaNegocio } from "@/components/negocios-verdes/TarjetaNegocio";
import { CarruselNV, type DiapositivaNV } from "@/components/negocios-verdes/sitio/InicioNV";
import { InformacionNV } from "@/components/negocios-verdes/sitio/InformacionNV";
import { SeccionNoticiasNV } from "@/components/negocios-verdes/sitio/NoticiasNV";
import { listarNoticiasPublicasNV } from "@/lib/negocios-verdes-noticias";

export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Onda divisora entre franjas (misma curva de la plataforma anterior). */
function Onda({ fondo, onda }: { fondo: string; onda: string }) {
  return (
    <svg viewBox="0 0 100 34" preserveAspectRatio="none" className="-mb-px block h-[34px] w-full" style={{ background: fondo }} aria-hidden>
      <path d="M0 18.7 Q25 0 50 13.6 T100 6.8 V34 H0 Z" fill={onda} />
    </svg>
  );
}

export default async function NegociosVerdesInicio({ searchParams }: Props) {
  // Enlaces viejos del buscador (/negocios-verdes?q=…) siguen funcionando: van al buscador.
  const sp = await searchParams;
  const viejo = new URLSearchParams();
  for (const k of ["q", "municipio", "categoria", "subcategoria", "actividad", "reconocimiento", "pagina"]) {
    const v = sp[k];
    if (typeof v === "string" && v.trim()) viejo.set(k, v.trim().slice(0, 120));
  }
  if (viejo.size > 0) redirect(`/negocios-verdes/buscar?${viejo}`);

  const [todos, nv, categorias, noticias] = await Promise.all([listarNegociosPublicos(), configuracionPublicaNV(), taxonomiaPublicaNV(), listarNoticiasPublicasNV()]);
  const destacados = todos.filter((n) => n.destacado).slice(0, 6);
  const subcategorias = categorias.reduce((s, c) => s + c.subcategorias.length, 0);
  const actividades = categorias.reduce((s, c) => s + c.subcategorias.reduce((t, x) => t + x.actividades.length, 0), 0);

  const banners: DiapositivaNV[] = nv.banners
    .filter((b): b is typeof b & { imagenUrl: string } => Boolean(b.imagenUrl))
    .map((b) => ({ tipo: "imagen", imagenUrl: b.imagenUrl, destino: b.urlDestino, nuevaPestana: b.abrirEnPestanaNueva }));
  const diapositivas: DiapositivaNV[] = banners.length
    ? banners
    : [
        { tipo: "texto", titulo: "Negocios Verdes CDMB", subtitulo: `${todos.length} negocios verdes en los 13 municipios de la jurisdicción CDMB`, fondo: "#b6dfcd", oscuro: true },
        { tipo: "texto", titulo: "¿Qué son los Negocios Verdes?", subtitulo: "Conoce los requisitos y beneficios de hacer parte del programa de la CDMB.", fondo: "#ff8623", oscuro: true, boton: "Conocer más", destino: "/negocios-verdes#que-son" },
        { tipo: "texto", titulo: "Encuentra por categoría", subtitulo: "Agrosistemas, turismo sostenible, biocomercio, tecnologías verdes y más.", fondo: "#dceee6", oscuro: true, boton: "Ver categorías", destino: "/negocios-verdes#categorias" },
        { tipo: "texto", titulo: "13 municipios, un solo directorio", subtitulo: "Bucaramanga, Floridablanca, Girón, Piedecuesta y 9 municipios más de la jurisdicción CDMB.", fondo: "#20272a", oscuro: false, boton: "Buscar por municipio", destino: "/negocios-verdes/buscar" },
      ];

  const cifras = [
    { icono: MapPin, etiqueta: "Municipios", valor: MUNICIPIOS_NV.length },
    { icono: Shapes, etiqueta: "Categorías", valor: categorias.length },
    { icono: Tag, etiqueta: "Subcategorías", valor: subcategorias },
    { icono: Workflow, etiqueta: "Actividades productivas", valor: actividades },
    { icono: Store, etiqueta: "Negocios verdes", valor: todos.length },
  ];

  return (
    <div>
      <CarruselNV diapositivas={diapositivas} />

      {destacados.length > 0 && (
        <section className="px-5 pb-2 pt-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[22px] font-semibold">Negocios destacados</h2>
            <Link prefetch={false} href="/negocios-verdes/buscar" className="text-sm font-semibold text-nv-vivo hover:underline">
              Ver todos
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {destacados.map((n) => (
              <li key={n.id} className="flex">
                <TarjetaNegocio negocio={n} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <SeccionNoticiasNV noticias={noticias.slice(0, 3)} total={noticias.length} />

      <div className="mt-6">
        <Onda fondo="#faf8f3" onda="#85c800" />
        <section className="bg-nv-franja px-5 py-7">
          <div className="mx-auto max-w-[820px] text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/negocios-verdes/iconografia/oso_anteojos_1.png" alt="" className="mx-auto h-16 w-auto" />
            <dl className="mt-3 flex flex-wrap justify-evenly gap-y-5">
              {cifras.map(({ icono: Icono, etiqueta, valor }) => (
                <div key={etiqueta} className="flex w-[140px] flex-col items-center">
                  <Icono className="h-[22px] w-[22px]" aria-hidden />
                  <dt className="order-3 mt-1 text-[13px] font-medium">{etiqueta}</dt>
                  <dd className="order-2 mt-1.5 text-[32px] font-bold leading-none">{valor}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <Onda fondo="#85c800" onda="#dceee6" />
      </div>

      <InformacionNV categorias={categorias} />
    </div>
  );
}
