import Link from "next/link";
import { EntradaRelieve } from "@/components/ambiente/EntradaRelieve";
import { cifra, mayuscula } from "@/components/ambiente/PaginaAmbiente";
import { FOTOS_AMBIENTE, MODULOS_AMBIENTE, NOMBRE_AMBIENTE, RUTA_AMBIENTE, rutaFoto, type ModuloAmbiente } from "@/lib/ambiente";
import { accesoAmbiente, HECTAREAS, MALLA_RELIEVE, NOMBRES_RELIEVE, resumenAire, resumenLluvia, resumenSismos, riosPublicos } from "@/lib/ambiente-datos";
import { diaColombia } from "@/lib/red-monitoreo-sismos";
import { nombreMes } from "@/lib/red-monitoreo-satelite-calculos";

export default async function AmbientePage() {
  if (!(await accesoAmbiente()).puede) return null;
  const [aire, lluvia, sismos] = await Promise.all([resumenAire(), resumenLluvia(), resumenSismos()]);
  const mes = (m: string | undefined) => m && mayuscula(nombreMes(m));
  const pie: Record<ModuloAmbiente, string | undefined> = {
    aire: mes(aire?.mes),
    agua: `${riosPublicos().length} ríos`,
    clima: mes(lluvia?.mes),
    sismos: sismos?.sismos[0] && mes(diaColombia(sismos.sismos[0].fecha).slice(0, 7)),
    naturaleza: `${cifra(HECTAREAS.total)} hectáreas`,
    aprenda: "Guía corta",
  };
  return (
    <>
      <EntradaRelieve malla={MALLA_RELIEVE} nombres={NOMBRES_RELIEVE}>
        <h1 className="text-4xl font-bold tracking-tight text-cdmb-900 sm:text-6xl">{NOMBRE_AMBIENTE}</h1>
        <p className="mt-3 max-w-md text-lg leading-snug text-cdmb-900 sm:text-xl">El aire, el agua, el clima y la naturaleza de los 13 municipios de la CDMB.</p>
      </EntradaRelieve>
      <ul className="relative mx-auto mt-6 grid max-w-6xl grid-cols-2 gap-3 px-4 sm:gap-5 sm:px-6 lg:grid-cols-3">
        {MODULOS_AMBIENTE.map((m, i) => (
          <li key={m.clave} className="ambiente-sube" style={{ animationDelay: `${i * 90}ms` }}>
            <Link prefetch={false} href={`${RUTA_AMBIENTE}/${m.clave}`} className="group flex h-full flex-col overflow-hidden rounded-xl bg-white shadow-[0_2px_10px_#0b4a3618] transition duration-300 hover:shadow-[0_10px_28px_#0b4a3638] motion-safe:hover:-translate-y-1">
              <span className="block overflow-hidden">
                {FOTOS_AMBIENTE[m.clave] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={rutaFoto(m.clave)} alt="" className="ambiente-recorre block aspect-[16/10] w-full object-cover" style={{ animationDelay: `${i * -4}s` }} />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/ambiente/img/${m.clave}.svg`} alt="" className="block aspect-[16/10] w-full object-cover" />
                )}
              </span>
              <span className="flex flex-1 flex-col p-3 sm:p-5">
                <span className="text-lg font-bold text-cdmb-900 group-hover:underline sm:text-2xl">{m.nombre}</span>
                <span className="mt-1 text-sm leading-snug text-stone-600 sm:text-base">{m.texto}</span>
                {pie[m.clave] && <span className="mt-auto pt-3 text-sm font-semibold text-cdmb-700">{pie[m.clave]}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mx-auto mt-4 max-w-6xl px-4 text-xs leading-relaxed text-stone-500 sm:px-6">
        Fotos:{" "}
        {MODULOS_AMBIENTE.filter((m) => FOTOS_AMBIENTE[m.clave]).map((m, i) => {
          const f = FOTOS_AMBIENTE[m.clave]!;
          return (
            <span key={m.clave}>
              {i > 0 && " · "}
              {m.nombre}, <a href={f.enlace} target="_blank" rel="noreferrer" className="underline">{f.autor}</a>
              {f.licencia && (
                <>
                  {" "}
                  (<a href={f.licencia.url} target="_blank" rel="noreferrer" className="underline">{f.licencia.nombre}</a>)
                </>
              )}
            </span>
          );
        })}
        . Las imágenes se recortan para ajustarlas a la pantalla.
      </p>
    </>
  );
}
