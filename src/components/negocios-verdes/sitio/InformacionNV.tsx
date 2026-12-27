import Link from "next/link";
import { ArrowRight, Award, BadgeCheck, Leaf, Mail, Network, Quote, Users } from "lucide-react";
import type { CategoriaPublicaNV } from "@/lib/negocios-verdes-data";
import { CATEGORIAS_OFICIALES, RECONOCIMIENTOS_NV } from "@/lib/negocios-verdes-sitio";

const PILARES = [
  { icono: BadgeCheck, titulo: "Verificados por la CDMB", texto: "Cada negocio pasa por un proceso real de verificación de la Ventanilla de Negocios Verdes antes de aparecer en este directorio." },
  { icono: Leaf, titulo: "Impacto ambiental positivo", texto: "Prácticas que protegen los recursos naturales y la biodiversidad en los 13 municipios de la jurisdicción de la CDMB." },
  { icono: Network, titulo: "Parte del Plan Nacional", texto: "Cada negocio queda clasificado bajo las categorías, subcategorías y actividades productivas oficiales del Plan Nacional de Negocios Verdes 2022-2030." },
];

/** Color de cada una de las 3 categorías oficiales (fondo de la tarjeta y acento). */
const ESTILO_CATEGORIA = [
  { fondo: "from-[#e4f5d0] to-[#f6fbef]", acento: "bg-[#b6dfcd]", texto: "text-[#3f6b00]" },
  { fondo: "from-[#dcf0ec] to-[#f3faf8]", acento: "bg-[#82c9ab]", texto: "text-[#026b4d]" },
  { fondo: "from-[#dceaf7] to-[#f3f8fd]", acento: "bg-[#2f80c4]", texto: "text-[#1d5a8f]" },
];

const ICONO_RECONOCIMIENTO = [Leaf, BadgeCheck, Award];
const ESTILO_RECONOCIMIENTO = ["bg-nv-gris/10 text-nv-gris", "bg-nv-azul/10 text-nv-azul", "bg-gradient-to-br from-cdmb-200 to-cdmb-100 text-cdmb-950"];
const FILTRO_RECONOCIMIENTO = ["emprendimiento", "avalado", "sello"];

function Titulo({ id, sobre, titulo, texto }: { id?: string; sobre: string; titulo: string; texto?: string }) {
  return (
    <div className="mx-auto max-w-[680px] text-center">
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-nv-vivo">{sobre}</p>
      <h2 id={id} className="mt-1.5 text-[26px] font-bold leading-tight sm:text-[28px]">
        {titulo}
      </h2>
      {texto && <p className="mt-2.5 text-[15px] leading-relaxed text-nv-texto2">{texto}</p>}
    </div>
  );
}

/**
 * Información del programa en el inicio (antes en «¿Qué son los Negocios Verdes?»): definición
 * oficial, pilares, las 3 categorías con sus subcategorías, reconocimientos, la Ventanilla, cómo
 * vincularse y el Plan Nacional.
 */
export function InformacionNV({ categorias }: { categorias: CategoriaPublicaNV[] }) {
  return (
    <>
      {/* ¿Qué son? */}
      <section id="que-son" aria-labelledby="titulo-que-son" className="scroll-mt-28 bg-gradient-to-b from-nv-claro to-nv-fondo px-5 py-12">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/negocios-verdes/iconografia/frailejon_1.png" alt="" className="h-[34px] w-[34px] object-contain" />
        </span>
        <div className="mt-4">
          <Titulo id="titulo-que-son" sobre="Conoce el programa" titulo="¿Qué son los Negocios Verdes?" />
        </div>
        <figure className="relative mx-auto mt-6 max-w-[820px] rounded-[20px] bg-white px-6 pb-6 pt-8 shadow-[0_6px_20px_rgba(0,0,0,0.06)] sm:px-10">
          <Quote className="absolute -top-4 left-6 h-9 w-9 rounded-full bg-cdmb-200 p-2 text-cdmb-950" aria-hidden />
          <blockquote className="text-[16px] leading-[1.7] text-nv-texto sm:text-[17px]">
            Los Negocios Verdes son las actividades económicas que ofrecen bienes y servicios con enfoque ecosistémico y de ciclo de vida, generando impactos sociales y ambientales positivos. Incorporan prácticas sostenibles y aportan al desarrollo bajo en carbono y a la resiliencia climática, a partir del uso, transformación, valorización y conservación de los recursos, para contribuir al desarrollo de los territorios.
          </blockquote>
          <figcaption className="mt-3 text-[13px] text-nv-texto2">Definición oficial, Plan Nacional de Negocios Verdes 2022-2030 (Ministerio de Ambiente y Desarrollo Sostenible).</figcaption>
        </figure>
        <div className="mx-auto mt-8 grid max-w-[900px] gap-4 md:grid-cols-3">
          {PILARES.map(({ icono: Icono, titulo, texto }) => (
            <div key={titulo} className="rounded-[16px] bg-white p-5 shadow-[0_4px_14px_rgba(0,0,0,0.06)] transition hover:-translate-y-0.5">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-nv-claro text-nv-vivo">
                <Icono className="h-6 w-6" aria-hidden />
              </span>
              <h3 className="mt-5 text-[15px] font-semibold">{titulo}</h3>
              <p className="mt-1.5 text-[13px] leading-[1.45] text-nv-texto2">{texto}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Las 3 categorías */}
      <section id="categorias" aria-labelledby="titulo-categorias" className="scroll-mt-28 px-5 py-12">
        <Titulo id="titulo-categorias" sobre="Clasificación oficial" titulo="Las 3 categorías de Negocios Verdes" texto="Todo negocio verde del directorio pertenece a una de estas categorías del Plan Nacional, y dentro de ella a una subcategoría y a una actividad productiva." />
        <div className="mx-auto mt-8 grid max-w-[1100px] gap-5 lg:grid-cols-3">
          {CATEGORIAS_OFICIALES.map((c, k) => {
            const enBase = categorias.find((x) => x.slug.startsWith(c.prefijo) || x.slug.includes(c.prefijo));
            const estilo = ESTILO_CATEGORIA[k % ESTILO_CATEGORIA.length];
            return (
              <article key={c.nombre} className={`relative flex flex-col overflow-hidden rounded-[20px] bg-gradient-to-b ${estilo.fondo} p-6 shadow-[0_4px_16px_rgba(0,0,0,0.07)]`}>
                <span className={`absolute inset-x-0 top-0 h-1.5 ${estilo.acento}`} aria-hidden />
                <div className="flex items-center gap-3">
                  <span className="flex h-14 w-14 flex-none items-center justify-center rounded-[16px] bg-white text-[30px] shadow-sm" aria-hidden>
                    {c.icono}
                  </span>
                  <div>
                    <p className={`text-[11px] font-bold uppercase tracking-[0.1em] ${estilo.texto}`}>Categoría {k + 1}</p>
                    <h3 className="text-[18px] font-bold leading-tight">{c.nombre}</h3>
                  </div>
                </div>
                <p className="mt-4 text-[14px] leading-[1.55] text-nv-texto">{c.texto}</p>
                {enBase && enBase.subcategorias.length > 0 && (
                  <>
                    <p className={`mt-5 text-[11px] font-bold uppercase tracking-[0.08em] ${estilo.texto}`}>Subcategorías</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {enBase.subcategorias.map((s) => (
                        <li key={s.id}>
                          <Link
                            prefetch={false}
                            href={`/negocios-verdes/buscar?categoria=${encodeURIComponent(enBase.slug)}&subcategoria=${encodeURIComponent(s.slug)}`}
                            className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-medium text-nv-texto shadow-[0_1px_2px_rgba(0,0,0,0.06)] hover:bg-white hover:text-nv-oscuro"
                          >
                            {s.icono ? <span aria-hidden>{s.icono}</span> : null}
                            {s.nombre}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <div className="flex-1" />
                {enBase && (
                  <Link prefetch={false} href={`/negocios-verdes/buscar?categoria=${encodeURIComponent(enBase.slug)}`} className={`mt-5 inline-flex items-center gap-1.5 self-start rounded-[8px] bg-white px-4 py-2 text-sm font-semibold ${estilo.texto} shadow-sm hover:brightness-95`}>
                    Ver negocios de esta categoría <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Reconocimientos */}
      <section aria-labelledby="titulo-reconocimientos" className="bg-white px-5 py-12">
        <Titulo id="titulo-reconocimientos" sobre="Niveles del programa" titulo="Reconocimientos" texto="Cada negocio del directorio muestra el reconocimiento que tiene hoy en el programa de la CDMB." />
        <div className="mx-auto mt-8 grid max-w-[1000px] gap-4 md:grid-cols-3">
          {RECONOCIMIENTOS_NV.map((r, k) => {
            const Icono = ICONO_RECONOCIMIENTO[k];
            return (
              <Link
                key={r.nombre}
                prefetch={false}
                href={`/negocios-verdes/buscar?reconocimiento=${FILTRO_RECONOCIMIENTO[k]}`}
                className="group flex flex-col rounded-[16px] border border-nv-borde bg-nv-fondo p-5 transition hover:-translate-y-0.5 hover:border-nv-vivo/40 hover:shadow-md"
              >
                <span className={`flex h-12 w-12 items-center justify-center rounded-full ${ESTILO_RECONOCIMIENTO[k]}`}>
                  <Icono className="h-6 w-6" aria-hidden />
                </span>
                <h3 className="mt-4 text-[16px] font-bold">{r.nombre}</h3>
                <p className="mt-1.5 flex-1 text-[13px] leading-[1.5] text-nv-texto2">{r.texto}</p>
                <span className="mt-3 text-[13px] font-semibold text-nv-vivo group-hover:underline">Ver negocios →</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Ventanilla y cómo vincularse */}
      <section aria-label="Ventanilla de Negocios Verdes" className="px-5 py-12">
        <div className="mx-auto grid max-w-[1000px] gap-5 md:grid-cols-2">
          <div className="rounded-[20px] bg-white p-6 shadow-[0_4px_14px_rgba(0,0,0,0.06)]">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-nv-claro text-nv-vivo">
              <Users className="h-6 w-6" aria-hidden />
            </span>
            <h2 className="mt-4 text-[19px] font-bold">¿Qué es la Ventanilla de Negocios Verdes?</h2>
            <p className="mt-2 text-[14px] leading-[1.6] text-nv-texto2">
              Las Ventanillas de Negocios Verdes son los equipos técnicos que cada autoridad ambiental del país conforma para liderar el Programa Regional de Negocios Verdes en su territorio: articulan a los actores regionales, hacen seguimiento a los negocios verdes de la zona y generan las estadísticas que miden su aporte al desarrollo económico y a la conservación de los recursos naturales. La CDMB tiene la suya para los 13 municipios de su jurisdicción.
            </p>
          </div>
          <div className="flex flex-col rounded-[20px] border border-cdmb-200 bg-nv-franja p-6 shadow-[0_4px_14px_rgba(0,0,0,0.06)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/negocios-verdes/iconografia/oso_anteojos_2.png" alt="" className="h-14 w-auto self-start" />
            <h2 className="mt-4 text-[19px] font-bold">¿Cómo hacer parte de los Negocios Verdes de la CDMB?</h2>
            <p className="mt-2 flex-1 text-[14px] leading-[1.6]">
              La vinculación al programa y la verificación de cada negocio las gestiona directamente el equipo de la Ventanilla de Negocios Verdes de la CDMB. Si tiene un negocio verde en alguno de los 13 municipios de la jurisdicción y quiere más información sobre el proceso, use los canales de contacto.
            </p>
            <Link prefetch={false} href="/negocios-verdes/contacto" className="mt-5 inline-flex items-center gap-2 self-start rounded-[8px] bg-nv-acento px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-nv-acento-oscuro">
              <Mail className="h-4 w-4" aria-hidden /> Ir a contacto
            </Link>
          </div>
        </div>
      </section>

      {/* Plan Nacional */}
      <section aria-label="Plan Nacional de Negocios Verdes" className="px-5 pb-12">
        <div className="mx-auto flex max-w-[1000px] flex-col gap-5 rounded-[20px] border border-cdmb-200 bg-nv-claro p-6 text-nv-texto md:flex-row md:items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/negocios-verdes/iconografia/frailejon_2.png" alt="" className="h-24 w-24 flex-none object-contain" />
          <div className="flex-1">
            <h2 className="text-lg font-semibold">Meta nacional a 2030: 12.630 negocios verdes verificados</h2>
            <p className="mt-1 text-sm">Este directorio es la implementación local de la CDMB del Plan Nacional de Negocios Verdes 2022-2030.</p>
          </div>
          <Link prefetch={false} href="/negocios-verdes/plan-nacional" className="rounded-[8px] bg-white px-4 py-2 text-sm font-semibold text-nv-oscuro hover:bg-nv-claro">
            Conocer el Plan Nacional →
          </Link>
        </div>
      </section>
    </>
  );
}
